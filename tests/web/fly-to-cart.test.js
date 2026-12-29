import { describe, expect, it } from "vitest";
import { bow } from "@/customer/lib/fly-to-cart";

describe("the way of a dish into the cart", () => {
  const ways = {
    "up to the header": [{ x: 700, y: 650 }, { x: 1415, y: 39 }],
    "down to the bar of a phone": [{ x: 70, y: 300 }, { x: 45, y: 880 }],
  };
  for (const [name, [from, to]] of Object.entries(ways)) {
    it(`starts at the dish, ends in the cart and stays on the screen (${name})`, () => {
      const way = bow(from, to);
      expect(way[0]).toMatchObject(from);
      expect(way.at(-1).x).toBeCloseTo(to.x);
      expect(way.at(-1).y).toBeCloseTo(to.y);
      for (const p of way) expect(p.y).toBeGreaterThan(0);
    });
  }
  it("first goes up a little on its way down", () => {
    const way = bow({ x: 70, y: 300 }, { x: 45, y: 880 });
    expect(Math.min(...way.map((p) => p.y))).toBeLessThan(300);
  });
});
