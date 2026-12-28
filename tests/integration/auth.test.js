import request from "supertest";
import { describe, expect, it } from "vitest";
import { buildTestApp } from "./helpers.js";

const otpBody = { email: "Person@Example.com ", app: "customer" };

describe("POST /v1/auth/otp/request", () => {
  it("normalizes the email, answers 202 and only lets people create accounts from the customer and vendor apps", async () => {
    const { app, authClient } = buildTestApp();
    const res = await request(app).post("/v1/auth/otp/request").send(otpBody);
    expect(res.status).toBe(202);
    expect(authClient.auth.signInWithOtp).toHaveBeenCalledWith({
      email: "person@example.com",
      options: { shouldCreateUser: true },
    });

    await request(app).post("/v1/auth/otp/request").send({ email: "v@example.com", app: "vendor" });
    expect(authClient.auth.signInWithOtp).toHaveBeenLastCalledWith({
      email: "v@example.com",
      options: { shouldCreateUser: true }, // a new owner signs in first, then registers
    });

    for (const [email, appId] of [
      ["d@example.com", "driver"],
      ["a@example.com", "admin"],
    ]) {
      await request(app).post("/v1/auth/otp/request").send({ email, app: appId });
      expect(authClient.auth.signInWithOtp).not.toHaveBeenCalledWith({
        email,
        options: { shouldCreateUser: true },
      });
    }
  });

  it("does not reveal whether an account exists (upstream errors still return 202)", async () => {
    const { app } = buildTestApp({
      authClient: {
        auth: { signInWithOtp: async () => ({ error: { status: 400, code: "user_not_found" } }) },
      },
    });
    const res = await request(app).post("/v1/auth/otp/request").send(otpBody);
    expect(res.status).toBe(202);
    expect(res.body).toEqual({ ok: true });
  });

  it("rejects bad input and unknown keys", async () => {
    const { app } = buildTestApp();
    expect(
      (await request(app).post("/v1/auth/otp/request").send({ email: "nope", app: "customer" }))
        .status,
    ).toBe(400);
    expect(
      (await request(app).post("/v1/auth/otp/request").send({ email: "a@b.co", app: "root" }))
        .status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .post("/v1/auth/otp/request")
          .send({ email: "a@b.co", app: "customer", role: "super_admin" })
      ).status,
    ).toBe(400);
  });

  it("rate-limits per email even across requests (email bombing)", async () => {
    const { app } = buildTestApp();
    const statuses = [];
    for (let i = 0; i < 7; i++) {
      statuses.push((await request(app).post("/v1/auth/otp/request").send(otpBody)).status);
    }
    expect(statuses.slice(0, 5).every((s) => s === 202)).toBe(true);
    expect(statuses[5]).toBe(429);
  });
});

describe("POST /v1/auth/otp/verify", () => {
  const body = { email: "c@example.com", app: "customer", token: "123456" };

  it("returns a session with the server-resolved role", async () => {
    const { app } = buildTestApp();
    const res = await request(app).post("/v1/auth/otp/verify").send(body);
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBe("at");
    expect(res.body.user.role).toBe("customer");
  });

  it("rejects a wrong code with a generic 401", async () => {
    const { app } = buildTestApp();
    const res = await request(app)
      .post("/v1/auth/otp/verify")
      .send({ ...body, token: "000000" });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("invalid_credentials");
  });

  it("locks out after repeated wrong codes (brute force)", async () => {
    const { app } = buildTestApp();
    const statuses = [];
    for (let i = 0; i < 7; i++) {
      statuses.push(
        (
          await request(app)
            .post("/v1/auth/otp/verify")
            .send({ ...body, token: "000000" })
        ).status,
      );
    }
    expect(statuses.slice(0, 5).every((s) => s === 401)).toBe(true);
    expect(statuses[5]).toBe(429);
  });

  it("blocks a driver from signing in to the customer app and kills the session", async () => {
    const { app, calls } = buildTestApp({ appMetadata: { role: "driver" } });
    const res = await request(app).post("/v1/auth/otp/verify").send(body);
    expect(res.status).toBe(403);
    expect(calls.signOut).toHaveLength(1);
  });

  it("lets a plain account into the vendor app (to register), but not the driver or admin app", async () => {
    const { app, calls } = buildTestApp();
    const signIn = (appId) =>
      request(app)
        .post("/v1/auth/otp/verify")
        .send({ ...body, app: appId });
    const res = await signIn("vendor");
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe("customer"); // signing in never changes the role
    expect((await signIn("driver")).status).toBe(403);
    expect((await signIn("admin")).status).toBe(403);
    expect(calls.signOut).toHaveLength(2);
  });

  it("keeps drivers out of the vendor app", async () => {
    const { app } = buildTestApp({ appMetadata: { role: "driver" } });
    const res = await request(app)
      .post("/v1/auth/otp/verify")
      .send({ ...body, app: "vendor" });
    expect(res.status).toBe(403);
  });

  it("allows a driver into the driver app", async () => {
    const { app } = buildTestApp({ appMetadata: { role: "driver" } });
    const res = await request(app)
      .post("/v1/auth/otp/verify")
      .send({ ...body, app: "driver" });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe("driver");
  });

  it("rejects a tampered/unknown role in app_metadata", async () => {
    const { app } = buildTestApp({ appMetadata: { role: "root" } });
    expect((await request(app).post("/v1/auth/otp/verify").send(body)).status).toBe(403);
  });
});

describe("refresh and logout", () => {
  it("refreshes a session and enforces app access", async () => {
    const { app } = buildTestApp({ appMetadata: { role: "driver" } });
    const res = await request(app)
      .post("/v1/auth/refresh")
      .send({ app: "customer", refreshToken: "rt-0123456789" });
    expect(res.status).toBe(403);
  });

  it("logout needs auth and revokes the caller's own token", async () => {
    const { app, calls } = buildTestApp();
    expect((await request(app).post("/v1/auth/logout")).status).toBe(401);
    const res = await request(app)
      .post("/v1/auth/logout")
      .set("Authorization", "Bearer customer-token");
    expect(res.status).toBe(204);
    expect(calls.signOut[0]).toEqual({ token: "customer-token", scope: "local" });

    await request(app)
      .post("/v1/auth/logout")
      .set("Authorization", "Bearer customer-token")
      .send({ everywhere: true });
    expect(calls.signOut[1].scope).toBe("global");
  });
});
