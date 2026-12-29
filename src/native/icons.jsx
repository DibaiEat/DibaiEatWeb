import { ICONS_VERSION } from "./icons-version";
import { toCss } from "./style";

/** An icon from public/icons.svg (made by scripts/build-icons.mjs from the names used in src). */
export function Ionicons({ name, size = 24, color = "currentColor", style, className = "" }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      className={`inline-block shrink-0 ${className}`}
      style={{ color, ...toCss(style) }}
    >
      <use href={`/icons.svg?v=${ICONS_VERSION}#${name}`} />
    </svg>
  );
}
