import request from "supertest";
import { describe, expect, it } from "vitest";
import { fakeDb } from "./fake-db.js";
import { as, buildTestApp, IDS, SETTINGS_ROWS } from "./helpers.js";

const APP_ID = "e1000000-0000-4000-8000-000000000001";
const body = {
  name: "Dibai Pizza Corner",
  cuisines: ["Pizza", "Burger"],
  addressLine: "Bada Bazar, Dibai",
  city: "Dibai",
  pincode: "203393",
  phone: "+919876543210",
  fssaiNumber: "12345678901234",
};
const row = (over = {}) => ({
  id: APP_ID,
  user_id: IDS.customer,
  name: body.name,
  cuisines: body.cuisines,
  address_line: body.addressLine,
  city: body.city,
  pincode: body.pincode,
  phone: body.phone,
  fssai_number: body.fssaiNumber,
  gst_number: null,
  status: "pending",
  review_note: null,
  reviewed_at: null,
  restaurant_id: null,
  created_at: "2026-12-18T00:00:00Z",
  ...over,
});

const dbFor = (handler) =>
  fakeDb((s) => {
    if (s.table === "app_settings") return { data: SETTINGS_ROWS, error: null };
    return handler(s) ?? { data: null, error: null };
  });

const apply = (app, payload = body, token = "customer-token") =>
  request(app).post("/v1/restaurant-applications").set(as(token)).send(payload);

describe("POST /v1/restaurant-applications", () => {
  it("stores the application for the signed-in user, never for an id sent by the client", async () => {
    const db = dbFor((s) =>
      s.table === "restaurant_applications" ? { data: row(), error: null } : null,
    );
    const { app } = buildTestApp({ userDb: fakeDb(), adminDb: db });
    const res = await apply(app);
    expect(res.status).toBe(201);
    const insert = db.log.find((s) => s.table === "restaurant_applications" && s.op === "insert");
    expect(insert.payload.user_id).toBe(IDS.customer);
    expect(insert.payload).not.toHaveProperty("status");
    expect(res.body.application.status).toBe("pending");
    expect(res.body.application).not.toHaveProperty("userId");
  });

  it("rejects extra fields (status, userId), bad phone and bad numbers", async () => {
    const { app } = buildTestApp({ userDb: fakeDb(), adminDb: dbFor(() => null) });
    expect((await apply(app, { ...body, status: "approved" })).status).toBe(400);
    expect((await apply(app, { ...body, userId: IDS.admin })).status).toBe(400);
    expect((await apply(app, { ...body, phone: "98765" })).status).toBe(400);
    expect((await apply(app, { ...body, fssaiNumber: "123" })).status).toBe(400);
    expect((await apply(app, { ...body, cuisines: [] })).status).toBe(400);
  });

  it("allows only one open application per person (409)", async () => {
    const db = dbFor((s) =>
      s.table === "restaurant_applications" && s.op === "insert"
        ? { data: null, error: { code: "23505", message: "dup" } }
        : null,
    );
    const { app } = buildTestApp({ userDb: fakeDb(), adminDb: db });
    expect((await apply(app)).status).toBe(409);
  });

  it("is not open to drivers or staff managers, and needs a sign-in", async () => {
    const { app } = buildTestApp({ userDb: fakeDb(), adminDb: dbFor(() => null) });
    expect((await apply(app, body, "driver-token")).status).toBe(403);
    expect((await apply(app, body, "manager-token")).status).toBe(403);
    expect((await request(app).post("/v1/restaurant-applications").send(body)).status).toBe(401);
  });

  it("GET /mine returns the latest application or null", async () => {
    const db = dbFor((s) =>
      s.table === "restaurant_applications" ? { data: [row()], error: null } : null,
    );
    const { app } = buildTestApp({ userDb: fakeDb(), adminDb: db });
    const res = await request(app)
      .get("/v1/restaurant-applications/mine")
      .set(as("customer-token"));
    expect(res.status).toBe(200);
    expect(res.body.application.name).toBe(body.name);
    const q = db.log.find((s) => s.table === "restaurant_applications");
    expect(q.filters).toEqual([["user_id", IDS.customer]]);
  });
});

