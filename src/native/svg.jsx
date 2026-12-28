import { toCss } from "./style";

/** Drawings: plain SVG elements under the names the screens use. */
export default function Svg({ style, pointerEvents, ...props }) {
  return (
    <svg
      aria-hidden="true"
      data-through={pointerEvents === "none" ? "" : undefined}
      style={{ flexShrink: 0, ...toCss(style) }}
      {...props}
    />
  );
}
export const Circle = "circle";
export const Defs = "defs";
export const G = "g";
export const LinearGradient = "linearGradient";
export const Path = "path";
export const Rect = "rect";
export const Stop = "stop";
