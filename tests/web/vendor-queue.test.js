import { describe, expect, it } from "vitest";
import { groupOf, isLate, matchesOrder, sortQueue } from "@/vendor/lib/queue";
import { axisTop, growthPercent, lastDays, seesMoney, sumDays } from "@/vendor/lib/sales";

const order = (status, minute, more) => ({
  id: `${status}-${minute}`,
  status,
  placedAt: `2026-12-29T10:${String(minute).padStart(2, "0")}:00Z`,
  ...more,
});

describe("the kitchen's queue", () => {
  it("puts new orders first, then the kitchen, then the ready ones, the oldest first in each", () => {
    const list = [
      order("ready", 1),
      order("preparing", 9),
      order("placed", 8),
      order("delivered", 0),
      order("accepted", 3),
      order("placed", 5),
    ];
    expect(sortQueue(list).map((o) => o.id)).toEqual([
      "placed-5",
      "placed-8",
      "accepted-3",
      "preparing-9",
      "ready-1",
    ]);
    expect(sortQueue(undefined)).toEqual([]);
  });

  it("knows no group for a finished order", () => {
    expect(groupOf({ status: "picked_up" })).toBe("ready");
    expect(groupOf({ status: "cancelled" })).toBeNull();
  });

  it("finds an order by number, dish or customer", () => {
    const o = order("placed", 1, {
      orderNumber: "DE0002458",
      deliveryAddress: { contactName: "Asha" },
      items: [{ name: "Veg Burger" }],
    });
    for (const text of ["", " #de0002458 ", "2458", "burger", "ASHA"])
      expect(matchesOrder(o, text), text).toBe(true);
    expect(matchesOrder(o, "pizza")).toBe(false);
    expect(matchesOrder(order("placed", 1), "pizza")).toBe(false);
  });

  it("marks only a waiting order as late, after five minutes", () => {
    const at = (m) => new Date(`2026-12-29T10:${m}:00Z`).getTime();
    expect(isLate(order("placed", 10), at("14"))).toBe(false);
    expect(isLate(order("placed", 10), at("15"))).toBe(true);
    expect(isLate(order("preparing", 10), at("59"))).toBe(false);
  });
});

describe("the figures of the sales pages", () => {
  const daily = [1, 2, 3, 4].map((n) => ({
    date: `2026-12-2${n}`,
    orders: n,
    totalPaise: n * 100,
  }));

  it("adds up the last days and the days before them", () => {
    expect(sumDays(daily, 2)).toEqual({ orders: 7, totalPaise: 700, days: 2 });
    expect(sumDays(daily, 2, 2)).toEqual({ orders: 3, totalPaise: 300, days: 2 });
    expect(sumDays([], 1)).toEqual({ orders: 0, totalPaise: 0, days: 0 });
  });

  it("asks for exactly the days shown", () => {
    expect(lastDays(daily, 1)).toEqual({ from: "2026-12-24", to: "2026-12-24" });
    expect(lastDays(daily, 3)).toEqual({ from: "2026-12-22", to: "2026-12-24" });
    expect(lastDays([], 7)).toBeNull();
  });

  it("compares only with something", () => {
    expect(growthPercent(150, 100)).toBe(50);
    expect(growthPercent(150, 0)).toBeNull();
  });

  it("ends the axis at a round number that no day goes over", () => {
    for (const [paise, top] of [
      [0, 10000],
      [21190, 30000],
      [100000, 100000],
      [100100, 150000],
      [7000000, 8000000],
    ])
      expect(axisTop(paise)).toBe(top);
  });

  it("shows money to the owner only", () => {
    expect(seesMoney({ staffRole: "vendor_owner" })).toBe(true);
    expect(seesMoney({ staffRole: "vendor_manager" })).toBe(false);
    expect(seesMoney(undefined)).toBe(false);
  });
});
