import { describe, expect, it } from "vitest";
import {
  DEFAULT_TILES,
  fitPoints,
  pointInView,
  project,
  safeTiles,
  TILE,
  tilesFor,
  tileUrl,
  unproject,
} from "../../src/shared/map.js";

const A = { latitude: 28.2, longitude: 78.25 };
const B = { latitude: 28.215, longitude: 78.27 };

describe("tile map arithmetic", () => {
  it("puts 0,0 in the middle of the world and comes back to the same point", () => {
    expect(project({ latitude: 0, longitude: 0 }, 1)).toEqual({ x: TILE, y: expect.closeTo(TILE) });
    const back = unproject(project(A, 16), 16);
    expect(back.latitude).toBeCloseTo(A.latitude, 8);
    expect(back.longitude).toBeCloseTo(A.longitude, 8);
  });

  it("knows the tile OpenStreetMap uses for a known place", () => {
    // Berlin, zoom 10: tile 550/335 (OpenStreetMap wiki formula)
    const p = project({ latitude: 52.52, longitude: 13.405 }, 10);
    expect([Math.floor(p.x / TILE), Math.floor(p.y / TILE)]).toEqual([550, 335]);
  });

  it("covers the whole view with tiles", () => {
    const tiles = tilesFor(A, 15, 340, 200);
    expect(Math.min(...tiles.map((t) => t.left))).toBeLessThanOrEqual(0);
    expect(Math.min(...tiles.map((t) => t.top))).toBeLessThanOrEqual(0);
    expect(Math.max(...tiles.map((t) => t.left + TILE))).toBeGreaterThanOrEqual(340);
    expect(Math.max(...tiles.map((t) => t.top + TILE))).toBeGreaterThanOrEqual(200);
    expect(new Set(tiles.map((t) => t.key)).size).toBe(tiles.length);
  });

  it("fits every point inside the padding, as close as possible", () => {
    const v = fitPoints([A, B], 340, 220, { padding: 40 });
    for (const p of [A, B]) {
      const at = pointInView(p, v.center, v.zoom, 340, 220);
      expect(at.left).toBeGreaterThanOrEqual(39);
      expect(at.left).toBeLessThanOrEqual(301);
      expect(at.top).toBeGreaterThanOrEqual(39);
      expect(at.top).toBeLessThanOrEqual(181);
    }
    expect(fitPoints([A], 340, 220).zoom).toBe(16);
    expect(fitPoints([], 340, 220)).toBeNull();
  });

  it("only accepts https tile addresses with all three parts", () => {
    const own = "https://tiles.example.com/{z}/{x}/{y}.png?key=public";
    expect(safeTiles(own)).toBe(own);
    for (const bad of [undefined, "", "http://a.b/{z}/{x}/{y}.png", "https://a.b/{z}/{x}.png"])
      expect(safeTiles(bad)).toBe(DEFAULT_TILES);
    expect(tileUrl(own, { x: 1, y: 2, z: 3 })).toBe(
      "https://tiles.example.com/3/1/2.png?key=public",
    );
  });
});
