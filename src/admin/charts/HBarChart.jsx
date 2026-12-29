import { Avatar } from "../components/ui.jsx";

/**
 * Horizontal bars for ONE measure across a few names (top dishes, top restaurants), sorted by the
 * caller: the first one is red. Every number is written beside its bar, so nothing depends on hover.
 *
 * rows: [{ label: string, value: number, detail?: string, image?: string | null }]
 */
export function HBarChart({ rows, formatValue, ariaLabel }) {
  const max = Math.max(1, ...rows.map((r) => r.value));

  if (rows.length === 0)
    return <p className="py-6 text-center text-sm text-muted">No data in this period</p>;

  return (
    <ul aria-label={ariaLabel} className="space-y-3.5">
      {rows.map((r, i) => (
        <li key={r.label} className="flex items-center gap-3">
          {r.image === undefined ? null : (
            <Avatar name={r.label} src={r.image} square className="h-11 w-11" />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 break-words font-bold leading-snug text-ink">{r.label}</span>
              <span className="shrink-0 font-extrabold text-ink">{formatValue(r.value)}</span>
            </div>
            <div className="mt-1 flex items-center gap-3">
              <div className="h-2 flex-1">
                <div
                  className="h-full rounded-r-[4px]"
                  style={{
                    width: `${Math.max(1.5, (r.value / max) * 100)}%`,
                    background: i === 0 ? "var(--series-1)" : "var(--bar)",
                  }}
                />
              </div>
              {r.detail ? (
                <span className="w-20 shrink-0 text-right text-xs text-muted">{r.detail}</span>
              ) : null}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
