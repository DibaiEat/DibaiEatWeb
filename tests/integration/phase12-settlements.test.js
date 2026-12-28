import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createMaintenance } from "../../src/server/modules/maintenance/maintenance.js";
import { fakeDb } from "./fake-db.js";
import { buildTestApp, IDS, SETTINGS_ROWS } from "./helpers.js";

const as = (token) => ({ Authorization: `Bearer ${token}` });
const PAID_AT = "2026-12-20T10:00:00Z";

/** The database functions, with what they were called with. */
function money(over = {}) {
  const answers = {
    restaurant_balances: [
      {
        restaurant_id: IDS.restaurant,
        commission_bps: 1500,
        sales_paise: "100000",
        commission_paise: "15000",
        paid_paise: "20000",
        due_paise: "65000",
      },
    ],
    driver_pay_due: [{ driver_id: IDS.driver, due_paise: "9000" }],
    driver_cash_due: [{ driver_id: IDS.driver, due_paise: "4000" }],
    record_payout: "OK",
    ...over,
  };
  return vi.fn(async (name) => ({ data: answers[name] ?? [], error: null }));
}
const payoutRow = {
  id: "p1",
  restaurant_id: IDS.restaurant,
  driver_id: null,
  amount_paise: 20000,
  method: "bank",
  reference: "UTR1",
  created_at: PAID_AT,
};
const db = () =>
  fakeDb((s) => {
    if (s.table === "app_settings") return { data: SETTINGS_ROWS, error: null };
    if (s.table === "restaurants") {
      const row = { id: IDS.restaurant, name: "Tandoor", status: "active" };
      return { data: s.single ? row : [row], error: null };
    }
    if (s.table === "driver_profiles")
      return { data: [{ user_id: IDS.driver, status: "approved" }], error: null };
    if (s.table === "profiles")
      return { data: [{ id: IDS.driver, full_name: "Ravi", phone: null }], error: null };
    if (s.table === "payouts") return { data: [payoutRow], error: null };
    return { data: null, error: null };
  });

