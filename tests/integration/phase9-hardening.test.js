import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { AppError } from "../../src/server/common/errors/app-error.js";
import { clientKey } from "../../src/server/common/middleware/rate-limit.js";
import { withTokenCache } from "../../src/server/common/middleware/token-cache.js";
import { createAttemptGuard } from "../../src/server/common/services/attempt-guard.js";
import { parseEnv } from "../../src/server/config/env.js";
import {
  createMonitoring,
  scrubEvent,
  scrubText,
} from "../../src/server/infra/monitoring/monitoring.js";
import { createSupabaseTokenVerifier } from "../../src/server/infra/supabase/supabase.js";
import { createMaintenance } from "../../src/server/modules/maintenance/maintenance.js";
import { createCouponsService } from "../../src/server/modules/coupons/coupons.module.js";
import { fakeDb } from "./fake-db.js";
import { as, buildTestApp, IDS } from "./helpers.js";

const ADMIN_ORIGIN = "https://admin.example.com";
const send = (app, method, path, data, token = "customer-token") => {
  const req = request(app)[method](path).set(as(token));
  return data === undefined ? req : req.send(data);
};

/** A JWT-shaped string whose payload says when it expires (the signature is not checked here). */
const jwt = (expSecondsFromNow) =>
  [
    "e30",
    Buffer.from(
      JSON.stringify({ exp: Math.floor(Date.now() / 1000) + expSecondsFromNow, sub: "u" }),
    ).toString("base64url"),
    "sig",
  ].join(".");

// ---------------------------------------------------------------------------------------------
describe("token verification cache", () => {
  const user = { id: IDS.customer, role: "customer" };

  it("asks Supabase once per token while the entry is fresh", async () => {
    const verify = vi.fn(async () => user);
    const cached = withTokenCache(verify);
    const token = jwt(3600);
    expect(await cached(token)).toEqual(user);
    expect(await cached(token)).toEqual(user);
    expect(verify).toHaveBeenCalledTimes(1);
  });

  it("never caches a failed check (a bad token is looked at every time)", async () => {
    const verify = vi.fn(async () => null);
    const cached = withTokenCache(verify);
    const token = jwt(3600);
    expect(await cached(token)).toBeNull();
    expect(await cached(token)).toBeNull();
    expect(verify).toHaveBeenCalledTimes(2);
    expect(cached.size()).toBe(0);
  });

  it("forgets an entry after the time limit, so a blocked user is refused within seconds", async () => {
    let t = 1_000_000;
    const verify = vi.fn().mockResolvedValueOnce(user).mockResolvedValueOnce(null);
    const cached = withTokenCache(verify, { ttlMs: 10_000, now: () => t });
    const token = jwt(3600);
    expect(await cached(token)).toEqual(user);
    t += 9_999;
    expect(await cached(token)).toEqual(user); // still within 10 s
    t += 2;
    expect(await cached(token)).toBeNull(); // asked again: the user was blocked meanwhile
    expect(verify).toHaveBeenCalledTimes(2);
  });

  it("never outlives the token's own expiry", async () => {
    const t = Date.now();
    const verify = vi.fn(async () => user);
    const cached = withTokenCache(verify, { ttlMs: 60_000, now: () => t });
    expect(await cached(jwt(2))).toEqual(user); // expires in 2 s: cached for at most 2 s, not 60
    expect(cached.size()).toBe(1);
    expect(await cached(jwt(-5))).toEqual(user); // already expired: not cached at all
    expect(cached.size()).toBe(1);
  });

  it("does not cache a token whose expiry cannot be read", async () => {
    const verify = vi.fn(async () => user);
    const cached = withTokenCache(verify);
    await cached("not-a-jwt");
    await cached("not-a-jwt");
    expect(verify).toHaveBeenCalledTimes(2);
  });

  it("evict() removes a token at once (logout)", async () => {
    const verify = vi.fn(async () => user);
    const cached = withTokenCache(verify);
    const token = jwt(3600);
    await cached(token);
    cached.evict(token);
    await cached(token);
    expect(verify).toHaveBeenCalledTimes(2);
  });

  it("is bounded in memory, dropping the oldest entries first", async () => {
    const cached = withTokenCache(async () => user, { max: 3 });
    const tokens = [jwt(3601), jwt(3602), jwt(3603), jwt(3604), jwt(3605)];
    for (const t of tokens) await cached(t);
    expect(cached.size()).toBe(3);
  });

  it("is applied to every request, and logging out forgets the token at once", async () => {
    const verify = vi.fn(async () => ({ id: IDS.customer, role: "customer" }));
    const cached = withTokenCache(verify);
    const token = jwt(3600);
    const { app } = buildTestApp({ verify: cached });
    await request(app).get("/v1/me").set(as(token));
    await request(app).get("/v1/me").set(as(token));
    expect(verify).toHaveBeenCalledTimes(1);
    await request(app).post("/v1/auth/logout").set(as(token)).send({});
    await request(app).get("/v1/me").set(as(token));
    expect(verify).toHaveBeenCalledTimes(2); // the logout evicted it
  });
});

