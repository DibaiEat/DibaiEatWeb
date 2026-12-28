import request from "supertest";
import { describe, expect, it } from "vitest";
import { zonedMidnight } from "../../src/server/modules/reports/reports.module.js";
import { fakeDb } from "./fake-db.js";
import { IDS, SETTINGS_ROWS, as, buildTestApp } from "./helpers.js";

const R = IDS.restaurant;
const STAFF = { [`${IDS.owner}:${R}`]: "vendor_owner", [`${IDS.manager}:${R}`]: "store_manager" };

const get = (app, path, token = "admin-token") => request(app).get(path).set(as(token));

/** A fake service-role DB: staff lookups, settings, and whatever `rows` answers for other tables. */
function dbWith(rows) {
  return fakeDb((s) => {
    if (s.table === "restaurant_staff") {
      const uid = s.filters.find(([c]) => c === "user_id")?.[1];
      const rid = s.filters.find(([c]) => c === "restaurant_id")?.[1];
      const role = STAFF[`${uid}:${rid}`];
      return { data: role ? { staff_role: role } : null, error: null };
    }
    if (s.table === "app_settings") return { data: SETTINGS_ROWS, error: null };
    return rows(s) ?? { data: null, error: null };
  });
}
const filter = (s, col) => s.filters.find(([c]) => c === col)?.[1];

describe("zonedMidnight", () => {
  it("finds the start of a day in a time zone, including across daylight saving", () => {
    expect(zonedMidnight("2026-11-21", "Asia/Kolkata")).toBe("2026-11-20T18:30:00.000Z");
    expect(zonedMidnight("2026-01-10", "UTC")).toBe("2026-01-10T00:00:00.000Z");
    // New York switches to summer time on 2026-03-08 (02:00): midnight is still winter time there
    expect(zonedMidnight("2026-03-08", "America/New_York")).toBe("2026-03-08T05:00:00.000Z");
    expect(zonedMidnight("2026-03-09", "America/New_York")).toBe("2026-03-09T04:00:00.000Z");
  });
});

describe("orders overview", () => {
  const rows = (s) => {
    if (s.table !== "orders") return null;
    if (s.filters.some(([c]) => c === "status not in")) return { count: 4, error: null };
    return {
      count: { delivered: 10, cancelled: 2, rejected: 1 }[filter(s, "status")],
      error: null,
    };
  };

  it("admin: counts orders placed in the range by how they ended up", async () => {
    const db = dbWith(rows);
    const { app } = buildTestApp({ adminDb: db });
    const res = await get(app, "/v1/admin/reports/orders-overview?from=2026-11-01&to=2026-11-20");
    expect(res.status).toBe(200);
    expect(res.body.overview.counts).toEqual({
      delivered: 10,
      cancelled: 2,
      rejected: 1,
      pending: 4,
    });
    expect(res.body.overview.total).toBe(17);
    const q = db.log.find((s) => s.table === "orders");
    // 1 Nov 00:00 to 21 Nov 00:00 in Asia/Kolkata, as instants
    expect(filter(q, "placed_at>=")).toBe("2026-10-31T18:30:00.000Z");
    expect(filter(q, "placed_at<")).toBe("2026-11-20T18:30:00.000Z");
  });

  it("narrows by restaurant and by order type", async () => {
    const db = dbWith(rows);
    const { app } = buildTestApp({ adminDb: db });
    const res = await get(app, `/v1/admin/reports/orders-overview?restaurantId=${R}&type=pos`);
    expect(res.status).toBe(200);
    expect(res.body.overview.type).toBe("pos");
    for (const s of db.log.filter((x) => x.table === "orders")) {
      expect(filter(s, "restaurant_id")).toBe(R);
      expect(filter(s, "order_type")).toBe("pos");
    }
  });

  it("validates the query strictly", async () => {
    const { app } = buildTestApp({ adminDb: dbWith(rows) });
    for (const bad of [
      "type=online",
      "from=11/20/2026",
      "restaurantId=nope",
      "extra=1",
      "from=2025-01-01&to=2026-11-20", // longer than 366 days
      "from=2026-11-20&to=2026-11-01", // backwards
    ]) {
      expect((await get(app, `/v1/admin/reports/orders-overview?${bad}`)).status).toBe(400);
    }
  });

  it("an owner sees only their restaurant; managers and strangers are refused", async () => {
    const db = dbWith(rows);
    const { app } = buildTestApp({ adminDb: db });
    const url = `/v1/restaurants/${R}/reports/orders-overview`;
    expect((await get(app, url, "owner-token")).status).toBe(200);
    expect((await get(app, url, "manager-token")).status).toBe(403);
    expect((await get(app, url, "customer-token")).status).toBe(403);
    expect(
      (
        await get(
          app,
          `/v1/restaurants/${IDS.otherRestaurant}/reports/orders-overview`,
          "owner-token",
        )
      ).status,
    ).toBe(403);
    const asked = db.log.filter((s) => s.table === "orders");
    expect(asked.length).toBe(4); // only the owner's call reached the orders table
    for (const s of asked) expect(filter(s, "restaurant_id")).toBe(R);
  });

  it("a database error is a 500 that leaks nothing", async () => {
    const { app } = buildTestApp({
      adminDb: dbWith((s) =>
        s.table === "orders" ? { count: null, error: { code: "XX000" } } : null,
      ),
    });
    const res = await get(app, "/v1/admin/reports/orders-overview");
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("XX000");
  });
});

