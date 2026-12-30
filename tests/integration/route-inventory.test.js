import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { as, buildTestApp } from "./helpers.js";

/**
 * API inventory and access check (OWASP API9 "improper inventory management" + API5 "broken function
 * level authorization").
 *
 * It discovers EVERY route the app exposes, then proves:
 *   1. every route except a short, explicit public list refuses an anonymous caller (401);
 *   2. every /v1/admin route refuses every signed-in non-admin (403);
 *   3. docs/API_ROUTES.md lists exactly these routes (run `npm run docs:routes` to refresh it).
 *
 * So a new route cannot be added without authentication by accident: this test fails until it is
 * either protected or deliberately added to PUBLIC below, which a reviewer will see.
 */

/** Routes that anyone may call, each with the reason it is safe. Everything else needs a token. */
const PUBLIC = new Map([
  ["GET /health", "liveness probe, no data"],
  ["GET /health/ready", "readiness probe, says only ready / unavailable"],
  ["GET /v1/i18n/languages", "UI language list (no user data), cached, rate-limited"],
  ["GET /v1/i18n/languages/:code", "UI text for one language (no user data), cached, rate-limited"],
  [
    "POST /v1/auth/otp/request",
    "starts a sign-in; same answer for every email; rate-limited per IP and per email",
  ],
  ["POST /v1/auth/otp/verify", "finishes a sign-in; locks out after 5 wrong codes per email"],
  [
    "POST /v1/auth/password",
    "admin website, and customers while CUSTOMER_SIGN_IN is password; 5 wrong passwords per email lock it for 15 minutes; one generic error",
  ],
  [
    "POST /v1/auth/sign-up",
    "opens a customer account whose address counts as unproven; rate-limited per IP and per email",
  ],
  ["POST /v1/auth/google", "Google sign-in; the server verifies the ID token"],
  [
    "POST /v1/auth/refresh",
    "needs a valid refresh token (body for phones, httpOnly cookie + Origin check on the web)",
  ],
  [
    "POST /v1/webhooks/razorpay",
    "only accepted with a valid Razorpay HMAC signature over the raw body",
  ],
  ...[
    ["config", "currency, tax rate and which payment methods are on"],
    ["home", "active restaurants, dishes, categories and live banners near a point"],
    ["categories", "active categories"],
    ["search", "active restaurants and dishes only"],
    ["coupons", "coupons the admin marked public"],
    ["restaurants", "active restaurants near a point"],
    ["restaurants/:restaurantId", "one active restaurant"],
    ["restaurants/:restaurantId/menu", "active dishes of an active restaurant"],
    ["restaurants/:restaurantId/delivery", "distance and fee to a point"],
    ["restaurants/:restaurantId/reviews", "visible dish reviews, short names only"],
  ].map(([path, why]) => [
    `GET /v1/public/${path}`,
    `guest browsing: ${why}; read-only client, cached, rate-limited`,
  ]),
]);

// ---- discover the routes ---------------------------------------------------------------------------
// Express 5 keeps no mount path on a layer, so record it as routers are mounted.
const proto = express.Router.prototype;
const originalUse = proto.use;
proto.use = function patchedUse(...args) {
  const before = this.stack.length;
  const result = originalUse.apply(this, args);
  const mount = typeof args[0] === "string" ? args[0] : "/";
  for (const layer of this.stack.slice(before)) layer.mountPath = mount;
  return result;
};

const join = (a, b) => `${a}/${b}`.replace(/\/+/g, "/");

function collect(router, prefix = "") {
  const found = [];
  for (const layer of router.stack) {
    if (layer.route) {
      for (const method of Object.keys(layer.route.methods)) {
        if (method === "_all") continue;
        found.push({ method: method.toUpperCase(), path: join(prefix, layer.route.path) });
      }
    } else if (layer.handle?.stack) {
      found.push(...collect(layer.handle, join(prefix, layer.mountPath ?? "/")));
    }
  }
  return found;
}

const normalize = (p) => (p.length > 1 ? p.replace(/\/$/, "") : p);
const UUID = "11111111-1111-4111-8111-111111111111";
const concrete = (p) => p.replace(/:(\w+)/g, (_m, name) => (name === "code" ? "hi" : UUID));

let routes = [];
beforeAll(() => {
  const { app } = buildTestApp();
  const seen = new Set();
  routes = collect(app.router)
    .map((r) => ({ ...r, path: normalize(r.path) }))
    .filter((r) => (seen.has(`${r.method} ${r.path}`) ? false : seen.add(`${r.method} ${r.path}`)))
    .sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
});

