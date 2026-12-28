import request from "supertest";
import { describe, expect, it } from "vitest";
import { buildTestApp } from "../integration/helpers.js";

const WEB = { "X-Client": "web" };
const signIn = (app, headers = WEB) =>
  request(app)
    .post("/v1/auth/otp/verify")
    .set(headers)
    .send({ app: "customer", email: "c@example.com", token: "123456" });

describe("signing in on the website", () => {
  it("keeps the refresh token out of the answer, in an httpOnly SameSite=Strict cookie", async () => {
    const { app } = buildTestApp();
    const res = await signIn(app);
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    expect(JSON.stringify(res.body)).not.toContain("rt-0123456789");
    const [cookie] = res.headers["set-cookie"];
    expect(cookie).toMatch(/^deat_customer_rt=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/v1\/auth/);
  });

  it("still gives the phone apps their token in the answer, and no cookie", async () => {
    const { app } = buildTestApp();
    const res = await signIn(app, {});
    expect(res.body.refreshToken).toBe("rt-0123456789");
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("refreshes with the cookie from this website only", async () => {
    const { app } = buildTestApp();
    const refresh = (headers) =>
      request(app)
        .post("/v1/auth/refresh")
        .set({
          ...WEB,
          Host: "deat.example.com",
          Cookie: "deat_customer_rt=rt-0123456789",
          ...headers,
        })
        .send({ app: "customer" });
    const own = await refresh({ Origin: "https://deat.example.com" });
    expect(own.status).toBe(200);
    expect(own.body.refreshToken).toBeUndefined();
    expect((await refresh({ Origin: "https://evil.example.net" })).status).toBe(403);
    expect((await refresh({ Origin: "null" })).status).toBe(403);
    expect((await refresh({})).status).toBe(403); // no Origin at all
  });

  it("needs the cookie of the same part of the website, and refuses a token in the body", async () => {
    const { app } = buildTestApp();
    const post = (cookie, body) =>
      request(app)
        .post("/v1/auth/refresh")
        .set({
          ...WEB,
          Host: "deat.example.com",
          Origin: "https://deat.example.com",
          Cookie: cookie,
        })
        .send(body);
    expect((await post("deat_vendor_rt=rt-0123456789", { app: "customer" })).status).toBe(401);
    expect((await post("x=1", { app: "customer", refreshToken: "rt-0123456789" })).status).toBe(
      400,
    );
  });
});
