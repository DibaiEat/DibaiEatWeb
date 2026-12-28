import { useState } from "react";

const SIZE = 184;
const THICK = 24;
const R = (SIZE - THICK) / 2 - 2;
const C = SIZE / 2;
const GAP_PX = 2; // the surface gap between segments

const polar = (deg) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [C + R * Math.cos(a), C + R * Math.sin(a)];
};

function arcPath(from, to) {
  const [x1, y1] = polar(from);
  const [x2, y2] = polar(to);
  return `M${x1.toFixed(2)},${y1.toFixed(2)}A${R},${R} 0 ${to - from > 180 ? 1 : 0} 1 ${x2.toFixed(2)},${y2.toFixed(2)}`;
}

/**
 * One whole split into a few named parts (<= 5). Specs: 2px surface gap between segments, the total
 * in the centre (the hovered/focused part replaces it), and a legend that ALWAYS lists every part
 * with its count and share, so the numbers never depend on hover or on telling colours apart.
 * Colours come from the fixed categorical slots (--cat-N); text stays in text colours.
 *
 * rows: [{ key, label, value, color, detail? }]
 */
export function DonutChart({ rows, centerLabel, ariaLabel, formatValue = (v) => String(v) }) {
  const [active, setActive] = useState(null);
  const total = rows.reduce((s, r) => s + r.value, 0);
  const pct = (v) => (total > 0 ? `${((v / total) * 100).toFixed(1)}%` : "0.0%");

  const gapDeg = ((GAP_PX / R) * 180) / Math.PI;
  const nonZero = rows.filter((r) => r.value > 0);
  let cursor = 0;
  const segments = rows.map((r) => {
    const sweep = total > 0 ? (r.value / total) * 360 : 0;
    const from = cursor;
    cursor += sweep;
    return { ...r, from, sweep };
  });

  const on = active !== null ? segments[active] : null;

  return (
    <div className="flex flex-wrap items-center justify-center gap-6">
      <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
        <svg width={SIZE} height={SIZE} role="img" aria-label={ariaLabel}>
          <circle
            cx={C}
            cy={C}
            r={R}
            fill="none"
            stroke="var(--line)"
            strokeWidth={THICK}
            opacity={total > 0 ? 0 : 0.6}
          />
          {segments.map((s, i) => {
            if (s.value <= 0) return null;
            const full = nonZero.length === 1;
            const d = full
              ? `${arcPath(0, 179.99)}${arcPath(180, 359.99).replace("M", "L")}`
              : arcPath(s.from + gapDeg / 2, s.from + s.sweep - gapDeg / 2);
            return (
              <g
                key={s.key}
                tabIndex={0}
                role="img"
                aria-label={`${s.label}: ${formatValue(s.value)}, ${pct(s.value)}`}
                onPointerEnter={() => setActive(i)}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="outline-none focus-visible:[&>path:last-child]:stroke-[var(--ink)]"
              >
                {/* a wider invisible stroke makes the segment easy to hit */}
                <path d={d} fill="none" stroke="transparent" strokeWidth={THICK + 14} />
                <path
                  d={d}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={THICK}
                  opacity={active === null || active === i ? 1 : 0.5}
                />
              </g>
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
          <span className="text-2xl font-extrabold leading-tight tracking-tight text-ink">
            {on ? formatValue(on.value) : formatValue(total)}
          </span>
          <span className="line-clamp-2 text-xs text-muted">
            {on ? `${on.label} · ${pct(on.value)}` : centerLabel}
          </span>
        </div>
      </div>

      {/* beside the ring when 15rem is free there, otherwise on its own line below it */}
      <ul className="min-w-0 flex-1 basis-60 text-sm">
        {segments.map((s, i) => (
          <li
            key={s.key}
            onPointerEnter={() => setActive(i)}
            onPointerLeave={() => setActive(null)}
            className={`grid grid-cols-[auto_minmax(0,1fr)_auto_3.5rem] items-center gap-x-3 rounded-lg px-2 py-2 ${
              active === i ? "bg-bg" : ""
            }`}
          >
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full"
              style={{ background: s.color }}
            />
            <span className="break-words text-ink">{s.label}</span>
            <span className="font-semibold text-ink">{formatValue(s.value)}</span>
            <span className="text-right text-muted">{pct(s.value)}</span>
            {s.detail ? (
              <span className="col-start-2 col-span-3 text-xs text-faint">{s.detail}</span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