describe("blocked users are refused straight away", () => {
  const verifierFor = (user) =>
    createSupabaseTokenVerifier({
      auth: { getUser: vi.fn(async () => ({ data: { user }, error: null })) },
    });
  const base = { id: IDS.customer, email: "c@example.com", app_metadata: {} };

  it("rejects a token whose user is banned until a future date (their access token is still valid)", async () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    expect(await verifierFor({ ...base, banned_until: future })("t")).toBeNull();
  });

  it("accepts users who were never banned, or whose ban is over", async () => {
    expect(await verifierFor(base)("t")).toMatchObject({ id: IDS.customer, role: "customer" });
    const past = new Date(Date.now() - 1000).toISOString();
    expect(await verifierFor({ ...base, banned_until: past })("t")).toMatchObject({
      id: IDS.customer,
    });
    expect(await verifierFor({ ...base, banned_until: null })("t")).toMatchObject({
      id: IDS.customer,
    });
  });

  it("rejects an unknown role", async () => {
    expect(await verifierFor({ ...base, app_metadata: { role: "root" } })("t")).toBeNull();
  });

  it("blocking a user also ends their open sessions", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: null }));
    const { app, calls } = buildTestApp({ rpc });
    const res = await send(
      app,
      "put",
      `/v1/admin/users/${IDS.target}/status`,
      { active: false },
      "admin-token",
    );
    expect([200, 204]).toContain(res.status);
    expect(rpc).toHaveBeenCalledWith("revoke_user_sessions", { p_user_id: IDS.target });
    expect(calls.audit[0].action).toBe("user.deactivated");

    rpc.mockClear();
    await send(app, "put", `/v1/admin/users/${IDS.target}/status`, { active: true }, "admin-token");
    expect(rpc).not.toHaveBeenCalledWith("revoke_user_sessions", expect.anything()); // unblocking needs no purge
  });
});

