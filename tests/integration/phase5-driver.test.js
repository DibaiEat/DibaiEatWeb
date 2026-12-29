import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { isPlausibleMove } from "../../src/server/modules/driver/driver.service.js";
import { fakeDb } from "./fake-db.js";
import { SETTINGS_ROWS, as, buildTestApp, IDS } from "./helpers.js";

const OFFER = "abababab-abab-4bab-8bab-abababababab";
const ORDER = "99999999-aaaa-4aaa-8aaa-999999999999";
const tick = () => new Promise((r) => setTimeout(r, 15));

const profile = (over = {}) => ({
  user_id: IDS.driver,
  vehicle_type: "bike",
  vehicle_number: "MH12AB1234",
  status: "approved",
  is_online: true,
  latitude: 18.5,
  longitude: 73.8,
  location_at: new Date().toISOString(),
  ...over,
});

const orderRow = (over = {}) => ({
  id: ORDER,
  order_number: "DE0001001",
  status: "driver_assigned",
  payment_method: "cod",
  total_paise: 23500,
  delivery_fee_paise: 2500,
  delivery_distance_m: 1500,
  customer_note: "ring the bell",
  placed_at: "2026-11-18T10:00:00Z",
  restaurants: {
    name: "Spice",
    phone: "+911234567890",
    address_line: "1 Main St",
    latitude: 18.5,
    longitude: 73.8,
  },
  delivery_address: {
    contactName: "Asha",
    contactPhone: "+919876543210",
    line1: "12 Test Lane",
    city: "Pune",
    pincode: "411001",
    latitude: 18.51,
    longitude: 73.81,
  },
  order_items: [{ id: "i1", name: "Pizza", quantity: 2, addons: [] }],
  ...over,
});

const offerRow = () => ({
  id: OFFER,
  expires_at: new Date(Date.now() + 40_000).toISOString(),
  distance_to_restaurant_m: 900,
  orders: {
    id: ORDER,
    order_number: "DE0001001",
    payment_method: "cod",
    total_paise: 23500,
    delivery_fee_paise: 2500,
    delivery_distance_m: 1500,
    restaurants: { name: "Spice", address_line: "1 Main St", latitude: 18.5, longitude: 73.8 },
  },
});

/** Service-role fake DB for the driver endpoints. */
function driverDb({ prof = profile(), active = null, offer = null, history = [] } = {}) {
  return fakeDb((s) => {
    if (s.table === "app_settings") return { data: SETTINGS_ROWS, error: null };
    if (s.table === "driver_profiles") return { data: prof, error: null };
    if (s.table === "delivery_offers")
      return { data: s.op === "select" ? offer : null, error: null };
    if (s.table === "orders") {
      return s.filters.some(([c]) => c === "status" && s.single !== "maybe")
        ? { data: history, error: null }
        : { data: active, error: null };
    }
    return { data: null, error: null };
  });
}

const rpcReturning = (value) => vi.fn(async () => ({ data: value, error: null }));
const get = (app, path, token = "driver-token") => request(app).get(path).set(as(token));
const send = (app, method, path, body, token = "driver-token") =>
  request(app)[method](path).set(as(token)).send(body);

describe("driver access control", () => {
  it("is for drivers only", async () => {
    const { app } = buildTestApp({ adminDb: driverDb() });
    expect((await request(app).get("/v1/driver/me")).status).toBe(401);
    for (const t of ["customer-token", "owner-token", "manager-token", "admin-token"]) {
      expect((await get(app, "/v1/driver/me", t)).status).toBe(403);
    }
    expect((await get(app, "/v1/driver/me")).status).toBe(200);
  });

  it("404s when the account has no driver profile", async () => {
    const { app } = buildTestApp({ adminDb: driverDb({ prof: null }) });
    expect((await get(app, "/v1/driver/me")).status).toBe(404);
  });
});

