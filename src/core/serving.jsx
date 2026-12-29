import { useId } from "react";

/**
 * What moves while a page loads: the cloche of the DEat logo dashes along, its lid jumps up and a burger
 * peeks out. Drawn here, so that it shows at once and downloads nothing. The movement is in
 * src/styles/base.css (.serving); with "reduce motion" the closed cloche simply stands there.
 */
export function Serving() {
  const lid = `lid${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg
      viewBox="0 0 160 106"
      role="status"
      aria-label="Loading"
      className="serving w-[132px] shrink-0 md:w-[156px]"
    >
      <defs>
        <linearGradient id={lid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FF8A3D" />
          <stop offset="1" stopColor="#F2511E" />
        </linearGradient>
      </defs>
      <ellipse className="serving-shadow" cx="86" cy="100" rx="38" ry="4" fill="#78280A" />
      <g fill="#F2511E">
        <rect className="serving-wind" x="4" y="52" width="28" height="5" rx="2.5" />
        <rect className="serving-wind" x="12" y="65" width="22" height="5" rx="2.5" />
        <rect className="serving-wind" x="0" y="78" width="26" height="5" rx="2.5" />
      </g>
      <g className="serving-dish">
        <g className="serving-food">
          <path d="M64 63a22 17 0 0 1 44 0Z" fill="#F5A33B" />
          <path d="M77 54l3-1.5M86 51h3M95 55l3 1.5" stroke="#FFF1D6" strokeWidth="2" strokeLinecap="round" />
          <path d="M62 63h48q-3 6-8 2-5 5-10 0-5 5-10 0-5 5-10 0-6 4-10-2Z" fill="#5DB346" />
          <rect x="64" y="67" width="44" height="6" rx="3" fill="#7A3417" />
          <path d="M65 74h42v1a5 5 0 0 1-5 5H70a5 5 0 0 1-5-5Z" fill="#E88F28" />
        </g>
        <g className="serving-spark" stroke="#FFC21A" strokeWidth="4" strokeLinecap="round">
          <path d="M124 50l8-6M128 62h10M122 38l4-9" />
        </g>
        <g className="serving-lid">
          <circle cx="86" cy="36" r="5.5" fill="#F2511E" />
          <path d="M46 80a40 40 0 0 1 80 0Z" fill={`url(#${lid})`} />
          <path
            d="M57 70a29 29 0 0 1 24-19"
            stroke="#fff"
            strokeOpacity=".6"
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
          />
        </g>
        <rect x="38" y="80" width="96" height="8" rx="4" fill="#D8201C" />
      </g>
    </svg>
  );
}
