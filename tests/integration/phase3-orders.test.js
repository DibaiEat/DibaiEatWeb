import { randomUUID } from "node:crypto";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { fakeDb } from "./fake-db.js";
import { as, buildTestApp, IDS } from "./helpers.js";

const R = IDS.restaurant;
const ADDRESS_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const PIZZA = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const PLAIN = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const SMALL = "11111111-aaaa-4aaa-8aaa-111111111111";
const LARGE = "22222222-aaaa-4aaa-8aaa-222222222222";
const CHEESE = "33333333-aaaa-4aaa-8aaa-333333333333";
const ORDER_ID = "99999999-aaaa-4aaa-8aaa-999999999999";

const restaurantRow = {
  id: R,
  name: "Spice",
  status: "active",
  is_open: true,
  latitude: 18.5,
  longitude: 73.8,
  min_order_paise: 5000,
};
const addressRow = {
  id: ADDRESS_ID,
  label: "home",
  contact_name: "Asha",
  contact_phone: "+919876543210",
  line1: "12 Test Lane",
  line2: null,
  landmark: null,
  city: "Pune",
  pincode: "411001",
  latitude: 18.51, // ~1.5 km away: inside the free km
  longitude: 73.81,
  is_default: true,
};
const pizza = {
  id: PIZZA,
  name: "Pizza",
  price_paise: 12000,
  is_available: true,
  stock_qty: null,
  item_variants: [
    { id: SMALL, name: "Small", price_paise: 15000, is_available: true },
    { id: LARGE, name: "Large", price_paise: 20000, is_available: true },
  ],
  item_addons: [{ id: CHEESE, name: "Cheese", price_paise: 3000, max_qty: 2, is_available: true }],
};
const plain = {
  id: PLAIN,
  name: "Plain dish",
  price_paise: 10000,
  is_available: true,
  stock_qty: 3,
  item_variants: [],
  item_addons: [],
};

const orderRow = {
  id: ORDER_ID,
  order_number: "DE0001000",
  restaurant_id: R,
  status: "placed",
  payment_method: "cod",
  payment_status: "pending",
  subtotal_paise: 46000,
  discount_paise: 0,
  tax_rate_bps: 500,
  tax_paise: 2300,
  delivery_fee_paise: 2500,
  total_paise: 50800,
  placed_at: "2026-11-17T10:00:00Z",
  updated_at: "2026-11-17T10:00:00Z",
  delivery_address: { line1: "12 Test Lane" },
  delivery_distance_m: 2800,
  restaurants: { name: "Spice", logo_url: null, cover_url: null, avg_prep_minutes: 20 },
  order_items: [{ quantity: 2 }, { quantity: 1 }],
  order_status_history: [],
};

/** User-scoped fake DB. Override the pieces a test cares about. */
function customerDb(over = {}) {
  const cfg = {
    restaurant: restaurantRow,
    address: addressRow,
    items: [pizza, plain],
    order: orderRow,
    openOrders: [],
    ...over,
  };
  return fakeDb((s) => {
    if (s.table === "restaurants") return { data: cfg.restaurant, error: null };
    if (s.table === "addresses") return { data: cfg.address, error: null };
    if (s.table === "menu_items") return { data: cfg.items, error: null };
    if (s.table === "orders") {
      return s.filters.some(([c]) => c === "status")
        ? { data: cfg.openOrders, error: null }
        : { data: cfg.order, error: null };
    }
    return { data: null, error: null };
  });
}

const cart = (items) => ({ restaurantId: R, addressId: ADDRESS_ID, items });
const largeWithCheese = {
  itemId: PIZZA,
  variantId: LARGE,
  quantity: 2,
  addons: [{ addonId: CHEESE, quantity: 1 }],
};