describe("online / offline", () => {
  it("needs a location to go online and an approved account", async () => {
    const db = driverDb({ prof: profile({ is_online: false }) });
    const { app } = buildTestApp({ adminDb: db });
    expect((await send(app, "put", "/v1/driver/online", { online: true })).status).toBe(400);
    expect(
      (await send(app, "put", "/v1/driver/online", { online: true, latitude: 99, longitude: 1 }))
        .status,
    ).toBe(400);
    expect(
      (
        await send(app, "put", "/v1/driver/online", {
          online: true,
          latitude: 18.5,
          longitude: 73.8,
          isApproved: true,
        })
      ).status,
    ).toBe(400);

    const { app: pending } = buildTestApp({
      adminDb: driverDb({ prof: profile({ status: "pending", is_online: false }) }),
    });
    expect(
      (
        await send(pending, "put", "/v1/driver/online", {
          online: true,
          latitude: 18.5,
          longitude: 73.8,
        })
      ).status,
    ).toBe(403);
    const { app: suspended } = buildTestApp({
      adminDb: driverDb({ prof: profile({ status: "suspended", is_online: false }) }),
    });
    expect(
      (
        await send(suspended, "put", "/v1/driver/online", {
          online: true,
          latitude: 18.5,
          longitude: 73.8,
        })
      ).status,
    ).toBe(403);
  });

  it("goes online with a fresh position and kicks off dispatch", async () => {
    const db = driverDb({ prof: profile({ is_online: false }) });
    const rpc = rpcReturning(0);
    const { app } = buildTestApp({ adminDb: db, rpc });
    const res = await send(app, "put", "/v1/driver/online", {
      online: true,
      latitude: 18.5,
      longitude: 73.8,
    });
    expect(res.status).toBe(200);
    const update = db.log.find((s) => s.table === "driver_profiles" && s.op === "update");
    expect(update.payload).toMatchObject({ is_online: true, latitude: 18.5, longitude: 73.8 });
    expect(update.filters).toEqual([["user_id", IDS.driver]]); // scoped to the caller
    await tick();
    expect(rpc).toHaveBeenCalledWith("dispatch_tick", {
      p_radius_km: 5,
      p_offer_seconds: 45,
      p_max_attempts: 8,
    });
  });

  it("cannot go offline in the middle of a delivery", async () => {
    const { app } = buildTestApp({ adminDb: driverDb({ active: orderRow() }) });
    expect((await send(app, "put", "/v1/driver/online", { online: false })).status).toBe(409);
    const db = driverDb();
    const { app: free } = buildTestApp({ adminDb: db });
    expect((await send(free, "put", "/v1/driver/online", { online: false })).status).toBe(200);
    expect(
      db.log.some((s) => s.table === "delivery_offers" && s.payload?.status === "expired"),
    ).toBe(true);
  });
});

describe("GPS location (anti-spoofing)", () => {
  it("accepts a plausible position and writes only lat/lng/time for the caller", async () => {
    const db = driverDb();
    const { app } = buildTestApp({ adminDb: db });
    const res = await send(app, "post", "/v1/driver/location", {
      latitude: 18.5001,
      longitude: 73.8001,
    });
    expect(res.status).toBe(204);
    const update = db.log.find((s) => s.op === "update");
    expect(Object.keys(update.payload).sort()).toEqual(["latitude", "location_at", "longitude"]);
    expect(update.filters).toEqual([["user_id", IDS.driver]]);
  });

  it("rejects teleporting, offline drivers, bad coordinates and extra fields", async () => {
    const { app } = buildTestApp({ adminDb: driverDb() });
    // ~110 km away a few seconds after the last fix
    expect(
      (await send(app, "post", "/v1/driver/location", { latitude: 19.5, longitude: 73.8 })).status,
    ).toBe(400);
    expect(
      (await send(app, "post", "/v1/driver/location", { latitude: 100, longitude: 73.8 })).status,
    ).toBe(400);
    expect(
      (
        await send(app, "post", "/v1/driver/location", {
          latitude: 18.5,
          longitude: 73.8,
          driverId: IDS.admin,
        })
      ).status,
    ).toBe(400);
    const { app: off } = buildTestApp({
      adminDb: driverDb({ prof: profile({ is_online: false }) }),
    });
    expect(
      (await send(off, "post", "/v1/driver/location", { latitude: 18.5, longitude: 73.8 })).status,
    ).toBe(409);
  });

  it("isPlausibleMove: speed limit, jitter, long gaps and first fix", () => {
    const now = Date.now();
    const prev = (secondsAgo) => ({
      latitude: 18.5,
      longitude: 73.8,
      location_at: new Date(now - secondsAgo * 1000).toISOString(),
    });
    const km = (n) => ({ latitude: 18.5 + n / 111.2, longitude: 73.8 });
    expect(isPlausibleMove(null, km(5), now)).toBe(true); // first fix
    expect(isPlausibleMove(prev(10), km(0.02), now)).toBe(true); // jitter
    expect(isPlausibleMove(prev(10), km(0.2), now)).toBe(true); // 72 km/h
    expect(isPlausibleMove(prev(10), km(2), now)).toBe(false); // 720 km/h
    expect(isPlausibleMove(prev(120), km(1), now)).toBe(true); // 30 km/h
    expect(isPlausibleMove(prev(1), km(0.5), now)).toBe(false); // can't do 0.5 km in 1 s
    expect(isPlausibleMove(prev(3600), km(50), now)).toBe(true); // app was closed for an hour
  });
});

