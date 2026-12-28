import { describe, expect, it } from "vitest";
import { freshNotices, noticePath } from "@/customer/lib/notices";

const ORDER = "0b8f3a52-7c1d-4e7a-9f10-2a6d5c4b3e21";

describe("toasts for new notifications", () => {
  const list = [
    { id: "3", read: false },
    { id: "2", read: true },
    { id: "1", read: false },
  ];
  it("says nothing about what was there when the page opened", () => {
    expect(freshNotices(null, list)).toEqual([]);
  });
  it("picks only the new unread ones", () => {
    expect(freshNotices(new Set(["1"]), list)).toEqual([{ id: "3", read: false }]);
    expect(freshNotices(new Set(["1", "2", "3"]), list)).toEqual([]);
  });
  it("opens the page it is about, and never an address made of something else", () => {
    expect(noticePath({ orderId: ORDER })).toBe(`/order/${ORDER}`);
    expect(noticePath({ orderId: "../admin" })).toBe(null);
    expect(noticePath({ chat: true })).toBe("/support");
    expect(noticePath({ subscriptionId: "x" })).toBe("/subscriptions");
    expect(noticePath(undefined)).toBe(null);
  });
});
