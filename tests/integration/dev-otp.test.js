import request from "supertest";
import { describe, expect, it } from "vitest";
import { parseEnv } from "../../src/server/config/env.js";
import { vi } from "vitest";
import { buildTestApp } from "./helpers.js";

/** An auth client that records mail requests (buildTestApp hands back what it was given). */
const fakeAuthClient = () => ({
  auth: { signInWithOtp: vi.fn(async () => ({ data: {}, error: null })) },
});

/** The dev-only fixed sign-in code: on only when configured, only for listed test accounts. */
const DEV = { DEV_FIXED_OTP: "654321", DEV_FIXED_OTP_EMAILS: ["tester@example.com"] };
const verify = (app, body) =>
  request(app)
    .post("/v1/auth/otp/verify")
    .send({ email: "tester@example.com", app: "customer", token: "654321", ...body });

describe("dev fixed sign-in code", () => {
  it("does nothing unless it is configured (the code is just a wrong code)", async () => {
    const { app, admin } = buildTestApp();
    expect((await verify(app, {})).status).toBe(401);
    expect(admin.auth.admin.generateLink).not.toHaveBeenCalled();
  });

  it("signs a listed test account in, with a real session made by Supabase", async () => {
    const { app, admin } = buildTestApp({ env: DEV });
    const res = await verify(app, {});
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBe("at");
    expect(admin.auth.admin.generateLink).toHaveBeenCalledWith({
      type: "magiclink",
      email: "tester@example.com",
    });
  });

  it("is case-insensitive about the email, like the rest of sign-in", async () => {
    const { app } = buildTestApp({ env: DEV });
    expect((await verify(app, { email: "Tester@Example.com" })).status).toBe(200);
  });

  it("refuses an email that is not on the list, and makes no code for it", async () => {
    const { app, admin } = buildTestApp({ env: DEV });
    expect((await verify(app, { email: "someone-else@example.com" })).status).toBe(401);
    expect(admin.auth.admin.generateLink).not.toHaveBeenCalled();
  });

  it("never works for the admin website", async () => {
    const { app, admin } = buildTestApp({ env: DEV, appMetadata: { role: "super_admin" } });
    expect((await verify(app, { app: "admin" })).status).toBe(401);
    expect(admin.auth.admin.generateLink).not.toHaveBeenCalled();
  });

  it("still applies the role check: a vendor account cannot use it in the customer app", async () => {
    const { app, admin } = buildTestApp({ env: DEV, appMetadata: { role: "vendor_owner" } });
    const res = await verify(app, {});
    expect(res.status).toBe(403);
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(admin.auth.admin.signOut).toHaveBeenCalled(); // the fresh session was killed
  });

  it("any other wrong code is still a wrong code, and still counts towards the lockout", async () => {
    const { app } = buildTestApp({ env: DEV });
    for (let i = 0; i < 5; i += 1)
      expect((await verify(app, { token: "111111" })).status).toBe(401);
    expect((await verify(app, { token: "111111" })).status).toBe(429);
  });
});

describe("dev fixed sign-in code: sending the code", () => {
  const sendCode = (app, body) =>
    request(app)
      .post("/v1/auth/otp/request")
      .send({ email: "tester@example.com", app: "customer", ...body });

  it("sends no email for a listed test account, but still answers as usual", async () => {
    const { app, authClient } = buildTestApp({ env: DEV, authClient: fakeAuthClient() });
    const res = await sendCode(app, {});
    expect(res.status).toBe(202);
    expect(res.body).toEqual({ ok: true });
    expect(authClient.auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it("still sends the email for everyone else, and for the admin website", async () => {
    const { app, authClient } = buildTestApp({ env: DEV, authClient: fakeAuthClient() });
    await sendCode(app, { email: "someone-else@example.com" });
    await sendCode(app, { app: "admin" });
    expect(authClient.auth.signInWithOtp).toHaveBeenCalledTimes(2);
  });

  it("sends the email as normal when the dev code is not configured", async () => {
    const { app, authClient } = buildTestApp({ authClient: fakeAuthClient() });
    await sendCode(app, {});
    expect(authClient.auth.signInWithOtp).toHaveBeenCalledTimes(1);
  });
});

describe("dev fixed sign-in code: configuration guards", () => {
  const base = {
    SUPABASE_URL: "https://x.supabase.co",
    SUPABASE_PUBLISHABLE_KEY: "pk-0123456789",
    SUPABASE_SECRET_KEY: "sk-placeholder-key",
    IMAGEKIT_URL_ENDPOINT: "https://ik.imagekit.io/x",
    IMAGEKIT_PUBLIC_KEY: "public-key",
    IMAGEKIT_PRIVATE_KEY: "placeholder-private-key",
  };

  it("accepts a code with its list, and normalises the emails", () => {
    const env = parseEnv({
      ...base,
      DEV_FIXED_OTP: "123456",
      DEV_FIXED_OTP_EMAILS: " A@x.com ,b@x.com,",
    });
    expect(env.DEV_FIXED_OTP_EMAILS).toEqual(["a@x.com", "b@x.com"]);
  });

  it("is off by default", () => {
    const env = parseEnv(base);
    expect(env.DEV_FIXED_OTP).toBeUndefined();
    expect(env.DEV_FIXED_OTP_EMAILS).toEqual([]);
  });

  it("refuses to start in production with it set, either half", () => {
    const prod = {
      ...base,
      NODE_ENV: "production",
      CORS_ORIGINS: "https://admin.example.com",
    };
    expect(() =>
      parseEnv({ ...prod, DEV_FIXED_OTP: "123456", DEV_FIXED_OTP_EMAILS: "a@x.com" }),
    ).toThrow(/production/);
    expect(() => parseEnv({ ...prod, DEV_FIXED_OTP_EMAILS: "a@x.com" })).toThrow(/production/);
    expect(() => parseEnv(prod)).not.toThrow();
  });

  it("needs the code and the list together, and no wildcards or half-emails", () => {
    expect(() => parseEnv({ ...base, DEV_FIXED_OTP: "123456" })).toThrow(/together/);
    expect(() => parseEnv({ ...base, DEV_FIXED_OTP_EMAILS: "a@x.com" })).toThrow(/together/);
    for (const bad of ["*", "*@x.com", "@x.com", "a@x", "not-an-email"]) {
      expect(() =>
        parseEnv({ ...base, DEV_FIXED_OTP: "123456", DEV_FIXED_OTP_EMAILS: bad }),
      ).toThrow(/full email/);
    }
  });

  it("rejects a code that is not 6 to 10 digits", () => {
    for (const bad of ["12345", "abcdef", "12345678901", "12 3456"]) {
      expect(() =>
        parseEnv({ ...base, DEV_FIXED_OTP: bad, DEV_FIXED_OTP_EMAILS: "a@x.com" }),
      ).toThrow(/DEV_FIXED_OTP/);
    }
  });
});
