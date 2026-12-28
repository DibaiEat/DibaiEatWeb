// Drawn shops for restaurants that have no photo of their own yet. The signboard of every drawing is
// empty and at the same place, so the name is written on it by the page. A real photo always wins.
const SHOPS = [
  [/pizza|crust/i, "pizza"],
  [/sweet|halwai|mithai/i, "sweets"],
  [/bake|cake|pastr/i, "bakery"],
  [/tiffin/i, "tiffin"],
  [/cafe|café|coffee/i, "cafe"],
  [/haveli|hotel|\binn\b|palace/i, "haveli"],
  [/burger|fast food|sandwich|\brolls?\b/i, "burger"],
];

/** The name on one or two lines, split at the space that makes them most even. */
export function signLines(name) {
  const text = String(name ?? "").trim();
  if (text.length <= 13 || !text.includes(" ")) return [text];
  const words = text.split(" ");
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const longest = Math.max(lines[0].length, lines[1].length);
    if (!best || longest < best.longest) best = { lines, longest };
  }
  return best.lines;
}

/** Which drawing fits a restaurant: its name says more than its cuisines. */
export function shopArt(restaurant) {
  const name = restaurant?.name ?? "";
  const find = (text) => SHOPS.find(([words]) => words.test(text))?.[1];
  const kind = find(name) ?? (restaurant?.cuisines ?? []).map(find).find(Boolean) ?? "restaurant";
  const sum = [...name].reduce((n, c) => n + c.charCodeAt(0), 0);
  // every other one is mirrored, so two sweet shops next to each other are not twins
  return { image: `/shops/${kind}.webp`, mirrored: sum % 2 === 1, lines: signLines(name) };
}
