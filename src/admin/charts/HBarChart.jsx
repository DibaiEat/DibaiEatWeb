import { useState } from "react";

/**
 * Horizontal bars for ONE measure across categories (top items, payment mix, ...), sorted by the
 * caller. Specs: bars <= 24px (16px here), 4px rounded data-end and a square baseline, one series
 * colour (rank is not identity), the value at the bar tip, names/values in TEXT colours (never the
 * series colour), hover lift + tooltip, keyboard focus gives the same details.
 *
 * rows: [{ label: string, value: number, detail?: string }]
 */
export function HBarChart({ rows, formatValue, ariaLabel }) {
  const [active, setActive] = useState(null);
  const max = Math.max(1, ...rows.map((r) => r.value));

  if (rows.length === 0)
    return <p className="py-6 text-center text-sm text-muted">No data in this period</p>;

  return (
    <ul aria-label={ariaLabel} className="space-y-2.5">
      {rows.map((r, i) => {
        const pct = Math.max(1.5, (r.value / max) * 100);
        const on = active === i;
        return (
          <li key={r.label} className="relative">
            <div
              tabIndex={0}
              role="group"
              aria-label={`${r.label}: ${formatValue(r.value)}${r.detail ? `, ${r.detail}` : ""}`}
              onPointerEnter={() => setActive(i)}
              onPointerLeave={() => setActive(null)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              className="grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 py-0.5"
            >
              <span className="break-words text-sm leading-snug text-muted">{r.label}</span>
              <div className="flex items-center gap-2">
                <div
                  className="h-4"
                  style={{
                    width: `${pct}%`,
                    background: "var(--series-1)",
                    borderRadius: "0 4px 4px 0", // 4px rounded data-end, square at the baseline
                    opacity: active === null || on ? 1 : 0.55,
                    filter: on ? "brightness(1.1)" : undefined,
                    transition: "opacity 120ms",
                  }}
                />
                <span className="shrink-0 text-sm font-semibold text-ink">
                  {formatValue(r.value)}
                </span>
              </div>
            </div>
            {on && r.detail ? (
              <div className="pointer-events-none absolute right-0 top-full z-10 mt-0.5 rounded-lg border border-line bg-card px-3 py-1.5 text-xs text-muted shadow-lg">
                <span className="font-bold text-ink">{formatValue(r.value)}</span> · {r.detail}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
