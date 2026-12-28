/**
 * The arithmetic of a tile map (Web Mercator, 256 px tiles), shared by the phone apps and the admin
 * website. A "world pixel" is a position on the whole-world picture at one zoom level.
 */
export const TILE = 256;
export const MIN_ZOOM = 4;
export const MAX_ZOOM = 19;
const MAX_LAT = 85.0511;

export const clampZoom = (z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z)));

const size = (zoom) => TILE * 2 ** zoom;

/** Latitude/longitude to world pixels. */
export function project({ latitude, longitude }, zoom) {
  const lat = (Math.min(MAX_LAT, Math.max(-MAX_LAT, latitude)) * Math.PI) / 180;
  return {
    x: ((longitude + 180) / 360) * size(zoom),
    y: ((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2) * size(zoom),
  };
}

/** World pixels back to latitude/longitude. */
export function unproject({ x, y }, zoom) {
  const n = Math.PI * (1 - (2 * y) / size(zoom));
  return {
    latitude: (Math.atan(Math.sinh(n)) * 180) / Math.PI,
    longitude: (x / size(zoom)) * 360 - 180,
  };
}

/** The tiles that cover a `width` x `height` view around `center`, with their place in the view. */
export function tilesFor(center, zoom, width, height) {
  const c = project(center, zoom);
  const left = c.x - width / 2;
  const top = c.y - height / 2;
  const count = 2 ** zoom;
  const tiles = [];
  for (let ty = Math.floor(top / TILE); ty * TILE < top + height; ty++) {
    if (ty < 0 || ty >= count) continue;
    for (let tx = Math.floor(left / TILE); tx * TILE < left + width; tx++) {
      tiles.push({
        key: `${zoom}/${tx}/${ty}`,
        x: ((tx % count) + count) % count, // the world repeats sideways
        y: ty,
        z: zoom,
        left: Math.round(tx * TILE - left),
        top: Math.round(ty * TILE - top),
      });
    }
  }
  return tiles;
}

/** Where a point lies inside the view (pixels from its top left corner). */
export function pointInView(point, center, zoom, width, height) {
  const p = project(point, zoom);
  const c = project(center, zoom);
  return { left: p.x - c.x + width / 2, top: p.y - c.y + height / 2 };
}

/** The view that shows every point, as close as possible (never closer than `maxZoom`). */
export function fitPoints(points, width, height, { padding = 48, maxZoom = 16 } = {}) {
  if (points.length === 0) return null;
  const lats = points.map((p) => p.latitude);
  const lngs = points.map((p) => p.longitude);
  const a = { latitude: Math.max(...lats), longitude: Math.min(...lngs) }; // north west
  const b = { latitude: Math.min(...lats), longitude: Math.max(...lngs) }; // south east
  const roomX = Math.max(1, width - padding * 2);
  const roomY = Math.max(1, height - padding * 2);
  let zoom = maxZoom;
  for (; zoom > MIN_ZOOM; zoom--) {
    const nw = project(a, zoom);
    const se = project(b, zoom);
    if (se.x - nw.x <= roomX && se.y - nw.y <= roomY) break;
  }
  const nw = project(a, zoom);
  const se = project(b, zoom);
  return { center: unproject({ x: (nw.x + se.x) / 2, y: (nw.y + se.y) / 2 }, zoom), zoom };
}

/** The address of one tile picture. */
export const tileUrl = (template, { x, y, z }) =>
  template.replace("{z}", z).replace("{x}", x).replace("{y}", y);

/** OpenStreetMap's own tiles: fine for development and light use, see docs/DEPLOYMENT.md. */
export const DEFAULT_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

/** A tile address from the settings, or the default when it is missing or not a safe https address. */
export const safeTiles = (template) =>
  /^https:\/\/[^\s"'<>]+$/.test(template ?? "") &&
  ["{x}", "{y}", "{z}"].every((k) => template.includes(k))
    ? template
    : DEFAULT_TILES;