describe("offers", () => {
  it("shows the offer WITHOUT any customer details", async () => {
    const { app } = buildTestApp({ adminDb: driverDb({ offer: offerRow() }) });
    const res = await get(app, "/v1/driver/offer");
    expect(res.status).toBe(200);
    expect(res.body.offer).toMatchObject({
      id: OFFER,
      distanceToRestaurantM: 900,
      order: { collectPaise: 23500, deliveryFeePaise: 2500 },
      restaurant: { name: "Spice" },
    });
    const text = JSON.stringify(res.body);
    expect(text).not.toMatch(/Asha|Test Lane|9876543210|customer|deliveryAddress/i);
    const { app: none } = buildTestApp({ adminDb: driverDb() });
    expect((await get(none, "/v1/driver/offer")).body).toEqual({ offer: null });
  });

  it("accepting calls respond_offer as THIS driver and returns the full order", async () => {
    const rpc = rpcReturning("ACCEPTED");
    const { app } = buildTestApp({ adminDb: driverDb({ active: orderRow() }), rpc });
    const res = await send(app, "post", `/v1/driver/offers/${OFFER}/respond`, { accept: true });
    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("respond_offer", {
      p_offer_id: OFFER,
      p_driver_id: IDS.driver,
      p_accept: true,
      p_reason: null,
    });
    expect(res.body.order.customer).toMatchObject({
      name: "Asha",
      phone: "+919876543210",
      line1: "12 Test Lane",
    });
    expect(res.body.order.collectPaise).toBe(23500);
  });

  it("rejecting needs a reason and re-triggers dispatch for the next driver", async () => {
    const rpc = vi.fn(async (fn) => ({
      data: fn === "respond_offer" ? "REJECTED" : 0,
      error: null,
    }));
    const { app } = buildTestApp({ adminDb: driverDb(), rpc });
    const url = `/v1/driver/offers/${OFFER}/respond`;
    expect((await send(app, "post", url, { accept: false })).status).toBe(400);
    const ok = await send(app, "post", url, { accept: false, reason: "Too far" });
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ result: "rejected" });
    await tick();
    expect(rpc.mock.calls.map((c) => c[0])).toContain("dispatch_tick");
  });

  it("maps closed, expired and stolen offers and rejects tampering", async () => {
    const run = async (value) => {
      const { app } = buildTestApp({ adminDb: driverDb(), rpc: rpcReturning(value) });
      return send(app, "post", `/v1/driver/offers/${OFFER}/respond`, { accept: true });
    };
    expect((await run("NOT_FOUND")).status).toBe(404);
    expect((await run("NOT_PENDING")).status).toBe(409);
    expect((await run("EXPIRED")).status).toBe(409);
    expect((await run("UNAVAILABLE")).status).toBe(409);
    expect((await run("SOMETHING_NEW")).status).toBe(500);
    const { app } = buildTestApp({ adminDb: driverDb(), rpc: rpcReturning("ACCEPTED") });
    expect(
      (
        await send(app, "post", `/v1/driver/offers/${OFFER}/respond`, {
          accept: true,
          driverId: IDS.admin,
        })
      ).status,
    ).toBe(400);
    expect(
      (await send(app, "post", "/v1/driver/offers/nope/respond", { accept: true })).status,
    ).toBe(400);
    expect(
      (
        await send(
          app,
          "post",
          `/v1/driver/offers/${OFFER}/respond`,
          { accept: true },
          "customer-token",
        )
      ).status,
    ).toBe(403);
  });
});

