import request from "supertest";
import { describe, expect, it } from "vitest";
import { roleFromAppMetadata } from "../../src/server/common/middleware/authenticate.js";
import { parseEnv } from "../../src/server/config/env.js";
import { buildTestApp } from "./helpers.js";

const { app } = buildTestApp();

describe("server hardening", () => {
  it("serves health with security headers and no x-powered-by", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.headers["x-powered-by"]).toBeUndefined();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["strict-transport-security"]).toBeDefined();
  });

  it("returns generic errors without leaking internals", async () => {
    expect((await request(app).get("/nope")).status).toBe(404);
    const bad = await request(app)
      .post("/health")
      .set("Content-Type", "application/json")
      .send("{bad json");
    expect(bad.status).toBe(400);
    expect(JSON.stringify(bad.body)).not.toMatch(/stack|node_modules/i);
  });

  it("rejects oversized bodies", async () => {
    const res = await request(app)
      .post("/health")
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ a: "x".repeat(200_000) }));
    expect(res.status).toBe(413);
  });

  it("only echoes allowlisted CORS origins", async () => {
    const ok = await request(app).get("/health").set("Origin", "https://admin.example.com");
    expect(ok.headers["access-control-allow-origin"]).toBe("https://admin.example.com");
    const bad = await request(app).get("/health").set("Origin", "https://evil.example");
    expect(bad.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

describe("authentication guard", () => {
  it("rejects unauthenticated, malformed and unknown tokens", async () => {
    expect((await request(app).get("/v1/me")).status).toBe(401);
    expect((await request(app).get("/v1/me").set("Authorization", "Basic abc")).status).toBe(401);
    expect((await request(app).get("/v1/me").set("Authorization", "Bearer bad")).status).toBe(401);
  });
});

describe("role resolution", () => {
  it("defaults to customer and rejects unknown roles", () => {
    expect(roleFromAppMetadata(undefined)).toBe("customer");
    expect(roleFromAppMetadata({ role: "driver" })).toBe("driver");
    expect(roleFromAppMetadata({ role: "root" })).toBeNull();
  });
});

describe("env validation", () => {
  it("fails fast on missing config", () => {
    expect(() => parseEnv({ SUPABASE_URL: "not-a-url" })).toThrow(/Invalid environment/);
  });
  it("rejects wildcard CORS", () => {
    expect(() =>
      parseEnv({
        SUPABASE_URL: "https://x.supabase.co",
        SUPABASE_PUBLISHABLE_KEY: "0123456789",
        // secret-scan:allow (a made-up test value)
        SUPABASE_SECRET_KEY: "0123456789",
        IMAGEKIT_URL_ENDPOINT: "https://ik.imagekit.io/demo",
        IMAGEKIT_PUBLIC_KEY: "public_x",
        // secret-scan:allow (a made-up test value)
        IMAGEKIT_PRIVATE_KEY: "private_x",
        CORS_ORIGINS: "*",
      }),
    ).toThrow(/wildcard/);
  });
  it("requires ImageKit config and an https endpoint", () => {
    const base = {
      SUPABASE_URL: "https://x.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "0123456789",
      // secret-scan:allow (a made-up test value)
      SUPABASE_SECRET_KEY: "0123456789",
      IMAGEKIT_PUBLIC_KEY: "public_x",
      // secret-scan:allow (a made-up test value)
      IMAGEKIT_PRIVATE_KEY: "private_x",
    };
    expect(() => parseEnv(base)).toThrow(/IMAGEKIT_URL_ENDPOINT/);
    expect(() =>
      parseEnv({ ...base, IMAGEKIT_URL_ENDPOINT: "http://ik.imagekit.io/demo" }),
    ).toThrow(/IMAGEKIT_URL_ENDPOINT/);
  });
});
