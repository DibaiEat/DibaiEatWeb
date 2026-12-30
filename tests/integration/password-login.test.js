import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { buildTestApp } from "./helpers.js";

const session = { access_token: "at", refresh_token: "rt-0123456789", expires_at: 1_900_000_000 };
const GOOD = "correct horse battery staple"; // secret-scan:allow (a made-up test value)

/** A fake Supabase auth client that accepts exactly one password. */
const authClientFor = (role) => ({
  auth: {
    signInWithPassword: vi.fn(async ({ email, password }) =>
      password === GOOD
        ? {
            data: {
              session,
              user: { id: "u1", email, app_metadata: role ? { role } : {} },
            },
            error: null,
          }
        : { data: { session: null, user: null }, error: { status: 400, message: "Invalid login" } },
    ),
  },
});

const login = (app, body) =>
  request(app)
    .post("/v1/auth/password")
    .send({ email: "a@example.com", app: "admin", password: GOOD, ...body });

describe("admin sign-in with email + password", () => {
  it("signs an admin in, with the refresh token only in the httpOnly cookie", async () => {
    const { app } = buildTestApp({ authClient: authClientFor("super_admin") });
    const res = await login(app);
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBe("at");
    expect(res.body.user).toMatchObject({ role: "super_admin" });
    expect(res.body).not.toHaveProperty("refreshToken");
    expect(JSON.stringify(res.body)).not.toContain(GOOD);
    const cookie = res.headers["set-cookie"].find((c) => c.startsWith("deat_admin_rt="));
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Strict");
  });

  it("lets every role into its own site only", async () => {
    const own = { customer: "customer", vendor: "vendor_owner", driver: "driver" };
    for (const [appName, role] of Object.entries(own)) {
      const { app } = buildTestApp({ authClient: authClientFor(role) });
      for (const other of Object.keys(own)) {
        // a plain account may enter the restaurant site to apply with a restaurant
        const ok = other === appName || (role === "customer" && other === "vendor");
        expect((await login(app, { app: other })).status, `${role} on ${other}`).toBe(
          ok ? 200 : 403,
        );
      }
    }
  });

  it("refuses an account that may not use the admin app, and issues no cookie", async () => {
    for (const role of ["customer", "driver", undefined]) {
      const { app } = buildTestApp({ authClient: authClientFor(role) });
      const res = await login(app);
      expect(res.status).toBe(403);
      expect(res.headers["set-cookie"]).toBeUndefined();
    }
  });

  it("gives one generic answer for a wrong password (no hint whether the email exists)", async () => {
    const { app } = buildTestApp({ authClient: authClientFor("super_admin") });
    const res = await login(app, { password: "wrong" });
    expect(res.status).toBe(401);
    expect(res.body.error).toEqual({
      code: "invalid_credentials",
      message: "Invalid email or password",
    });
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("locks an email after 5 wrong passwords, even for the right one, but not other emails", async () => {
    const { app } = buildTestApp({ authClient: authClientFor("super_admin") });
    for (let i = 0; i < 5; i += 1)
      expect((await login(app, { password: `nope${i}` })).status).toBe(401);
    expect((await login(app)).status).toBe(429); // the correct password is refused while locked
    expect((await login(app, { email: "other@example.com" })).status).toBe(200);
  });

  it("says 'unavailable' (not 'wrong password') when Supabase is down, without locking", async () => {
    for (const error of [
      { name: "AuthRetryableFetchError", status: 0, message: "fetch failed" },
      { name: "AuthApiError", status: 500, message: "internal" },
    ]) {
      const authClient = {
        auth: { signInWithPassword: vi.fn(async () => ({ data: {}, error })) },
      };
      const { app } = buildTestApp({ authClient });
      for (let i = 0; i < 8; i += 1) {
        const res = await login(app);
        expect(res.status).toBe(503); // never 429: nothing was checked
        expect(res.body.error.code).toBe("auth_unavailable");
        expect(res.headers["set-cookie"]).toBeUndefined();
      }
      expect(authClient.auth.signInWithPassword).toHaveBeenCalledTimes(8);
    }
  });

  it("validates the body strictly", async () => {
    const { app } = buildTestApp({ authClient: authClientFor("super_admin") });
    for (const body of [
      { password: "" },
      { password: "x".repeat(201) },
      { email: "nope" },
      { role: "super_admin" },
    ]) {
      expect((await login(app, body)).status).toBe(400);
    }
  });
});