describe("pickup, handover and release", () => {
  const base = `/v1/driver/orders/${ORDER}`;

  it("picks up only through pickup_order", async () => {
    const rpc = rpcReturning("PICKED_UP");
    const { app } = buildTestApp({
      adminDb: driverDb({ active: orderRow({ status: "picked_up" }) }),
      rpc,
    });
    const res = await send(app, "post", `${base}/picked-up`, {});
    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("pickup_order", {
      p_order_id: ORDER,
      p_driver_id: IDS.driver,
    });
    const { app: denied } = buildTestApp({ adminDb: driverDb(), rpc: rpcReturning("NOT_ALLOWED") });
    expect((await send(denied, "post", `${base}/picked-up`, {})).status).toBe(409);
  });

  it("delivery needs the 4-digit code; wrong and locked codes are reported safely", async () => {
    const rpc = rpcReturning("DELIVERED");
    const { app } = buildTestApp({ adminDb: driverDb(), rpc });
    expect((await send(app, "post", `${base}/delivered`, { code: "4821" })).status).toBe(204);
    expect(rpc).toHaveBeenCalledWith("complete_delivery", {
      p_order_id: ORDER,
      p_driver_id: IDS.driver,
      p_code: "4821",
    });
    for (const code of ["482", "48210", "abcd", "48 1", 4821, null]) {
      expect((await send(app, "post", `${base}/delivered`, { code })).status).toBe(400);
    }
    expect((await send(app, "post", `${base}/delivered`, {})).status).toBe(400);

    const status = async (value) => {
      const { app: a } = buildTestApp({ adminDb: driverDb(), rpc: rpcReturning(value) });
      return (await send(a, "post", `${base}/delivered`, { code: "1111" })).status;
    };
    expect(await status("WRONG_CODE")).toBe(400);
    expect(await status("LOCKED")).toBe(403);
    expect(await status("NOT_ALLOWED")).toBe(409);
  });

  it("rate-limits code guessing per driver", async () => {
    const { app } = buildTestApp({ adminDb: driverDb(), rpc: rpcReturning("WRONG_CODE") });
    const codes = [];
    for (let i = 0; i < 12; i++)
      codes.push((await send(app, "post", `${base}/delivered`, { code: "1111" })).status);
    expect(codes.slice(0, 10).every((c) => c === 400)).toBe(true);
    expect(codes[10]).toBe(429);
  });

  it("release needs a reason and re-dispatches the order", async () => {
    const rpc = vi.fn(async (fn) => ({
      data: fn === "release_order" ? "RELEASED" : 0,
      error: null,
    }));
    const { app } = buildTestApp({ adminDb: driverDb(), rpc });
    expect((await send(app, "post", `${base}/release`, {})).status).toBe(400);
    expect((await send(app, "post", `${base}/release`, { reason: "Bike broke down" })).status).toBe(
      204,
    );
    expect(rpc).toHaveBeenCalledWith("release_order", {
      p_order_id: ORDER,
      p_driver_id: IDS.driver,
      p_reason: "Bike broke down",
    });
    await tick();
    expect(rpc.mock.calls.map((c) => c[0])).toContain("dispatch_tick");
    const { app: late } = buildTestApp({ adminDb: driverDb(), rpc: rpcReturning("NOT_ALLOWED") });
    expect((await send(late, "post", `${base}/release`, { reason: "Too late" })).status).toBe(409);
  });

  it("history keeps only the city of past customers", async () => {
    const { app } = buildTestApp({
      adminDb: driverDb({ history: [orderRow({ status: "delivered" })] }),
    });
    const res = await get(app, "/v1/driver/orders/history");
    expect(res.status).toBe(200);
    expect(res.body.orders[0].customer).toEqual({ city: "Pune" });
    expect(JSON.stringify(res.body)).not.toMatch(/9876543210|Test Lane|Asha/);
    expect((await get(app, "/v1/driver/orders/history?limit=999")).status).toBe(400);
  });
});

