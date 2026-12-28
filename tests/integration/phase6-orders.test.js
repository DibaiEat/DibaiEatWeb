import { randomUUID } from "node:crypto";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { fakeDb } from "./fake-db.js";
import { SETTINGS_ROWS, as, buildTestApp, IDS } from "./helpers.js";

const R = IDS.restaurant;
const ADDRESS_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const PLAIN = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const ORDER_ID = "99999999-aaaa-4aaa-8aaa-999999999999";

const restaurantRow = {
  id: R,
  name: "Spice",
  status: "active",
  is_open: true,
  latitude: 18.5,
  longitude: 73.8,
  min_order_paise: 0,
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
  latitude: 18.51,
  longitude: 73.81,
  is_default: true,
};
const plain = {
  id: PLAIN,
  name: "Plain dish",
  price_paise: 10000,
  is_available: true,
  stock_qty: null,
  item_variants: [],
  item_addons: [],
};
const orderRow = (over = {}) => ({
  id: ORDER_ID,
  order_number: "DE0001001",
  restaurant_id: R,
  status: "placed",
  payment_method: "razorpay",
  payment_status: "pending",
  subtotal_paise: 20000,
  discount_paise: 0,
  tax_rate_bps: 500,
  tax_paise: 1000,
  delivery_fee_paise: 2500,
  total_paise: 23500,
  placed_at: "2026-11-19T10:00:00Z",
  updated_at: "2026-11-19T10:00:00Z",
  delivery_address: { line1: "12 Test Lane" },
  restaurants: { name: "Spice" },
  order_items: [],
  order_status_history: [],
  ...over,
});

/** Customer (RLS) fake DB. */
function customerDb({
  wallet = { balance_paise: 5000 },
  order = orderRow(),
  payment = { short_url: "https://rzp.io/i/x", expires_at: "2026-11-19T10:18:00Z" },
} = {}) {
  return fakeDb((s) => {
    if (s.table === "restaurants") return { data: restaurantRow, error: null };
    if (s.table === "addresses") return { data: addressRow, error: null };
    if (s.table === "menu_items") return { data: [plain], error: null };
    if (s.table === "wallets") return { data: wallet, error: null };
    if (s.table === "payments") return { data: payment, error: null };
    if (s.table === "orders") {
      return s.filters.some(([c]) => c === "status")
        ? { data: [], error: null }
        : { data: order, error: null };
    }
    return { data: null, error: null };
  });
}

const coupon = (over = {}) => ({
  id: "c1",
  code: "SAVE10",
  description: null,
  discount_type: "percent",
  value: 10,
  max_discount_paise: 500,
  min_order_paise: 0,
  restaurant_id: null,
  starts_at: null,
  ends_at: null,
  usage_limit: null,
  per_user_limit: 1,
  used_count: 0,
  is_active: true,
  ...over,
});

/** Service-role fake DB: settings, coupons, redemptions, payments. */
function adminDbFor({ c = coupon(), redemptions = [], existingPayment = null } = {}) {
  return fakeDb((s) => {
    if (s.table === "app_settings") return { data: SETTINGS_ROWS, error: null };
    if (s.table === "coupons") return { data: c, error: null };
    if (s.table === "coupon_redemptions") return { data: redemptions, error: null };
    if (s.table === "payments" && s.op === "select") return { data: existingPayment, error: null };
    return { data: null, error: null };
  });
}

const cart = (extra = {}) => ({
  restaurantId: R,
  addressId: ADDRESS_ID,
  items: [{ itemId: PLAIN, quantity: 2 }],
  ...extra,
});
const quote = (app, body) =>
  request(app).post("/v1/orders/quote").set(as("customer-token")).send(body);
const place = (app, body, key = randomUUID()) =>
  request(app).post("/v1/orders").set(as("customer-token")).set("Idempotency-Key", key).send(body);

