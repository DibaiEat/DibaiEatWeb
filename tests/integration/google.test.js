import { createHash, createSign, generateKeyPairSync } from "node:crypto";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createGoogleVerifier, GoogleUnavailable } from "../../src/server/infra/google/id-token.js";
import { buildTestApp } from "./helpers.js";

const CLIENT = "123-abc.apps.googleusercontent.com";
const NONCE = "0f9d1c1e-1111-4222-8333-444455556666";
const NOW = 1_800_000_000_000;
const google = generateKeyPairSync("rsa", { modulusLength: 2048 });
const stranger = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...google.publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" };

const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
function token(claims = {}, { head = {}, key = google.privateKey } = {}) {
  const body = [
    part({ alg: "RS256", kid: "k1", typ: "JWT", ...head }),
    part({
      iss: "https://accounts.google.com",
      aud: CLIENT,
      sub: "1",
      iat: NOW / 1000 - 5,
      exp: NOW / 1000 + 3600,
      nonce: createHash("sha256").update(NONCE).digest("hex"),
      email: "Asha@Gmail.com",
      email_verified: true,
      name: "Asha",
      ...claims,
    }),
  ].join(".");
  return `${body}.${createSign("RSA-SHA256").update(body).sign(key).toString("base64url")}`;
}
const keysAnswer = () => ({
  ok: true,
  headers: new Headers({ "cache-control": "public, max-age=3600" }),
  json: async () => ({ keys: [jwk] }),
});
const verifier = (fetchImpl = vi.fn(async () => keysAnswer()), now = () => NOW) =>
  createGoogleVerifier({ clientId: CLIENT, fetchImpl, now });

describe("checking a Google ID token", () => {
  it("accepts a real one", async () => {
    expect(await verifier()(token(), NONCE)).toEqual({
      email: "asha@gmail.com",
      name: "Asha",
      vouched: true,
    });
  });

  it("refuses everything that is not exactly right", async () => {
    const check = verifier();
    const [head, body, signature] = token().split(".");
    const bad = {
      "signed by somebody else": token({}, { key: stranger.privateKey }),
      "made for another website": token({ aud: "other.apps.googleusercontent.com" }),
      "another issuer": token({ iss: "https://evil.example" }),
      expired: token({ exp: NOW / 1000 - 120 }),
      "no expiry": token({ exp: undefined }),
      "from the future": token({ iat: NOW / 1000 + 600 }),
      "another nonce": token({ nonce: "x" }),
      "no nonce": token({ nonce: undefined }),
      "the raw nonce": token({ nonce: NONCE }),
      "an unverified address": token({ email_verified: false }),
      "no address": token({ email: undefined }),
      "unknown key": token({}, { head: { kid: "k2" } }),
      "no algorithm": `${part({ alg: "none", kid: "k1" })}.${body}.`,
      "a shared-secret algorithm": token({}, { head: { alg: "HS256" } }),
      "changed content": `${head}.${part({ email: "owner@gmail.com" })}.${signature}`,
      garbage: "x".repeat(40),
      "broken parts": "a.b.c",
    };
    for (const [why, value] of Object.entries(bad)) {
      expect(await check(value, NONCE), why).toBe(null);
    }
    expect(await check(token(), "another-nonce-altogether")).toBe(null);
  });

  it("does not let Google vouch for a mailbox it does not run", async () => {
    expect((await verifier()(token({ email: "a@yahoo.com" }), NONCE)).vouched).toBe(false);
    expect((await verifier()(token({ email: "a@firm.in", hd: "firm.in" }), NONCE)).vouched).toBe(
      true,
    );
  });

  it("keeps Google's keys, and made-up key ids do not make it ask again and again", async () => {
    let time = NOW;
    const fetchImpl = vi.fn(async () => keysAnswer());
    const check = verifier(fetchImpl, () => time);
    await Promise.all([check(token(), NONCE), check(token(), NONCE)]);
    for (let i = 0; i < 5; i++) await check(token({}, { head: { kid: `x${i}` } }), NONCE);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    time += 61_000;
    await check(token({}, { head: { kid: "new" } }), NONCE);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("says when Google cannot be reached", async () => {
    const down = verifier(async () => ({ ok: false, status: 503 }));
    await expect(down(token(), NONCE)).rejects.toBeInstanceOf(GoogleUnavailable);
  });
});

describe("POST /v1/auth/google", () => {
  const send = (app, body = {}) =>
    request(app)
      .post("/v1/auth/google")
      .send({ app: "customer", idToken: token(), nonce: NONCE, ...body });

  it("signs in the owner of the address, making the account when it is new", async () => {
    const { app, admin, authClient } = buildTestApp({ verifyGoogle: verifier() });
    const res = await send(app);
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBe("at");
    expect(admin.auth.admin.generateLink).toHaveBeenCalledWith({
      type: "magiclink",
      email: "asha@gmail.com",
      options: { data: { full_name: "Asha" } },
    });
    expect(authClient.auth.verifyOtp).toHaveBeenCalledWith({
      email: "asha@gmail.com",
      token: "123456",
      type: "email",
    });
  });

  it("makes no session and no account for a bad token", async () => {
    const { app, admin } = buildTestApp({ verifyGoogle: verifier() });
    const res = await send(app, { idToken: token({ aud: "x" }) });
    expect(res.status).toBe(401);
    expect(admin.auth.admin.generateLink).not.toHaveBeenCalled();
  });

  it("sends other addresses to the email code", async () => {
    const { app, admin } = buildTestApp({ verifyGoogle: verifier() });
    const res = await send(app, { idToken: token({ email: "a@yahoo.com" }) });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("google_use_email");
    expect(admin.auth.admin.generateLink).not.toHaveBeenCalled();
  });

  it("is for customers only, and needs the nonce", async () => {
    const { app } = buildTestApp({ verifyGoogle: verifier() });
    for (const appId of ["vendor", "driver", "admin"]) {
      expect((await send(app, { app: appId })).status).toBe(400);
    }
    expect((await send(app, { nonce: undefined })).status).toBe(400);
    const staff = buildTestApp({ verifyGoogle: verifier(), appMetadata: { role: "super_admin" } });
    expect((await send(staff.app)).status).toBe(403);
    expect(staff.calls.signOut).toHaveLength(1);
  });

  it("is off without a client ID, and an outage is not the person's fault", async () => {
    expect((await send(buildTestApp().app)).status).toBe(503);
    const verifyGoogle = verifier(async () => {
      throw new Error("offline");
    });
    expect((await send(buildTestApp({ verifyGoogle }).app)).status).toBe(503);
  });
});
