import request from "supertest";
import { describe, expect, it } from "vitest";
import { fakeDb } from "./fake-db.js";
import { as, buildTestApp, IDS } from "./helpers.js";

const R = IDS.restaurant;
const STAFF = {
  [`${IDS.owner}:${R}`]: "vendor_owner",
  [`${IDS.manager}:${R}`]: "store_manager",
};

const newRestaurant = {
  ownerEmail: "Owner@Example.com",
  name: "Spice Garden",
  slug: "spice-garden",
  addressLine: "12 MG Road",
  city: "Bengaluru",
  latitude: 12.97,
  longitude: 77.59,
};

describe("POST /v1/admin/restaurants (onboarding)", () => {
  it("is super-admin only", async () => {
    const { app } = buildTestApp({ staff: STAFF });
    for (const t of ["customer-token", "owner-token", "manager-token", "driver-token"]) {
      expect(
        (await request(app).post("/v1/admin/restaurants").set(as(t)).send(newRestaurant)).status,
      ).toBe(403);
    }
    expect((await request(app).post("/v1/admin/restaurants").send(newRestaurant)).status).toBe(401);
  });

  it("provisions the owner, creates the restaurant as 'pending' and audits it", async () => {
    const { app, admin, calls, adminDb } = buildTestApp();
    const res = await request(app)
      .post("/v1/admin/restaurants")
      .set(as("admin-token"))
      .send(newRestaurant);
    expect(res.status).toBe(201);
    expect(res.body.status).toBe("pending");
    expect(admin.auth.admin.createUser).toHaveBeenCalledWith({
      email: "owner@example.com",
      email_confirm: true,
      app_metadata: { role: "vendor_owner" },
    });
    expect(calls.audit[0]).toMatchObject({ actor_id: IDS.admin, action: "restaurant.created" });
    const tables = adminDb.log.map((s) => `${s.table}:${s.op}`);
    expect(tables).toEqual(["restaurants:insert", "restaurant_staff:insert"]);
  });

  it("never turns a driver or super admin account into a restaurant owner", async () => {
    for (const role of ["driver", "super_admin"]) {
      const db = fakeDb();
      db.rpc = async () => ({ data: [{ id: IDS.target, role }], error: null });
      const { app, calls } = buildTestApp({ adminDb: db });
      const res = await request(app)
        .post("/v1/admin/restaurants")
        .set(as("admin-token"))
        .send(newRestaurant);
      expect(res.status).toBe(409);
      expect(calls.updateUser).toHaveLength(0);
    }
  });

  it("rejects bad slugs, unknown keys and a client-chosen status", async () => {
    const { app } = buildTestApp();
    const post = (b) => request(app).post("/v1/admin/restaurants").set(as("admin-token")).send(b);
    expect((await post({ ...newRestaurant, slug: "Bad Slug!" })).status).toBe(400);
    expect((await post({ ...newRestaurant, status: "active" })).status).toBe(400);
    expect((await post({ ...newRestaurant, latitude: 999 })).status).toBe(400);
    expect((await post({ ...newRestaurant, ownerEmail: "nope" })).status).toBe(400);
  });
});

describe("PUT /v1/admin/restaurants/:id/status", () => {
  it("only super admin can approve/suspend, and it is audited", async () => {
    const db = fakeDb((s) =>
      s.op === "select"
        ? { data: { id: R, status: "pending" }, error: null }
        : { data: null, error: null },
    );
    const { app, calls } = buildTestApp({ adminDb: db });
    const url = `/v1/admin/restaurants/${R}/status`;
    expect(
      (await request(app).put(url).set(as("owner-token")).send({ status: "active" })).status,
    ).toBe(403);
    const ok = await request(app).put(url).set(as("admin-token")).send({ status: "active" });
    expect(ok.status).toBe(200);
    expect(calls.audit[0]).toMatchObject({
      action: "restaurant.status_changed",
      metadata: { from: "pending", to: "active" },
    });
    expect(
      (await request(app).put(url).set(as("admin-token")).send({ status: "hacked" })).status,
    ).toBe(400);
  });
});