describe("coupons in the quote", () => {
  it("previews the discount with the same maths as the database and shows wallet + methods", async () => {
    const { app } = buildTestApp({ userDb: customerDb(), adminDb: adminDbFor() });
    const res = await quote(app, cart({ couponCode: "save10" })); // case-insensitive
    expect(res.status).toBe(200);
    // 2 x 10000 = 20000 ; 10% = 2000 capped at 500 ; tax on 19500 = 975 ; delivery 2500
    expect(res.body.breakdown).toMatchObject({
      subtotal: 20000,
      discount: 500,
      tax: 975,
      deliveryFee: 2500,
      total: 22975,
    });
    expect(res.body.coupon).toEqual({ code: "SAVE10", discountPaise: 500 });
    expect(res.body.wallet).toEqual({ balancePaise: 5000 });
    expect(res.body.paymentMethods).toEqual(["cod", "wallet"]); // Razorpay not configured
  });

  it("has no discount without a code, and the client cannot name an amount", async () => {
    const { app } = buildTestApp({ userDb: customerDb(), adminDb: adminDbFor() });
    const ok = await quote(app, cart());
    expect(ok.body.breakdown.discount).toBe(0);
    expect(ok.body.coupon).toBeNull();
    for (const extra of [
      { discount: 5000 },
      { discountPaise: 5000 },
      { couponDiscount: 5000 },
      { couponCode: "x" },
      { couponCode: "has space" },
      { couponCode: "A".repeat(21) },
    ]) {
      expect((await quote(app, cart(extra))).status).toBe(400);
    }
  });

  it.each([
    ["unknown or inactive code", null, 400, "coupon_invalid"],
    [
      "not started yet",
      coupon({ starts_at: new Date(Date.now() + 3600_000).toISOString() }),
      400,
      "coupon_invalid",
    ],
    [
      "expired",
      coupon({ ends_at: new Date(Date.now() - 1000).toISOString() }),
      400,
      "coupon_expired",
    ],
    [
      "another restaurant's coupon",
      coupon({ restaurant_id: IDS.otherRestaurant }),
      400,
      "coupon_invalid",
    ],
    ["below the minimum order", coupon({ min_order_paise: 50000 }), 400, "coupon_min_order"],
    ["total usage exhausted", coupon({ usage_limit: 5, used_count: 5 }), 400, "coupon_limit"],
  ])("rejects %s", async (_name, c, status, code) => {
    const { app } = buildTestApp({ userDb: customerDb(), adminDb: adminDbFor({ c }) });
    const res = await quote(app, cart({ couponCode: "SAVE10" }));
    expect(res.status).toBe(status);
    expect(res.body.error.code).toBe(code);
  });

  it("enforces the per-user limit", async () => {
    const { app } = buildTestApp({
      userDb: customerDb(),
      adminDb: adminDbFor({ redemptions: [{ id: "r1" }] }),
    });
    const res = await quote(app, cart({ couponCode: "SAVE10" }));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("coupon_limit");
  });

  it("a flat coupon never exceeds the subtotal", async () => {
    const c = coupon({ discount_type: "flat", value: 999999, max_discount_paise: null });
    const { app } = buildTestApp({ userDb: customerDb(), adminDb: adminDbFor({ c }) });
    const res = await quote(app, cart({ couponCode: "FREE" }));
    expect(res.body.breakdown.discount).toBe(20000);
    expect(res.body.breakdown.subtotal - res.body.breakdown.discount).toBe(0);
  });
});