describe("POST /v1/orders/quote", () => {
  it("is for customers only", async () => {
    const { app } = buildTestApp({ userDb: customerDb() });
    const body = cart([largeWithCheese]);
    expect((await request(app).post("/v1/orders/quote").send(body)).status).toBe(401);
    expect(
      (await request(app).post("/v1/orders/quote").set(as("owner-token")).send(body)).status,
    ).toBe(403);
    expect(
      (await request(app).post("/v1/orders/quote").set(as("driver-token")).send(body)).status,
    ).toBe(403);
  });

  it("computes every amount on the server from database prices", async () => {
    const { app, getUserClient } = buildTestApp({ userDb: customerDb() });
    const res = await request(app)
      .post("/v1/orders/quote")
      .set(as("customer-token"))
      .send(cart([largeWithCheese]));
    expect(res.status).toBe(200);
    expect(getUserClient).toHaveBeenCalledWith("customer-token");
    // 2 x (Large 20000 + Cheese 3000) = 46000 ; tax 5% = 2300 ; delivery 2500 (inside free km)
    expect(res.body.breakdown).toMatchObject({
      subtotal: 46000,
      tax: 2300,
      deliveryFee: 2500,
      total: 50800,
    });
    expect(res.body.items[0]).toMatchObject({
      name: "Pizza",
      variantName: "Large",
      unitPricePaise: 23000,
    });
  });

  it("has no way to send prices, totals, fees or discounts", async () => {
    const { app } = buildTestApp({ userDb: customerDb() });
    const post = (b) => request(app).post("/v1/orders/quote").set(as("customer-token")).send(b);
    const line = { itemId: PLAIN, quantity: 1 };
    for (const extra of [
      { total: 1 },
      { subtotalPaise: 1 },
      { deliveryFee: 0 },
      { discount: 99999 },
      { couponCode: "FREE" },
      { customerId: IDS.admin },
    ]) {
      expect((await post({ ...cart([line]), ...extra })).status).toBe(400);
    }
    expect((await post(cart([{ ...line, unitPricePaise: 1 }]))).status).toBe(400);
    expect((await post(cart([{ ...line, price: 1 }]))).status).toBe(400);
  });

  it("rejects bad quantities and empty or oversized carts", async () => {
    const { app } = buildTestApp({ userDb: customerDb() });
    const post = (items) =>
      request(app).post("/v1/orders/quote").set(as("customer-token")).send(cart(items));
    for (const quantity of [0, -1, 1.5, 51, "2", null]) {
      expect((await post([{ itemId: PLAIN, quantity }])).status).toBe(400);
    }
    expect((await post([])).status).toBe(400);
    expect(
      (await post(Array.from({ length: 51 }, () => ({ itemId: PLAIN, quantity: 1 })))).status,
    ).toBe(400);
  });

  it("validates variants, add-ons and availability", async () => {
    const run = async (items, db = customerDb()) => {
      const { app } = buildTestApp({ userDb: db });
      return request(app).post("/v1/orders/quote").set(as("customer-token")).send(cart(items));
    };
    expect((await run([{ itemId: PIZZA, quantity: 1 }])).status).toBe(400); // option required
    expect((await run([{ itemId: PLAIN, variantId: SMALL, quantity: 1 }])).status).toBe(400);
    expect(
      (
        await run([
          {
            itemId: PIZZA,
            variantId: LARGE,
            quantity: 1,
            addons: [{ addonId: CHEESE, quantity: 3 }],
          },
        ])
      ).status,
    ).toBe(400);
    const twice = {
      itemId: PIZZA,
      variantId: LARGE,
      quantity: 1,
      addons: [
        { addonId: CHEESE, quantity: 2 },
        { addonId: CHEESE, quantity: 2 },
      ],
    };
    expect((await run([twice])).status).toBe(400); // same add-on twice cannot beat max_qty
    expect((await run([{ itemId: PLAIN, quantity: 4 }])).status).toBe(409); // stock is 3
    expect(
      (
        await run([
          { itemId: PLAIN, quantity: 2 },
          { itemId: PLAIN, quantity: 2 },
        ])
      ).status,
    ).toBe(409); // summed across lines
    expect((await run([{ itemId: randomUUID(), quantity: 1 }])).status).toBe(409);
    expect(
      (
        await run(
          [{ itemId: PLAIN, quantity: 1 }],
          customerDb({ items: [{ ...plain, is_available: false }] }),
        )
      ).status,
    ).toBe(409);
  });

  it("checks restaurant state, delivery area, address ownership and minimum order", async () => {
    const run = async (over, items = [{ itemId: PLAIN, quantity: 1 }]) => {
      const { app } = buildTestApp({ userDb: customerDb(over) });
      return request(app).post("/v1/orders/quote").set(as("customer-token")).send(cart(items));
    };
    expect((await run({ restaurant: { ...restaurantRow, is_open: false } })).status).toBe(409);
    expect((await run({ restaurant: { ...restaurantRow, status: "suspended" } })).status).toBe(409);
    expect((await run({ restaurant: null })).status).toBe(404);
    expect((await run({ address: null })).status).toBe(404); // another user's address is invisible (RLS)
    expect((await run({ address: { ...addressRow, latitude: 19.5 } })).status).toBe(400); // ~110 km away
    expect((await run({ restaurant: { ...restaurantRow, min_order_paise: 50000 } })).status).toBe(
      400,
    );
  });
});

