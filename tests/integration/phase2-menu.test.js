import request from "supertest";
import { describe, expect, it } from "vitest";
import { fakeDb } from "./fake-db.js";
import { as, buildTestApp, IDS } from "./helpers.js";

const R = IDS.restaurant;
const I = IDS.item;
const STAFF = { [`${IDS.manager}:${R}`]: "store_manager", [`${IDS.owner}:${R}`]: "vendor_owner" };

const itemRow = {
  id: I,
  restaurant_id: R,
  name: "Paneer Tikka",
  price_paise: 24900,
  is_veg: true,
  is_available: true,
  is_active: true,
};
const ok = (data) => fakeDb(() => ({ data, error: null }));

describe("GET /v1/restaurants/:id/menu", () => {
  it("returns a sorted menu with variants and add-ons via the caller's own token", async () => {
    const rows = [
      {
        ...itemRow,
        item_variants: [
          { id: "v2", name: "Large", price_paise: 30000, sort_order: 2 },
          { id: "v1", name: "Small", price_paise: 20000, sort_order: 1 },
        ],
        item_addons: [
          { id: "a1", name: "Extra cheese", price_paise: 3000, max_qty: 2, sort_order: 0 },
        ],
      },
    ];
    const { app, getUserClient } = buildTestApp({ userDb: ok(rows) });
    const res = await request(app).get(`/v1/restaurants/${R}/menu`).set(as("customer-token"));
    expect(res.status).toBe(200);
    expect(getUserClient).toHaveBeenCalledWith("customer-token");
    expect(res.body.items[0].variants.map((v) => v.name)).toEqual(["Small", "Large"]);
    expect(res.body.items[0].addons[0]).toMatchObject({ name: "Extra cheese", maxQty: 2 });
    expect(res.body.items[0].pricePaise).toBe(24900);
  });
});

describe("POST /v1/restaurants/:id/items", () => {
  const url = `/v1/restaurants/${R}/items`;
  const body = { name: "Paneer Tikka", pricePaise: 24900 };

  it("blocks customers and unauthenticated users", async () => {
    const { app } = buildTestApp({ staff: STAFF });
    expect((await request(app).post(url).send(body)).status).toBe(401);
    expect((await request(app).post(url).set(as("customer-token")).send(body)).status).toBe(403);
    expect((await request(app).post(url).set(as("driver-token")).send(body)).status).toBe(403);
  });

  it("takes restaurant_id from the URL (never the body) and maps to snake_case", async () => {
    const db = ok(itemRow);
    const { app } = buildTestApp({ staff: STAFF, userDb: db });
    const res = await request(app)
      .post(url)
      .set(as("manager-token"))
      .send({ ...body, isVeg: false });
    expect(res.status).toBe(201);
    expect(db.log[0].op).toBe("insert");
    expect(db.log[0].payload).toMatchObject({
      restaurant_id: R,
      name: "Paneer Tikka",
      price_paise: 24900,
      is_veg: false,
    });
    // Server-controlled / privileged columns are never written from the request.
    expect(db.log[0].payload).not.toHaveProperty("is_active");
    expect(db.log[0].payload).not.toHaveProperty("id");
  });

  it("rejects mass assignment, bad prices and formula injection", async () => {
    const db = ok(itemRow);
    const { app } = buildTestApp({ staff: STAFF, userDb: db });
    const post = (b) => request(app).post(url).set(as("manager-token")).send(b);
    expect((await post({ ...body, restaurantId: IDS.otherRestaurant })).status).toBe(400);
    expect((await post({ ...body, restaurant_id: IDS.otherRestaurant })).status).toBe(400);
    expect((await post({ ...body, id: I })).status).toBe(400);
    expect((await post({ ...body, isActive: false })).status).toBe(400);
    expect((await post({ ...body, pricePaise: -1 })).status).toBe(400);
    expect((await post({ ...body, pricePaise: 10.5 })).status).toBe(400);
    expect((await post({ ...body, pricePaise: 99_999_999 })).status).toBe(400);
    expect((await post({ ...body, name: '=HYPERLINK("http://evil")' })).status).toBe(400);
    expect((await post({ ...body, description: "@SUM(A1)" })).status).toBe(400);
    expect((await post({ ...body, stockQty: -5 })).status).toBe(400);
    expect(db.log).toHaveLength(0);
  });

  it("maps database errors without leaking details", async () => {
    const run = async (error) => {
      const { app } = buildTestApp({ staff: STAFF, userDb: fakeDb(() => ({ data: null, error })) });
      return request(app).post(url).set(as("manager-token")).send(body);
    };
    expect(
      (await run({ code: "42501", message: "new row violates row-level security policy" })).status,
    ).toBe(403);
    expect((await run({ code: "23505" })).status).toBe(409);
    expect((await run({ code: "23503" })).status).toBe(400);
    const boom = await run({ code: "XX000", message: "secret internals relation menu_items" });
    expect(boom.status).toBe(500);
    expect(JSON.stringify(boom.body)).not.toMatch(/secret|menu_items/);
  });

  it("verifies images against this restaurant's items folder, only after authorization", async () => {
    const { app, imagekit } = buildTestApp({ staff: STAFF, userDb: ok(itemRow) });
    const fileId = "c".repeat(24);
    await request(app)
      .post(`/v1/restaurants/${IDS.otherRestaurant}/items`)
      .set(as("manager-token"))
      .send({ ...body, imageFileId: fileId });
    expect(imagekit.verifyImage).not.toHaveBeenCalled();
    await request(app)
      .post(url)
      .set(as("manager-token"))
      .send({ ...body, imageFileId: fileId });
    expect(imagekit.verifyImage).toHaveBeenCalledWith(fileId, `/dibaieat/restaurants/${R}/items/`);
  });
});