describe("placing orders with coupons, wallet and online payment", () => {
  const cod = () => cart({ paymentMethod: "cod" });

  it("passes the coupon and the SERVER-computed discount to place_order", async () => {
    const rpc = vi.fn(async () => ({ data: ORDER_ID, error: null }));
    const { app } = buildTestApp({
      userDb: customerDb({ order: orderRow({ payment_method: "cod" }) }),
      adminDb: adminDbFor(),
      rpc,
    });
    const res = await place(app, { ...cod(), couponCode: "save10" });
    expect(res.status).toBe(201);
    expect(rpc.mock.calls[0][1]).toMatchObject({
      p_payment_method: "cod",
      p_coupon_code: "SAVE10",
      p_discount: 500,
      p_expected_subtotal: 20000,
    });
  });

  it("maps coupon and wallet errors raised by the database", async () => {
    const run = async (message) => {
      const rpc = async () => ({ data: null, error: { message } });
      const { app } = buildTestApp({ userDb: customerDb(), adminDb: adminDbFor(), rpc });
      const res = await place(app, { ...cart({ paymentMethod: "wallet" }), couponCode: "SAVE10" });
      return [res.status, res.body.error?.code];
    };
    expect(await run("INSUFFICIENT_FUNDS")).toEqual([409, "insufficient_funds"]);
    expect(await run("COUPON_LIMIT")).toEqual([400, "coupon_limit"]);
    expect(await run("COUPON_EXPIRED")).toEqual([400, "coupon_expired"]);
    expect(await run("COUPON_MIN_ORDER")).toEqual([400, "coupon_min_order"]);
    expect(await run("COUPON_INVALID")).toEqual([400, "coupon_invalid"]);
    expect(await run("PRICE_CHANGED")).toEqual([409, "prices_changed"]);
  });

  it("wallet payment is passed through as such (the debit happens in the database)", async () => {
    const rpc = vi.fn(async () => ({ data: ORDER_ID, error: null }));
    const { app } = buildTestApp({
      userDb: customerDb({ order: orderRow({ payment_method: "wallet", payment_status: "paid" }) }),
      adminDb: adminDbFor(),
      rpc,
    });
    const res = await place(app, cart({ paymentMethod: "wallet" }));
    expect(res.status).toBe(201);
    expect(rpc.mock.calls[0][1].p_payment_method).toBe("wallet");
    expect(rpc).toHaveBeenCalledTimes(1); // no payment link for a wallet order
  });

  describe("with Razorpay configured", () => {
    const razorpay = () => ({
      createPaymentLink: vi.fn(async () => ({ id: "plink_1", shortUrl: "https://rzp.io/i/x" })),
      verifyWebhook: vi.fn(),
    });

    it("lists online payment as a method", async () => {
      const { app } = buildTestApp({
        userDb: customerDb(),
        adminDb: adminDbFor(),
        razorpay: razorpay(),
      });
      expect((await quote(app, cart())).body.paymentMethods).toEqual(["cod", "wallet", "razorpay"]);
      const cfg = await request(app).get("/v1/config").set(as("customer-token"));
      expect(cfg.body.paymentMethods).toContain("razorpay");
      expect(cfg.body.currency.code).toBe("INR");
    });

    it("creates the pay link for the amount stored on the ORDER, and returns its url", async () => {
      const rz = razorpay();
      const adminDb = adminDbFor();
      const rpc = vi.fn(async () => ({ data: ORDER_ID, error: null }));
      const { app } = buildTestApp({ userDb: customerDb(), adminDb, rpc, razorpay: rz });
      const res = await place(app, cart({ paymentMethod: "razorpay" }));
      expect(res.status).toBe(201);
      expect(res.body.order.payment).toEqual({
        url: "https://rzp.io/i/x",
        expiresAt: "2026-11-19T10:18:00Z",
      });
      expect(rz.createPaymentLink).toHaveBeenCalledTimes(1);
      const arg = rz.createPaymentLink.mock.calls[0][0];
      expect(arg).toMatchObject({
        amountPaise: 23500,
        currency: "INR",
        description: "DEat order DE0001001",
      });
      expect(arg.referenceId).toMatch(/^[0-9a-f-]{36}$/);
      const insert = adminDb.log.find((s) => s.table === "payments" && s.op === "insert");
      expect(insert.payload).toMatchObject({
        order_id: ORDER_ID,
        user_id: IDS.customer,
        amount_paise: 23500,
        provider_ref: "plink_1",
        id: arg.referenceId,
      });
    });

    it("cancels the order (stock + coupon released) when the pay link cannot be created", async () => {
      const rz = razorpay();
      rz.createPaymentLink.mockRejectedValue(Object.assign(new Error("down"), { status: 502 }));
      const rpc = vi.fn(async () => ({ data: ORDER_ID, error: null }));
      const { app } = buildTestApp({
        userDb: customerDb(),
        adminDb: adminDbFor(),
        rpc,
        razorpay: rz,
      });
      const res = await place(app, cart({ paymentMethod: "razorpay" }));
      expect(res.status).toBe(500); // (the real client throws a 502 AppError; this fake is a plain Error)
      const names = rpc.mock.calls.map((c) => c[0]);
      expect(names).toEqual(["place_order", "transition_order"]);
      expect(rpc.mock.calls[1][1]).toMatchObject({
        p_to: "cancelled",
        p_expected_from: "placed",
        p_actor_role: "customer",
      });
    });

    it("POST /orders/:id/pay reuses a still-valid link instead of creating another", async () => {
      const rz = razorpay();
      const existing = {
        id: "p1",
        short_url: "https://rzp.io/i/old",
        expires_at: new Date(Date.now() + 600_000).toISOString(),
      };
      const { app } = buildTestApp({
        userDb: customerDb(),
        adminDb: adminDbFor({ existingPayment: existing }),
        razorpay: rz,
      });
      const res = await request(app)
        .post(`/v1/orders/${ORDER_ID}/pay`)
        .set(as("customer-token"))
        .send({});
      expect(res.status).toBe(200);
      expect(rz.createPaymentLink).not.toHaveBeenCalled();
    });

    it("POST /orders/:id/pay only works for an unpaid online order of the caller", async () => {
      const make = (order, token = "customer-token") => {
        const { app } = buildTestApp({
          userDb: customerDb({ order }),
          adminDb: adminDbFor(),
          razorpay: razorpay(),
        });
        return request(app).post(`/v1/orders/${ORDER_ID}/pay`).set(as(token)).send({});
      };
      expect((await make(orderRow({ payment_method: "cod" }))).status).toBe(409);
      expect((await make(orderRow({ payment_status: "paid" }))).status).toBe(409);
      expect((await make(orderRow({ status: "cancelled" }))).status).toBe(409);
      expect((await make(null)).status).toBe(404); // someone else's order is invisible
      expect((await make(orderRow(), "owner-token")).status).toBe(403);
    });
  });
});

