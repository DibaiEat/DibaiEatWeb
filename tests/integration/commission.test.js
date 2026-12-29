import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { fakeDb } from "./fake-db.js";
import { buildTestApp, IDS, SETTINGS_ROWS } from "./helpers.js";

const as = (token) => ({ Authorization: `Bearer ${token}` });
const ORDER = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const AT = "2026-12-29T10:00:00Z";

const orderRow = (over = {}) => ({
  id: ORDER,
  order_number: "DE1",
  restaurant_id: IDS.restaurant,
  order_type: "delivery",
  status: "placed",
  payment_method: "cod",
  payment_status: "pending",
  subtotal_paise: 20000,
  discount_paise: 0,
  coupon_id: null,
  tax_paise: 1000,
  delivery_fee_paise: 2500,
  total_paise: 23500,
  placed_at: AT,
  order_items: [],
  order_status_history: [],
  ...over,
});

/** A database with one restaurant and one order. `role` is what the signed-in staff member is there. */
function setup({ order = {}, bps = 1500, role = "vendor_owner", coupon, settings = [] } = {}) {
  const row = orderRow(order);
  const respond = (s) => {
    const one = (r) => ({ data: s.single ? r : [r], error: null });
    if (s.table === "app_settings")
      return { data: s.op === "select" ? [...SETTINGS_ROWS, ...settings] : null, error: null };
    if (s.table === "restaurant_staff")
      return { data: role ? { staff_role: role } : null, error: null };
    if (s.table === "restaurants") return one({ id: IDS.restaurant, name: "Tandoor" });
    if (s.table === "restaurant_terms")
      return { data: bps === null ? null : { commission_bps: bps }, error: null };
    if (s.table === "orders") return one(row);
    if (s.table === "coupons") return { data: coupon ?? null, error: null };
    if (s.table === "restaurant_ledger")
      return one({
        order_id: ORDER,
        restaurant_id: IDS.restaurant,
        sales_paise: 20000,
        commission_paise: 3600,
        created_at: AT,
        orders: { order_number: "DE1", payment_method: "cod", total_paise: 23500 },
        restaurants: { name: "Tandoor" },
      });
    return { data: s.single ? null : [], error: null };
  };
  const db = fakeDb(respond);
  const rpc = vi.fn(async () => ({ data: [], error: null }));
  return { ...buildTestApp({ adminDb: db, userDb: db, rpc }), db, rpc };
}
const mine = `/v1/restaurants/${IDS.restaurant}/orders/${ORDER}`;
const seen = async (options, token = "owner-token", url = mine) =>
  (await request(setup(options).app).get(url).set(as(token))).body.order?.commission;

describe("the commission of one order", () => {
  it("is a share of the food only, never of tax or delivery", async () => {
    expect(await seen()).toEqual({
      salesPaise: 20000,
      commissionPaise: 3000,
      earnedPaise: 17000,
      commissionBps: 1500,
      final: false,
    });
  });

  it("is 15% when nothing was ever set, and follows the general rate when it was", async () => {
    expect((await seen({ bps: null })).commissionBps).toBe(1500);
    const settings = [{ key: "commission_bps", value: 1800 }];
    expect((await seen({ bps: null, settings })).commissionPaise).toBe(3600);
    expect((await seen({ bps: 0 })).commissionPaise).toBe(0); // 0% is a rate too
  });

  it("is rounded like the database does it", async () => {
    // 15% of 30 paise = 4.5 → 5; of 23 paise = 3.45 → 3
    expect((await seen({ order: { subtotal_paise: 30 } })).commissionPaise).toBe(5);
    expect((await seen({ order: { subtotal_paise: 23 } })).commissionPaise).toBe(3);
  });

  it("counts the restaurant's own coupon as its discount, and DEat's coupon as DEat's", async () => {
    const order = { discount_paise: 2000, coupon_id: "c1", coupon_code: "X" };
    const own = await seen({ order, coupon: { restaurant_id: IDS.restaurant } });
    expect(own).toMatchObject({ salesPaise: 18000, commissionPaise: 2700 });
    const deat = await seen({ order, coupon: { restaurant_id: null } });
    expect(deat).toMatchObject({ salesPaise: 20000, commissionPaise: 3000 });
  });

  it("is what was really charged once delivered, even if the rate changed since", async () => {
    expect(await seen({ order: { status: "delivered" }, bps: 1000 })).toMatchObject({
      commissionPaise: 3600,
      commissionBps: 1800,
      final: true,
    });
  });

  it("does not exist for cancelled, rejected and in-store orders", async () => {
    for (const order of [
      { status: "cancelled" },
      { status: "rejected" },
      { status: "delivered", payment_method: "pos_upi" },
    ])
      expect(await seen({ order })).toBeNull();
  });

  it("is shown to the owner and the DEat team, not to a manager", async () => {
    expect(await seen({}, "admin-token", `/v1/admin/orders/${ORDER}`)).toMatchObject({
      commissionPaise: 3000,
    });
    const res = await request(setup({ role: "store_manager" }).app)
      .get(mine)
      .set(as("manager-token"));
    expect(res.status).toBe(200);
    expect(res.body.order).not.toHaveProperty("commission");
  });

  it("gives a restaurant its rate before it can deliver", async () => {
    for (const [url, token] of [
      [mine, "owner-token"],
      [`/v1/admin/orders/${ORDER}`, "admin-token"],
    ]) {
      const { app, db } = setup();
      const res = await request(app)
        .post(`${url}/status`)
        .set(as(token))
        .send({ status: "accepted" });
      expect(res.status).toBe(200);
      const saved = db.log.find((s) => s.table === "restaurant_terms" && s.op === "upsert");
      expect(saved.payload).toEqual([{ restaurant_id: IDS.restaurant, commission_bps: 1500 }]);
    }
  });
});

