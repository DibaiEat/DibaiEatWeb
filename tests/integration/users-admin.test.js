import request from "supertest";
import { describe, expect, it } from "vitest";
import { buildTestApp, IDS } from "./helpers.js";

const as = (token) => ({ Authorization: `Bearer ${token}` });

describe("/v1/me", () => {
  it("returns the caller's identity and profile via a user-scoped (RLS) client", async () => {
    const { app, getUserClient } = buildTestApp();
    const res = await request(app).get("/v1/me").set(as("customer-token"));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: IDS.customer,
      role: "customer",
      profile: { fullName: "Asha" },
    });
    expect(getUserClient).toHaveBeenCalledWith("customer-token");
  });

  it("updates only allowlisted fields", async () => {
    const { app, calls } = buildTestApp();
    const res = await request(app)
      .patch("/v1/me")
      .set(as("customer-token"))
      .send({ fullName: "  Ravi  ", phone: "+919876543210" });
    expect(res.status).toBe(200);
    expect(calls.profileUpdate[0].patch).toEqual({ full_name: "Ravi", phone: "+919876543210" });
  });

  it("blocks mass assignment (is_active, role, id) and bad values", async () => {
    const { app, calls } = buildTestApp();
    const send = (b) => request(app).patch("/v1/me").set(as("customer-token")).send(b);
    expect((await send({ is_active: false })).status).toBe(400);
    expect((await send({ role: "super_admin" })).status).toBe(400);
    expect((await send({ id: IDS.admin })).status).toBe(400);
    expect((await send({ phone: "12345" })).status).toBe(400);
    expect((await send({})).status).toBe(400);
    expect(calls.profileUpdate).toHaveLength(0);
  });
});

describe("/v1/admin/users", () => {
  const url = (id = IDS.target) => `/v1/admin/users/${id}/role`;

  it("is forbidden for non-super-admins and unauthenticated callers", async () => {
    const { app } = buildTestApp();
    expect((await request(app).put(url()).send({ role: "driver" })).status).toBe(401);
    expect(
      (await request(app).put(url()).set(as("customer-token")).send({ role: "super_admin" }))
        .status,
    ).toBe(403);
    expect(
      (await request(app).put(url()).set(as("driver-token")).send({ role: "super_admin" })).status,
    ).toBe(403);
  });

  it("changes a role, preserving other app_metadata, and audits BEFORE changing", async () => {
    const { app, calls } = buildTestApp();
    const res = await request(app).put(url()).set(as("admin-token")).send({ role: "driver" });
    expect(res.status).toBe(200);
    expect(calls.order).toEqual(["audit", "updateUser"]);
    expect(calls.audit[0]).toMatchObject({
      actor_id: IDS.admin,
      action: "user.role_changed",
      target_id: IDS.target,
      metadata: { from: "customer", to: "driver" },
    });
    expect(calls.updateUser[0].attrs.app_metadata).toEqual({ role: "driver", extra: 1 });
  });

  it("refuses self role change, unknown roles, bad ids and unknown keys", async () => {
    const { app, calls } = buildTestApp();
    const put = (id, body) => request(app).put(url(id)).set(as("admin-token")).send(body);
    expect((await put(IDS.admin, { role: "driver" })).status).toBe(400);
    expect((await put(IDS.target, { role: "root" })).status).toBe(400);
    expect((await put("not-a-uuid", { role: "driver" })).status).toBe(400);
    expect((await put(IDS.target, { role: "driver", extra: true })).status).toBe(400);
    expect(calls.updateUser).toHaveLength(0);
  });

  it("returns 404 for a missing user and changes nothing", async () => {
    const { app, calls } = buildTestApp({ targetUser: null });
    const res = await request(app).put(url()).set(as("admin-token")).send({ role: "driver" });
    expect(res.status).toBe(404);
    expect(calls.audit).toHaveLength(0);
  });

  it("deactivates a user (ban + profile flag) with an audit record, but not yourself", async () => {
    const { app, calls } = buildTestApp();
    const ok = await request(app)
      .put(`/v1/admin/users/${IDS.target}/status`)
      .set(as("admin-token"))
      .send({ active: false });
    expect(ok.status).toBe(200);
    expect(calls.audit[0].action).toBe("user.deactivated");
    expect(calls.updateUser[0].attrs.ban_duration).not.toBe("none");
    expect(calls.profileUpdate[0]).toMatchObject({
      table: "profiles",
      patch: { is_active: false },
    });

    const self = await request(app)
      .put(`/v1/admin/users/${IDS.admin}/status`)
      .set(as("admin-token"))
      .send({ active: false });
    expect(self.status).toBe(400);
  });
});
