/** React Native style (numbers, shadow*, elevation, transform lists) to a CSS style object. */
const px = (v) => (typeof v === "number" ? `${v}px` : v);

const PAIRS = {
  paddingHorizontal: ["paddingLeft", "paddingRight"],
  paddingVertical: ["paddingTop", "paddingBottom"],
  marginHorizontal: ["marginLeft", "marginRight"],
  marginVertical: ["marginTop", "marginBottom"],
};
const SHADOW = new Set([
  "shadowColor",
  "shadowOpacity",
  "shadowRadius",
  "shadowOffset",
  "elevation",
]);
const DROP = new Set(["resizeMode", "tintColor", "textAlignVertical", "includeFontPadding"]);

function withAlpha(hex, alpha) {
  const h = hex.replace("#", "");
  const n = Number.parseInt(h.length === 3 ? [...h].map((c) => c + c).join("") : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

const flat = (style, into = {}) => {
  if (Array.isArray(style)) for (const s of style) flat(s, into);
  else if (style) Object.assign(into, style);
  return into;
};

export function toCss(style) {
  if (!style) return undefined;
  const s = flat(style);
  const css = {};
  for (const [key, value] of Object.entries(s)) {
    if (value === undefined || value === null || SHADOW.has(key) || DROP.has(key)) continue;
    if (PAIRS[key]) for (const side of PAIRS[key]) css[side] = px(value);
    else if (key === "lineHeight") css.lineHeight = px(value);
    else if (key === "borderWidth")
      Object.assign(css, { borderWidth: px(value), borderStyle: "solid" });
    else if (key === "transform" && Array.isArray(value))
      css.transform = value
        .map((t) => {
          const [name, v] = Object.entries(t)[0];
          return `${name}(${name.startsWith("translate") ? px(v) : v})`;
        })
        .join(" ");
    else css[key] = value;
  }
  if (s.shadowOpacity) {
    const { width = 0, height = 0 } = s.shadowOffset ?? {};
    css.boxShadow = `${width}px ${height}px ${(s.shadowRadius ?? 6) * 1.6}px ${withAlpha(
      s.shadowColor ?? "#000000",
      s.shadowOpacity,
    )}`;
  }
  return css;
}