describe("admin review", () => {
  const admin = (app, path, payload, method = "post") =>
    request(app)
      [method](`/v1/admin/restaurant-applications${path}`)
      .set(as("admin-token"))
      .send(payload);

  it("only a super admin can list, approve or reject", async () => {
    const { app } = buildTestApp({ userDb: fakeDb(), adminDb: dbFor(() => null) });
    for (const token of ["customer-token", "owner-token"]) {
      expect(
        (await request(app).get("/v1/admin/restaurant-applications").set(as(token))).status,
      ).toBe(403);
      expect(
        (
          await request(app)
            .post(`/v1/admin/restaurant-applications/${APP_ID}/reject`)
            .set(as(token))
            .send({ note: "no" })
        ).status,
      ).toBe(403);
    }
  });

  it("approving creates the restaurant for the applicant as 'pending' and links it", async () => {
    const db = dbFor((s) => {
      if (
        s.table === "restaurant_applications" &&
        s.op === "update" &&
        s.payload.status === "approved"
      )
        return { data: row({ status: "approved" }), error: null };
      return null;
    });
    const { app, calls } = buildTestApp({ userDb: fakeDb(), adminDb: db });
    const res = await admin(app, `/${APP_ID}/approve`, { latitude: 26.8, longitude: 78.9 });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("approved");
    const created = db.log.find((s) => s.table === "restaurants" && s.op === "insert");
    expect(created.payload.name).toBe(body.name);
    expect(created.payload.latitude).toBe(26.8);
    expect(db.log.some((s) => s.table === "restaurant_staff" && s.op === "insert")).toBe(true);
    // the applicant is made owner through their account email
    expect(calls.audit.map((a) => a.action)).toEqual(
      expect.arrayContaining(["restaurant.created", "restaurant_application.approved"]),
    );
  });

  it("does not approve an application twice", async () => {
    const db = dbFor((s) => {
      if (s.table === "restaurant_applications" && s.op === "update")
        return { data: null, error: null };
      if (s.table === "restaurant_applications") return { data: { id: APP_ID }, error: null };
      return null;
    });
    const { app } = buildTestApp({ userDb: fakeDb(), adminDb: db });
    const res = await admin(app, `/${APP_ID}/approve`, { latitude: 26.8, longitude: 78.9 });
    expect(res.status).toBe(409);
    expect(db.log.some((s) => s.table === "restaurants")).toBe(false);
  });

  it("rejecting needs a reason and is audited first", async () => {
    const db = dbFor((s) =>
      s.table === "restaurant_applications" && s.op === "update"
        ? { data: { id: APP_ID }, error: null }
        : null,
    );
    const { app, calls } = buildTestApp({ userDb: fakeDb(), adminDb: db });
    expect((await admin(app, `/${APP_ID}/reject`, {})).status).toBe(400);
    const res = await admin(app, `/${APP_ID}/reject`, { note: "Address could not be verified" });
    expect(res.status).toBe(200);
    expect(calls.audit.at(-1).action).toBe("restaurant_application.rejected");
    const upd = db.log.find((s) => s.table === "restaurant_applications" && s.op === "update");
    expect(upd.payload).toMatchObject({ status: "rejected", reviewed_by: IDS.admin });
  });

  it("validates the coordinates", async () => {
    const { app } = buildTestApp({ userDb: fakeDb(), adminDb: dbFor(() => null) });
    expect((await admin(app, `/${APP_ID}/approve`, { latitude: 200, longitude: 78 })).status).toBe(
      400,
    );
    expect((await admin(app, `/${APP_ID}/approve`, { latitude: 26 })).status).toBe(400);
  });
});
