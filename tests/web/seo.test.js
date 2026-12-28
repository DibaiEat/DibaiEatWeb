import { afterEach, describe, expect, it, vi } from "vitest";
import { PRIVATE } from "../../src/proxy.js";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

const site = async (env) => {
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  vi.resetModules();
  return import("../../src/core/site.js");
};

describe("the address in search results and shared links", () => {
  it("is SITE_URL, and never localhost on the live website", async () => {
    const live = { NODE_ENV: "production" };
    expect((await site({ ...live, SITE_URL: "" })).SITE_URL).toBe("https://www.dibaieat.com");
    expect((await site({ ...live, SITE_URL: "https://a.example/x" })).SITE_URL).toBe(
      "https://a.example",
    );
    expect((await site({ NODE_ENV: "development", SITE_URL: "" })).SITE_URL).toBe(
      "http://localhost:3000",
    );
  });

  it("gives every public page its own address and a picture", async () => {
    const { pageMeta } = await site({ SITE_URL: "" });
    const meta = pageMeta({ title: "T", description: "D", path: "/terms" });
    expect(meta.alternates.canonical).toBe("/terms");
    expect(meta.openGraph).toMatchObject({ title: "T", url: "/terms" });
    expect(meta.openGraph.images[0]).toMatchObject({ url: "/og.jpg", width: 1200, height: 630 });
    expect(meta.twitter.images).toEqual(meta.openGraph.images);
  });
});

describe("pages kept out of search engines", () => {
  it.each(["/cart", "/order/1", "/orders", "/wallet-add", "/login", "/rate/1"])("%s", (path) => {
    expect(PRIVATE.test(path)).toBe(true);
  });
  it.each(["/", "/restaurants", "/restaurant/1", "/search", "/coupons", "/terms"])(
    "but not %s",
    (path) => {
      expect(PRIVATE.test(path)).toBe(false);
    },
  );
});
