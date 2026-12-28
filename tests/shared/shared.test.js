import { describe, expect, it } from "vitest";
import {
  canTransition,
  computePrice,
  couponDiscount,
  isCustomerCancellable,
  isRole,
} from "../../src/shared/index.js";

describe("order state machine", () => {
  it("lets a vendor accept a placed order", () => {
    expect(canTransition("placed", "accepted", "vendor_owner")).toBe(true);
  });
  it("blocks a customer from accepting or delivering", () => {
    expect(canTransition("picked_up", "delivered", "customer")).toBe(false);
    expect(canTransition("placed", "accepted", "customer")).toBe(false);
  });
  it("blocks a driver from skipping states", () => {
    expect(canTransition("placed", "delivered", "driver")).toBe(false);
    expect(canTransition("ready", "picked_up", "driver")).toBe(false);
  });
  it("has no exits from terminal states", () => {
    expect(canTransition("delivered", "cancelled", "super_admin")).toBe(false);
  });
  it("lets a driver hand an order back only before pickup", () => {
    expect(canTransition("driver_assigned", "ready", "driver")).toBe(true);
    expect(canTransition("picked_up", "ready", "driver")).toBe(false);
    expect(canTransition("driver_assigned", "ready", "customer")).toBe(false);
    expect(canTransition("driver_assigned", "ready", "vendor_owner")).toBe(false);
  });
  it("rejects unknown statuses", () => {
    expect(canTransition("hacked", "delivered", "super_admin")).toBe(false);
  });
  it("only allows customer cancel before preparation", () => {
    expect(isCustomerCancellable("placed")).toBe(true);
    expect(isCustomerCancellable("accepted")).toBe(true);
    expect(isCustomerCancellable("preparing")).toBe(false);
  });
});

describe("roles", () => {
  it("rejects unknown roles", () => {
    expect(isRole("super_admin")).toBe(true);
    expect(isRole("root")).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });
});

describe("couponDiscount (must match the SQL coupon_discount)", () => {
  it("percent: floors, caps and never exceeds the subtotal", () => {
    expect(couponDiscount({ type: "percent", value: 10 }, 20_000)).toBe(2_000);
    expect(couponDiscount({ type: "percent", value: 10, maxDiscountPaise: 500 }, 20_000)).toBe(500);
    expect(couponDiscount({ type: "percent", value: 15 }, 999)).toBe(149); // floor(149.85)
    expect(couponDiscount({ type: "percent", value: 100 }, 10_000)).toBe(10_000);
  });
  it("flat: capped at the subtotal", () => {
    expect(couponDiscount({ type: "flat", value: 300 }, 50_000)).toBe(300);
    expect(couponDiscount({ type: "flat", value: 300 }, 200)).toBe(200);
  });
  it("rejects malformed coupons", () => {
    expect(() => couponDiscount({ type: "percent", value: 101 }, 1000)).toThrow();
    expect(() => couponDiscount({ type: "flat", value: 0 }, 1000)).toThrow();
    expect(() => couponDiscount({ type: "flat", value: 1.5 }, 1000)).toThrow();
    expect(() => couponDiscount({ type: "bogo", value: 5 }, 1000)).toThrow();
    expect(() => couponDiscount({ type: "flat", value: 5 }, -1)).toThrow();
  });
});

describe("computePrice", () => {
  it("computes subtotal, discount, tax and total in paise", () => {
    const r = computePrice({
      lines: [
        { unitPrice: 25_000, quantity: 2 },
        { unitPrice: 9_900, quantity: 1 },
      ],
      deliveryFee: 4_000,
      taxRateBps: 500,
      discount: 5_000,
    });
    expect(r.subtotal).toBe(59_900);
    expect(r.taxable).toBe(54_900);
    expect(r.tax).toBe(2_745);
    expect(r.total).toBe(54_900 + 2_745 + 4_000);
  });
  it("caps discount at the subtotal", () => {
    const r = computePrice({
      lines: [{ unitPrice: 10_000, quantity: 1 }],
      deliveryFee: 0,
      taxRateBps: 0,
      discount: 999_999,
    });
    expect(r.discount).toBe(10_000);
    expect(r.total).toBe(0);
  });
  it("rejects tampered inputs", () => {
    const base = { deliveryFee: 0, taxRateBps: 0, discount: 0 };
    const bad = (line) => () => computePrice({ ...base, lines: [line] });
    expect(bad({ unitPrice: 100, quantity: -1 })).toThrow();
    expect(bad({ unitPrice: 100, quantity: 1.5 })).toThrow();
    expect(bad({ unitPrice: -100, quantity: 1 })).toThrow();
    expect(bad({ unitPrice: NaN, quantity: 1 })).toThrow();
    expect(bad({ unitPrice: 100, quantity: 1000 })).toThrow();
    expect(() => computePrice({ ...base, lines: [] })).toThrow();
  });
});
