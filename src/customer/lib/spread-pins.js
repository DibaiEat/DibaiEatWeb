const TRIES = 60;

/** The same "random" order on every computer, so the server and the browser draw the same map. */
function shuffled(n, seed) {
  const order = Array.from({ length: n }, (_, i) => i);
  let s = seed * 7919 + 1;
  for (let i = n - 1; i > 0; i--) {
    s = (s * 48271) % 2147483647;
    const j = s % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/**
 * Moves the pins of a map as little as possible, until their labels do not cover each other. They never
 * leave the width of the box, so a crowd grows up and down.
 * `box` ([w, h] in px) is the room for the places, `label` the size of the pins with their names (a width
 * for each of them, and one height; the name is to the right of the pin), `zoom` the most px one unit of
 * the map may take. Returns that zoom, the new places and the middle to centre on.
 */
export function spreadPins(spots, { box, label, zoom: most }) {
  const span = (axis) => {
    const all = spots.map((p) => p[axis]);
    return Math.max(...all) - Math.min(...all) || 1;
  };
  const zoom = Number(Math.min(most, box[0] / span("x"), box[1] / span("y")).toFixed(3));
  const wide = label[0].map((px) => px / zoom);
  const h = label[1] / zoom;
  const xs = spots.map((p) => p.x);
  const centre = (Math.min(...xs) + Math.max(...xs)) / 2;
  const [left, right] = [centre - box[0] / zoom / 2, centre + box[0] / zoom / 2];

  /** The nearest free place: at the spot itself, or right beside, above or below pins that are there. */
  function nearest(i, taken) {
    const spot = spots[i];
    const across = [spot.x, ...taken.flatMap((p) => [p.x - wide[i], p.x + wide[p.i]])].filter(
      (x) => x >= left - 1 && x <= right + 1,
    );
    const down = [spot.y, ...taken.flatMap((p) => [p.y - h, p.y + h])];
    let best = null;
    for (const x of across) {
      for (const y of down) {
        const far = (x - spot.x) ** 2 + (y - spot.y) ** 2;
        if (best && far >= best.far) continue;
        const free = taken.every(
          (p) =>
            p.x - x >= wide[i] - 0.5 || x - p.x >= wide[p.i] - 0.5 || Math.abs(p.y - y) >= h - 0.5,
        );
        if (free) best = { x, y, far };
      }
    }
    return best;
  }

  // Who is placed first keeps its spot, so several orders are tried and the calmest map wins.
  let pins = null;
  let least = Infinity;
  for (let seed = 0; seed < TRIES && least > 0; seed++) {
    const placed = [];
    let total = 0;
    for (const i of shuffled(spots.length, seed)) {
      const at = nearest(i, placed);
      placed.push({ ...at, i });
      total += at.far;
      if (total >= least) break;
    }
    if (total >= least) continue;
    least = total;
    pins = spots.map((spot, i) => {
      const { x, y } = placed.find((p) => p.i === i);
      return { ...spot, x: Math.round(x), y: Math.round(y) };
    });
  }
  const middle = (axis) => {
    const all = pins.map((p) => p[axis]);
    return Math.round((Math.min(...all) + Math.max(...all)) / 2);
  };
  return { zoom, pins, middle: { x: middle("x"), y: middle("y") } };
}
