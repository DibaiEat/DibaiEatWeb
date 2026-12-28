import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { fakeDb } from "./fake-db.js";
import { as, buildTestApp, IDS } from "./helpers.js";

const R = IDS.restaurant;
const ok = (data) => fakeDb(() => ({ data, error: null }));

const addressBody = {
  contactName: "Asha",
  contactPhone: "+919876543210",
  line1: "12 Test Lane",
  city: "Pune",
  pincode: "411001",
  latitude: 18.5,
  longitude: 73.8,
};
const addressRow = {
  id: IDS.target,
  label: "home",
  contact_name: "Asha",
  contact_phone: "+919876543210",
  line1: "12 Test Lane",
  city: "Pune",
  pincode: "411001",
  latitude: 18.5,
  longitude: 73.8,
  is_default: true,
};

describe("addresses", () => {
  it("makes the first address the default and always uses the caller's id", async () => {
    const db = fakeDb((s) => ({ data: s.single ? addressRow : [], error: null }));
    const { app } = buildTestApp({ userDb: db });
    const res = await request(app)
      .post("/v1/addresses")
      .set(as("customer-token"))
      .send(addressBody);
    expect(res.status).toBe(201);
    const insert = db.log.find((s) => s.op === "insert");
    expect(insert.payload).toMatchObject({ user_id: IDS.customer, is_default: true });
    // the previous default is cleared before the new one is written
    expect(db.log.map((s) => s.op)).toEqual(["select", "update", "insert"]);
  });

  it("cannot be created for another user or with bad data", async () => {
    const { app } = buildTestApp({ userDb: ok(addressRow) });
    const post = (b) => request(app).post("/v1/addresses").set(as("customer-token")).send(b);
    expect((await post({ ...addressBody, userId: IDS.admin })).status).toBe(400);
    expect((await post({ ...addressBody, user_id: IDS.admin })).status).toBe(400);
    expect((await post({ ...addressBody, contactPhone: "12345" })).status).toBe(400);
    expect((await post({ ...addressBody, latitude: 123 })).status).toBe(400);
    expect((await post({ ...addressBody, line1: "x" })).status).toBe(400);
    // the labels the app offers: Home, College, Office (stored as "work"), Other
    expect((await post({ ...addressBody, label: "college" })).status).toBe(201);
    expect((await post({ ...addressBody, label: "office" })).status).toBe(400);
  });

  it("updates only own addresses (RLS hides others) and rejects privileged fields", async () => {
    const { app } = buildTestApp({ userDb: ok(null) });
    const patch = (b) =>
      request(app).patch(`/v1/addresses/${IDS.target}`).set(as("customer-token")).send(b);
    expect((await patch({ city: "Mumbai" })).status).toBe(404);
    expect((await patch({ userId: IDS.admin })).status).toBe(400);
    expect((await patch({})).status).toBe(400);
    expect(
      (await request(app).delete(`/v1/addresses/${IDS.target}`).set(as("customer-token"))).status,
    ).toBe(404);
    expect((await request(app).get("/v1/addresses")).status).toBe(401);
  });
});