describe("POST /v1/orders (place)", () => {
  const key = () => randomUUID();
  const place = (app, body, idempotencyKey = key()) =>
    request(app)
      .post("/v1/orders")
      .set(as("customer-token"))
      .set("Idempotency-Key", idempotencyKey)
      .send(body);
  const body = { ...cart([largeWithCheese]), paymentMethod: "cod" };

  it("requires a valid Idempotency-Key", async () => {
    const { app } = buildTestApp({ userDb: customerDb() });
    expect(
      (await request(app).post("/v1/orders").set(as("customer-token")).send(body)).status,
    ).toBe(400);
    expect((await place(app, body, "not-a-uuid")).status).toBe(400);
  });

  it("calls place_order with the server-computed numbers and the caller's id", async () => {
    const rpc = vi.fn(async () => ({ data: ORDER_ID, error: null }));
    const { app } = buildTestApp({ userDb: customerDb(), rpc });
    const k = key();
    const res = await place(app, { ...body, customerNote: "no onions" }, k);
    expect(res.status).toBe(201);
    expect(res.body.order).toMatchObject({
      id: ORDER_ID,
      orderNumber: "DE0001000",
      totalPaise: 50800,
    });

    expect(rpc).toHaveBeenCalledTimes(1);
    const [fn, args] = rpc.mock.calls[0];
    expect(fn).toBe("place_order");
    expect(args).toMatchObject({
      p_customer_id: IDS.customer, // from the verified token, never the body
      p_restaurant_id: R,
      p_idempotency_key: k,
      p_payment_method: "cod",
      p_expected_subtotal: 46000,
      p_tax_rate_bps: 500,
      p_delivery_fee: 2500,
      p_discount: 0,
      p_note: "no onions",
    });
    expect(args.p_lines[0]).toEqual({
      item_id: PIZZA,
      variant_id: LARGE,
      quantity: 2,
      note: null,
      addons: [{ addon_id: CHEESE, qty: 1 }],
    });
    expect(args.p_address).toMatchObject({ line1: "12 Test Lane", city: "Pune" });
  });

  it("rejects unknown payment methods and fields; online payment needs Razorpay configured", async () => {
    const { app } = buildTestApp({ userDb: customerDb() });
    // Razorpay is a valid method but is not configured in this test app -> clear 503, no order made
    expect((await place(app, { ...body, paymentMethod: "razorpay" })).status).toBe(503);
    expect((await place(app, { ...body, paymentMethod: "free" })).status).toBe(400);
    expect((await place(app, { ...body, paymentStatus: "paid" })).status).toBe(400);
    expect((await place(app, { ...body, status: "delivered" })).status).toBe(400);
  });

  it("maps database order errors to safe responses", async () => {
    const run = async (message) => {
      const rpc = async () => ({ data: null, error: { message, code: "P0001" } });
      const { app } = buildTestApp({ userDb: customerDb(), rpc });
      return place(app, body);
    };
    expect((await run("PRICE_CHANGED")).status).toBe(409);
    expect((await run("OUT_OF_STOCK")).status).toBe(409);
    expect((await run("ITEM_UNAVAILABLE")).status).toBe(409);
    expect((await run("RESTAURANT_CLOSED")).status).toBe(409);
    expect((await run("MIN_ORDER")).status).toBe(400);
    expect((await run("INVALID_ADDON")).status).toBe(400);
    const unknown = await run("relation public.orders secret detail");
    expect(unknown.status).toBe(500);
    expect(JSON.stringify(unknown.body)).not.toMatch(/relation|secret|orders/);
  });

  it("refuses when the customer already has too many open orders", async () => {
    const open = Array.from({ length: 5 }, (_, i) => ({ id: `o${i}` }));
    const rpc = vi.fn();
    const { app } = buildTestApp({ userDb: customerDb({ openOrders: open }), rpc });
    expect((await place(app, body)).status).toBe(429);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rate-limits order placement per user", async () => {
    const { app } = buildTestApp({ userDb: customerDb() });
    const statuses = [];
    for (let i = 0; i < 12; i++) statuses.push((await place(app, { restaurantId: "bad" })).status);
    expect(statuses.slice(0, 10).every((s) => s === 400)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});

describe("GET /v1/orders and cancel", () => {
  it("lists and reads only the caller's orders (scoped by id and RLS)", async () => {
    const db = customerDb({ order: [orderRow] });
    const { app } = buildTestApp({ userDb: db });
    const list = await request(app).get("/v1/orders").set(as("customer-token"));
    expect(list.status).toBe(200);
    // The list carries the item COUNT, the distance and the restaurant's prep time (for the ETA), not the lines.
    expect(list.body.orders[0]).toMatchObject({
      itemCount: 3,
      distanceM: 2800,
      restaurant: { name: "Spice", avgPrepMinutes: 20 },
    });
    expect(list.body.orders[0].items).toBeUndefined();
    expect(db.log[0].filters).toEqual(expect.arrayContaining([["customer_id", IDS.customer]]));

    const { app: app2 } = buildTestApp({ userDb: customerDb({ order: null }) });
    expect(
      (await request(app2).get(`/v1/orders/${ORDER_ID}`).set(as("customer-token"))).status,
    ).toBe(404);
    expect(
      (await request(app2).get("/v1/orders/not-a-uuid").set(as("customer-token"))).status,
    ).toBe(400);
    expect((await request(app2).get("/v1/orders?limit=999").set(as("customer-token"))).status).toBe(
      400,
    );
  });

  it("cancels a placed order through transition_order", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: null }));
    const { app } = buildTestApp({ userDb: customerDb(), rpc });
    const res = await request(app)
      .post(`/v1/orders/${ORDER_ID}/cancel`)
      .set(as("customer-token"))
      .send({ reason: "changed my mind" });
    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("transition_order", {
      p_order_id: ORDER_ID,
      p_expected_from: "placed",
      p_to: "cancelled",
      p_actor_id: IDS.customer,
      p_actor_role: "customer",
      p_note: "changed my mind",
    });
  });

  it("refuses to cancel once preparation started, and handles races", async () => {
    const rpc = vi.fn();
    const { app } = buildTestApp({
      userDb: customerDb({ order: { ...orderRow, status: "preparing" } }),
      rpc,
    });
    const res = await request(app)
      .post(`/v1/orders/${ORDER_ID}/cancel`)
      .set(as("customer-token"))
      .send({});
    expect(res.status).toBe(409);
    expect(rpc).not.toHaveBeenCalled();

    const racy = async () => ({ data: null, error: { message: "STATE_CHANGED" } });
    const { app: app2 } = buildTestApp({ userDb: customerDb(), rpc: racy });
    expect(
      (await request(app2).post(`/v1/orders/${ORDER_ID}/cancel`).set(as("customer-token")).send({}))
        .status,
    ).toBe(409);
  });

  it("cannot cancel someone else's order (invisible under RLS)", async () => {
    const rpc = vi.fn();
    const { app } = buildTestApp({ userDb: customerDb({ order: null }), rpc });
    expect(
      (await request(app).post(`/v1/orders/${ORDER_ID}/cancel`).set(as("customer-token")).send({}))
        .status,
    ).toBe(404);
    expect(rpc).not.toHaveBeenCalled();
  });
});