describe("attention counts", () => {
  const rows = (s) => {
    if (s.table === "orders")
      return { count: filter(s, "status") === "ready" ? 2 : 3, error: null };
    if (s.table === "chat_threads") return { count: 5, error: null };
    if (s.table === "low_stock_items") return { count: 1, error: null };
    return null;
  };

  it("admin: new orders, deliveries waiting for a driver, open support, low stock", async () => {
    const db = dbWith(rows);
    const { app } = buildTestApp({ adminDb: db });
    const res = await get(app, "/v1/admin/attention");
    expect(res.status).toBe(200);
    expect(res.body.attention).toEqual({
      newOrders: 3,
      awaitingDriver: 2,
      openSupport: 5,
      lowStock: 1,
    });
    const waiting = db.log.find((s) => s.table === "orders" && filter(s, "status") === "ready");
    expect(filter(waiting, "driver_id is")).toBeNull(); // only orders with no driver yet
  });

  it("restaurant staff see only their own restaurant's numbers", async () => {
    const db = dbWith(rows);
    const { app } = buildTestApp({ adminDb: db });
    const url = `/v1/restaurants/${R}/attention`;
    for (const token of ["owner-token", "manager-token"]) {
      const res = await get(app, url, token);
      expect(res.status).toBe(200);
      expect(res.body.attention).toEqual({
        newOrders: 3,
        awaitingDriver: 0,
        openSupport: 0,
        lowStock: 1,
      });
    }
    expect((await get(app, url, "customer-token")).status).toBe(403);
    expect((await get(app, url, "driver-token")).status).toBe(403);
    expect(
      (await get(app, `/v1/restaurants/${IDS.otherRestaurant}/attention`, "owner-token")).status,
    ).toBe(403);
    for (const s of db.log.filter((x) => x.table === "orders" || x.table === "low_stock_items")) {
      expect(filter(s, "restaurant_id")).toBe(R);
    }
  });

  it("support numbers never reach restaurant staff", async () => {
    const db = dbWith(rows);
    const { app } = buildTestApp({ adminDb: db });
    await get(app, `/v1/restaurants/${R}/attention`, "owner-token");
    expect(db.log.some((s) => s.table === "chat_threads")).toBe(false);
  });
});

describe("customers list", () => {
  const user = (id, role, extra = {}) => ({
    id,
    email: `${id.slice(0, 4)}@example.com`,
    created_at: "2026-11-01T00:00:00Z",
    app_metadata: role ? { role } : {},
    ...extra,
  });
  const A = "aaaa1111-1111-4111-8111-111111111111";
  const B = "bbbb2222-2222-4222-8222-222222222222";
  const listedUsers = [
    user(A, undefined),
    user(B, "customer"),
    user(IDS.driver, "driver"),
    user(IDS.owner, "vendor_owner"),
  ];
  const rows = (s) => {
    if (s.table === "profiles") {
      return {
        data: [{ id: A, full_name: "Asha", phone: "+919999900000", is_active: true }],
        error: null,
      };
    }
    if (s.table === "orders") {
      return {
        data: [
          { customer_id: A, total_paise: 25000 },
          { customer_id: A, total_paise: 10000 },
        ],
        error: null,
      };
    }
    return null;
  };

  it("lists only customers, with their name, phone and delivered-order totals", async () => {
    const { app } = buildTestApp({ adminDb: dbWith(rows), listedUsers });
    const res = await get(app, "/v1/admin/customers?perPage=4");
    expect(res.status).toBe(200);
    expect(res.body.customers.map((c) => c.id)).toEqual([A, B]); // no driver, no owner
    expect(res.body.customers[0]).toMatchObject({
      name: "Asha",
      phone: "+919999900000",
      orders: 2,
      spentPaise: 35000,
    });
    expect(res.body.customers[1]).toMatchObject({ name: null, orders: 0, spentPaise: 0 });
    expect(res.body.nextPage).toBe(2); // a full page, so there may be more
  });

  it("says there is no next page after a short page", async () => {
    const { app } = buildTestApp({ adminDb: dbWith(rows), listedUsers });
    expect((await get(app, "/v1/admin/customers?perPage=25")).body.nextPage).toBeNull();
  });

  it("validates paging and keeps non-admins out", async () => {
    const { app } = buildTestApp({ adminDb: dbWith(rows), listedUsers });
    for (const bad of ["perPage=1000", "page=0", "extra=1"]) {
      expect((await get(app, `/v1/admin/customers?${bad}`)).status).toBe(400);
    }
    for (const token of ["customer-token", "owner-token", "manager-token", "driver-token"]) {
      expect((await get(app, "/v1/admin/customers", token)).status).toBe(403);
    }
  });
});