describe("favorites", () => {
  it("adding twice is idempotent, ids are validated", async () => {
    const dup = fakeDb(() => ({ data: null, error: { code: "23505" } }));
    const { app } = buildTestApp({ userDb: dup });
    expect(
      (await request(app).put(`/v1/favorites/restaurants/${R}`).set(as("customer-token"))).status,
    ).toBe(204);
    expect(
      (await request(app).put("/v1/favorites/restaurants/nope").set(as("customer-token"))).status,
    ).toBe(400);
    const db = ok(null);
    const { app: app2 } = buildTestApp({ userDb: db });
    await request(app2).put(`/v1/favorites/items/${IDS.item}`).set(as("customer-token"));
    expect(db.log[0].payload).toEqual({ user_id: IDS.customer, item_id: IDS.item });
  });

  it("lists restaurants and dishes", async () => {
    const rows = [
      {
        id: "f1",
        restaurant_id: R,
        restaurants: { id: R, name: "Spice", slug: "spice", cuisines: ["indian"], is_open: true },
        menu_items: null,
      },
      {
        id: "f2",
        item_id: IDS.item,
        restaurants: null,
        menu_items: { id: IDS.item, name: "Tikka", price_paise: 24900, restaurant_id: R },
      },
    ];
    const { app } = buildTestApp({ userDb: ok(rows) });
    const res = await request(app).get("/v1/favorites").set(as("customer-token"));
    expect(res.body.restaurants[0].name).toBe("Spice");
    expect(res.body.restaurants[0]).toHaveProperty("coverUrl"); // the photo for the favourites list
    expect(res.body.items[0]).toMatchObject({ name: "Tikka", pricePaise: 24900 });
  });
});

