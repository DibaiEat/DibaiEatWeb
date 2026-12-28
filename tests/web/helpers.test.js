import { describe, expect, it, vi } from "vitest";
import { normalizePhone } from "../../src/core/phone.js";
import { safeNext } from "../../src/core/safe-next.js";
import { withSafePayments, withoutDevSettings } from "../../src/server/config/env.js";
import { createTtlCache } from "../../src/server/modules/public/ttl-cache.js";
import { BUNDLED_TRANSLATIONS, EN_KEYS } from "../../src/shared/index.js";

describe("safeNext", () => {
  it("only ever leads to a page of this website", () => {
    expect(safeNext("/cart?x=1")).toBe("/cart?x=1");
    for (const bad of [
      "//evil.com",
      "/\\evil.com",
      "https://evil.com",
      "javascript:alert(1)",
      "/a\nb",
      undefined,
      ["/a"],
    ]) {
      expect(safeNext(bad)).toBe("/");
    }
  });
});

describe("normalizePhone", () => {
  it("accepts the ways people type an Indian mobile number", () => {
    for (const n of [
      "9876543210",
      "98765 43210",
      "09876543210",
      "+91 98765-43210",
      "919876543210",
    ]) {
      expect(normalizePhone(n)).toBe("+919876543210");
    }
  });
  it("leaves anything else for the check to refuse", () => {
    expect(normalizePhone("12345")).toBe("12345");
    expect(normalizePhone(null)).toBe("");
  });
});

describe("withoutDevSettings", () => {
  const dev = {
    DEV_FIXED_OTP: "000000",
    DEV_FIXED_OTP_EMAILS: "t@example.com",
    CORS_ORIGINS: "http://localhost:5173,https://admin.example.com",
  };
  it("switches the fixed sign-in code off on a live server", () => {
    const { source, dropped } = withoutDevSettings({ ...dev, NODE_ENV: "production" });
    expect(source.DEV_FIXED_OTP).toBeUndefined();
    expect(source.DEV_FIXED_OTP_EMAILS).toBeUndefined();
    expect(source.CORS_ORIGINS).toBe("https://admin.example.com");
    expect(dropped).toHaveLength(3);
  });
  it("changes nothing in development", () => {
    const source = { ...dev, NODE_ENV: "development" };
    expect(withoutDevSettings(source)).toEqual({ source, dropped: [] });
  });
});

describe("createTtlCache", () => {
  it("shares one load, expires, forgets failures and stays small", async () => {
    let now = 0;
    const cache = createTtlCache({ ttlMs: 10, max: 2, now: () => now });
    const load = vi.fn(async () => "a");
    expect(await Promise.all([cache.get("k", load), cache.get("k", load)])).toEqual(["a", "a"]);
    expect(load).toHaveBeenCalledTimes(1);
    now = 11;
    await cache.get("k", load);
    expect(load).toHaveBeenCalledTimes(2);

    await expect(cache.get("bad", async () => Promise.reject(new Error("x")))).rejects.toThrow("x");
    expect(await cache.get("bad", async () => "fine")).toBe("fine");

    await cache.get("third", async () => 3);
    expect(cache.size).toBe(2);
  });
});

describe("Hindi", () => {
  it("has every text of the website itself", () => {
    expect(EN_KEYS.filter((k) => k.startsWith("web.") && !BUNDLED_TRANSLATIONS.hi[k])).toEqual([]);
  });
});

describe("withSafePayments", () => {
  const good = {
    NODE_ENV: "production",
    RAZORPAY_KEY_ID: "rzp_live_abc123",
    RAZORPAY_KEY_SECRET: "a-key-secret",
    RAZORPAY_WEBHOOK_SECRET: "a-long-webhook-secret",
  };
  const isOn = (over) => {
    const { source, problem } = withSafePayments({ ...good, ...over });
    // off means none of the three is left; the reason never contains a value
    if (problem) {
      expect(Object.keys(source).filter((n) => /KEY|SECRET/.test(n))).toEqual([]);
      expect(problem).not.toMatch(/abc123|a-key-secret|webhook-secret/);
    }
    return !problem;
  };

  it("needs all three settings, and only switches payments off when one is missing", () => {
    expect(isOn({})).toBe(true);
    expect(isOn({ RAZORPAY_KEY_SECRET: undefined })).toBe(false);
    expect(isOn({ RAZORPAY_WEBHOOK_SECRET: " " })).toBe(false);
    expect(isOn({ RAZORPAY_WEBHOOK_SECRET: "short" })).toBe(false);
    expect(isOn({ RAZORPAY_KEY_ID: "something-else" })).toBe(false);
    expect(withSafePayments({ NODE_ENV: "production" }).problem).toBeNull();
  });

  it("removes spaces that were pasted along", () => {
    const { source } = withSafePayments({ ...good, RAZORPAY_KEY_ID: " rzp_live_abc123 " });
    expect(source.RAZORPAY_KEY_ID).toBe("rzp_live_abc123");
  });

  it("refuses test keys on a live website, where a made-up card would be a free meal", () => {
    const test = { RAZORPAY_KEY_ID: "rzp_test_abc123" };
    expect(isOn(test)).toBe(false);
    expect(isOn({ ...test, RAZORPAY_TEST_MODE: "on" })).toBe(true);
    expect(isOn({ ...test, NODE_ENV: "development" })).toBe(true);
  });
});