describe("PATCH / DELETE items", () => {
  const url = `/v1/restaurants/${R}/items/${I}`;

  it("stores and clears the crossed-out original price", async () => {
    const db = ok(itemRow);
    const { app } = buildTestApp({ staff: STAFF, userDb: db });
    const listUrl = `/v1/restaurants/${R}/items`;
    const create = (data) => request(app).post(listUrl).set(as("manager-token")).send(data);
    const change = (data) => request(app).patch(url).set(as("manager-token")).send(data);
    const dish = { name: "Paneer Tikka", pricePaise: 24900 };
    expect((await create({ ...dish, mrpPaise: 29900 })).status).toBe(201);
    expect(db.log[0].payload).toMatchObject({ price_paise: 24900, mrp_paise: 29900 });
    expect((await create(dish)).status).toBe(201);
    expect(db.log[1].payload.mrp_paise).toBeNull(); // not given = none
    expect((await change({ mrpPaise: null })).status).toBe(200); // null clears it
    expect(db.log[2].payload).toEqual({ mrp_paise: null });
    expect((await change({ mrpPaise: -5 })).status).toBe(400);
    expect((await change({ mrpPaise: "cheap" })).status).toBe(400);
  });

  it("updates only allowlisted fields scoped to the restaurant", async () => {
    const db = ok(itemRow);
    const { app } = buildTestApp({ staff: STAFF, userDb: db });
    const res = await request(app)
      .patch(url)
      .set(as("manager-token"))
      .send({ pricePaise: 19900, stockQty: 12, isAvailable: false });
    expect(res.status).toBe(200);
    expect(db.log[0].payload).toEqual({ price_paise: 19900, stock_qty: 12, is_available: false });
    expect(db.log[0].filters).toEqual(
      expect.arrayContaining([
        ["id", I],
        ["restaurant_id", R],
      ]),
    );
    for (const bad of [{ restaurantId: IDS.otherRestaurant }, { restaurant_id: R }, {}]) {
      expect((await request(app).patch(url).set(as("manager-token")).send(bad)).status).toBe(400);
    }
  });

  it("returns 404 when RLS hides the item (another restaurant's item)", async () => {
    const { app } = buildTestApp({ staff: STAFF, userDb: ok(null) });
    expect(
      (await request(app).patch(url).set(as("manager-token")).send({ pricePaise: 1 })).status,
    ).toBe(404);
    expect((await request(app).delete(url).set(as("manager-token"))).status).toBe(404);
  });

  it("deletes softly (is_active=false), never a hard delete", async () => {
    const db = ok({ id: I });
    const { app } = buildTestApp({ staff: STAFF, userDb: db });
    expect((await request(app).delete(url).set(as("owner-token"))).status).toBe(204);
    expect(db.log[0]).toMatchObject({ op: "update", payload: { is_active: false } });
  });
});