describe("search", () => {
  it("validates the query and matches user text literally (no filter injection)", async () => {
    const db = ok([]);
    const { app } = buildTestApp({ userDb: db });
    const get = (q) => request(app).get("/v1/search").set(as("customer-token")).query({ q });
    expect((await get("a")).status).toBe(400);
    expect((await get("x".repeat(61))).status).toBe(400);
    expect(
      (
        await request(app)
          .get("/v1/search")
          .set(as("customer-token"))
          .query({ q: "pizza", extra: "1" })
      ).status,
    ).toBe(400);

    const nasty = "50%_off),status.eq.suspended";
    expect((await get(nasty)).status).toBe(200);
    const patterns = db.log.flatMap((s) =>
      s.filters.filter(([c]) => c.endsWith("ilike")).map(([, v]) => v),
    );
    expect(patterns).toHaveLength(3);
    for (const p of patterns) expect(p).toBe("%50\\%\\_off),status.eq.suspended%");
  });

  it("returns restaurants, dishes and categories", async () => {
    const db = fakeDb((s) => {
      if (s.table === "restaurants")
        return { data: [{ id: R, name: "Pizza Hub", status: "active" }], error: null };
      if (s.table === "menu_items") {
        return {
          data: [
            {
              id: IDS.item,
              name: "Pizza",
              price_paise: 9900,
              restaurant_id: R,
              restaurants: { id: R, name: "Pizza Hub", is_open: true },
            },
          ],
          error: null,
        };
      }
      return { data: [{ id: "c1", parent_id: null, name: "Pizza", slug: "pizza" }], error: null };
    });
    const { app } = buildTestApp({ userDb: db });
    const res = await request(app)
      .get("/v1/search")
      .set(as("customer-token"))
      .query({ q: "pizza" });
    expect(res.body.restaurants[0].name).toBe("Pizza Hub");
    expect(res.body.items[0].restaurant.name).toBe("Pizza Hub");
    expect(res.body.categories[0].slug).toBe("pizza");
  });

  it("with a location finds only restaurants (and their dishes) that deliver there", async () => {
    const place = (id, name, latitude, longitude, is_open = true) => ({
      id,
      name,
      status: "active",
      is_open,
      latitude,
      longitude,
    });
    const near = { ...place("r1", "Near", 18.505, 73.805), cuisines: ["Wood-fired Pizza"] };
    const shut = place("r2", "Shut Pizza House", 18.501, 73.801, false);
    const thali = place("r4", "Thali only", 18.502, 73.802);
    const corner = place("r3", "Corner of the square", 18.588, 73.893); // in the box, over 10 km away
    const dish = (id, restaurants, over = {}) => ({
      id,
      name: "Margherita", // found through its category, its name does not say "pizza"
      price_paise: 20000,
      is_available: true,
      stock_qty: null,
      restaurants,
      ...over,
    });
    const db = fakeDb((s) => {
      if (s.table === "restaurants") return { data: [corner, shut, near, thali], error: null };
      if (s.table === "categories")
        return s.filters.some(([c]) => c === "parent_id")
          ? { data: [{ id: "c-sub" }], error: null }
          : { data: [{ id: "c-pizza", name: "Pizza" }], error: null };
      if (s.table === "menu_items" && s.filters.some(([c]) => c === "name ilike"))
        return { data: [dish("d-shut", shut)], error: null };
      if (s.table === "menu_items")
        return {
          data: [
            dish("d-corner", corner),
            dish("d-shut", shut),
            dish("d-near", near, {
              item_variants: [
                { price_paise: 45000, is_available: true },
                { price_paise: 30000, is_available: true },
              ],
            }),
            dish("d-sold-out", near, { stock_qty: 0 }),
          ],
          error: null,
        };
      return { data: [], error: null };
    });
    const { app } = buildTestApp({
      userDb: db,
      rpc: vi.fn(async () => ({ data: [{ restaurant_id: "r2", dish_count: 4 }], error: null })),
    });
    const get = (query) => request(app).get("/v1/search").set(as("customer-token")).query(query);
    const res = await get({ q: "pizza", lat: 18.5, lng: 73.8 });
    expect(res.status).toBe(200);
    expect(res.body.restaurants.map((r) => r.name)).toEqual(["Shut Pizza House", "Near"]); // Near has no menu yet
    expect(res.body.restaurants[1]).toMatchObject({ deliveryFeePaise: 2500, hasMenu: false });
    expect(res.body.items.map((i) => i.id)).toEqual(["d-near", "d-sold-out", "d-shut"]);
    expect(res.body.items[0]).toMatchObject({ pricePaise: 30000, hasVariants: true });
    expect(res.body.items[1]).toMatchObject({ isAvailable: false, hasVariants: false });
    const filed = db.log.findLast((s) => s.table === "menu_items");
    expect(filed.filters).toContainEqual(["category_id", ["c-pizza", "c-sub"]]);
    const columns = (table) => db.log.find((s) => s.table === table).filters.map(([c]) => c);
    expect(columns("restaurants")).toContain("latitude>=");
    expect(columns("menu_items")).toContain("restaurants.latitude>=");
    // half a location or an impossible one is refused
    expect((await get({ q: "pizza", lat: 18.5 })).status).toBe(400);
    expect((await get({ q: "pizza", lat: 95, lng: 73 })).status).toBe(400);
  });

  it("recent searches: lowercased, re-search moves to top, own rows only", async () => {
    const db = ok([]);
    const { app } = buildTestApp({ userDb: db });
    const res = await request(app)
      .post("/v1/search/history")
      .set(as("customer-token"))
      .send({ query: "Pizza" });
    expect(res.status).toBe(204);
    expect(db.log.map((s) => s.op)).toEqual(["delete", "insert"]);
    expect(db.log[1].payload).toEqual({ user_id: IDS.customer, query: "pizza" });
    expect(
      (await request(app).post("/v1/search/history").set(as("customer-token")).send({ query: "p" }))
        .status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .post("/v1/search/history")
          .set(as("customer-token"))
          .send({ query: "pizza", userId: IDS.admin })
      ).status,
    ).toBe(400);
    expect((await request(app).delete("/v1/search/history").set(as("customer-token"))).status).toBe(
      204,
    );
  });
});

