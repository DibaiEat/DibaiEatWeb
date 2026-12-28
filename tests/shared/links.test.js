import { describe, expect, it } from "vitest";
import { isDialablePhone, isHttpsUrl, isTrustedPaymentUrl } from "../../src/shared/links.js";

describe("isTrustedPaymentUrl", () => {
  it("accepts https pages on Razorpay's domains", () => {
    for (const url of [
      "https://rzp.io/i/abc123",
      "https://pages.razorpay.com/pl_123",
      "https://api.razorpay.com/v1/x",
      "https://RZP.io/i/abc",
    ]) {
      expect(isTrustedPaymentUrl(url), url).toBe(true);
    }
  });

  it("refuses look-alike hosts, other schemes, credentials in the URL and non-strings", () => {
    for (const url of [
      "http://rzp.io/i/abc", // not https
      "https://rzp.io.evil.com/i/abc", // suffix trick
      "https://evilrzp.io/i/abc", // prefix trick
      "https://razorpay.com.evil.net/",
      "https://notrazorpay.com/",
      "https://rzp.io@evil.com/", // the real host is evil.com
      "https://user:pw@rzp.io/i/abc",
      "javascript:alert(1)",
      "intent://x#Intent;scheme=http;end",
      "dibaieat://wallet",
      "//rzp.io/i/abc",
      "rzp.io/i/abc",
      "",
      null,
      undefined,
      42,
      { toString: () => "https://rzp.io/" },
      `https://rzp.io/${"a".repeat(3000)}`,
    ]) {
      expect(isTrustedPaymentUrl(url), String(url)).toBe(false);
    }
  });
});

describe("isDialablePhone", () => {
  it("accepts digits with an optional leading +", () => {
    for (const p of ["+919876543210", "9876543210", "+14155550123", "0201234567"]) {
      expect(isDialablePhone(p), p).toBe(true);
    }
  });

  it("refuses anything that could change the meaning of a tel: link", () => {
    for (const p of [
      "+91 98765 43210",
      "98765;43210",
      "tel:123456",
      "+91-9876543210",
      "123",
      "1".repeat(16),
      "+",
      "",
      "98765#1",
      "98765,1",
      null,
      9876543210,
    ]) {
      expect(isDialablePhone(p), String(p)).toBe(false);
    }
  });
});

describe("isHttpsUrl", () => {
  it("accepts https and refuses everything else", () => {
    expect(isHttpsUrl("https://dibaieat.example/privacy")).toBe(true);
    for (const u of [
      "http://x.test",
      "javascript:alert(1)",
      "https://u:p@x.test",
      "ftp://x.test",
      "",
      null,
      "not a url",
    ]) {
      expect(isHttpsUrl(u), String(u)).toBe(false);
    }
  });
});
