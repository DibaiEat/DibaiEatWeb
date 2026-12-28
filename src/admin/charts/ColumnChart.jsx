import { useEffect, useMemo, useRef, useState } from "react";

const M = { top: 22, right: 12, bottom: 26, left: 52 };
const GAP = 2; // the surface gap between touching columns

/** Round the axis maximum up to a clean 1 / 2 / 2.5 / 5 / 10 x 10^n. */
function niceMax(v) {
  if (v <= 0) return 1;
  const exp = 10 ** Math.floor(Math.log10(v));
  const f = v / exp;
  const step = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return step * exp;
}

/**
 * Single-series column chart (one measure per day). Specs: columns <= 24px, 4px rounded top and a
 * square baseline, a 2px gap between neighbours, hairline solid grid, the latest day read out by default, a tooltip
 * (value first) that follows hover/keyboard, and a table view so every value is reachable without hovering.
 * One series => no legend box.
 *
 * data: [{ label: string, short?: string, value: number }]
 */
export function ColumnChart({ data, formatValue, formatAxis, ariaLabel, height = 260 }) {
  const wrapRef = useRef(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState(null);
  const [table, setTable] = useState(false);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([entry]) =>
      setWidth(Math.max(280, Math.round(entry.contentRect.width))),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const geo = useMemo(() => {
    const innerW = width - M.left - M.right;
    const innerH = height - M.top - M.bottom;
    const peak = Math.max(0, ...data.map((d) => d.value));
    const max = niceMax(peak * 1.05);
    const slot = innerW / Math.max(1, data.length);
    const bw = Math.max(2, Math.min(24, slot - GAP));
    const cx = (i) => M.left + slot * i + slot / 2;
    const y = (v) => M.top + innerH - (v / max) * innerH;
    const ticks = [0, 1, 2, 3, 4].map((i) => (max / 4) * i);
    const every = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(innerW / 80))));
    return { innerW, innerH, max, slot, bw, cx, y, ticks, every };
  }, [data, width, height]);

  // with no pointer on it, the latest day is the one that is read out (like a running total)
  const idx = active ?? (data.length > 0 ? data.length - 1 : null);
  const point = idx !== null ? data[idx] : null;
  const tipLeft = idx !== null ? Math.min(Math.max(geo.cx(idx), 72), width - 72) : 0;

  function onKeyDown(e) {
    if (e.key === "ArrowRight") setActive((a) => Math.min(data.length - 1, (a ?? -1) + 1));
    else if (e.key === "ArrowLeft") setActive((a) => Math.max(0, (a ?? data.length) - 1));
    else if (e.key === "Escape") setActive(null);
    else return;
    e.preventDefault();
  }

  /** 4px rounded top, square at the baseline (smaller radius on very thin columns). */
  function columnPath(i, value) {
    const x = geo.cx(i) - geo.bw / 2;
    const top = geo.y(value);
    const base = geo.y(0);
    const r = Math.min(4, geo.bw / 2, Math.max(0, base - top));
    return `M${x},${base}V${top + r}a${r},${r} 0 0 1 ${r},${-r}H${x + geo.bw - r}a${r},${r} 0 0 1 ${r},${r}V${base}Z`;
  }

  return (
    <div ref={wrapRef} className="relative w-full">
      <div className="mb-1 flex justify-end">
        <button
          type="button"
          onClick={() => setTable((t) => !t)}
          className="text-xs font-semibold text-brand-600 hover:underline"
        >
          {table ? "View as chart" : "View as table"}
        </button>
      </div>

      {table ? (
        <div
          className="max-h-[280px] overflow-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600"
          tabIndex={0}
          role="region"
          aria-label={`${ariaLabel ?? "Chart"} data table`}
        >
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase text-faint">
                <th className="px-2 py-1.5">Date</th>
                <th className="px-2 py-1.5 text-right">Value</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.label} className="border-b border-line">
                  <td className="px-2 py-1.5 text-muted">{d.label}</td>
                  <td className="px-2 py-1.5 text-right font-semibold text-ink">
                    {formatValue(d.value)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <svg
            width={width}
            height={height}
            role="img"
            aria-label={ariaLabel}
            tabIndex={0}
            onKeyDown={onKeyDown}
            onBlur={() => setActive(null)}
            className="block overflow-visible"
          >
            {geo.ticks.map((t) => (
              <g key={t}>
                <line
                  x1={M.left}
                  x2={width - M.right}
                  y1={geo.y(t)}
                  y2={geo.y(t)}
                  stroke="var(--line)"
                  strokeWidth="1"
                />
                <text
                  x={M.left - 8}
                  y={geo.y(t) + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="var(--faint)"
                >
                  {formatAxis(t)}
                </text>
              </g>
            ))}
            {data.map((d, i) =>
              i % geo.every === 0 || i === data.length - 1 ? (
                <text
                  key={d.label}
                  x={geo.cx(i)}
                  y={height - 6}
                  textAnchor="middle"
                  fontSize="11"
                  fill="var(--faint)"
                >
                  {d.short ?? d.label}
                </text>
              ) : null,
            )}

            {data.map((d, i) =>
              d.value > 0 ? (
                <path
                  key={d.label}
                  d={columnPath(i, d.value)}
                  fill="var(--series-1)"
                  opacity={idx === i ? 1 : 0.75}
                />
              ) : null,
            )}

            {/* each day's hit area is its whole slot, taller and wider than the painted column */}
            {data.map((d, i) => (
              <rect
                key={d.label}
                x={M.left + geo.slot * i}
                y={M.top}
                width={geo.slot}
                height={geo.innerH}
                fill="transparent"
                onPointerEnter={() => setActive(i)}
                onPointerMove={() => setActive(i)}
                onPointerLeave={() => setActive(null)}
              />
            ))}
          </svg>

          {point ? (
            <div
              className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-lg border border-line bg-card px-3 py-2 shadow-lg"
              style={{ left: tipLeft, top: 20 }}
            >
              <div className="flex items-center gap-2">
                <span
                  className="inline-block h-0.5 w-3"
                  style={{ background: "var(--series-1)" }}
                />
                <span className="text-sm font-bold text-ink">{formatValue(point.value)}</span>
              </div>
              <div className="text-xs text-muted">{point.label}</div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