describe("PATCH /v1/restaurants/:id (staff edit)", () => {
  const updatedRow = { id: R, name: "New name", is_open: true };
  const userDb = () =>
    fakeDb((s) =>
      s.op === "update" ? { data: updatedRow, error: null } : { data: null, error: null },
    );

  it("lets staff edit allowlisted fields through the user-scoped client", async () => {
    const db = userDb();
    const { app, getUserClient } = buildTestApp({ staff: STAFF, userDb: db });
    const res = await request(app)
      .patch(`/v1/restaurants/${R}`)
      .set(as("manager-token"))
      .send({ name: "New name", isOpen: true });
    expect(res.status).toBe(200);
    expect(getUserClient).toHaveBeenCalledWith("manager-token");
    expect(db.log[0].payload).toEqual({ name: "New name", is_open: true });
  });

  it("saves weekly opening hours, takes them away, and refuses anything else", async () => {
    const db = userDb();
    const { app } = buildTestApp({ staff: STAFF, userDb: db });
    const patch = (openingHours) =>
      request(app).patch(`/v1/restaurants/${R}`).set(as("owner-token")).send({ openingHours });
    const week = [null, ...Array(6).fill(["09:00", "22:30"])];
    expect((await patch(week)).status).toBe(200);
    expect(db.log[0].payload).toEqual({ opening_hours: week });
    expect((await patch(null)).status).toBe(200);
    expect(db.log.at(-1).payload).toEqual({ opening_hours: null });
    for (const bad of [
      [],
      week.slice(1),
      [...week, null],
      week.with(1, ["9:00", "22:30"]),
      week.with(1, ["09:00", "24:30"]),
      week.with(1, ["09:00"]),
      "always",
    ])
      expect((await patch(bad)).status).toBe(400);
  });

  it("cannot change status, slug or id (privileged columns)", async () => {
    const { app } = buildTestApp({ staff: STAFF, userDb: userDb() });
    for (const body of [
      { status: "active" },
      { slug: "mine" },
      { id: R },
      { ownerId: IDS.admin },
    ]) {
      expect(
        (await request(app).patch(`/v1/restaurants/${R}`).set(as("owner-token")).send(body)).status,
      ).toBe(400);
    }
  });

  it("blocks customers and staff of a DIFFERENT restaurant", async () => {
    const db = userDb();
    const { app, imagekit } = buildTestApp({ staff: STAFF, userDb: db });
    const url = `/v1/restaurants/${IDS.otherRestaurant}`;
    expect(
      (await request(app).patch(url).set(as("customer-token")).send({ name: "Hack" })).status,
    ).toBe(403);
    const other = await request(app)
      .patch(url)
      .set(as("manager-token"))
      .send({ name: "Hack", logoFileId: "a".repeat(24) });
    expect(other.status).toBe(403);
    expect(imagekit.verifyImage).not.toHaveBeenCalled(); // no external calls before authorization
    expect(db.log).toHaveLength(0);
  });

  it("verifies attached images against the restaurant's own folder", async () => {
    const { app, imagekit } = buildTestApp({ staff: STAFF, userDb: userDb() });
    await request(app)
      .patch(`/v1/restaurants/${R}`)
      .set(as("owner-token"))
      .send({ logoFileId: "b".repeat(24) });
    expect(imagekit.verifyImage).toHaveBeenCalledWith(
      "b".repeat(24),
      `/dibaieat/restaurants/${R}/logo/`,
    );
  });

  it("returns 404 when RLS hides the row and 403 on an RLS error", async () => {
    const { app } = buildTestApp({
      staff: STAFF,
      userDb: fakeDb(() => ({ data: null, error: null })),
    });
    expect(
      (
        await request(app)
          .patch(`/v1/restaurants/${R}`)
          .set(as("owner-token"))
          .send({ name: "Zed" })
      ).status,
    ).toBe(404);

    const { app: app2 } = buildTestApp({
      staff: STAFF,
      userDb: fakeDb(() => ({ data: null, error: { code: "42501" } })),
    });
    expect(
      (
        await request(app2)
          .patch(`/v1/restaurants/${R}`)
          .set(as("owner-token"))
          .send({ name: "Zed" })
      ).status,
    ).toBe(403);
  });
});

