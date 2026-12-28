import request from "supertest";
import { describe, expect, it } from "vitest";
import { fakeDb } from "./fake-db.js";
import { as, buildTestApp, IDS } from "./helpers.js";

const R = IDS.restaurant;
const STAFF = { [`${IDS.manager}:${R}`]: "store_manager", [`${IDS.owner}:${R}`]: "vendor_owner" };

describe("POST /v1/uploads/auth (signed ImageKit uploads)", () => {
  const send = (app, token, body) =>
    request(app).post("/v1/uploads/auth").set(as(token)).send(body);

  it("requires authentication and a staff role", async () => {
    const { app } = buildTestApp({ staff: STAFF });
    const body = { purpose: "menu_item", restaurantId: R };
    expect((await request(app).post("/v1/uploads/auth").send(body)).status).toBe(401);
    expect((await send(app, "customer-token", body)).status).toBe(403);
    expect((await send(app, "driver-token", body)).status).toBe(403);
  });

  it("signs for staff of THAT restaurant only, with a locked folder", async () => {
    const { app, imagekit } = buildTestApp({ staff: STAFF });
    const ok = await send(app, "manager-token", { purpose: "menu_item", restaurantId: R });
    expect(ok.status).toBe(200);
    expect(ok.body.folder).toBe(`/dibaieat/restaurants/${R}/items`);
    expect(ok.body.maxBytes).toBe(3 * 1024 * 1024);
    // big phone photos are shrunk by the image store before they are kept
    expect(JSON.parse(ok.body.transformation)).toEqual({ pre: "w-1600,h-1600,c-at_max,q-80" });
    expect(ok.body.allowedTypes).toEqual(["image/jpeg", "image/png", "image/webp"]);
    expect(JSON.stringify(ok.body)).not.toMatch(/private/i);
    expect(imagekit.authParams).toHaveBeenCalledTimes(1);

    const other = await send(app, "manager-token", {
      purpose: "menu_item",
      restaurantId: IDS.otherRestaurant,
    });
    expect(other.status).toBe(403);
    expect(imagekit.authParams).toHaveBeenCalledTimes(1); // no token issued
  });

  it("categories/banners need a super admin; scope mismatches are rejected", async () => {
    const { app } = buildTestApp({ staff: STAFF });
    expect((await send(app, "owner-token", { purpose: "banner" })).status).toBe(403);
    const ok = await send(app, "admin-token", { purpose: "banner" });
    expect(ok.status).toBe(200);
    expect(ok.body.folder).toBe("/dibaieat/banners");
    expect((await send(app, "admin-token", { purpose: "banner", restaurantId: R })).status).toBe(
      400,
    );
    expect((await send(app, "owner-token", { purpose: "menu_item" })).status).toBe(400);
    expect((await send(app, "owner-token", { purpose: "../etc", restaurantId: R })).status).toBe(
      400,
    );
    expect(
      (await send(app, "owner-token", { purpose: "menu_item", restaurantId: R, folder: "/x" }))
        .status,
    ).toBe(400);
  });
});

describe("categories", () => {
  const rows = [
    { id: "c1", parent_id: null, name: "Pizza", slug: "pizza", sort_order: 1, is_active: true },
    {
      id: "c2",
      parent_id: "c1",
      name: "Veg Pizza",
      slug: "veg-pizza",
      sort_order: 1,
      is_active: true,
    },
    { id: "c3", parent_id: null, name: "Burgers", slug: "burgers", sort_order: 2, is_active: true },
  ];

  it("returns a two-level tree to any signed-in user via their own token", async () => {
    const { app, getUserClient } = buildTestApp({
      userDb: fakeDb(() => ({ data: rows, error: null })),
    });
    const res = await request(app).get("/v1/categories").set(as("customer-token"));
    expect(res.status).toBe(200);
    expect(getUserClient).toHaveBeenCalledWith("customer-token");
    expect(res.body.categories.map((c) => c.name)).toEqual(["Pizza", "Burgers"]);
    expect(res.body.categories[0].children.map((c) => c.name)).toEqual(["Veg Pizza"]);
    expect((await request(app).get("/v1/categories")).status).toBe(401);
  });

  it("only super admin can create or edit; changes are audited", async () => {
    const created = { id: "c9", name: "Desserts", slug: "desserts" };
    const adminDb = fakeDb(() => ({ data: created, error: null }));
    const { app, calls, imagekit } = buildTestApp({ staff: STAFF, adminDb });
    const body = { name: "Desserts", slug: "desserts", imageFileId: "d".repeat(24) };
    expect(
      (await request(app).post("/v1/admin/categories").set(as("owner-token")).send(body)).status,
    ).toBe(403);
    expect(
      (await request(app).post("/v1/admin/categories").set(as("customer-token")).send(body)).status,
    ).toBe(403);

    const ok = await request(app).post("/v1/admin/categories").set(as("admin-token")).send(body);
    expect(ok.status).toBe(201);
    expect(calls.audit[0]).toMatchObject({ action: "category.created" });
    expect(imagekit.verifyImage).toHaveBeenCalledWith("d".repeat(24), "/dibaieat/categories/");
  });

  it("validates slugs, names and unknown keys", async () => {
    const { app } = buildTestApp({ adminDb: fakeDb(() => ({ data: {}, error: null })) });
    const post = (b) => request(app).post("/v1/admin/categories").set(as("admin-token")).send(b);
    expect((await post({ name: "Ok name", slug: "Bad Slug" })).status).toBe(400);
    expect((await post({ name: "=bad", slug: "ok-slug" })).status).toBe(400);
    expect((await post({ name: "Ok name", slug: "ok-slug", isActive: false })).status).toBe(400);
    const patch = (id, b) =>
      request(app).patch(`/v1/admin/categories/${id}`).set(as("admin-token")).send(b);
    expect((await patch("nope", { name: "Fine name" })).status).toBe(400);
    expect((await patch(IDS.target, { slug: "changed" })).status).toBe(400);
  });
});