/** Rate limits are per app instance, so hand out a fresh app every few dozen requests. */
function prober() {
  let current = buildTestApp({ appMetadata: {} }).app;
  let used = 0;
  return async (route, token) => {
    if (used >= 60) {
      current = buildTestApp().app;
      used = 0;
    }
    used += 1;
    const req = request(current)[route.method.toLowerCase()](concrete(route.path)).timeout(8000);
    const withAuth = token ? req.set(as(token)) : req;
    return ["POST", "PUT", "PATCH"].includes(route.method) ? withAuth.send({}) : withAuth;
  };
}

const key = (r) => `${r.method} ${r.path}`;

describe("route inventory", () => {
  it("finds the whole API (a sanity floor so this test cannot silently check nothing)", () => {
    expect(routes.length).toBeGreaterThan(120);
    for (const must of [
      "GET /v1/me",
      "POST /v1/orders",
      "GET /v1/admin/orders",
      "POST /v1/me/delete-account",
      "POST /v1/webhooks/razorpay",
    ]) {
      expect(routes.map(key), must).toContain(must);
    }
  });

  it("every public route is really in the API (the allowlist cannot go stale)", () => {
    const all = new Set(routes.map(key));
    for (const entry of PUBLIC.keys()) expect(all.has(entry), entry).toBe(true);
  });

  it("every route outside the public list refuses an anonymous caller with 401", async () => {
    const probe = prober();
    const open = [];
    for (const route of routes) {
      if (PUBLIC.has(key(route))) continue;
      const res = await probe(route, undefined);
      if (res.status !== 401) open.push(`${key(route)} -> ${res.status}`);
    }
    expect(open, "routes reachable without a token").toEqual([]);
  }, 120_000);

  it("the public routes answer an anonymous caller (and the webhook is never a free pass)", async () => {
    const probe = prober();
    for (const route of routes.filter((r) => PUBLIC.has(key(r)))) {
      const res = await probe(route, undefined);
      expect(res.status, key(route)).not.toBe(401);
      if (route.path === "/v1/webhooks/razorpay") expect(res.status).toBeGreaterThanOrEqual(400); // no signature, no entry
    }
  }, 60_000);

  it("every /v1/admin route refuses customers, drivers, restaurant owners and managers with 403", async () => {
    const probe = prober();
    const leaks = [];
    for (const route of routes.filter((r) => r.path.startsWith("/v1/admin/"))) {
      for (const token of ["customer-token", "driver-token", "owner-token", "manager-token"]) {
        const res = await probe(route, token);
        if (res.status !== 403) leaks.push(`${key(route)} as ${token} -> ${res.status}`);
      }
    }
    expect(leaks, "admin routes open to non-admins").toEqual([]);
  }, 180_000);

  it("a customer-only area refuses every other role", async () => {
    const probe = prober();
    const leaks = [];
    const customerOnly = routes.filter(
      (r) =>
        /^\/v1\/(subscriptions|wallet)(\/|$)/.test(r.path) ||
        /^\/v1\/orders\/:orderId\/reviews/.test(r.path),
    );
    expect(customerOnly.length).toBeGreaterThan(3);
    for (const route of customerOnly) {
      for (const token of ["driver-token", "owner-token", "manager-token"]) {
        const res = await probe(route, token);
        if (res.status !== 403) leaks.push(`${key(route)} as ${token} -> ${res.status}`);
      }
    }
    expect(leaks).toEqual([]);
  }, 120_000);

  it("docs/API_ROUTES.md matches the real routes (run `npm run docs:routes` after changing routes)", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const file = path.resolve(here, "../../docs/API_ROUTES.md");
    const access = (r) =>
      PUBLIC.has(key(r)) ? "public" : r.path.startsWith("/v1/admin/") ? "super admin" : "signed in";
    const rows = routes.map((r) => `| ${r.method} | \`${r.path}\` | ${access(r)} |`);
    const publicRows = [...PUBLIC].map(([k, why]) => `| \`${k}\` | ${why} |`);
    const doc = [
      "# API routes",
      "",
      "Generated by `tests/integration/route-inventory.test.js` (run `npm run docs:routes` to refresh).",
      "The test fails if this file is out of date, and fails if any route outside the public list answers",
      "without a token, or if any `/v1/admin` route answers a non-admin.",
      "",
      "**Access** only says who may get past the front door. Finer rules (a restaurant owner sees only their",
      "own restaurant, a customer only their own orders, a driver only their own deliveries) are enforced",
      "inside each handler and by Postgres row-level security.",
      "",
      `${routes.length} routes.`,
      "",
      "## Public routes",
      "",
      "| Route | Why it is safe without a token |",
      "|---|---|",
      ...publicRows,
      "",
      "## All routes",
      "",
      "| Method | Path | Access |",
      "|---|---|---|",
      ...rows,
      "",
    ].join("\n");

    if (process.env.UPDATE_ROUTES_DOC) writeFileSync(file, doc);
    expect(readFileSync(file, "utf8").replace(/\r\n/g, "\n")).toBe(doc);
  });
});