describe("staff management", () => {
  const staffUrl = `/v1/restaurants/${R}/staff`;

  it("only the owner (or super admin) can add a store manager", async () => {
    const { app } = buildTestApp({ staff: STAFF });
    const body = { email: "New.Manager@example.com" };
    expect((await request(app).post(staffUrl).set(as("manager-token")).send(body)).status).toBe(
      403,
    );
    expect((await request(app).post(staffUrl).set(as("customer-token")).send(body)).status).toBe(
      403,
    );
    const otherOwner = await request(app)
      .post(`/v1/restaurants/${IDS.otherRestaurant}/staff`)
      .set(as("owner-token"))
      .send(body);
    expect(otherOwner.status).toBe(403);

    const ok = await request(app).post(staffUrl).set(as("owner-token")).send(body);
    expect(ok.status).toBe(201);
    expect(ok.body.staff.staffRole).toBe("store_manager");
  });

  it("audits additions and refuses to promote a driver to manager", async () => {
    const { app, calls } = buildTestApp({ staff: STAFF });
    await request(app).post(staffUrl).set(as("owner-token")).send({ email: "m2@example.com" });
    expect(calls.audit[0]).toMatchObject({ action: "restaurant.staff_added", target_id: R });

    const db = fakeDb();
    db.rpc = async () => ({ data: [{ id: IDS.driver, role: "driver" }], error: null });
    const { app: app2 } = buildTestApp({ staff: STAFF, adminDb: db });
    // adminDb is replaced, so authorise the owner via a super admin instead.
    expect(
      (await request(app2).post(staffUrl).set(as("admin-token")).send({ email: "d@example.com" }))
        .status,
    ).toBe(409);
  });

  it("the owner cannot be removed; managers can be, by the owner only", async () => {
    const { app } = buildTestApp({ staff: STAFF });
    expect(
      (await request(app).delete(`${staffUrl}/${IDS.owner}`).set(as("owner-token"))).status,
    ).toBe(400);
    expect(
      (await request(app).delete(`${staffUrl}/${IDS.manager}`).set(as("manager-token"))).status,
    ).toBe(403);
    expect(
      (await request(app).delete(`${staffUrl}/${IDS.manager}`).set(as("owner-token"))).status,
    ).toBe(204);
  });

  it("shows emails to the owner, but not to a manager", async () => {
    const people = [
      { user_id: IDS.owner, staff_role: "vendor_owner", created_at: "2026-01-01" },
      { user_id: IDS.manager, staff_role: "store_manager", created_at: "2026-01-02" },
    ];
    const adminDb = fakeDb((s) => {
      if (s.table !== "restaurant_staff") return { data: [], error: null };
      const uid = s.filters.find(([c]) => c === "user_id")?.[1];
      return { data: uid ? people.find((p) => p.user_id === uid) : people, error: null };
    });
    const { app } = buildTestApp({
      adminDb,
      targetUser: { id: IDS.manager, email: "m@example.com" },
    });
    const list = async (token) =>
      (await request(app).get(staffUrl).set(as(token)).expect(200)).body.staff.map((p) => p.email);
    expect(await list("owner-token")).toEqual(["m@example.com", "m@example.com"]);
    expect(await list("manager-token")).toEqual([null, null]);
  });

  it("a manager removed from their last restaurant loses the staff role; others keep theirs", async () => {
    const removed = async ({ stillWorks, role }) => {
      const adminDb = fakeDb((s) => {
        if (s.table !== "restaurant_staff" || s.op !== "select") return { data: null, error: null };
        if (s.filters.some(([c]) => c === "restaurant_id"))
          return { data: { staff_role: "store_manager" }, error: null };
        return { data: stillWorks ? [{ restaurant_id: IDS.otherRestaurant }] : [], error: null };
      });
      const targetUser = { id: IDS.manager, app_metadata: { role, provider: "email" } };
      const { app, calls } = buildTestApp({ adminDb, targetUser });
      await request(app).delete(`${staffUrl}/${IDS.manager}`).set(as("admin-token")).expect(204);
      return calls.updateUser;
    };
    expect(await removed({ stillWorks: false, role: "store_manager" })).toEqual([
      { id: IDS.manager, attrs: { app_metadata: { role: "customer", provider: "email" } } },
    ]);
    expect(await removed({ stillWorks: true, role: "store_manager" })).toEqual([]);
    expect(await removed({ stillWorks: false, role: "vendor_owner" })).toEqual([]);
  });

  it("validates ids and emails", async () => {
    const { app } = buildTestApp({ staff: STAFF });
    expect(
      (await request(app).post(staffUrl).set(as("owner-token")).send({ email: "x" })).status,
    ).toBe(400);
    expect(
      (await request(app).delete(`${staffUrl}/not-a-uuid`).set(as("owner-token"))).status,
    ).toBe(400);
  });
});

describe("GET /v1/restaurants", () => {
  it("customers read through their own token (RLS) and cannot list staff", async () => {
    const row = { id: R, name: "Spice", slug: "spice", status: "active" };
    const db = fakeDb(() => ({ data: row, error: null }));
    const { app, getUserClient } = buildTestApp({ userDb: db });
    const res = await request(app).get(`/v1/restaurants/${R}`).set(as("customer-token"));
    expect(res.status).toBe(200);
    expect(getUserClient).toHaveBeenCalledWith("customer-token");
    expect(
      (await request(app).get(`/v1/restaurants/${R}/staff`).set(as("customer-token"))).status,
    ).toBe(403);
  });

  it("tells a person without a restaurant that they have none, and keeps drivers out", async () => {
    const db = fakeDb(() => ({ data: [], error: null }));
    const { app, getUserClient } = buildTestApp({ userDb: db });
    const mine = (token) => request(app).get("/v1/restaurants/mine").set(as(token));
    const res = await mine("customer-token");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ restaurants: [] });
    expect(getUserClient).toHaveBeenCalledWith("customer-token"); // RLS applies
    expect((await mine("driver-token")).status).toBe(403);
  });
});