describe("/v1/admin/settlements", () => {
  const base = "/v1/admin/settlements";
  const commission = `${base}/restaurants/${IDS.restaurant}/commission`;

  it("is for the super admin only", async () => {
    const { app, calls } = buildTestApp({ adminDb: db(), rpc: money() });
    expect((await request(app).get(base)).status).toBe(401);
    for (const token of ["customer-token", "driver-token", "owner-token"]) {
      expect((await request(app).get(base).set(as(token))).status).toBe(403);
      expect(
        (await request(app).put(commission).set(as(token)).send({ commissionBps: 0 })).status,
      ).toBe(403);
      expect(
        (
          await request(app)
            .post(`${base}/payouts`)
            .set(as(token))
            .send({ driverId: IDS.driver, amountPaise: 100, method: "cash" })
        ).status,
      ).toBe(403);
    }
    expect(calls.audit).toHaveLength(0);
  });

  it("shows what every restaurant and rider is owed, and the latest payments", async () => {
    const { app } = buildTestApp({ adminDb: db(), rpc: money() });
    const res = await request(app).get(base).set(as("admin-token"));
    expect(res.status).toBe(200);
    expect(res.body.restaurants).toEqual([
      {
        id: IDS.restaurant,
        name: "Tandoor",
        status: "active",
        commissionBps: 1500,
        salesPaise: 100000,
        commissionPaise: 15000,
        paidPaise: 20000,
        duePaise: 65000,
      },
    ]);
    expect(res.body.riders).toEqual([
      { id: IDS.driver, name: "Ravi", phone: null, duePaise: 9000, cashInHandPaise: 4000 },
    ]);
    expect(res.body.payouts).toEqual([
      {
        id: "p1",
        amountPaise: 20000,
        method: "bank",
        reference: "UTR1",
        at: PAID_AT,
        to: "Tandoor",
        kind: "restaurant",
      },
    ]);
  });

  it("changes the commission, writes an audit record, and keeps it between 0 and 50%", async () => {
    const adminDb = db();
    const { app, calls } = buildTestApp({ adminDb, rpc: money() });
    const put = (body) => request(app).put(commission).set(as("admin-token")).send(body);
    expect((await put({ commissionBps: 1800 })).status).toBe(200);
    expect(calls.audit[0]).toMatchObject({
      actor_id: IDS.admin,
      action: "restaurant.commission_changed",
      metadata: { commissionBps: 1800 },
    });
    const saved = adminDb.log.find((s) => s.table === "restaurant_terms");
    expect(saved.payload).toMatchObject({ commission_bps: 1800, updated_by: IDS.admin });
    for (const bad of [-1, 5001, 12.5, "1800"])
      expect((await put({ commissionBps: bad })).status).toBe(400);
    expect((await put({ commissionBps: 1, duePaise: 0 })).status).toBe(400);
  });

  it("records a payment with its audit, and never more than is owed", async () => {
    const rpc = money();
    const { app, calls } = buildTestApp({ adminDb: db(), rpc });
    const pay = (a, body) => request(a).post(`${base}/payouts`).set(as("admin-token")).send(body);
    const good = {
      restaurantId: IDS.restaurant,
      amountPaise: 65000,
      method: "upi",
      reference: "UTR 2",
    };
    expect((await pay(app, good)).status).toBe(201);
    expect(calls.audit[0]).toMatchObject({ action: "payout.recorded", actor_id: IDS.admin });
    expect(rpc).toHaveBeenCalledWith("record_payout", {
      p_restaurant_id: IDS.restaurant,
      p_driver_id: null,
      p_amount_paise: 65000,
      p_method: "upi",
      p_reference: "UTR 2",
      p_admin_id: IDS.admin,
    });

    const over = buildTestApp({ adminDb: db(), rpc: money({ record_payout: "TOO_MUCH" }) });
    const refused = await pay(over.app, good);
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe("more_than_due");
    const missing = buildTestApp({ adminDb: db(), rpc: money({ record_payout: "NOT_FOUND" }) });
    expect((await pay(missing.app, good)).status).toBe(404);
  });

  it("refuses payments to nobody, to two at once, of nothing, or in an unknown way", async () => {
    const rpc = money();
    const { app, calls } = buildTestApp({ adminDb: db(), rpc });
    const ok = { restaurantId: IDS.restaurant, amountPaise: 100, method: "cash" };
    for (const bad of [
      { ...ok, restaurantId: undefined },
      { ...ok, driverId: IDS.driver },
      { ...ok, amountPaise: 0 },
      { ...ok, amountPaise: -5 },
      { ...ok, amountPaise: 10.5 },
      { ...ok, method: "crypto" },
      { ...ok, adminId: IDS.target },
    ])
      expect(
        (await request(app).post(`${base}/payouts`).set(as("admin-token")).send(bad)).status,
      ).toBe(400);
    expect(calls.audit).toHaveLength(0);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("GET /v1/restaurants/:id/settlement", () => {
  const url = `/v1/restaurants/${IDS.restaurant}/settlement`;
  const appFor = (staff_role) => {
    const base = db();
    const adminDb = fakeDb(() => null);
    adminDb.from = (table) =>
      table === "restaurant_staff"
        ? fakeDb(() => ({ data: staff_role ? { staff_role } : null, error: null })).from(table)
        : base.from(table);
    return buildTestApp({ adminDb, rpc: money() }).app;
  };

  it("shows the owner their own balance and payments", async () => {
    const res = await request(appFor("vendor_owner")).get(url).set(as("owner-token"));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ commissionBps: 1500, duePaise: 65000 });
    expect(res.body.payouts[0]).toEqual({
      id: "p1",
      amountPaise: 20000,
      method: "bank",
      reference: "UTR1",
      at: PAID_AT,
    });
  });

  it("is hidden from managers, other owners, customers and strangers", async () => {
    expect(
      (await request(appFor("store_manager")).get(url).set(as("owner-token"))).status,
    ).toBeGreaterThanOrEqual(403);
    expect(
      (await request(appFor(null)).get(url).set(as("owner-token"))).status,
    ).toBeGreaterThanOrEqual(403);
    expect((await request(appFor("vendor_owner")).get(url).set(as("customer-token"))).status).toBe(
      403,
    );
    expect((await request(appFor("vendor_owner")).get(url)).status).toBe(401);
  });
});

describe("the rider's pay", () => {
  it("is part of their earnings, and only their own", async () => {
    const rpc = money();
    const { app } = buildTestApp({ userDb: fakeDb(), adminDb: db(), rpc });
    const res = await request(app).get("/v1/driver/earnings").set(as("driver-token"));
    expect(res.status).toBe(200);
    expect(res.body.pay.duePaise).toBe(9000);
    expect(res.body.pay.payouts).toHaveLength(1);
    expect(rpc).toHaveBeenCalledWith("driver_pay_due", { p_driver_ids: [IDS.driver] });
  });
});

describe("opening hours job", () => {
  const settings = { get: async () => ({ timezone: "Asia/Kolkata" }) };

  it("moves restaurants in the business's time zone", async () => {
    const rpc = vi.fn(async () => ({ data: 2, error: null }));
    expect(await createMaintenance({ admin: { rpc }, settings }).openAndClose()).toBe(2);
    expect(rpc).toHaveBeenCalledWith("apply_opening_hours", { p_timezone: "Asia/Kolkata" });
  });

  it("logs a failure instead of stopping the server", async () => {
    const log = { error: vi.fn() };
    const rpc = vi.fn(async () => ({ data: null, error: { code: "XX000" } }));
    expect(await createMaintenance({ admin: { rpc }, settings, log }).openAndClose()).toBe(0);
    expect(log.error).toHaveBeenCalled();
  });
});