describe("banners", () => {
  const body = { title: "Diwali offer", imageFileId: "e".repeat(24) };

  it("lists via the caller's own token (RLS limits to active, in-window banners)", async () => {
    const rows = [
      {
        id: "b1",
        title: "Offer",
        image_url: "https://ik.example.com/x/b.jpg",
        link_type: "none",
        is_active: true,
        badge: "Special Offer",
        headline: "Flat 50% OFF",
        subtitle: null,
        cta_label: null,
      },
    ];
    const { app, getUserClient } = buildTestApp({
      userDb: fakeDb(() => ({ data: rows, error: null })),
    });
    const res = await request(app).get("/v1/banners").set(as("customer-token"));
    expect(res.status).toBe(200);
    expect(getUserClient).toHaveBeenCalledWith("customer-token");
    expect(res.body.banners[0].imageUrl).toBe("https://ik.example.com/x/b.jpg");
    expect(res.body.banners[0]).toMatchObject({
      badge: "Special Offer",
      headline: "Flat 50% OFF",
      subtitle: null,
      ctaLabel: null,
    });
  });

  it("super-admin only; audited; image verified in the banners folder", async () => {
    const adminDb = fakeDb(() => ({ data: { id: "b1", title: "Diwali offer" }, error: null }));
    const { app, calls, imagekit } = buildTestApp({ staff: STAFF, adminDb });
    expect(
      (await request(app).post("/v1/admin/banners").set(as("owner-token")).send(body)).status,
    ).toBe(403);
    const ok = await request(app).post("/v1/admin/banners").set(as("admin-token")).send(body);
    expect(ok.status).toBe(201);
    expect(calls.audit[0]).toMatchObject({ action: "banner.created" });
    expect(imagekit.verifyImage).toHaveBeenCalledWith("e".repeat(24), "/dibaieat/banners/");
    const del = await request(app).delete(`/v1/admin/banners/${IDS.target}`).set(as("admin-token"));
    expect(del.status).toBe(204);
    expect(calls.audit[1]).toMatchObject({ action: "banner.deleted" });
  });

  it("validates links, dates and image ids", async () => {
    const { app } = buildTestApp({ adminDb: fakeDb(() => ({ data: {}, error: null })) });
    const post = (b) => request(app).post("/v1/admin/banners").set(as("admin-token")).send(b);
    expect((await post({ ...body, linkType: "restaurant" })).status).toBe(400); // missing linkId
    expect((await post({ ...body, linkType: "javascript" })).status).toBe(400);
    expect((await post({ ...body, imageFileId: "https://evil.example/x.png" })).status).toBe(400);
    expect(
      (await post({ ...body, startsAt: "2026-12-02T00:00:00Z", endsAt: "2026-12-01T00:00:00Z" }))
        .status,
    ).toBe(400);
    expect((await post({ ...body, imageUrl: "https://evil.example/x.png" })).status).toBe(400);
    expect((await post({ ...body, linkType: "restaurant", linkId: R })).status).toBe(201);
  });

  it("accepts short offer text and rejects long or non-text values", async () => {
    const { app } = buildTestApp({ adminDb: fakeDb(() => ({ data: {}, error: null })) });
    const post = (b) => request(app).post("/v1/admin/banners").set(as("admin-token")).send(b);
    const offer = {
      badge: "Special Offer",
      headline: "Flat 50% OFF",
      subtitle: "On a first order",
    };
    expect((await post({ ...body, ...offer, ctaLabel: "Order Now" })).status).toBe(201);
    expect((await post({ ...body, headline: "x".repeat(41) })).status).toBe(400);
    expect((await post({ ...body, ctaLabel: "x".repeat(21) })).status).toBe(400);
    expect((await post({ ...body, subtitle: 5 })).status).toBe(400);
    expect((await post({ ...body, headline: "" })).status).toBe(400);
  });
});