describe("GET /v1/wallet", () => {
  it("returns the caller's balance and ledger through RLS", async () => {
    const userDb = fakeDb((s) =>
      s.table === "wallets"
        ? { data: { balance_paise: 26000 }, error: null }
        : {
            data: [
              {
                id: 1,
                kind: "credit",
                amount_paise: 24000,
                balance_after_paise: 26000,
                reason: "refund",
                order_id: ORDER_ID,
                note: "Refund for order DE0001001",
                created_at: "2026-11-19T10:00:00Z",
              },
            ],
            error: null,
          },
    );
    const { app, getUserClient } = buildTestApp({ userDb });
    const res = await request(app).get("/v1/wallet").set(as("customer-token"));
    expect(res.status).toBe(200);
    expect(getUserClient).toHaveBeenCalledWith("customer-token");
    expect(res.body.balancePaise).toBe(26000);
    expect(res.body.transactions[0]).toMatchObject({
      kind: "credit",
      amountPaise: 24000,
      reason: "refund",
    });
    expect((await request(app).get("/v1/wallet")).status).toBe(401);
  });

  it("a customer without a wallet row has a zero balance", async () => {
    const { app } = buildTestApp({ userDb: fakeDb(() => ({ data: null, error: null })) });
    const res = await request(app).get("/v1/wallet").set(as("customer-token"));
    expect(res.body).toMatchObject({ balancePaise: 0, transactions: [] });
  });
});

describe("unpaid-order sweeper", () => {
  it("the dispatch loop also cancels online orders that were never paid", async () => {
    const rpc = vi.fn(async () => ({ data: 0, error: null }));
    const { app } = buildTestApp({ adminDb: adminDbFor(), rpc });
    await app.locals.dispatcher.tick();
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(["dispatch_tick", "expire_unpaid_orders"]);
    expect(rpc).toHaveBeenLastCalledWith("expire_unpaid_orders", { p_minutes: 20 });
  });
});