describe("variants and add-ons", () => {
  const base = `/v1/restaurants/${R}/items/${I}`;

  it("creating a default variant first clears the previous default", async () => {
    const db = fakeDb((s) => ({
      data: s.table === "menu_items" ? { id: I } : { id: "v1", name: "Large" },
      error: null,
    }));
    const { app } = buildTestApp({ staff: STAFF, userDb: db });
    const res = await request(app)
      .post(`${base}/variants`)
      .set(as("manager-token"))
      .send({ name: "Large", pricePaise: 30000, isDefault: true });
    expect(res.status).toBe(201);
    const ops = db.log.map((s) => `${s.table}:${s.op}`);
    expect(ops).toEqual(["menu_items:select", "item_variants:update", "item_variants:insert"]);
    expect(db.log[1].payload).toEqual({ is_default: false });
  });

  it("404s when the item is not in this restaurant", async () => {
    const { app } = buildTestApp({ staff: STAFF, userDb: ok(null) });
    const res = await request(app)
      .post(`${base}/addons`)
      .set(as("manager-token"))
      .send({ name: "Cheese", pricePaise: 2000 });
    expect(res.status).toBe(404);
  });

  it("validates add-on limits and rejects unknown keys", async () => {
    const db = ok({ id: "a1", name: "Cheese" });
    const { app } = buildTestApp({ staff: STAFF, userDb: db });
    const post = (b) => request(app).post(`${base}/addons`).set(as("manager-token")).send(b);
    expect((await post({ name: "Cheese", pricePaise: 2000, maxQty: 50 })).status).toBe(400);
    expect((await post({ name: "Cheese", pricePaise: 2000, itemId: IDS.admin })).status).toBe(400);
    expect((await post({ name: "Cheese", pricePaise: 2000, maxQty: 3 })).status).toBe(201);
  });

  it("customers cannot touch variants/add-ons", async () => {
    const { app } = buildTestApp({ staff: STAFF });
    expect(
      (
        await request(app)
          .post(`${base}/variants`)
          .set(as("customer-token"))
          .send({ name: "x", pricePaise: 1 })
      ).status,
    ).toBe(403);
    expect(
      (await request(app).delete(`${base}/addons/${IDS.target}`).set(as("customer-token"))).status,
    ).toBe(403);
  });
});