describe("admin: driver onboarding", () => {
  const body = {
    email: "Rider@Example.com",
    fullName: "Ravi",
    vehicleType: "bike",
    vehicleNumber: "MH12AB1234",
  };

  it("is super-admin only", async () => {
    const { app } = buildTestApp({ adminDb: driverDb() });
    for (const t of ["customer-token", "driver-token", "owner-token"]) {
      expect((await send(app, "post", "/v1/admin/drivers", body, t)).status).toBe(403);
    }
  });

  it("creates a driver account, profile and audit record", async () => {
    const db = driverDb();
    const { app, admin, calls } = buildTestApp({ adminDb: db });
    const res = await send(app, "post", "/v1/admin/drivers", body, "admin-token");
    expect(res.status).toBe(201);
    expect(admin.auth.admin.createUser).toHaveBeenCalledWith({
      email: "rider@example.com",
      email_confirm: true,
      app_metadata: { role: "driver" },
    });
    expect(calls.audit[0]).toMatchObject({ action: "driver.created" });
    const insert = db.log.find((s) => s.table === "driver_profiles" && s.op === "insert");
    expect(insert.payload).toMatchObject({ vehicle_type: "bike", status: "approved" });
  });

  it("never converts a restaurant owner or super admin into a driver; validates input", async () => {
    for (const role of ["vendor_owner", "store_manager", "super_admin"]) {
      const db = driverDb();
      db.rpc = async () => ({ data: [{ id: IDS.target, role }], error: null });
      const { app, calls } = buildTestApp({ adminDb: db });
      expect((await send(app, "post", "/v1/admin/drivers", body, "admin-token")).status).toBe(409);
      expect(calls.updateUser).toHaveLength(0);
    }
    const { app } = buildTestApp({ adminDb: driverDb() });
    expect(
      (
        await send(
          app,
          "post",
          "/v1/admin/drivers",
          { ...body, vehicleType: "rocket" },
          "admin-token",
        )
      ).status,
    ).toBe(400);
    expect(
      (await send(app, "post", "/v1/admin/drivers", { ...body, status: "approved" }, "admin-token"))
        .status,
    ).toBe(400);
  });

  it("suspending takes the driver offline, expires open offers and is audited", async () => {
    const db = driverDb();
    const { app, calls } = buildTestApp({ adminDb: db });
    const res = await send(
      app,
      "put",
      `/v1/admin/drivers/${IDS.driver}/status`,
      { status: "suspended" },
      "admin-token",
    );
    expect(res.status).toBe(200);
    expect(calls.audit[0]).toMatchObject({ action: "driver.suspended", target_id: IDS.driver });
    expect(
      db.log.some((s) => s.table === "driver_profiles" && s.payload?.is_online === false),
    ).toBe(true);
    expect(
      db.log.some((s) => s.table === "delivery_offers" && s.payload?.status === "expired"),
    ).toBe(true);
    expect(
      (
        await send(
          app,
          "put",
          `/v1/admin/drivers/${IDS.driver}/status`,
          { status: "hacked" },
          "admin-token",
        )
      ).status,
    ).toBe(400);
  });
});

