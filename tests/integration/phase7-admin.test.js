import { randomUUID } from "node:crypto";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createExpoPush } from "../../src/server/infra/expo/expo-push.js";
import { fakeDb } from "./fake-db.js";
import { SETTINGS_ROWS, as, buildTestApp, IDS } from "./helpers.js";

const R = IDS.restaurant;
const ORDER = "99999999-aaaa-4aaa-8aaa-999999999999";
const tick = () => new Promise((r) => setTimeout(r, 15));
const send = (app, method, path, data, token = "admin-token") => {
  const req = request(app)[method](path).set(as(token));
  return data === undefined ? req : req.send(data);
};

const orderRow = (over = {}) => ({
  id: ORDER,
  order_number: "DE0001001",
  restaurant_id: R,
  order_type: "delivery",
  status: "placed",
  payment_method: "cod",
  payment_status: "pending",
  subtotal_paise: 20000,
  discount_paise: 0,
  tax_rate_bps: 500,
  tax_paise: 1000,
  delivery_fee_paise: 2500,
  total_paise: 23500,
  placed_at: "2026-11-20T10:00:00Z",
  updated_at: "2026-11-20T10:00:00Z",
  delivered_at: null,
  driver_id: null,
  admin_note: null,
  delivery_address: { contactName: "Asha", contactPhone: "+919876543210", line1: "12 Test Lane" },
  restaurants: { name: "Spice" },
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
  order_status_history: [
    {
      from_status: null,
      to_status: "placed",
      actor_role: "customer",
      created_at: "2026-11-20T10:00:00Z",
    },
  ],
  ...over,
});
const ordersDb = (row = orderRow(), staff = {}) =>
  fakeDb((s) => {
    if (s.table === "restaurant_staff") {
      const uid = s.filters.find(([c]) => c === "user_id")?.[1];
      const rid = s.filters.find(([c]) => c === "restaurant_id")?.[1];
      return {
        data: staff[uid + ":" + rid] ? { staff_role: staff[uid + ":" + rid] } : null,
        error: null,
      };
    }
    if (s.table === "app_settings") return { data: SETTINGS_ROWS, error: null };
    if (s.table === "orders") return { data: s.single ? row : [row], error: null };
    return { data: null, error: null };
  });

describe("settings: payment-method toggles and timezone", () => {
  it("validates them (at least one method stays on, real timezones only)", async () => {
    const { app } = buildTestApp({ adminDb: ordersDb() });
    const put = (b) => send(app, "put", "/v1/admin/settings", b);
    expect(
      (await put({ paymentMethods: { cod: false, wallet: false, razorpay: false } })).status,
    ).toBe(400);
    expect((await put({ paymentMethods: { cod: true, wallet: true } })).status).toBe(400);
    expect(
      (await put({ paymentMethods: { cod: true, wallet: true, razorpay: true, crypto: true } }))
        .status,
    ).toBe(200);
    expect((await put({ timezone: "Mars/Olympus" })).status).toBe(400);
    expect((await put({ timezone: "Asia/Kolkata" })).status).toBe(200);
    expect(
      (await put({ paymentMethods: { cod: false, wallet: true, razorpay: false } })).status,
    ).toBe(200);
  });

  it("a disabled method disappears from the config and cannot be used to place an order", async () => {
    const rows = SETTINGS_ROWS.concat({
      key: "payment_methods",
      value: { cod: false, wallet: true, razorpay: false },
    });
    const adminDb = fakeDb((s) =>
      s.table === "app_settings" ? { data: rows, error: null } : { data: null, error: null },
    );
    const userDb = fakeDb(() => ({ data: [], error: null })); // no open orders
    const { app } = buildTestApp({ adminDb, userDb });
    const cfg = await send(app, "get", "/v1/config", undefined, "customer-token");
    expect(cfg.body.paymentMethods).toEqual(["wallet"]);
    const res = await request(app)
      .post("/v1/orders")
      .set(as("customer-token"))
      .set("Idempotency-Key", randomUUID())
      .send({
        restaurantId: R,
        addressId: IDS.target,
        items: [{ itemId: IDS.item, quantity: 1 }],
        paymentMethod: "cod",
      });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/not available/);
  });
});

