import { describe, expect, it } from "vitest";
import { onMap } from "@/customer/lib/dibai-map";
import { spreadPins } from "@/customer/lib/spread-pins";

// shops of Railway Road, a few steps from each other
const ROAD = [
  [28.2076836, 78.2540632],
  [28.2074632, 78.2537826],
  [28.2077463, 78.2538089],
  [28.2073349, 78.2547662],
  [28.207384, 78.2536901],
  [28.2049419, 78.2618679],
  [28.2070659, 78.2555528],
  [28.2063526, 78.2575056],
].map(([lat, lng]) => onMap(lat, lng));

const SIZES = {
  phone: { box: [165, 260], label: [160, 54], zoom: 0.62 },
  big: { box: [620, 430], label: [250, 74], zoom: 1.15 },
};

describe("the pins on the map of the town", () => {
  for (const [name, size] of Object.entries(SIZES)) {
    it(`keeps the names readable and inside the box (${name})`, () => {
      const { pins, zoom } = spreadPins(ROAD, size);
      const px = pins.map((p) => ({ x: p.x * zoom, y: p.y * zoom }));
      const xs = px.map((p) => p.x);
      expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(size.box[0] + 3);
      px.forEach((a, i) =>
        px.slice(i + 1).forEach((b) => {
          const apart =
            Math.abs(a.x - b.x) >= size.label[0] - 6 || Math.abs(a.y - b.y) >= size.label[1] - 6;
          expect(apart).toBe(true);
        }),
      );
    });
  }

  it("works for one restaurant and for two on the same spot", () => {
    expect(spreadPins([ROAD[0]], SIZES.big).pins).toEqual([ROAD[0]]);
    const [a, b] = spreadPins([ROAD[0], ROAD[0]], SIZES.big).pins;
    expect(a).not.toEqual(b);
  });
});
