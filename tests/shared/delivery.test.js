import { describe, expect, it } from "vitest";
import { computeDeliveryFee, distanceKm } from "../../src/shared/index.js";

const rule = {
  mode: "distance",
  fixedPaise: 3000,
  basePaise: 2500,
  perKmPaise: 700,
  freeKm: 2,
  maxKm: 10,
  tiers: [
    { uptoKm: 6, feePaise: 3500 },
    { uptoKm: 3, feePaise: 2000 },
    { uptoKm: 10, feePaise: 5000 },
  ],
};

describe("distanceKm", () => {
  it("is ~0 for the same point and ~111 km per degree of latitude", () => {
    const p = { latitude: 18.5, longitude: 73.8 };
    expect(distanceKm(p, p)).toBeCloseTo(0, 5);
    expect(distanceKm({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 })).toBeCloseTo(
      111.19,
      1,
    );
  });
  it("rejects invalid coordinates", () => {
    expect(() =>
      distanceKm({ latitude: NaN, longitude: 0 }, { latitude: 0, longitude: 0 }),
    ).toThrow();
  });
});

describe("computeDeliveryFee", () => {
  it("fixed mode ignores distance inside the radius", () => {
    expect(computeDeliveryFee({ ...rule, mode: "fixed" }, 8)).toBe(3000);
  });
  it("distance mode: base + per started km beyond the free km", () => {
    expect(computeDeliveryFee(rule, 1.5)).toBe(2500);
    expect(computeDeliveryFee(rule, 2)).toBe(2500);
    expect(computeDeliveryFee(rule, 2.1)).toBe(2500 + 700);
    expect(computeDeliveryFee(rule, 5)).toBe(2500 + 3 * 700);
  });
  it("flexible mode picks the tier regardless of tier order", () => {
    const r = { ...rule, mode: "flexible" };
    expect(computeDeliveryFee(r, 2.5)).toBe(2000);
    expect(computeDeliveryFee(r, 4)).toBe(3500);
    expect(computeDeliveryFee(r, 9.9)).toBe(5000);
  });
  it("returns null beyond maxKm and throws on bad input", () => {
    expect(computeDeliveryFee(rule, 10.01)).toBeNull();
    expect(() => computeDeliveryFee(rule, -1)).toThrow();
    expect(() => computeDeliveryFee(rule, NaN)).toThrow();
    expect(() => computeDeliveryFee({ ...rule, mode: "free" }, 1)).toThrow();
  });
});
