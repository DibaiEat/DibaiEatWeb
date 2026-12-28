import { Icon } from "../components/icons.jsx";

/** The change against the previous period: a signed percentage with an arrow (never colour alone). */
function Delta({ value, hero }) {
  if (value === null || !Number.isFinite(value)) return null;
  const up = value > 0;
  const down = value < 0;
  const tone = hero
    ? "bg-white/20 text-white"
    : up
      ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
      : down
        ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"
        : "bg-bg text-muted";
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-semibold ${tone}`}
    >
      {up || down ? <Icon name={up ? "up" : "down"} className="h-3 w-3" /> : null}
      {up ? "+" : ""}
      {value.toFixed(1)}%
    </span>
  );
}

/** A tiny trend line inside the hero tile (decorative: the full values are in the chart below). */
function Spark({ values }) {
  if (values.length < 2 || Math.max(...values) <= 0) return null;
  const W = 160;
  const H = 56;
  const max = Math.max(...values);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * W, H - 4 - (v / max) * (H - 10)]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className="pointer-events-none h-12 min-w-0 flex-1 basis-24"
    >
      <path d={`${line}L${W},${H}L0,${H}Z`} fill="white" opacity="0.18" />
      <path
        d={line}
        fill="none"
        stroke="white"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * A single headline number: sentence-case label, semibold value, optional change vs the previous
 * period (`delta` in percent, or null when it cannot be worked out) and hint.
 * `icon` adds a tinted badge; `hero` makes it the one filled tile, optionally with a `spark` line.
 */
export function StatTile({ label, value, hint, icon, hero = false, delta = null, spark = [] }) {
  return (
    <div
      className={`relative isolate overflow-hidden rounded-3xl border p-5 shadow-soft ${
        hero
          ? "border-transparent bg-[linear-gradient(110deg,#7C0909,#D8201C)] text-white"
          : "border-transparent bg-card dark:border-line"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className={`text-sm font-medium ${hero ? "text-white" : "text-muted"}`}>{label}</div>
        {icon ? (
          <span
            className={`flex h-10 w-10 items-center justify-center rounded-full ${
              hero ? "bg-[#FFC21A] text-[#7C0909]" : "bg-brand-50 text-brand-600 dark:bg-bg"
            }`}
          >
            <Icon name={icon} className="h-[18px] w-[18px]" />
          </span>
        ) : null}
      </div>
      {/* the trend line sits beside the number when there is room, otherwise below it */}
      <div className="mt-2 flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="min-w-0 max-w-full">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className={`lean text-3xl font-extrabold ${hero ? "text-white" : "text-ink"}`}>
              {value}
            </span>
            <Delta value={delta} hero={hero} />
          </div>
          {hint ? (
            <div className={`mt-1 text-xs ${hero ? "text-white" : "text-faint"}`}>{hint}</div>
          ) : null}
        </div>
        {hero ? <Spark values={spark} /> : null}
      </div>
    </div>
  );
}

/** A quieter row of smaller numbers (tax, delivery fees, discounts) inside one card. */
export function StatStrip({ items }) {
  return (
    <div className="grid grid-cols-1 divide-y divide-line rounded-3xl border border-transparent bg-card shadow-soft dark:border-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      {items.map((i) => (
        <div key={i.label} className="flex items-center gap-3 px-5 py-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600 dark:bg-bg">
            <Icon name={i.icon} className="h-[18px] w-[18px]" />
          </span>
          <div>
            <div className="text-xs text-muted">{i.label}</div>
            <div className="text-lg font-extrabold text-ink">{i.value}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