describe("bulk import / export", () => {
  const importUrl = `/v1/restaurants/${R}/menu/import`;
  const rowsOf = (n, make) => Array.from({ length: n }, (_, i) => make(i));

  function importDb({ existing = [], categories = [{ id: IDS.target, name: "Starters" }] } = {}) {
    return fakeDb((s) => {
      if (s.table === "categories") return { data: categories, error: null };
      if (s.table === "menu_items" && s.op === "select") return { data: existing, error: null };
      return { data: null, error: null };
    });
  }

  it("requires auth BEFORE parsing a large body, and a staff role", async () => {
    const { app } = buildTestApp({ staff: STAFF });
    const big = {
      rows: rowsOf(300, (i) => ({
        name: `Item ${i}`,
        pricePaise: 100,
        description: "d".repeat(500),
      })),
    };
    expect((await request(app).post(importUrl).send(big)).status).toBe(401);
    expect((await request(app).post(importUrl).set(as("customer-token")).send(big)).status).toBe(
      403,
    );
  });

  it("accepts up to 300 rows (more than the default 100kb limit) for staff", async () => {
    const db = importDb();
    const { app } = buildTestApp({ staff: STAFF, userDb: db });
    const rows = rowsOf(300, (i) => ({
      name: `Item ${i}`,
      pricePaise: 100,
      description: "d".repeat(500),
    }));
    expect(JSON.stringify({ rows }).length).toBeGreaterThan(100 * 1024);
    const res = await request(app).post(importUrl).set(as("manager-token")).send({ rows });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ created: 300, errors: [] });
  });

  it("rejects more than 300 rows, empty imports and unknown keys", async () => {
    const { app } = buildTestApp({ staff: STAFF, userDb: importDb() });
    const post = (b) => request(app).post(importUrl).set(as("manager-token")).send(b);
    expect(
      (await post({ rows: rowsOf(301, (i) => ({ name: `I${i}`, pricePaise: 1 })) })).status,
    ).toBe(400);
    expect((await post({ rows: [] })).status).toBe(400);
    expect(
      (
        await post({
          rows: [{ name: "Ok item", pricePaise: 1 }],
          restaurantId: IDS.otherRestaurant,
        })
      ).status,
    ).toBe(400);
  });

  it("reports bad rows, formula injection, duplicates and unknown categories; inserts the rest", async () => {
    const db = importDb({ existing: [{ name: "Existing Dish" }] });
    const { app } = buildTestApp({ staff: STAFF, userDb: db });
    const rows = [
      { name: "Good Dish", pricePaise: 15000, category: "starters" },
      { name: "=cmd|' /C calc'!A0", pricePaise: 100 },
      { name: "Free Meal", pricePaise: -5 },
      { name: "existing dish", pricePaise: 100 },
      { name: "Good Dish", pricePaise: 100 },
      { name: "Mystery", pricePaise: 100, category: "Nope" },
      { name: "Hacker", pricePaise: 100, restaurantId: IDS.otherRestaurant },
    ];
    const res = await request(app).post(importUrl).set(as("manager-token")).send({ rows });
    expect(res.status).toBe(200);
    expect(res.body.created).toBe(1);
    expect(res.body.errors.map((e) => e.row)).toEqual([2, 3, 4, 5, 6, 7]);
    const insert = db.log.find((s) => s.op === "insert");
    expect(insert.payload).toHaveLength(1);
    expect(insert.payload[0]).toMatchObject({
      restaurant_id: R,
      name: "Good Dish",
      category_id: IDS.target,
      price_paise: 15000,
    });
  });

  it("neutralizes formula-looking text on export", async () => {
    const db = ok([
      {
        name: "=SUM(A1)",
        description: "-2+3",
        price_paise: 100,
        is_veg: true,
        is_available: true,
        stock_qty: null,
        categories: { name: "@x" },
      },
      {
        name: "Normal",
        description: null,
        price_paise: 200,
        is_veg: false,
        is_available: true,
        stock_qty: 4,
        categories: null,
      },
    ]);
    const { app } = buildTestApp({ staff: STAFF, userDb: db });
    const res = await request(app).get(`/v1/restaurants/${R}/menu/export`).set(as("manager-token"));
    expect(res.status).toBe(200);
    expect(res.body.rows[0]).toMatchObject({
      name: "'=SUM(A1)",
      description: "'-2+3",
      category: "'@x",
    });
    expect(res.body.rows[1]).toMatchObject({ name: "Normal", category: null, pricePaise: 200 });
    expect(
      (await request(app).get(`/v1/restaurants/${R}/menu/export`).set(as("customer-token"))).status,
    ).toBe(403);
  });
});
