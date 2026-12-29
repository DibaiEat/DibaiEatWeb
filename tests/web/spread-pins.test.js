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
  phone: { box: [165, 260], label: [ROAD.map((_, i) => 110 + i * 11), 54], zoom: 0.62 },
  big: { box: [620, 430], label: [ROAD.map((_, i) => 180 + i * 15), 74], zoom: 1.15 },
};

describe("the pins on the map of the town", () => {
  for (const [name, size] of Object.entries(SIZES)) {
    it(`keeps the names readable and inside the box (${name})`, () => {
      const { pins, zoom } = spreadPins(ROAD, size);
      const px = pins.map((p) => ({ x: p.x * zoom, y: p.y * zoom }));
      const xs = px.map((p) => p.x);
      expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(size.box[0] + 3);
      const [wide, high] = size.label;
      px.forEach((a, i) =>
        px.forEach((b, j) => {
          if (i === j || b.x < a.x) return; // `a` is the left one, its name reaches to the right
          expect(b.x - a.x >= wide[i] - 6 || Math.abs(a.y - b.y) >= high - 6).toBe(true);
        }),
      );
    });
  }

  it("leaves a pin where it is when nothing is in its way, and moves the others only a little", () => {
    const { pins, zoom } = spreadPins(ROAD, SIZES.big);
    const px = pins.map((p, i) => Math.hypot(p.x - ROAD[i].x, p.y - ROAD[i].y) * zoom);
    expect(px[5]).toBe(0); // Crispy Crust, far from the crowd
    expect(Math.max(...px)).toBeLessThan(240);
    // the server and the browser have to draw the same map
    expect(spreadPins(ROAD, SIZES.big).pins).toEqual(pins);
  });

  it("works for one restaurant and for two on the same spot", () => {
    expect(spreadPins([ROAD[0]], SIZES.big).pins).toEqual([ROAD[0]]);
    const [a, b] = spreadPins([ROAD[0], ROAD[0]], SIZES.big).pins;
    expect(a).not.toEqual(b);
  });
});