describe("admin: a rider's vehicle and cash", () => {
  const setup = (result = "OK") => {
    const db = driverDb();
    const rpc = vi.fn(async (name) => ({
      data:
        name === "receive_driver_cash" ? result : [{ driver_id: IDS.driver, due_paise: "11900" }],
      error: null,
    }));
    db.rpc = rpc;
    return { db, rpc, ...buildTestApp({ adminDb: db, rpc }) };
  };
  const cash = `/v1/admin/drivers/${IDS.driver}/cash`;

  it("records the cash a rider hands over, audited first", async () => {
    const { app, rpc, calls } = setup();
    const res = await send(
      app,
      "post",
      cash,
      { amountPaise: 20000, note: "office" },
      "admin-token",
    );
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ cashInHandPaise: 11900 });
    expect(calls.audit[0]).toMatchObject({
      action: "driver.cash_received",
      target_id: IDS.driver,
      metadata: { amountPaise: 20000 },
    });
    expect(rpc).toHaveBeenCalledWith("receive_driver_cash", {
      p_driver_id: IDS.driver,
      p_amount_paise: 20000,
      p_admin_id: IDS.admin,
      p_note: "office",
    });
  });

  it("refuses more than the rider holds, bad amounts and everyone but a super admin", async () => {
    const { app } = setup("TOO_MUCH");
    expect((await send(app, "post", cash, { amountPaise: 99 }, "admin-token")).status).toBe(409);
    for (const amountPaise of [0, -5, 1.5, "100", undefined])
      expect((await send(app, "post", cash, { amountPaise }, "admin-token")).status).toBe(400);
    for (const t of ["driver-token", "owner-token", "customer-token"])
      expect((await send(app, "post", cash, { amountPaise: 99 }, t)).status).toBe(403);
  });

  it("corrects the vehicle, never the account status", async () => {
    const { app, db } = setup();
    const path = `/v1/admin/drivers/${IDS.driver}`;
    const res = await send(app, "patch", path, { vehicleNumber: "UP13AB1" }, "admin-token");
    expect(res.status).toBe(200);
    const update = db.log.find((s) => s.table === "driver_profiles" && s.op === "update");
    expect(update.payload).toEqual({ vehicle_number: "UP13AB1" });
    expect((await send(app, "patch", path, { status: "approved" }, "admin-token")).status).toBe(
      400,
    );
    expect((await send(app, "patch", path, {}, "admin-token")).status).toBe(400);
  });
});

describe("dispatch triggers and customer view", () => {
  it("marking an order ready starts dispatch immediately", async () => {
    const STAFF = { [`${IDS.owner}:${IDS.restaurant}`]: "vendor_owner" };
    const userDb = fakeDb(() => ({
      data: {
        ...orderRow({ status: "preparing" }),
        restaurant_id: IDS.restaurant,
        order_status_history: [],
      },
      error: null,
    }));
    const rpc = vi.fn(async () => ({ data: 0, error: null }));
    const { app } = buildTestApp({ staff: STAFF, userDb, rpc });
    const res = await send(
      app,
      "post",
      `/v1/restaurants/${IDS.restaurant}/orders/${ORDER}/status`,
      { status: "ready" },
      "owner-token",
    );
    expect(res.status).toBe(200);
    await tick();
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(
      expect.arrayContaining(["transition_order", "dispatch_tick"]),
    );
  });

  it("the CUSTOMER sees the delivery code and driver; the restaurant never does", async () => {
    const row = {
      ...orderRow({ status: "driver_assigned" }),
      restaurant_id: IDS.restaurant,
      subtotal_paise: 20000,
      tax_paise: 1000,
      discount_paise: 0,
      payment_status: "pending",
      order_status_history: [],
    };
    const userDb = fakeDb(() => ({ data: row, error: null }));
    const adminDb = fakeDb((s) => {
      if (s.table === "restaurant_staff")
        return { data: { staff_role: "vendor_owner" }, error: null };
      if (s.table === "orders") return { data: { driver_id: IDS.driver }, error: null };
      if (s.table === "driver_profiles")
        return {
          data: {
            vehicle_type: "bike",
            vehicle_number: "MH12AB1234",
            latitude: 18.5,
            longitude: 73.8,
            location_at: "2026-11-18T10:05:00Z",
          },
          error: null,
        };
      if (s.table === "profiles") return { data: { full_name: "Ravi" }, error: null };
      if (s.table === "order_delivery_codes") return { data: { code: "4821" }, error: null };
      return { data: null, error: null };
    });
    const { app } = buildTestApp({ userDb, adminDb });
    const res = await get(app, `/v1/orders/${ORDER}`, "customer-token");
    expect(res.status).toBe(200);
    expect(res.body.order.delivery).toMatchObject({
      code: "4821",
      driver: { name: "Ravi", vehicleType: "bike" },
      location: { latitude: 18.5 },
    });

    // restaurant view of the same order has no delivery block / code
    const STAFF = { [`${IDS.owner}:${IDS.restaurant}`]: "vendor_owner" };
    const { app: vendorApp } = buildTestApp({ staff: STAFF, userDb, adminDb });
    const v = await get(
      vendorApp,
      `/v1/restaurants/${IDS.restaurant}/orders/${ORDER}`,
      "owner-token",
    );
    expect(v.status).toBe(200);
    expect(JSON.stringify(v.body)).not.toMatch(/4821|"delivery"/);
  });
});