describe("the list of orders with their commission", () => {
  const url = `/v1/restaurants/${IDS.restaurant}/settlement/orders`;
  const row = {
    id: ORDER,
    orderNumber: "DE1",
    salesPaise: 20000,
    commissionPaise: 3600,
    earnedPaise: 16400,
    commissionBps: 1800,
  };

  it("shows an owner their own restaurant only", async () => {
    const { app, db } = setup();
    const res = await request(app).get(url).set(as("owner-token"));
    expect(res.status).toBe(200);
    expect(res.body.orders).toHaveLength(1);
    expect(res.body.orders[0]).toMatchObject(row);
    const asked = db.log.find((s) => s.table === "restaurant_ledger");
    expect(asked.filters).toContainEqual(["restaurant_id", IDS.restaurant]);
  });

  it("is closed to managers, strangers, customers and visitors", async () => {
    expect(
      (
        await request(setup({ role: "store_manager" }).app)
          .get(url)
          .set(as("manager-token"))
      ).status,
    ).toBe(403);
    expect(
      (
        await request(setup({ role: null }).app)
          .get(url)
          .set(as("owner-token"))
      ).status,
    ).toBe(403);
    const { app } = setup();
    expect((await request(app).get(url).set(as("customer-token"))).status).toBe(403);
    expect((await request(app).get(url)).status).toBe(401);
    expect((await request(app).get(`${url}?limit=500`).set(as("owner-token"))).status).toBe(400);
  });

  it("shows the DEat team every restaurant, or one", async () => {
    const { app, db } = setup();
    const all = "/v1/admin/settlements/orders";
    const get = (q = "") => request(app).get(`${all}${q}`).set(as("admin-token"));
    expect((await get()).body.orders[0]).toMatchObject({ ...row, restaurantName: "Tandoor" });
    expect((await get(`?restaurantId=${IDS.restaurant}&before=${AT}`)).status).toBe(200);
    const filters = db.log.filter((s) => s.table === "restaurant_ledger").map((s) => s.filters);
    expect(filters[0]).toEqual([]);
    expect(filters[1]).toEqual([
      ["restaurant_id", IDS.restaurant],
      ["created_at<", AT],
    ]);
    expect((await request(app).get(all).set(as("owner-token"))).status).toBe(403);
  });
});

describe("the commission of all restaurants", () => {
  const url = "/v1/admin/settlements/commission";

  it("moves those on the old rate, keeps the others, and is saved with an audit", async () => {
    const { app, db, calls } = setup({ settings: [{ key: "commission_bps", value: 1500 }] });
    const res = await request(app).put(url).set(as("admin-token")).send({ commissionBps: 1200 });
    expect(res.status).toBe(200);
    const terms = db.log.filter((s) => s.table === "restaurant_terms");
    expect(terms.map((s) => s.op)).toEqual(["upsert", "update"]); // nobody is left without a rate
    expect(terms[1].payload).toMatchObject({ commission_bps: 1200 });
    expect(terms[1].filters).toEqual([["commission_bps", 1500]]);
    const saved = db.log.find((s) => s.table === "app_settings" && s.op === "upsert");
    expect(saved.payload).toEqual({ key: "commission_bps", value: 1200 });
    expect(calls.audit[0]).toMatchObject({
      actor_id: IDS.admin,
      metadata: { from: 1500, to: 1200 },
    });
  });

  it("is for the super admin only, and between 0 and 50%", async () => {
    const { app, db } = setup();
    for (const token of ["customer-token", "driver-token", "owner-token", "manager-token"])
      expect((await request(app).put(url).set(as(token)).send({ commissionBps: 0 })).status).toBe(
        403,
      );
    for (const commissionBps of [-1, 5001, 1.5, "1500", null])
      expect(
        (await request(app).put(url).set(as("admin-token")).send({ commissionBps })).status,
      ).toBe(400);
    expect(db.log.some((s) => ["upsert", "update"].includes(s.op))).toBe(false);
  });
});

describe("PUT /v1/admin/settings", () => {
  it("saves every setting under its own key", async () => {
    const { app, db } = setup();
    const res = await request(app)
      .put("/v1/admin/settings")
      .set(as("admin-token"))
      .send({
        paymentMethods: { cod: true, wallet: false, razorpay: true },
        timezone: "Asia/Kolkata",
      });
    expect(res.status).toBe(200);
    const saved = db.log.filter((s) => s.table === "app_settings" && s.op === "upsert");
    expect(saved.map((s) => s.payload.key)).toEqual(["payment_methods", "timezone"]);
  });
});
