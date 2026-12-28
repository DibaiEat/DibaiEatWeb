import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { fakeDb } from "./fake-db.js";
import { as, buildTestApp, IDS } from "./helpers.js";

const R = IDS.restaurant;
const ORDER = "99999999-aaaa-4aaa-8aaa-999999999999";
const STAFF = { [`${IDS.owner}:${R}`]: "vendor_owner", [`${IDS.manager}:${R}`]: "store_manager" };

const orderRow = (status = "placed") => ({
  id: ORDER,
  order_number: "DE0001001",
  restaurant_id: R,
  status,
  payment_method: "cod",
  payment_status: "pending",
  subtotal_paise: 20000,
  tax_paise: 1000,
  delivery_fee_paise: 2500,
  total_paise: 23500,
  placed_at: "2026-11-17T10:00:00Z",
  updated_at: "2026-11-17T10:00:00Z",
  delivery_address: { contactName: "Asha", contactPhone: "+919876543210", line1: "12 Test Lane" },
  order_items: [
    {
      id: "i1",
      name: "Pizza",
      quantity: 2,
      unit_price_paise: 10000,
      line_total_paise: 20000,
      addons: [],
    },
  ],
  order_status_history: [],
});

const db = (status = "placed") => fakeDb(() => ({ data: orderRow(status), error: null }));
const base = `/v1/restaurants/${R}/orders`;

describe("vendor order list", () => {
  it("is for restaurant staff only, and only for their own restaurant", async () => {
    const { app } = buildTestApp({
      staff: STAFF,
      userDb: fakeDb(() => ({ data: [], error: null })),
    });
    expect((await request(app).get(base)).status).toBe(401);
    expect((await request(app).get(base).set(as("customer-token"))).status).toBe(403);
    expect((await request(app).get(base).set(as("driver-token"))).status).toBe(403);
    expect(
      (
        await request(app)
          .get(`/v1/restaurants/${IDS.otherRestaurant}/orders`)
          .set(as("manager-token"))
      ).status,
    ).toBe(403);
    expect((await request(app).get(base).set(as("manager-token"))).status).toBe(200);
  });

  it("returns the kitchen queue oldest-first scoped to the restaurant, with customer contact", async () => {
    const userDb = fakeDb(() => ({ data: [orderRow("placed")], error: null }));
    const { app, getUserClient } = buildTestApp({ staff: STAFF, userDb });
    const res = await request(app).get(base).set(as("owner-token"));
    expect(res.status).toBe(200);
    expect(getUserClient).toHaveBeenCalledWith("owner-token");
    expect(userDb.log[0].filters).toEqual(
      expect.arrayContaining([
        ["restaurant_id", R],
        ["status", expect.arrayContaining(["placed", "preparing"])],
      ]),
    );
    expect(res.body.orders[0]).toMatchObject({ orderNumber: "DE0001001", totalPaise: 23500 });
    expect(res.body.orders[0].deliveryAddress.contactPhone).toBe("+919876543210");
  });

  it("history scope only lists finished orders; bad query values are rejected", async () => {
    const userDb = fakeDb(() => ({ data: [], error: null }));
    const { app } = buildTestApp({ staff: STAFF, userDb });
    await request(app).get(`${base}?scope=history`).set(as("owner-token"));
    const statuses = userDb.log[0].filters.find(([c]) => c === "status")[1];
    expect(statuses).toEqual(["delivered", "rejected", "cancelled"]);
    expect((await request(app).get(`${base}?scope=all`).set(as("owner-token"))).status).toBe(400);
    expect((await request(app).get(`${base}?limit=500`).set(as("owner-token"))).status).toBe(400);
    expect((await request(app).get(`${base}?x=1`).set(as("owner-token"))).status).toBe(400);
  });
});