// ---------------------------------------------------------------------------------------------
describe("rate limits", () => {
  it("an anonymous client gets 300 requests a minute per IP", async () => {
    const { app } = buildTestApp();
    const statuses = [];
    for (let i = 0; i < 302; i += 1) statuses.push((await request(app).get("/health")).status);
    expect(statuses.slice(0, 300).every((s) => s === 200)).toBe(true);
    expect(statuses.slice(300)).toEqual([429, 429]);
  });

  it("each signed-in device has its own budget, so customers behind one mobile operator do not share it", async () => {
    const { app } = buildTestApp();
    const statuses = [];
    for (let i = 0; i < 301; i += 1) statuses.push((await send(app, "get", "/v1/me")).status);
    expect(statuses.slice(0, 300)).not.toContain(429);
    expect(statuses[300]).toBe(429);
    // same address, another device: not affected
    expect((await send(app, "get", "/v1/me", undefined, "owner-token")).status).toBe(200);
    // and somebody without a session on that address still gets in
    expect((await request(app).get("/health")).status).toBe(200);
  });

  it("one IPv6 network counts as one client; IPv4 stays as it is", () => {
    expect(clientKey("2401:4900:1c5b:7a10:aaaa:bbbb:cccc:dddd")).toBe("2401:4900:1c5b:7a10::/64");
    expect(clientKey("2401:4900:1C5B:7a10::1")).toBe("2401:4900:1c5b:7a10::/64");
    expect(clientKey("2401:4900::1")).toBe("2401:4900:0:0::/64");
    expect(clientKey("::1")).toBe("0:0:0:0::/64");
    expect(clientKey("::ffff:49.36.1.2")).toBe("49.36.1.2");
    expect(clientKey("49.36.1.2")).toBe("49.36.1.2");
  });

  it("scanners are stopped after 300 FAILED requests a minute, also with a new made-up token each time", async () => {
    const { app } = buildTestApp();
    const statuses = [];
    for (let i = 0; i < 303; i += 1)
      statuses.push(
        (await request(app).get(`/nope/${i}`).set("Authorization", `Bearer made-up-${i}`)).status,
      );
    expect(statuses.slice(0, 300).every((s) => s === 404)).toBe(true);
    expect(statuses.slice(300)).toEqual([429, 429, 429]);
  });

  it("successful traffic never counts against the failure limit", async () => {
    const { app } = buildTestApp();
    for (let i = 0; i < 299; i += 1) expect((await request(app).get("/health")).status).toBe(200);
  });

  it("wrong coupon codes are limited per customer: 10 tries, then 429, and a right code does not reset it", async () => {
    const admin = {
      from: () => fakeDb(() => ({ data: null, error: null })).from("coupons"), // no such coupon
    };
    const coupons = createCouponsService({ admin });
    const guess = () => coupons.preview(IDS.customer, "GUESS1", IDS.restaurant, 20000);
    for (let i = 0; i < 10; i += 1) {
      await expect(guess()).rejects.toMatchObject({ code: "coupon_invalid" });
    }
    await expect(guess()).rejects.toMatchObject({ status: 429, code: "coupon_attempts" });
    // another customer is not affected
    await expect(
      coupons.preview(IDS.target, "GUESS1", IDS.restaurant, 20000),
    ).rejects.toMatchObject({ code: "coupon_invalid" });
  });

  it("the attempt guard forgets after its window and does not grow without bound", () => {
    let t = 0;
    const guard = createAttemptGuard({
      max: 2,
      windowMs: 1000,
      code: "x",
      message: "m",
      now: () => t,
      limit: 3,
    });
    guard.fail("a");
    guard.fail("a");
    expect(() => guard.assertAllowed("a")).toThrow(AppError);
    t = 1001;
    expect(() => guard.assertAllowed("a")).not.toThrow(); // window over
    for (const k of ["1", "2", "3", "4", "5"]) guard.fail(k);
    guard.fail("1"); // "1" was pushed out by newer keys: starts again from one failure
    expect(() => guard.assertAllowed("1")).not.toThrow();
  });
});

describe("responses are never cached", () => {
  it("API answers carry Cache-Control: no-store; only the public language files may be cached", async () => {
    const { app } = buildTestApp({
      adminDb: fakeDb((s) =>
        s.table === "languages" ? { data: [], error: null } : { data: null, error: null },
      ),
    });
    expect((await send(app, "get", "/v1/me")).headers["cache-control"]).toBe("no-store");
    expect((await request(app).get("/health")).headers["cache-control"]).toBe("no-store");
    expect((await request(app).get("/does-not-exist")).headers["cache-control"]).toBe("no-store");
    expect((await request(app).get("/v1/i18n/languages")).headers["cache-control"]).toContain(
      "public",
    );
  });
});