describe("GET /v1/driver/earnings", () => {
  const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
  const dbWith = (rows) =>
    fakeDb((s) => {
      if (s.table === "app_settings") return { data: SETTINGS_ROWS, error: null };
      if (s.table === "orders") return { data: rows, error: null };
      return { data: null, error: null };
    });
  const get = (app, token = "driver-token") =>
    request(app).get("/v1/driver/earnings").set(as(token));

  it("adds up this driver's delivered orders for today, 7 days and 30 days", async () => {
    const rows = [
      { delivered_at: daysAgo(0), delivery_fee_paise: 5000, delivery_distance_m: 2000 },
      { delivered_at: daysAgo(3), delivery_fee_paise: 4000, delivery_distance_m: 3000 },
      { delivered_at: daysAgo(20), delivery_fee_paise: 6000, delivery_distance_m: 1000 },
    ];
    const db = dbWith(rows);
    const { app } = buildTestApp({ userDb: fakeDb(), adminDb: db });
    const res = await get(app);
    expect(res.status).toBe(200);
    expect(res.body.cash).toEqual({ inHandPaise: 0, handedOver: [] });
    expect(res.body.today).toEqual({ deliveries: 1, feePaise: 5000, distanceM: 2000 });
    expect(res.body.week).toEqual({ deliveries: 2, feePaise: 9000, distanceM: 5000 });
    expect(res.body.month).toEqual({ deliveries: 3, feePaise: 15000, distanceM: 6000 });
    // the same orders per day: 30 days, today last, days without a delivery included
    const { daily } = res.body;
    expect(daily).toHaveLength(30);
    expect(new Set(daily.map((d) => d.date)).size).toBe(30);
    expect(daily.at(-1)).toMatchObject({ deliveries: 1, feePaise: 5000 });
    expect(daily.at(-4)).toMatchObject({ deliveries: 1, feePaise: 4000 });
    expect(daily.at(-21)).toMatchObject({ deliveries: 1, feePaise: 6000 });
    expect(daily.at(-2)).toMatchObject({ deliveries: 0, feePaise: 0 });
    const q = db.log.find((s) => s.table === "orders");
    expect(q.filters).toEqual(
      expect.arrayContaining([
        ["driver_id", IDS.driver],
        ["status", "delivered"],
      ]),
    );
  });

  it("is for drivers only and is empty for a new driver", async () => {
    const { app } = buildTestApp({ userDb: fakeDb(), adminDb: dbWith([]) });
    expect((await get(app, "customer-token")).status).toBe(403);
    const res = await get(app);
    expect(res.body.month).toEqual({ deliveries: 0, feePaise: 0, distanceM: 0 });
    expect(res.body.daily.every((d) => d.deliveries === 0 && d.feePaise === 0)).toBe(true);
  });
});