describe("admin: coupons and settings", () => {
  const body = {
    code: "diwali50",
    discountType: "percent",
    value: 50,
    maxDiscountPaise: 10000,
    minOrderPaise: 20000,
    usageLimit: 100,
    perUserLimit: 1,
  };
  const send = (app, method, path, data, token = "admin-token") =>
    request(app)[method](path).set(as(token)).send(data);

  it("coupons are super-admin only", async () => {
    const { app } = buildTestApp({ adminDb: adminDbFor() });
    for (const t of ["customer-token", "owner-token", "driver-token"]) {
      expect((await send(app, "post", "/v1/admin/coupons", body, t)).status).toBe(403);
      expect((await send(app, "get", "/v1/admin/coupons", undefined, t)).status).toBe(403);
    }
  });

  it("creates a coupon (code upper-cased, audited first) and validates input", async () => {
    const adminDb = adminDbFor({ c: coupon({ code: "DIWALI50" }) });
    const { app, calls } = buildTestApp({ adminDb });
    const res = await send(app, "post", "/v1/admin/coupons", body);
    expect(res.status).toBe(201);
    expect(calls.audit[0]).toMatchObject({
      action: "coupon.created",
      metadata: { code: "DIWALI50" },
    });
    expect(adminDb.log.find((s) => s.op === "insert").payload).toMatchObject({
      code: "DIWALI50",
      discount_type: "percent",
      value: 50,
    });

    for (const bad of [
      { ...body, value: 150 }, // percent > 100
      { ...body, code: "no" },
      { ...body, code: "bad code!" },
      { ...body, discountType: "bogo" },
      { ...body, value: 0 },
      { ...body, startsAt: "2026-12-02T00:00:00Z", endsAt: "2026-12-01T00:00:00Z" },
      { ...body, usedCount: 0 },
      { ...body, isActive: true },
    ]) {
      expect((await send(app, "post", "/v1/admin/coupons", bad)).status).toBe(400);
    }
  });

  it("only operational fields can change after creation", async () => {
    const { app } = buildTestApp({ adminDb: adminDbFor() });
    const url = "/v1/admin/coupons/c1ababab-abab-4bab-8bab-abababababab";
    expect((await send(app, "patch", url, { isActive: false })).status).toBe(200);
    for (const bad of [
      { value: 99 },
      { discountType: "flat" },
      { code: "OTHER" },
      { usedCount: 0 },
      {},
    ]) {
      expect((await send(app, "patch", url, bad)).status).toBe(400);
    }
    expect((await send(app, "patch", "/v1/admin/coupons/nope", { isActive: false })).status).toBe(
      400,
    );
  });

  it("settings: super-admin only, validated, audited, and applied immediately", async () => {
    const adminDb = adminDbFor();
    const { app, calls } = buildTestApp({ adminDb });
    expect(
      (await send(app, "put", "/v1/admin/settings", { taxRateBps: 1200 }, "owner-token")).status,
    ).toBe(403);
    expect((await send(app, "get", "/v1/admin/settings", undefined, "customer-token")).status).toBe(
      403,
    );

    const ok = await send(app, "put", "/v1/admin/settings", { taxRateBps: 1200 });
    expect(ok.status).toBe(200);
    expect(calls.audit[0]).toMatchObject({
      action: "settings.updated",
      metadata: { keys: ["taxRateBps"] },
    });
    const upsert = adminDb.log.find((s) => s.table === "app_settings" && s.op === "upsert");
    expect(upsert.payload).toEqual({ key: "tax_rate_bps", value: 1200 });
  });

  it("rejects nonsense settings", async () => {
    const { app } = buildTestApp({ adminDb: adminDbFor() });
    const put = (b) => send(app, "put", "/v1/admin/settings", b);
    expect((await put({ taxRateBps: 10_001 })).status).toBe(400);
    expect((await put({ taxRateBps: -1 })).status).toBe(400);
    expect((await put({ taxRateBps: 5.5 })).status).toBe(400);
    expect((await put({})).status).toBe(400);
    expect((await put({ unknownKey: 1 })).status).toBe(400);
    expect((await put({ currency: { code: "RUPEES", symbol: "₹" } })).status).toBe(400);
    expect(
      (await put({ dispatch: { radiusKm: 500, offerSeconds: 45, maxAttempts: 8 } })).status,
    ).toBe(400);
    const flexible = {
      mode: "flexible",
      fixedPaise: 0,
      basePaise: 0,
      perKmPaise: 0,
      freeKm: 0,
      maxKm: 10,
      tiers: [],
    };
    expect((await put({ delivery: flexible })).status).toBe(400); // flexible needs tiers
    expect((await put({ delivery: { ...flexible, mode: "distance", maxKm: 0 } })).status).toBe(400);
  });
});