// ---------------------------------------------------------------------------------------------
describe("admin sign-in keeps the refresh token in an httpOnly cookie", () => {
  const COOKIE = "deat_admin_rt";
  const adminLogin = (app) =>
    request(app)
      .post("/v1/auth/otp/verify")
      .send({ email: "a@example.com", app: "admin", token: "123456" });

  it("sets the cookie (HttpOnly, SameSite=Strict, scoped to /v1/auth) and leaves the token out of the JSON", async () => {
    const { app } = buildTestApp({ appMetadata: { role: "super_admin" } });
    const res = await adminLogin(app);
    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty("refreshToken");
    expect(res.body.accessToken).toBe("at");
    expect(JSON.stringify(res.body)).not.toContain("rt-0123456789");
    const cookie = res.headers["set-cookie"].find((c) => c.startsWith(`${COOKIE}=`));
    expect(cookie).toContain("rt-0123456789");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Strict");
    expect(cookie).toContain("Path=/v1/auth");
    expect(cookie).not.toContain("Max-Age"); // closing the browser signs out
  });

  it("mobile apps are unchanged: their refresh token is still in the JSON and no cookie is set", async () => {
    const { app } = buildTestApp();
    const res = await request(app)
      .post("/v1/auth/otp/verify")
      .send({ email: "c@example.com", app: "customer", token: "123456" });
    expect(res.body.refreshToken).toBe("rt-0123456789");
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("refreshes from the cookie, rotates it, and still never puts the token in the JSON", async () => {
    const { app } = buildTestApp({ appMetadata: { role: "super_admin" } });
    const res = await request(app)
      .post("/v1/auth/refresh")
      .set("Origin", ADMIN_ORIGIN)
      .set("Cookie", `${COOKIE}=rt-0123456789-abc`)
      .send({ app: "admin" });
    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty("refreshToken");
    expect(res.body.accessToken).toBe("at");
    expect(res.headers["set-cookie"].some((c) => c.startsWith(`${COOKIE}=`))).toBe(true);
  });

  it("refuses a refresh from another website (CSRF): missing or foreign Origin", async () => {
    const { app, authClient } = buildTestApp({ appMetadata: { role: "super_admin" } });
    const post = (origin) => {
      const r = request(app).post("/v1/auth/refresh").set("Cookie", `${COOKIE}=rt-0123456789-abc`);
      return (origin ? r.set("Origin", origin) : r).send({ app: "admin" });
    };
    expect((await post(undefined)).status).toBe(403);
    expect((await post("https://evil.example.net")).status).toBe(403);
    expect((await post("https://admin.example.com.evil.net")).status).toBe(403);
    expect(authClient.auth.refreshSession).not.toHaveBeenCalled(); // the token was never even used
  });

  it("refuses a refresh without the cookie, and refuses a token in the body for the admin app", async () => {
    const { app } = buildTestApp({ appMetadata: { role: "super_admin" } });
    const noCookie = await request(app)
      .post("/v1/auth/refresh")
      .set("Origin", ADMIN_ORIGIN)
      .send({ app: "admin" });
    expect(noCookie.status).toBe(401);
    const inBody = await request(app)
      .post("/v1/auth/refresh")
      .set("Origin", ADMIN_ORIGIN)
      .send({ app: "admin", refreshToken: "rt-0123456789-abc" });
    expect(inBody.status).toBe(400); // admin must use the cookie, so a script-readable token is never used
    const mobileNoToken = await request(app).post("/v1/auth/refresh").send({ app: "customer" });
    expect(mobileNoToken.status).toBe(400);
  });

  it("a dead refresh token clears the cookie so the browser stops sending it", async () => {
    const authClient = {
      auth: {
        refreshSession: vi.fn(async () => ({
          data: { session: null, user: null },
          error: { status: 400 },
        })),
      },
    };
    const { app } = buildTestApp({ authClient });
    const res = await request(app)
      .post("/v1/auth/refresh")
      .set("Origin", ADMIN_ORIGIN)
      .set("Cookie", `${COOKIE}=revoked-token-123`)
      .send({ app: "admin" });
    expect(res.status).toBe(401);
    const cleared = res.headers["set-cookie"].find((c) => c.startsWith(`${COOKIE}=`));
    expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/);
  });

  it("a non-admin account cannot use the admin app, and no cookie is issued for it", async () => {
    const { app } = buildTestApp({ appMetadata: { role: "customer" } });
    const res = await adminLogin(app);
    expect(res.status).toBe(403);
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("logging out clears the cookie", async () => {
    const { app } = buildTestApp({ appMetadata: { role: "super_admin" } });
    const res = await send(app, "post", "/v1/auth/logout", {}, "admin-token");
    expect(res.status).toBe(204);
    expect(res.headers["set-cookie"].find((c) => c.startsWith(`${COOKIE}=`))).toMatch(
      /Expires=Thu, 01 Jan 1970/,
    );
  });

  it("CORS allows credentials only for the exact admin origin", async () => {
    const { app } = buildTestApp();
    const ok = await request(app)
      .options("/v1/auth/refresh")
      .set("Origin", ADMIN_ORIGIN)
      .set("Access-Control-Request-Method", "POST");
    expect(ok.headers["access-control-allow-origin"]).toBe(ADMIN_ORIGIN);
    expect(ok.headers["access-control-allow-credentials"]).toBe("true");
    const evil = await request(app)
      .options("/v1/auth/refresh")
      .set("Origin", "https://evil.example.net")
      .set("Access-Control-Request-Method", "POST");
    expect(evil.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------------------------
describe("account deletion", () => {
  const del = (app, body = { confirm: "DELETE" }, token = "customer-token") =>
    send(app, "post", "/v1/me/delete-account", body, token);
  const rpcReturning = (result) =>
    vi.fn(async (fn) =>
      fn === "delete_account" ? { data: result, error: null } : { data: null, error: null },
    );

  it("needs the exact confirmation word and nothing extra", async () => {
    const rpc = rpcReturning("OK");
    const { app } = buildTestApp({ rpc });
    for (const body of [
      {},
      { confirm: "yes" },
      { confirm: "delete" },
      { confirm: "DELETE", userId: IDS.owner },
      { confirm: true },
    ]) {
      expect((await del(app, body)).status).toBe(400);
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("is for customers only; staff and drivers are offboarded by an admin", async () => {
    const rpc = rpcReturning("OK");
    const { app } = buildTestApp({ rpc });
    for (const token of ["owner-token", "manager-token", "driver-token", "admin-token"]) {
      expect((await del(app, undefined, token)).status).toBe(403);
    }
    expect(
      (await request(app).post("/v1/me/delete-account").send({ confirm: "DELETE" })).status,
    ).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("erases the data, then scrambles + blocks the login and ends every session, with audit before and after", async () => {
    const rpc = rpcReturning("OK");
    const { app, calls } = buildTestApp({ rpc });
    const res = await del(app);
    expect(res.status).toBe(204);

    expect(rpc).toHaveBeenNthCalledWith(1, "delete_account", {
      p_user_id: IDS.customer,
      p_forfeit_wallet: false,
    });
    expect(calls.updateUser).toHaveLength(1);
    expect(calls.updateUser[0].id).toBe(IDS.customer);
    expect(calls.updateUser[0].attrs).toMatchObject({
      email: `deleted-${IDS.customer}@deleted.invalid`,
      user_metadata: {},
      ban_duration: "876000h",
    });
    expect(rpc).toHaveBeenCalledWith("erase_auth_footprint", { p_user_id: IDS.customer });
    expect(calls.audit.map((a) => a.action)).toEqual([
      "account.delete_requested",
      "account.deleted",
    ]);
    expect(JSON.stringify(calls.audit)).not.toContain("c@example.com"); // no personal data in the audit log
  });

  it("explains why when it cannot be done yet, and changes nothing about the login", async () => {
    const open = buildTestApp({ rpc: rpcReturning("OPEN_ORDERS") });
    const a = await del(open.app);
    expect(a.status).toBe(409);
    expect(a.body.error.code).toBe("open_orders");
    expect(open.calls.updateUser).toHaveLength(0);

    const wallet = buildTestApp({ rpc: rpcReturning("WALLET_BALANCE:5000") });
    const b = await del(wallet.app);
    expect(b.status).toBe(409);
    expect(b.body.error.code).toBe("wallet_balance");
    expect(b.body.error.message).toContain("₹50.00");
    expect(wallet.calls.updateUser).toHaveLength(0);
  });

  it("forfeiting the wallet is an explicit choice that is passed on and audited", async () => {
    const rpc = rpcReturning("OK");
    const { app, calls } = buildTestApp({ rpc });
    expect((await del(app, { confirm: "DELETE", forfeitWalletBalance: true })).status).toBe(204);
    expect(rpc).toHaveBeenCalledWith("delete_account", {
      p_user_id: IDS.customer,
      p_forfeit_wallet: true,
    });
    expect(calls.audit[0].metadata).toEqual({ forfeitWalletBalance: true });
  });

  it("a failure while closing the login is reported (and a retry can finish the job)", async () => {
    const rpc = rpcReturning("OK");
    const { app, admin } = buildTestApp({ rpc });
    admin.auth.admin.updateUserById.mockResolvedValueOnce({ data: null, error: { status: 500 } });
    const res = await del(app);
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe("upstream_error");
    expect((await del(app)).status).toBe(204); // retry: delete_account is idempotent
  });

  it("does not leak database errors", async () => {
    const rpc = vi.fn(async () => ({
      data: null,
      error: { code: "XX000", message: "relation secret_table" },
    }));
    const { app } = buildTestApp({ rpc });
    const res = await del(app);
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("secret_table");
  });

  it("is limited to 5 attempts an hour", async () => {
    const { app } = buildTestApp({ rpc: rpcReturning("OPEN_ORDERS") });
    const statuses = [];
    for (let i = 0; i < 6; i += 1) statuses.push((await del(app)).status);
    expect(statuses).toEqual([409, 409, 409, 409, 409, 429]);
  });
});

describe("data export (right of access)", () => {
  it("is for customers, asks for their own rows only, and is rate-limited", async () => {
    const userDb = fakeDb((s) =>
      s.table === "profiles"
        ? { data: { full_name: "Asha", phone: null, avatar_url: null, locale: "en" }, error: null }
        : { data: [], error: null },
    );
    const { app } = buildTestApp({ userDb });
    const res = await send(app, "get", "/v1/me/export");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      account: { id: IDS.customer },
      profile: { fullName: "Asha" },
      orders: [],
      addresses: [],
    });
    for (const table of [
      "addresses",
      "orders",
      "wallet_transactions",
      "reviews",
      "subscriptions",
      "favorites",
    ]) {
      const query = userDb.log.find((s) => s.table === table);
      const owner = query.filters.find(([c]) => c === "user_id" || c === "customer_id");
      expect(owner?.[1], table).toBe(IDS.customer); // explicit owner filter on top of RLS
    }
    expect((await send(app, "get", "/v1/me/export", undefined, "owner-token")).status).toBe(403);
    expect((await request(app).get("/v1/me/export")).status).toBe(401);
  });
});

// ---------------------------------------------------------------------------------------------
describe("health", () => {
  it("liveness never touches the database; readiness reports 503 without saying why", async () => {
    const down = fakeDb(() => ({
      data: null,
      error: { code: "08006", message: "password authentication failed for user postgres" },
    }));
    const { app } = buildTestApp({ adminDb: down });
    expect((await request(app).get("/health")).body).toEqual({ status: "ok", service: "deat-api" });
    const res = await request(app).get("/health/ready");
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: "unavailable" });
    expect(JSON.stringify(res.body)).not.toContain("password");

    const up = buildTestApp({
      adminDb: fakeDb(() => ({ data: [{ key: "currency" }], error: null })),
    });
    const ok = await request(up.app).get("/health/ready");
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ status: "ready" });
  });
});

// ---------------------------------------------------------------------------------------------
describe("error monitoring", () => {
  it("does nothing without a DSN", async () => {
    const monitoring = await createMonitoring({});
    expect(monitoring.enabled).toBe(false);
    expect(() => monitoring.capture(new Error("x"))).not.toThrow();
  });

  it("starts Sentry with privacy-first options and tags the report with the request id", async () => {
    const scope = { setTag: vi.fn() };
    const Sentry = {
      init: vi.fn(),
      withScope: vi.fn((fn) => fn(scope)),
      captureException: vi.fn(),
      flush: vi.fn(async () => true),
    };
    const monitoring = await createMonitoring({
      dsn: "https://k@o0.ingest.sentry.io/1",
      environment: "production",
      release: "1.2.3",
      loadSentry: async () => Sentry,
    });
    expect(monitoring.enabled).toBe(true);
    expect(Sentry.init).toHaveBeenCalledWith(
      expect.objectContaining({
        sendDefaultPii: false,
        tracesSampleRate: 0,
        release: "1.2.3",
        beforeSend: scrubEvent,
      }),
    );
    const err = new Error("boom");
    monitoring.capture(err, { requestId: "req-1", route: "/v1/orders" });
    expect(scope.setTag).toHaveBeenCalledWith("request_id", "req-1");
    expect(Sentry.captureException).toHaveBeenCalledWith(err);
    await monitoring.flush();
    expect(Sentry.flush).toHaveBeenCalled();
  });

  it("never stops the API from starting when Sentry cannot load", async () => {
    const log = { warn: vi.fn() };
    const monitoring = await createMonitoring({
      dsn: "https://k@o0.ingest.sentry.io/1",
      log,
      loadSentry: async () => {
        throw new Error("missing");
      },
    });
    expect(monitoring.enabled).toBe(false);
    expect(log.warn).toHaveBeenCalled();
  });

  it("removes tokens, cookies, bodies, query strings, IPs and people from a report", () => {
    const event = scrubEvent({
      request: {
        method: "POST",
        url: "https://api.example.com/v1/orders?token=abc&email=a@b.co",
        headers: { authorization: "Bearer secret.jwt.token", cookie: "deat_admin_rt=refresh" },
        data: { email: "a@b.co", cardNumber: "4111" },
        cookies: { deat_admin_rt: "refresh" },
        query_string: "token=abc",
      },
      user: { id: "u1", email: "a@b.co", ip_address: "1.2.3.4" },
      server_name: "host-1",
      extra: { body: "x" },
      contexts: { device: { name: "laptop" }, runtime: { name: "node" } },
      breadcrumbs: [
        {
          message: "GET https://api/x?token=abc ".repeat(10),
          data: { url: "https://x?token=abc" },
        },
      ],
    });
    const text = JSON.stringify(event);
    for (const secret of [
      "secret.jwt.token",
      "refresh",
      "a@b.co",
      "4111",
      "token=abc",
      "1.2.3.4",
      "host-1",
    ]) {
      expect(text, secret).not.toContain(secret);
    }
    expect(event.request).toEqual({ method: "POST", url: "https://api.example.com/v1/orders" }); // the route stays visible
    expect(event.contexts.runtime.name).toBe("node");
    expect(event.breadcrumbs[0].message.length).toBeLessThanOrEqual(120);
  });

  it("scrubs error messages: query strings, bearer tokens, JWTs, emails and long secrets", () => {
    // secret-scan:allow (a made-up test value)
    const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijk";
    const text = scrubText(
      `failed for a@b.co at https://x.test/v1?token=abc: Bearer ${jwt} key=0123456789abcdef0123456789abcdef0123`,
    );
    expect(text).toBe(
      "failed for [email] at https://x.test/v1?[removed] Bearer [removed] key=[removed]",
    );
    expect(scrubText(`auth Bearer ${jwt} done`)).toBe("auth Bearer [removed] done");
    expect(scrubText(`raw ${jwt}`)).toBe("raw [jwt]");
    expect(scrubText("id 0123456789abcdef0123456789abcdef0123 end")).toBe("id [secret] end");
    expect(scrubText("relation orders does not exist")).toBe("relation orders does not exist"); // normal text is kept
  });

  it("scrubs the exception message of a report", () => {
    const event = scrubEvent({
      exception: { values: [{ value: "no user a@b.co with token=xyz" }] },
    });
    expect(event.exception.values[0].value).toBe("no user [email] with token=[removed]");
  });

  it("the error handler reports a crash (500) but not a normal refusal (4xx)", async () => {
    const monitor = { capture: vi.fn() };
    const adminDb = fakeDb(() => ({ data: null, error: { code: "XX000", message: "boom" } }));
    const { app } = buildTestApp({
      monitor,
      adminDb,
      userDb: fakeDb(() => ({ data: null, error: { code: "XX000" } })),
    });
    expect((await send(app, "get", "/v1/me")).status).toBe(500);
    expect(monitor.capture).toHaveBeenCalledTimes(1);
    expect(monitor.capture.mock.calls[0][1]).toHaveProperty("requestId");

    monitor.capture.mockClear();
    expect((await send(app, "get", "/v1/admin/reviews")).status).toBe(403);
    expect((await request(app).get("/v1/me")).status).toBe(401);
    expect(monitor.capture).not.toHaveBeenCalled();
  });

  it("a failing monitor cannot break the response", async () => {
    const monitor = {
      capture: vi.fn(() => {
        throw new Error("sentry down");
      }),
    };
    const { app } = buildTestApp({
      monitor,
      userDb: fakeDb(() => ({ data: null, error: { code: "XX000" } })),
    });
    const res = await send(app, "get", "/v1/me");
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("internal_error");
  });
});

// ---------------------------------------------------------------------------------------------
describe("retention job", () => {
  it("purges with the documented retention periods and reports what it removed", async () => {
    const rpc = vi.fn(async () => ({ data: { chatThreads: 2, pushTokens: 5 }, error: null }));
    const log = { info: vi.fn(), error: vi.fn() };
    const job = createMaintenance({ admin: { rpc }, log });
    expect(await job.run()).toEqual({ chatThreads: 2, pushTokens: 5 });
    expect(rpc).toHaveBeenCalledWith("purge_stale_data", { p_chat_days: 365, p_token_days: 90 });
    expect(log.info).toHaveBeenCalled();
  });

  it("never throws, and never runs two passes at once", async () => {
    const log = { error: vi.fn() };
    const failing = createMaintenance({
      admin: { rpc: vi.fn(async () => ({ data: null, error: { code: "08006" } })) },
      log,
    });
    expect(await failing.run()).toBeNull();
    expect(log.error).toHaveBeenCalled();

    let release;
    const rpc = vi.fn(
      () => new Promise((resolve) => (release = () => resolve({ data: {}, error: null }))),
    );
    const slow = createMaintenance({ admin: { rpc }, log });
    const first = slow.run();
    expect(await slow.run()).toBeNull(); // second call while the first is running
    release();
    await first;
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------------------------
describe("production configuration is checked at start-up", () => {
  const base = {
    NODE_ENV: "production",
    SUPABASE_URL: "https://x.supabase.co",
    SUPABASE_PUBLISHABLE_KEY: "pk-0123456789",
    // secret-scan:allow (a made-up test value)
    SUPABASE_SECRET_KEY: "sk-0123456789",
    IMAGEKIT_URL_ENDPOINT: "https://ik.imagekit.io/x",
    IMAGEKIT_PUBLIC_KEY: "public_12345",
    // secret-scan:allow (a made-up test value)
    IMAGEKIT_PRIVATE_KEY: "private_12345",
    CORS_ORIGINS: "https://admin.example.com",
  };

  it("accepts a correct production configuration", () => {
    expect(parseEnv(base).CORS_ORIGINS).toEqual(["https://admin.example.com"]);
    expect(
      parseEnv({ ...base, SENTRY_DSN: "https://k@o0.ingest.sentry.io/1", APP_VERSION: "1.0.0" })
        .APP_VERSION,
    ).toBe("1.0.0");
  });

  it("refuses plain http for Supabase or for a browser origin in production", () => {
    expect(() => parseEnv({ ...base, SUPABASE_URL: "http://x.supabase.co" })).toThrow(/https/);
    expect(() => parseEnv({ ...base, CORS_ORIGINS: "http://admin.example.com" })).toThrow(/https/);
    expect(() =>
      parseEnv({ ...base, CORS_ORIGINS: "https://a.example.com,http://b.example.com" }),
    ).toThrow(/https/);
  });

  it("still allows http://localhost while developing, and never a wildcard", () => {
    const dev = {
      ...base,
      NODE_ENV: "development",
      SUPABASE_URL: "http://127.0.0.1:54321",
      CORS_ORIGINS: "http://localhost:5173",
    };
    expect(parseEnv(dev).CORS_ORIGINS).toEqual(["http://localhost:5173"]);
    expect(() => parseEnv({ ...dev, CORS_ORIGINS: "*" })).toThrow(/wildcard/);
  });

  it("error text names the broken variable, never its value", () => {
    try {
      // secret-scan:allow (a made-up test value)
      parseEnv({ ...base, SUPABASE_SECRET_KEY: "x" });
      throw new Error("should have thrown");
    } catch (err) {
      expect(err.message).toContain("SUPABASE_SECRET_KEY");
      expect(err.message).not.toContain("pk-0123456789");
    }
  });
});