describe("vendor order status changes", () => {
  const url = `${base}/${ORDER}/status`;
  const post = (app, token, body) => request(app).post(url).set(as(token)).send(body);

  it("lets staff accept a placed order via transition_order with their real role", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: null }));
    const { app } = buildTestApp({ staff: STAFF, userDb: db("placed"), rpc });
    const res = await post(app, "manager-token", { status: "accepted" });
    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("transition_order", {
      p_order_id: ORDER,
      p_expected_from: "placed",
      p_to: "accepted",
      p_actor_id: IDS.manager,
      p_actor_role: "store_manager",
      p_note: null,
    });
  });

  it("requires a reason to reject and passes it through", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: null }));
    const { app } = buildTestApp({ staff: STAFF, userDb: db("placed"), rpc });
    expect((await post(app, "owner-token", { status: "rejected" })).status).toBe(400);
    expect(
      (await post(app, "owner-token", { status: "rejected", reason: "Out of stock" })).status,
    ).toBe(200);
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_to: "rejected", p_note: "Out of stock" });
  });

  it("follows the state machine: no skipping, no going back", async () => {
    const rpc = vi.fn();
    const cases = [
      ["placed", "preparing"],
      ["placed", "ready"],
      ["accepted", "ready"],
      ["preparing", "accepted"],
      ["ready", "preparing"],
      ["delivered", "accepted"],
    ];
    for (const [from, to] of cases) {
      const { app } = buildTestApp({ staff: STAFF, userDb: db(from), rpc });
      expect((await post(app, "owner-token", { status: to })).status).toBe(409);
    }
    expect(rpc).not.toHaveBeenCalled();
    const { app } = buildTestApp({
      staff: STAFF,
      userDb: db("accepted"),
      rpc: vi.fn(async () => ({ error: null })),
    });
    expect((await post(app, "owner-token", { status: "preparing" })).status).toBe(200);
  });

  it("vendors cannot set dispatch or admin-only statuses", async () => {
    const rpc = vi.fn();
    const { app } = buildTestApp({ staff: STAFF, userDb: db("ready"), rpc });
    for (const status of ["driver_assigned", "picked_up", "delivered", "cancelled", "hacked"]) {
      expect((await post(app, "owner-token", { status })).status).toBe(400);
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("blocks customers, drivers and staff of other restaurants", async () => {
    const rpc = vi.fn();
    const { app } = buildTestApp({ staff: STAFF, userDb: db("placed"), rpc });
    expect((await post(app, "customer-token", { status: "accepted" })).status).toBe(403);
    expect((await post(app, "driver-token", { status: "accepted" })).status).toBe(403);
    const other = await request(app)
      .post(`/v1/restaurants/${IDS.otherRestaurant}/orders/${ORDER}/status`)
      .set(as("manager-token"))
      .send({ status: "accepted" });
    expect(other.status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("an order of another restaurant is invisible (404) and mass assignment is rejected", async () => {
    const rpc = vi.fn();
    const { app } = buildTestApp({
      staff: STAFF,
      userDb: fakeDb(() => ({ data: null, error: null })),
      rpc,
    });
    expect((await post(app, "owner-token", { status: "accepted" })).status).toBe(404);
    expect((await post(app, "owner-token", { status: "accepted", total: 1 })).status).toBe(400);
    expect((await post(app, "owner-token", { status: "accepted", orderId: ORDER })).status).toBe(
      400,
    );
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reports a concurrent change as 409 and hides database errors", async () => {
    const racy = async () => ({ data: null, error: { message: "STATE_CHANGED" } });
    const { app } = buildTestApp({ staff: STAFF, userDb: db("placed"), rpc: racy });
    expect((await post(app, "owner-token", { status: "accepted" })).status).toBe(409);

    const broken = async () => ({
      data: null,
      error: { message: "relation orders secret", code: "XX000" },
    });
    const { app: app2 } = buildTestApp({ staff: STAFF, userDb: db("placed"), rpc: broken });
    const res = await post(app2, "owner-token", { status: "accepted" });
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toMatch(/relation|secret/);
  });
});