describe("admin orders", () => {
  it("is super-admin only", async () => {
    const { app } = buildTestApp({ adminDb: ordersDb() });
    for (const t of ["customer-token", "owner-token", "manager-token", "driver-token"]) {
      expect((await send(app, "get", "/v1/admin/orders", undefined, t)).status).toBe(403);
      expect(
        (
          await send(
            app,
            "post",
            `/v1/admin/orders/${ORDER}/status`,
            { status: "cancelled", reason: "x1" },
            t,
          )
        ).status,
      ).toBe(403);
    }
    expect((await request(app).get("/v1/admin/orders")).status).toBe(401);
  });

  it("filters on the server and escapes search text", async () => {
    const db = ordersDb();
    const { app } = buildTestApp({ adminDb: db });
    const res = await send(
      app,
      "get",
      `/v1/admin/orders?status=ready&type=delivery&restaurantId=${R}&q=DE%25_1&from=2026-11-01T00:00:00Z&limit=10`,
    );
    expect(res.status).toBe(200);
    expect(res.body.orders[0]).toMatchObject({
      orderNumber: "DE0001001",
      restaurantName: "Spice",
      customer: { name: "Asha" },
    });
    const f = db.log.find((s) => s.table === "orders").filters;
    expect(f).toEqual(
      expect.arrayContaining([
        ["status", "ready"],
        ["order_type", "delivery"],
        ["restaurant_id", R],
        ["order_number ilike", "%DE\\%\\_1%"],
      ]),
    );
    for (const bad of [
      "status=hacked",
      "type=x",
      "limit=1000",
      "restaurantId=nope",
      "q=a",
      "from=yesterday",
      "extra=1",
    ]) {
      expect((await send(app, "get", `/v1/admin/orders?${bad}`)).status).toBe(400);
    }
  });

  it("detail shows history and the assigned driver", async () => {
    const db = fakeDb((s) => {
      if (s.table === "orders")
        return {
          data: orderRow({ status: "driver_assigned", driver_id: IDS.driver }),
          error: null,
        };
      if (s.table === "driver_profiles")
        return {
          data: {
            vehicle_type: "bike",
            vehicle_number: "MH12",
            latitude: 28.2,
            longitude: 78.2,
            location_at: "2026-11-20T10:05:00Z",
          },
          error: null,
        };
      if (s.table === "profiles")
        return { data: { full_name: "Ravi", phone: "+911234567890" }, error: null };
      return { data: null, error: null };
    });
    const { app } = buildTestApp({ adminDb: db });
    const res = await send(app, "get", `/v1/admin/orders/${ORDER}`);
    expect(res.body.order.driver).toEqual({
      id: IDS.driver,
      name: "Ravi",
      phone: "+911234567890",
      location: { latitude: 28.2, longitude: 78.2, at: "2026-11-20T10:05:00Z" },
      vehicleType: "bike",
      vehicleNumber: "MH12",
    });
    expect(res.body.order.history[0]).toMatchObject({ to: "placed", by: "customer" });
    expect((await send(app, "get", "/v1/admin/orders/nope")).status).toBe(400);
  });

  it("changes status through the state machine, audited FIRST, with the real role", async () => {
    const rpc = vi.fn(async () => ({ data: 0, error: null }));
    const { app, calls } = buildTestApp({ adminDb: ordersDb(orderRow({ status: "placed" })), rpc });
    const res = await send(app, "post", `/v1/admin/orders/${ORDER}/status`, {
      status: "cancelled",
      reason: "Customer called",
    });
    expect(res.status).toBe(200);
    expect(calls.audit[0]).toMatchObject({
      action: "order.status_changed",
      metadata: { from: "placed", to: "cancelled" },
    });
    expect(rpc).toHaveBeenCalledWith("transition_order", {
      p_order_id: ORDER,
      p_expected_from: "placed",
      p_to: "cancelled",
      p_actor_id: IDS.admin,
      p_actor_role: "super_admin",
      p_note: "Customer called",
    });
  });

  it("refuses impossible moves, completed sales, delivery overrides and missing reasons", async () => {
    const rpc = vi.fn();
    const run = async (row, body) => {
      const { app } = buildTestApp({ adminDb: ordersDb(row), rpc });
      return (await send(app, "post", `/v1/admin/orders/${ORDER}/status`, body)).status;
    };
    expect(
      await run(orderRow({ status: "delivered" }), { status: "cancelled", reason: "oops" }),
    ).toBe(409); // final
    expect(await run(orderRow({ status: "placed" }), { status: "ready" })).toBe(409); // skipping
    expect(
      await run(orderRow({ order_type: "pos", status: "delivered" }), {
        status: "cancelled",
        reason: "oops",
      }),
    ).toBe(409);
    expect(await run(orderRow(), { status: "delivered" })).toBe(400); // reason required
    expect(await run(orderRow(), { status: "delivered", reason: "code locked" })).toBe(409); // not picked up
    expect(await run(orderRow({ status: "driver_assigned" }), { status: "ready" })).toBe(400); // take back: why?
    expect(await run(orderRow(), { status: "picked_up" })).toBe(400);
    expect(await run(orderRow(), { status: "cancelled" })).toBe(400); // reason required
    expect(await run(orderRow(), { status: "rejected" })).toBe(400);
    expect(await run(orderRow(), { status: "accepted", total: 1 })).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("finishes a delivery whose code is locked and takes an order back from a silent rider", async () => {
    const run = async (row, body, answer) => {
      const rpc = vi.fn(async (name) => ({
        data: name.startsWith("admin_") ? answer : 0,
        error: null,
      }));
      const { app, calls } = buildTestApp({ adminDb: ordersDb(row), rpc });
      const res = await send(app, "post", `/v1/admin/orders/${ORDER}/status`, body);
      return { status: res.status, call: rpc.mock.calls[0], audit: calls.audit[0] };
    };
    const args = { p_order_id: ORDER, p_actor_id: IDS.admin };

    const done = { status: "delivered", reason: "code locked, customer confirmed" };
    const finished = await run(orderRow({ status: "picked_up" }), done, "DELIVERED");
    expect(finished.status).toBe(200);
    expect(finished.call).toEqual(["admin_complete_delivery", { ...args, p_note: done.reason }]);
    expect(finished.audit).toMatchObject({ metadata: { from: "picked_up", to: "delivered" } });

    const back = { status: "ready", reason: "phone switched off" };
    const taken = await run(orderRow({ status: "driver_assigned" }), back, "RELEASED");
    expect(taken.status).toBe(200);
    expect(taken.call).toEqual(["admin_release_order", { ...args, p_note: back.reason }]);

    // the rider finished in the same moment
    expect((await run(orderRow({ status: "picked_up" }), done, "NOT_ALLOWED")).status).toBe(409);
  });

  it("starts dispatch when an order is marked ready, and reports a concurrent change", async () => {
    const rpc = vi.fn(async () => ({ data: 0, error: null }));
    const { app } = buildTestApp({ adminDb: ordersDb(orderRow({ status: "preparing" })), rpc });
    expect(
      (await send(app, "post", `/v1/admin/orders/${ORDER}/status`, { status: "ready" })).status,
    ).toBe(200);
    await tick();
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(
      expect.arrayContaining(["transition_order", "dispatch_tick"]),
    );

    const racy = async () => ({ data: null, error: { message: "STATE_CHANGED" } });
    const { app: app2 } = buildTestApp({
      adminDb: ordersDb(orderRow({ status: "placed" })),
      rpc: racy,
    });
    expect(
      (await send(app2, "post", `/v1/admin/orders/${ORDER}/status`, { status: "accepted" })).status,
    ).toBe(409);
  });

  it("assigns a driver manually and maps every outcome", async () => {
    const body = { driverId: IDS.driver };
    const run = async (value) => {
      const { app, calls } = buildTestApp({
        adminDb: ordersDb(),
        rpc: async () => ({ data: value, error: null }),
      });
      const res = await send(app, "post", `/v1/admin/orders/${ORDER}/assign-driver`, body);
      return [res.status, calls.audit[0]?.action];
    };
    expect(await run("ASSIGNED")).toEqual([200, "order.driver_assigned"]);
    expect((await run("DRIVER_BUSY"))[0]).toBe(409);
    expect((await run("DRIVER_UNAVAILABLE"))[0]).toBe(409);
    expect((await run("NOT_ASSIGNABLE"))[0]).toBe(409);
    expect((await run("NOT_FOUND"))[0]).toBe(404);
    const { app } = buildTestApp({ adminDb: ordersDb() });
    expect(
      (await send(app, "post", `/v1/admin/orders/${ORDER}/assign-driver`, { driverId: "nope" }))
        .status,
    ).toBe(400);
    expect(
      (
        await send(app, "post", `/v1/admin/orders/${ORDER}/assign-driver`, {
          driverId: IDS.driver,
          status: "delivered",
        })
      ).status,
    ).toBe(400);
  });

  it("an internal note is audited, length-limited and strict", async () => {
    const { app, calls } = buildTestApp({ adminDb: ordersDb() });
    expect(
      (
        await send(app, "patch", `/v1/admin/orders/${ORDER}`, {
          adminNote: "Customer asked for a call",
        })
      ).status,
    ).toBe(200);
    expect(calls.audit[0]).toMatchObject({ action: "order.note_changed" });
    expect(
      (await send(app, "patch", `/v1/admin/orders/${ORDER}`, { adminNote: "x".repeat(501) }))
        .status,
    ).toBe(400);
    expect(
      (await send(app, "patch", `/v1/admin/orders/${ORDER}`, { adminNote: "ok", total_paise: 1 }))
        .status,
    ).toBe(400);
  });
});

describe("admin: drivers list and stock alerts", () => {
  it("lists drivers with their active order (super admin only)", async () => {
    const db = fakeDb((s) => {
      if (s.table === "driver_profiles")
        return {
          data: [
            {
              user_id: IDS.driver,
              vehicle_type: "bike",
              vehicle_number: "MH12",
              status: "approved",
              is_online: true,
              latitude: 28.2,
              longitude: 78.2,
              rating_avg: "4.50",
              rating_count: 2,
              location_at: "2026-11-20T10:00:00Z",
            },
          ],
          error: null,
        };
      if (s.table === "profiles")
        return { data: [{ id: IDS.driver, full_name: "Ravi", phone: null }], error: null };
      if (s.table === "orders")
        return {
          data: [{ driver_id: IDS.driver, order_number: "DE0001001", status: "picked_up" }],
          error: null,
        };
      return { data: null, error: null };
    });
    db.rpc = async (name) => ({
      data: name === "driver_cash_due" ? [{ driver_id: IDS.driver, due_paise: 31900 }] : [],
      error: null,
    });
    const { app } = buildTestApp({ adminDb: db });
    const res = await send(app, "get", "/v1/admin/drivers");
    expect(res.body.drivers[0]).toMatchObject({
      name: "Ravi",
      isOnline: true,
      location: { latitude: 28.2, longitude: 78.2 },
      rating: 4.5,
      cashInHandPaise: 31900,
      activeOrder: { orderNumber: "DE0001001", status: "picked_up" },
    });
    expect((await send(app, "get", "/v1/admin/drivers", undefined, "owner-token")).status).toBe(
      403,
    );
  });

  it("stock alerts: staff see their restaurant via RLS, admins see all with names", async () => {
    const rows = [
      { id: "i1", restaurant_id: R, name: "Paneer", stock_qty: 2, low_stock_threshold: 5 },
    ];
    const STAFF = { [`${IDS.manager}:${R}`]: "store_manager" };
    const userDb = fakeDb(() => ({ data: rows, error: null }));
    const adminDb = fakeDb((s) =>
      s.table === "restaurants"
        ? { data: [{ id: R, name: "Spice" }], error: null }
        : { data: rows, error: null },
    );
    const { app, getUserClient } = buildTestApp({ staff: STAFF, userDb, adminDb });
    const mine = await send(
      app,
      "get",
      `/v1/restaurants/${R}/stock-alerts`,
      undefined,
      "manager-token",
    );
    expect(mine.body.items[0]).toMatchObject({ name: "Paneer", stockQty: 2, threshold: 5 });
    expect(getUserClient).toHaveBeenCalledWith("manager-token");
    expect(
      (await send(app, "get", `/v1/restaurants/${R}/stock-alerts`, undefined, "customer-token"))
        .status,
    ).toBe(403);
    const all = await send(app, "get", "/v1/admin/stock-alerts");
    expect(all.body.items[0].restaurantName).toBe("Spice");
    expect(
      (await send(app, "get", "/v1/admin/stock-alerts", undefined, "manager-token")).status,
    ).toBe(403);
  });
});

describe("sales reports", () => {
  const STAFF = { [`${IDS.owner}:${R}`]: "vendor_owner", [`${IDS.manager}:${R}`]: "store_manager" };
  const report = { totals: { orders: 3, totalPaise: 55500 }, daily: [] };

  it("admin: defaults to the last 30 days in the business timezone", async () => {
    const rpc = vi.fn(async () => ({ data: report, error: null }));
    const { app } = buildTestApp({ adminDb: ordersDb(), rpc });
    const res = await send(app, "get", "/v1/admin/reports/sales");
    expect(res.status).toBe(200);
    expect(res.body.report.totals.orders).toBe(3);
    const args = rpc.mock.calls[0][1];
    expect(args).toMatchObject({ p_restaurant: null, p_tz: "Asia/Kolkata" });
    expect((new Date(args.p_to) - new Date(args.p_from)) / 86_400_000).toBe(29);
  });

  it("validates dates and maps a too-long range to 400", async () => {
    const rpc = async () => ({ data: null, error: { message: "INVALID_RANGE" } });
    const { app } = buildTestApp({ adminDb: ordersDb(), rpc });
    expect(
      (await send(app, "get", "/v1/admin/reports/sales?from=2025-01-01&to=2026-11-20")).status,
    ).toBe(400);
    for (const bad of ["from=11/20/2026", "to=tomorrow", "restaurantId=nope", "extra=1"]) {
      expect((await send(app, "get", `/v1/admin/reports/sales?${bad}`)).status).toBe(400);
    }
  });

  it("an owner sees only their restaurant's report; managers and others are refused", async () => {
    const rpc = vi.fn(async () => ({ data: report, error: null }));
    const { app } = buildTestApp({ adminDb: ordersDb(orderRow(), STAFF), rpc });
    const url = `/v1/restaurants/${R}/reports/sales?from=2026-11-01&to=2026-11-20`;
    expect((await send(app, "get", url, undefined, "owner-token")).status).toBe(200);
    expect(rpc.mock.calls[0][1]).toMatchObject({
      p_restaurant: R,
      p_from: "2026-11-01",
      p_to: "2026-11-20",
    });
    expect((await send(app, "get", url, undefined, "manager-token")).status).toBe(403);
    expect((await send(app, "get", url, undefined, "customer-token")).status).toBe(403);
    expect(
      (
        await send(
          app,
          "get",
          `/v1/restaurants/${IDS.otherRestaurant}/reports/sales`,
          undefined,
          "owner-token",
        )
      ).status,
    ).toBe(403);
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});

describe("POS", () => {
  const STAFF = { [`${IDS.manager}:${R}`]: "store_manager", [`${IDS.owner}:${R}`]: "vendor_owner" };
  const url = `/v1/restaurants/${R}/pos/orders`;
  const sale = {
    items: [{ itemId: IDS.item, quantity: 2 }],
    paymentMethod: "cash",
    customerName: "Ravi",
  };
  const post = (app, body, key = randomUUID(), token = "manager-token") =>
    request(app).post(url).set(as(token)).set("Idempotency-Key", key).send(body);
  const adminDb = () =>
    fakeDb((s) => {
      if (s.table === "app_settings") return { data: SETTINGS_ROWS, error: null };
      if (s.table === "restaurant_staff") {
        const uid = s.filters.find(([c]) => c === "user_id")?.[1];
        const rid = s.filters.find(([c]) => c === "restaurant_id")?.[1];
        return {
          data: STAFF[`${uid}:${rid}`] ? { staff_role: STAFF[`${uid}:${rid}`] } : null,
          error: null,
        };
      }
      return {
        data: orderRow({
          status: "delivered",
          payment_method: "pos_cash",
          payment_status: "paid",
          order_type: "pos",
        }),
        error: null,
      };
    });

  it("is for restaurant staff only", async () => {
    const { app } = buildTestApp({
      staff: STAFF,
      adminDb: adminDb(),
      rpc: async () => ({ data: ORDER, error: null }),
    });
    expect((await request(app).post(url).send(sale)).status).toBe(401);
    expect((await post(app, sale, randomUUID(), "customer-token")).status).toBe(403);
    expect((await post(app, sale, randomUUID(), "driver-token")).status).toBe(403);
    const other = await request(app)
      .post(`/v1/restaurants/${IDS.otherRestaurant}/pos/orders`)
      .set(as("manager-token"))
      .set("Idempotency-Key", randomUUID())
      .send(sale);
    expect(other.status).toBe(403);
  });

  it("rings up a sale with the server's tax rate and the staff member's id", async () => {
    const rpc = vi.fn(async () => ({ data: ORDER, error: null }));
    const { app } = buildTestApp({ staff: STAFF, adminDb: adminDb(), rpc });
    const key = randomUUID();
    const res = await post(app, sale, key);
    expect(res.status).toBe(201);
    expect(rpc).toHaveBeenCalledWith("place_pos_order", {
      p_restaurant_id: R,
      p_staff_id: IDS.manager,
      p_idempotency_key: key,
      p_payment_method: "pos_cash",
      p_lines: [{ item_id: IDS.item, variant_id: null, quantity: 2, note: null, addons: [] }],
      p_tax_rate_bps: 500,
      p_customer_name: "Ravi",
      p_note: null,
    });
  });

  it("has no price fields, validates the method and requires an Idempotency-Key", async () => {
    const { app } = buildTestApp({
      staff: STAFF,
      adminDb: adminDb(),
      rpc: async () => ({ data: ORDER, error: null }),
    });
    for (const extra of [
      { total: 1 },
      { price: 1 },
      { discount: 100 },
      { taxRateBps: 0 },
      { paymentMethod: "cod" },
      { paymentMethod: "pos_cash" },
    ]) {
      expect((await post(app, { ...sale, ...extra })).status).toBe(400);
    }
    expect((await post(app, { ...sale, items: [] })).status).toBe(400);
    expect((await post(app, { ...sale, items: [{ itemId: IDS.item, quantity: 0 }] })).status).toBe(
      400,
    );
    expect((await request(app).post(url).set(as("manager-token")).send(sale)).status).toBe(400);
    expect((await post(app, sale, "not-a-uuid")).status).toBe(400);
  });

  it("maps stock errors safely", async () => {
    const { app } = buildTestApp({
      staff: STAFF,
      adminDb: adminDb(),
      rpc: async () => ({ data: null, error: { message: "OUT_OF_STOCK" } }),
    });
    expect((await post(app, sale)).status).toBe(409);
    const { app: app2 } = buildTestApp({
      staff: STAFF,
      adminDb: adminDb(),
      rpc: async () => ({ data: null, error: { message: "relation secret", code: "XX000" } }),
    });
    const res = await post(app2, sale);
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toMatch(/relation|secret/);
  });
});

describe("push notifications", () => {
  const TOKEN = "ExponentPushToken[abcdefghij1234567890]";
  const fakePush = () => ({
    send: vi.fn(async (m) => ({ sent: m.length, failed: 0, invalidTokens: [] })),
  });

  it("registers a token for the signed-in user and only for an app their role may use", async () => {
    const db = fakeDb(() => ({ data: [], error: null }));
    const { app } = buildTestApp({ adminDb: db, expoPush: fakePush() });
    const reg = (body, token = "customer-token") =>
      request(app).post("/v1/push/token").set(as(token)).send(body);
    expect((await reg({ token: TOKEN, app: "customer", platform: "android" })).status).toBe(204);
    const upsert = db.log.find((s) => s.op === "upsert");
    expect(upsert.payload).toMatchObject({
      user_id: IDS.customer,
      token: TOKEN,
      app: "customer",
      platform: "android",
    });
    expect((await reg({ token: TOKEN, app: "vendor", platform: "android" })).status).toBe(403);
    expect(
      (await reg({ token: TOKEN, app: "customer", platform: "android" }, "driver-token")).status,
    ).toBe(403);
    expect(
      (await reg({ token: TOKEN, app: "driver", platform: "ios" }, "driver-token")).status,
    ).toBe(204);
    expect((await request(app).post("/v1/push/token").send({})).status).toBe(401);
  });

  it("rejects malformed tokens and extra fields", async () => {
    const { app } = buildTestApp({
      adminDb: fakeDb(() => ({ data: [], error: null })),
      expoPush: fakePush(),
    });
    const reg = (body) => request(app).post("/v1/push/token").set(as("customer-token")).send(body);
    for (const bad of [
      { token: "nope" },
      { token: "ExponentPushToken[short]" },
      { token: `${TOKEN}; drop table`, app: "customer", platform: "ios" },
      { token: TOKEN, app: "admin", platform: "ios" },
      { token: TOKEN, app: "customer", platform: "web" },
      { token: TOKEN, app: "customer", platform: "ios", userId: IDS.admin },
    ]) {
      expect((await reg({ app: "customer", platform: "ios", ...bad })).status).toBe(400);
    }
  });

  it("removing a token only deletes the caller's own", async () => {
    const db = fakeDb(() => ({ data: null, error: null }));
    const { app } = buildTestApp({ adminDb: db, expoPush: fakePush() });
    expect(
      (await request(app).delete("/v1/push/token").set(as("customer-token")).send({ token: TOKEN }))
        .status,
    ).toBe(204);
    expect(db.log[0].filters).toEqual(
      expect.arrayContaining([
        ["token", TOKEN],
        ["user_id", IDS.customer],
      ]),
    );
  });

  describe("broadcast", () => {
    const tokens = [
      { token: "ExponentPushToken[aaaaaaaaaaaa]" },
      { token: "ExponentPushToken[bbbbbbbbbbbb]" },
    ];
    const tokenDb = () =>
      fakeDb((s) =>
        s.table === "push_tokens" && s.op === "select"
          ? { data: tokens, error: null }
          : { data: null, error: null },
      );
    const bc = (app, body, token = "admin-token") =>
      request(app).post("/v1/admin/push/broadcast").set(as(token)).send(body);

    it("is super-admin only", async () => {
      const { app } = buildTestApp({ adminDb: tokenDb(), expoPush: fakePush() });
      for (const t of ["customer-token", "owner-token", "driver-token"]) {
        expect((await bc(app, { title: "Hi", body: "Yo", audience: "all" }, t)).status).toBe(403);
      }
    });

    it("audits first, targets the audience's apps and reports the result", async () => {
      const db = tokenDb();
      const push = fakePush();
      const { app, calls } = buildTestApp({ adminDb: db, expoPush: push });
      const res = await bc(app, {
        title: "Diwali offer",
        body: "50% off today",
        audience: "customers",
      });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ targeted: 2, sent: 2, failed: 0, removed: 0 });
      expect(calls.audit.map((a) => a.action)).toEqual([
        "push.broadcast",
        "push.broadcast_completed",
      ]);
      expect(db.log.find((s) => s.op === "select").filters).toEqual(
        expect.arrayContaining([["app", ["customer"]]]),
      );
      expect(push.send).toHaveBeenCalledWith([
        { to: tokens[0].token, title: "Diwali offer", body: "50% off today" },
        { to: tokens[1].token, title: "Diwali offer", body: "50% off today" },
      ]);
    });

    it("removes devices that Expo says are gone", async () => {
      const db = tokenDb();
      const push = {
        send: vi.fn(async () => ({ sent: 1, failed: 1, invalidTokens: [tokens[1].token] })),
      };
      const { app } = buildTestApp({ adminDb: db, expoPush: push });
      const res = await bc(app, { title: "Hi", body: "Yo", audience: "all" });
      expect(res.body).toMatchObject({ sent: 1, failed: 1, removed: 1 });
      expect(db.log.some((s) => s.table === "push_tokens" && s.op === "delete")).toBe(true);
    });

    it("validates the message and audience", async () => {
      // (two apps: invalid attempts also count toward the 5-per-hour broadcast limit)
      const bad = [
        { title: "", body: "x", audience: "all" },
        { title: "x".repeat(66), body: "x", audience: "all" },
        { title: "x", body: "y".repeat(241), audience: "all" },
        { title: "x", body: "y", audience: "admins" },
        { title: "x", body: "y", audience: "all", data: { url: "https://evil" } },
        { title: "x", body: "y" },
      ];
      for (const group of [bad.slice(0, 3), bad.slice(3)]) {
        const { app } = buildTestApp({ adminDb: tokenDb(), expoPush: fakePush() });
        for (const body of group) expect((await bc(app, body)).status).toBe(400);
      }
    });

    it("is rate-limited (5 per hour)", async () => {
      const { app } = buildTestApp({ adminDb: tokenDb(), expoPush: fakePush() });
      const statuses = [];
      for (let i = 0; i < 7; i++)
        statuses.push((await bc(app, { title: "Hi", body: "Yo", audience: "all" })).status);
      expect(statuses.slice(0, 5).every((s) => s === 200)).toBe(true);
      expect(statuses[5]).toBe(429);
    });
  });
});

describe("Expo push client", () => {
  const msgs = (n) =>
    Array.from({ length: n }, (_, i) => ({
      to: `ExponentPushToken[tok${String(i).padStart(10, "0")}]`,
      title: "t",
      body: "b",
    }));
  const okFetch = (fn) =>
    vi.fn(async (_url, init) => ({
      ok: true,
      status: 200,
      json: async () => ({ data: JSON.parse(init.body).map((m, i) => fn(m, i)) }),
    }));

  it("sends in chunks of 100 and counts results", async () => {
    const fetchImpl = okFetch(() => ({ status: "ok", id: "x" }));
    const out = await createExpoPush({ fetchImpl }).send(msgs(250));
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body)).toHaveLength(100);
    expect(out).toEqual({ sent: 250, failed: 0, invalidTokens: [] });
  });

  it("reports unregistered devices, keeps going after a failed chunk, adds auth only when configured", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: [{ status: "ok" }, { status: "error", details: { error: "DeviceNotRegistered" } }],
        }),
      })
      .mockRejectedValueOnce(new Error("network"));
    const push = createExpoPush({ accessToken: "secret-access-token", fetchImpl });
    const m = msgs(2);
    const first = await push.send(m);
    expect(first).toEqual({ sent: 1, failed: 1, invalidTokens: [m[1].to] });
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBe("Bearer secret-access-token");
    const anon = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ data: [{ status: "ok" }] }),
    }));
    await createExpoPush({ fetchImpl: anon }).send(msgs(1));
    expect(anon.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  it("throws a safe 502 when nothing at all was accepted", async () => {
    const down = vi.fn(async () => {
      throw new Error("ECONNRESET secret");
    });
    const err = await createExpoPush({ fetchImpl: down })
      .send(msgs(3))
      .catch((e) => e);
    expect(err.status).toBe(502);
    expect(err.message).not.toMatch(/ECONNRESET|secret/);
  });
});
