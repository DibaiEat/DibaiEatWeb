/**
 * Moves the pins of a map apart until their labels do not cover each other. They never leave the width
 * of the box, so a crowd grows up and down.
 * `box` ([w, h] in px) is the room for the places, `label` the size of a pin with its name, `zoom` the
 * most px one unit of the map may take. Returns that zoom, the new places and the middle to centre on.
 */
export function spreadPins(spots, { box, label, zoom: most }) {
  const span = (axis) => {
    const all = spots.map((p) => p[axis]);
    return Math.max(...all) - Math.min(...all) || 1;
  };
  const zoom = Number(Math.min(most, box[0] / span("x"), box[1] / span("y")).toFixed(3));
  const [w, h] = label.map((px) => px / zoom);
  const xs = spots.map((p) => p.x);
  const centre = (Math.min(...xs) + Math.max(...xs)) / 2;
  const [left, right] = [centre - box[0] / zoom / 2, centre + box[0] / zoom / 2];
  const inside = (x) => Math.min(right, Math.max(left, x));
  const pins = spots.map((p) => ({ ...p }));
  for (let round = 0; round < 300; round++) {
    let moved = false;
    for (let i = 0; i < pins.length; i++) {
      for (let j = i + 1; j < pins.length; j++) {
        const dx = pins[j].x - pins[i].x;
        const dy = pins[j].y - pins[i].y;
        const overX = w - Math.abs(dx);
        const overY = h - Math.abs(dy);
        if (overX <= 0.5 || overY <= 0.5) continue;
        moved = true;
        // the shorter way out; two pins on one spot go up and down
        if (overX / w < overY / h && round < 60) {
          const step = (overX / 2) * (dx < 0 ? -1 : 1);
          pins[i].x = inside(pins[i].x - step);
          pins[j].x = inside(pins[j].x + step);
        } else {
          const step = (overY / 2) * (dy < 0 ? -1 : 1);
          pins[i].y -= step;
          pins[j].y += step;
        }
      }
    }
    if (!moved) break;
  }
  for (const p of pins) {
    p.x = Math.round(p.x);
    p.y = Math.round(p.y);
  }
  const middle = (axis) => {
    const all = pins.map((p) => p[axis]);
    return Math.round((Math.min(...all) + Math.max(...all)) / 2);
  };
  return { zoom, pins, middle: { x: middle("x"), y: middle("y") } };
}