describe("discovery", () => {
  const near = (id, name, lat, lng, open = true) => ({
    id,
    name,
    slug: name.toLowerCase(),
    status: "active",
    is_open: open,
    latitude: lat,
    longitude: lng,
    cuisines: [],
  });
  const rows = [
    near("r-closed", "Closed", 18.501, 73.801, false),
    near("r-far", "Far", 18.55, 73.85),
    near("r-near", "Near", 18.505, 73.805),
    near("r-outside", "Outside", 19.5, 73.8),
  ];

  it("requires a location and validates paging", async () => {
    const { app } = buildTestApp({ userDb: ok(rows) });
    const get = (q) => request(app).get("/v1/restaurants").set(as("customer-token")).query(q);
    expect((await get({})).status).toBe(400);
    expect((await get({ lat: 95, lng: 73 })).status).toBe(400);
    expect((await get({ lat: 18.5, lng: 73.8, limit: 500 })).status).toBe(400);
    expect((await get({ lat: 18.5, lng: 73.8, evil: "1" })).status).toBe(400);
  });

  it("returns open restaurants first, nearest first, inside the delivery radius, with fees", async () => {
    const db = ok(rows);
    const { app } = buildTestApp({ userDb: db });
    const res = await request(app)
      .get("/v1/restaurants")
      .set(as("customer-token"))
      .query({ lat: 18.5, lng: 73.8, q: "50%_x" });
    expect(res.status).toBe(200);
    expect(res.body.restaurants.map((r) => r.name)).toEqual(["Near", "Far", "Closed"]);
    expect(res.body.restaurants[0]).toMatchObject({
      distanceKm: expect.any(Number),
      deliveryFeePaise: 2500,
    });
    expect(res.body.restaurants.find((r) => r.name === "Outside")).toBeUndefined();
    const f = db.log[0].filters;
    expect(f).toEqual(
      expect.arrayContaining([
        ["status", "active"],
        ["name ilike", "%50\\%\\_x%"],
      ]),
    );
    expect(f.some(([c]) => c === "latitude>=")).toBe(true); // bounding box applied in SQL
  });

  const stat = (id, over = {}) => ({
    restaurant_id: id,
    dish_count: 1,
    available_count: 1,
    veg_count: 1,
    deal_count: 0,
    best_deal_percent: 0,
    avg_price_paise: 10000,
    ...over,
  });
  /** The server's database functions, answering the menu statistics. */
  const menus = (stats, popular = []) =>
    vi.fn(async (name) => ({
      data: { restaurant_menu_stats: stats, popular_restaurants: popular }[name] ?? [],
      error: null,
    }));

  it("the nearby list adds menu facts: has a menu, deals, pure veg, average price, created date", async () => {
    const rpc = menus(
      [
        stat("r-a", {
          dish_count: 3,
          available_count: 3,
          veg_count: 3,
          deal_count: 2,
          best_deal_percent: 33,
          avg_price_paise: 12667,
        }),
        stat("r-b", { dish_count: 2, available_count: 2, veg_count: 1 }),
        stat("r-d", { available_count: 0, veg_count: 0, avg_price_paise: null }), // all sold out
      ],
      [
        { restaurant_id: "r-a", order_count: 3 },
        { restaurant_id: "r-b", order_count: 8 },
      ],
    );
    const db = fakeDb(() => ({
      data: [
        near("r-c", "C", 18.501, 73.801), // nearest and open, but nothing on the menu yet
        { ...near("r-a", "A", 18.505, 73.805), created_at: "2026-12-01T00:00:00Z" },
        near("r-b", "B", 18.506, 73.806, false),
        near("r-d", "D", 18.508, 73.808),
        near("r-out", "Out", 19.5, 73.8),
      ],
      error: null,
    }));
    const { app } = buildTestApp({ userDb: db, rpc });
    const res = await request(app)
      .get("/v1/restaurants")
      .set(as("customer-token"))
      .query({ lat: 18.5, lng: 73.8 });
    // open with a menu first, then closed, then those with no menu yet
    expect(res.body.restaurants.map((r) => r.name)).toEqual(["A", "D", "B", "C"]);
    const by = Object.fromEntries(res.body.restaurants.map((r) => [r.name, r]));
    expect(by.A).toMatchObject({
      hasMenu: true,
      hasOffers: true,
      bestDealPercent: 33,
      isPureVeg: true,
      avgPricePaise: 12667,
      createdAt: "2026-12-01T00:00:00Z",
    });
    expect(by.B).toMatchObject({
      hasMenu: true,
      hasOffers: false,
      bestDealPercent: 0,
      isPureVeg: false,
      avgPricePaise: 10000,
    });
    // sold out for now: it still has a menu
    expect(by.D).toMatchObject({ hasMenu: true, isPureVeg: false, avgPricePaise: null });
    // no dishes at all: not "pure veg", no price
    expect(by.C).toMatchObject({
      hasMenu: false,
      hasOffers: false,
      isPureVeg: false,
      avgPricePaise: null,
    });
    // most delivered orders first; a restaurant without one has no place
    expect(by.B.popularRank).toBe(1);
    expect(by.A.popularRank).toBe(2);
    expect(by.C.popularRank).toBeNull();
    expect(JSON.stringify(res.body)).not.toMatch(/order_?count/i); // the numbers stay here
    // only the restaurants that deliver here are counted
    const asked = { p_restaurant_ids: ["r-c", "r-a", "r-b", "r-d"] };
    expect(rpc.mock.calls).toEqual([
      ["restaurant_menu_stats", asked],
      ["popular_restaurants", asked],
    ]);
  });

  it("says whether one restaurant delivers to a point, how far it is and what that costs", async () => {
    const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    let row = { latitude: 18.505, longitude: 73.805 };
    const db = fakeDb(() => ({ data: row, error: null }));
    const { app, getUserClient } = buildTestApp({ userDb: db });
    const get = (query, rid = id) =>
      request(app).get(`/v1/restaurants/${rid}/delivery`).set(as("customer-token")).query(query);
    const here = { lat: 18.5, lng: 73.8 };
    expect((await get(here)).body).toEqual({
      delivers: true,
      distanceKm: 0.8,
      deliveryFeePaise: 2500,
    });
    expect(getUserClient).toHaveBeenCalledWith("customer-token"); // RLS applies
    expect((await get({ lat: 19.5, lng: 73.8 })).body).toMatchObject({
      delivers: false,
      deliveryFeePaise: null,
    });
    expect((await get({})).status).toBe(400);
    expect((await get(here, "nope")).status).toBe(400);
    row = null;
    expect((await get(here)).status).toBe(404);
  });

  it("home puts the most ordered dishes first and marks them as trending", async () => {
    const item = (id, over = {}) => ({
      id,
      restaurant_id: "r1",
      name: id,
      price_paise: 100,
      ...over,
    });
    const db = fakeDb((s) => {
      if (s.table === "restaurants")
        return { data: [near("r1", "Near", 18.505, 73.805)], error: null };
      if (s.table !== "menu_items") return { data: [], error: null };
      return s.filters.some(([c]) => c === "id")
        ? { data: [item("second"), item("first")], error: null }
        : { data: [item("rated", { rating_count: 9 }), item("second")], error: null };
    });
    const rpc = vi.fn(async (name) => ({
      data:
        name === "restaurant_menu_stats"
          ? [stat("r1")]
          : name === "popular_items"
            ? [
                { item_id: "first", sold: 9 },
                { item_id: "second", sold: 4 },
                { item_id: "gone", sold: 2 }, // no longer on the menu
              ]
            : [],
      error: null,
    }));
    const { app } = buildTestApp({ userDb: db, rpc });
    const res = await request(app)
      .get("/v1/home")
      .set(as("customer-token"))
      .query({ lat: 18.5, lng: 73.8 });
    expect(res.body.dishes.map((d) => [d.id, d.trending])).toEqual([
      ["first", true],
      ["second", true],
      ["rated", false],
    ]);
  });

  it("home bundles banners, categories, restaurants and currency", async () => {
    const db = fakeDb((s) => {
      if (s.table === "restaurants")
        return { data: [near("r1", "Near", 18.505, 73.805)], error: null };
      return { data: [], error: null };
    });
    const { app } = buildTestApp({ userDb: db });
    const res = await request(app)
      .get("/v1/home")
      .set(as("customer-token"))
      .query({ lat: 18.5, lng: 73.8 });
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual([
      "banners",
      "categories",
      "currency",
      "dishes",
      "restaurants",
    ]);
    expect(res.body.currency.code).toBe("INR");
    expect((await request(app).get("/v1/home").set(as("customer-token"))).status).toBe(400);
  });

  it("home lists orderable dishes of OPEN nearby restaurants only", async () => {
    const db = fakeDb((s) => {
      if (s.table === "restaurants")
        return {
          data: [
            near("r-open", "Open Place", 18.505, 73.805),
            near("r-shut", "Shut", 18.501, 73.801, false),
          ],
          error: null,
        };
      if (s.table === "menu_items")
        return {
          data: [
            {
              id: "i1",
              restaurant_id: "r-open",
              name: "Burger",
              price_paise: 9900,
              mrp_paise: 14900,
              image_url: null,
              is_veg: true,
              rating_avg: "4.5",
              rating_count: 12,
            },
            {
              id: "i2",
              restaurant_id: "r-open",
              name: "Fries",
              price_paise: 7900,
              image_url: null,
              is_veg: true,
              rating_avg: null,
              rating_count: null,
            },
            {
              id: "i3",
              restaurant_id: "r-open",
              name: "Pizza", // sold in sizes: the base price is never what it costs
              price_paise: 20000,
              mrp_paise: 25000,
              image_url: null,
              is_veg: true,
              item_variants: [
                { price_paise: 25000, is_available: false },
                { price_paise: 30000, is_available: true },
                { price_paise: 45000, is_available: true },
              ],
            },
            {
              id: "i4",
              restaurant_id: "r-open",
              name: "Every size switched off",
              price_paise: 100,
              item_variants: [{ price_paise: 100, is_available: false }],
            },
          ],
          error: null,
        };
      return { data: [], error: null };
    });
    const { app } = buildTestApp({
      userDb: db,
      rpc: menus([stat("r-open"), stat("r-shut")]),
    });
    const res = await request(app)
      .get("/v1/home")
      .set(as("customer-token"))
      .query({ lat: 18.5, lng: 73.8 });
    expect(res.status).toBe(200);
    expect(res.body.dishes).toEqual([
      {
        id: "i1",
        trending: false,
        restaurantId: "r-open",
        restaurantName: "Open Place",
        name: "Burger",
        pricePaise: 9900,
        mrpPaise: 14900,
        hasVariants: false,
        imageUrl: null,
        isVeg: true,
        rating: 4.5,
        ratingCount: 12,
      },
      {
        id: "i2",
        trending: false,
        restaurantId: "r-open",
        restaurantName: "Open Place",
        name: "Fries",
        pricePaise: 7900,
        mrpPaise: null,
        hasVariants: false,
        imageUrl: null,
        isVeg: true,
        rating: null,
        ratingCount: 0,
      },
      expect.objectContaining({
        id: "i3",
        pricePaise: 30000, // the cheapest size that can be ordered
        mrpPaise: null,
        hasVariants: true,
      }),
    ]);
    const q = db.log.find((s) => s.table === "menu_items");
    expect(q.filters).toEqual(
      expect.arrayContaining([
        ["restaurant_id", ["r-open"]], // the closed restaurant is not asked about
        ["is_active", true],
        ["is_available", true],
        ["or", "stock_qty.is.null,stock_qty.gt.0"],
      ]),
    );
  });

  it("home shows no dishes (and asks for none) when every nearby restaurant is closed", async () => {
    const db = fakeDb((s) =>
      s.table === "restaurants"
        ? { data: [near("r-shut", "Shut", 18.501, 73.801, false)], error: null }
        : { data: [], error: null },
    );
    const { app } = buildTestApp({ userDb: db });
    const res = await request(app)
      .get("/v1/home")
      .set(as("customer-token"))
      .query({ lat: 18.5, lng: 73.8 });
    expect(res.body.dishes).toEqual([]);
    expect(db.log.some((s) => s.table === "menu_items")).toBe(false);
  });
});
