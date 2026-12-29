import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icons.jsx";

const cx = (...parts) => parts.filter(Boolean).join(" ");

export function Button({ variant = "primary", className, loading, disabled, children, ...props }) {
  const styles = {
    // brand-600 (not 500): white text on it passes the 4.5:1 contrast rule at this size
    primary: "bg-brand-600 text-white shadow-md shadow-brand-600/25 hover:bg-brand-700",
    secondary: "border border-line bg-card text-ink hover:border-brand-600 hover:text-brand-600",
    danger:
      "border border-red-300 bg-card text-red-600 hover:bg-red-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950",
    ghost: "text-brand-600 hover:bg-brand-50 dark:hover:bg-bg",
  };
  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={cx(
        "inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-bold transition active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50",
        styles[variant],
        className,
      )}
      {...props}
    >
      {loading ? (
        <span
          aria-label="Working"
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      ) : (
        children
      )}
    </button>
  );
}

export function Field({ label, hint, error, children }) {
  const id = useId();
  return (
    <label htmlFor={id} className="mb-4 block">
      {label ? <span className="mb-1.5 block text-sm font-bold text-ink">{label}</span> : null}
      {typeof children === "function" ? children(id) : children}
      {hint && !error ? <span className="mt-1 block text-xs text-faint">{hint}</span> : null}
      {error ? <span className="mt-1 block text-xs text-red-600">{error}</span> : null}
    </label>
  );
}

const inputClass =
  "h-11 w-full rounded-2xl border border-line bg-card px-3.5 text-[15px] text-ink placeholder:text-faint transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/25";
// className is taken out BEFORE the spread: otherwise a page's className replaced the base styles
export const Input = ({ className, ...props }) => (
  <input {...props} className={cx(inputClass, className)} />
);
export const Select = ({ children, className, ...props }) => (
  <select {...props} className={cx(inputClass, "pr-8", className)}>
    {children}
  </select>
);
export const Textarea = ({ className, ...props }) => (
  <textarea {...props} className={cx(inputClass, "h-24 py-2", className)} />
);

export function Card({ title, actions, children, className }) {
  return (
    <section
      className={cx(
        "rounded-[24px] border border-line bg-card p-4 shadow-soft md:p-6 dark:shadow-none",
        className,
      )}
    >
      {title || actions ? (
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {title ? (
            <h2 className="lean text-lg font-extrabold leading-tight text-title md:text-[21px]">
              {title}
            </h2>
          ) : (
            <span />
          )}
          {actions}
        </header>
      ) : null}
      {children}
    </section>
  );
}

/** The slanted title of a page, with what can be done there beside it. */
export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-3 md:mb-6">
      <div className="min-w-0 flex-1 basis-44">
        <h1 className="lean text-[27px] font-extrabold leading-tight text-title md:text-[38px]">
          {title}
        </h1>
        {subtitle ? (
          <p className="max-w-2xl text-sm text-muted md:text-[15px]">{subtitle}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** "↑ 12%" in green or "↓ 4%" in red (an arrow too, never colour alone). null: nothing to compare. */
export function Delta({ value }) {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  const up = value >= 0;
  return (
    <span
      className={cx(
        "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-bold",
        BADGES[up ? "green" : "red"],
      )}
    >
      <Icon name={up ? "up" : "down"} className="h-3 w-3" />
      {Math.abs(value).toFixed(value && Math.abs(value) < 10 ? 1 : 0)}%
    </span>
  );
}

/** Numbers at the top of a page, side by side. items: [{ icon, value, label, sub?, delta? }] */
export function Kpis({ items, className }) {
  return (
    <div
      className={cx(
        "mb-4 grid grid-cols-2 gap-3 md:mb-6 md:gap-5",
        items.length === 3
          ? "sm:max-lg:grid-cols-3 xl:grid-cols-3 max-sm:[&>*:last-child]:col-span-2 lg:max-xl:[&>*:last-child]:col-span-2"
          : "sm:max-lg:grid-cols-4 xl:grid-cols-4",
        className,
      )}
    >
      {items.map((k) => (
        <div
          key={k.label}
          className="flex min-w-0 gap-3 rounded-[24px] border border-line bg-card p-3.5 shadow-soft max-md:flex-col max-md:gap-2 md:items-center md:gap-4 md:p-5 dark:shadow-none"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 md:h-14 md:w-14 md:rounded-2xl dark:bg-bg">
            <Icon name={k.icon} className="h-5 w-5 md:h-6 md:w-6" />
          </span>
          <div className="min-w-0">
            <p className="break-words text-[21px] font-extrabold leading-tight text-ink md:text-[24px] 2xl:text-[27px]">
              {k.value}
            </p>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-snug text-muted">
              {k.label} <Delta value={k.delta} />
            </p>
            {k.sub ? <p className="text-xs leading-snug text-faint">{k.sub}</p> : null}
          </div>
        </div>
      ))}
    </div>
  );
}

const TINTS = [
  "bg-[#FFE1D4] text-[#A91217]",
  "bg-[#FFE7A8] text-[#5C3A00]",
  "bg-[#D6F2DE] text-[#14532D]",
  "bg-[#DCE8FB] text-[#1E3A8A]",
  "bg-[#F6DDEB] text-[#831843]",
];
/** A picture, or the first letters of a name on a soft colour (the same colour for the same name). */
export function Avatar({ name, src, square = false, className = "h-11 w-11" }) {
  const [broken, setBroken] = useState(null);
  const shape = square ? "rounded-2xl" : "rounded-full";
  if (src && broken !== src)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- already the right size
      <img
        src={src}
        alt=""
        loading="lazy"
        onError={() => setBroken(src)}
        className={cx("shrink-0 bg-bg object-cover", shape, className)}
      />
    );
  const words = String(name ?? "")
    .split(/\s+/)
    .filter((w) => /^[\p{L}\p{N}]/u.test(w));
  const letters = words
    .slice(0, 2)
    .map((w) => [...w][0].toUpperCase())
    .join("");
  const n = [...String(name ?? "")].reduce((a, c) => a + c.codePointAt(0), 0);
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex shrink-0 items-center justify-center text-sm font-extrabold",
        shape,
        TINTS[n % TINTS.length],
        className,
      )}
    >
      {letters || "?"}
    </span>
  );
}

/** A person or a place in a list: picture, name, and a quieter line below it. */
export function Who({ name, sub, src, square }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar name={name} src={src} square={square} />
      <div className="min-w-0">
        <p className="break-words font-bold leading-snug text-ink">{name}</p>
        {sub ? <p className="break-words text-[13px] leading-snug text-muted">{sub}</p> : null}
      </div>
    </div>
  );
}

/** An on/off switch. `label` is what a screen reader says. */
export function Switch({ checked, onChange, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
      className={cx(
        "relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50",
        checked ? "bg-green-600" : "bg-[#B9AFA9] dark:bg-[#5B4A43]",
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          "absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform",
          checked && "translate-x-5",
        )}
      />
    </button>
  );
}

/** A line with a switch at its end. */
export function SwitchRow({ title, hint, className, ...props }) {
  return (
    <div
      className={cx(
        "flex items-center justify-between gap-4 rounded-2xl border border-line bg-bg px-4 py-3",
        className,
      )}
    >
      <span className="min-w-0">
        <span className="block text-sm font-bold text-ink">{title}</span>
        {hint ? <span className="block text-xs leading-snug text-muted">{hint}</span> : null}
      </span>
      <Switch label={title} {...props} />
    </div>
  );
}

/** A few choices side by side, of which one is taken. options: [{ value, label, sub? }] */
export function Choice({ label, value, onChange, options, className }) {
  return (
    <div className="mb-4">
      {label ? <span className="mb-1.5 block text-sm font-bold text-ink">{label}</span> : null}
      <div role="radiogroup" aria-label={label} className={cx("grid grid-cols-2 gap-2", className)}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(o.value)}
              className={cx(
                "min-h-11 rounded-2xl border-2 px-3 py-2 text-sm font-bold transition",
                on
                  ? "border-brand-600 bg-brand-50 text-brand-700 dark:bg-brand-700/20 dark:text-brand-100"
                  : "border-line bg-card text-ink hover:border-brand-600",
              )}
            >
              <span className="block break-words">{o.label}</span>
              {o.sub ? (
                <span className="block text-[13px] font-semibold text-muted">{o.sub}</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** A search box with a magnifying glass. */
export function SearchBox({ className, ...props }) {
  return (
    <div className={cx("relative w-full md:w-72", className)}>
      <Icon
        name="search"
        className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-faint"
      />
      <Input type="search" {...props} className="!rounded-full !pl-10" />
    </div>
  );
}

const BADGES = {
  neutral: "bg-bg text-muted border border-line",
  brand: "bg-brand-50 text-brand-700 dark:bg-brand-700/20 dark:text-brand-100",
  green: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300",
  red: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
  amber: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
};
const DOTS = {
  neutral: "bg-faint",
  brand: "bg-brand-500",
  green: "bg-green-600",
  red: "bg-red-600",
  amber: "bg-amber-500",
};
/** A small pill with a coloured dot: the dot + the word mean colour is never the only signal. */
export const Badge = ({ tone = "neutral", children }) => (
  <span
    className={cx(
      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
      BADGES[tone],
    )}
  >
    <span className={cx("h-1.5 w-1.5 rounded-full", DOTS[tone])} aria-hidden="true" />
    {children}
  </span>
);

export function statusTone(status) {
  if (["delivered", "approved", "active", "paid"].includes(status)) return "green";
  if (["cancelled", "rejected", "suspended", "failed", "expired"].includes(status)) return "red";
  if (["placed", "pending"].includes(status)) return "amber";
  return "brand";
}

const RUN = {
  active: ["green", "Active"],
  scheduled: ["amber", "Starts later"],
  ended: ["neutral", "Ended"],
  off: ["neutral", "Off"],
};
/** The state of a coupon or banner, from runState(). */
export function RunBadge({ state }) {
  const [tone, label] = RUN[state] ?? RUN.off;
  return <Badge tone={tone}>{label}</Badge>;
}

export function Notice({ tone = "red", children }) {
  const tones = {
    red: "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300",
    green:
      "border-green-200 bg-green-50 text-green-800 dark:border-green-900 dark:bg-green-950 dark:text-green-300",
    amber:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300",
  };
  return children ? (
    <p
      role={tone === "red" ? "alert" : "status"}
      className={cx("mb-4 flex items-start gap-2 rounded-2xl border p-3 text-sm", tones[tone])}
    >
      <Icon name={tone === "green" ? "check" : "alert"} className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{children}</span>
    </p>
  ) : null;
}

export const errorMessage = (e) => (e?.message ? String(e.message) : "Something went wrong");

export function Loading() {
  return (
    <div className="flex items-center justify-center gap-3 py-12 text-sm text-muted" role="status">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
      Loading…
    </div>
  );
}

/** An empty list: an icon, one sentence, and (optionally) the button that fixes it. */
export function Empty({ children, icon = "layers", action }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#FFC21A] text-[#7C0909]">
        <Icon name={icon} className="h-7 w-7" />
      </span>
      <p className="max-w-sm text-[15px] text-muted">{children}</p>
      {action}
    </div>
  );
}

export function QueryState({ query, children }) {
  if (query.isLoading) return <Loading />;
  if (query.isError) return <Notice>{errorMessage(query.error)}</Notice>;
  return children;
}

/** Where a column goes on a phone, see Table. */
const PHONE = {
  main: "max-md:order-1 max-md:min-w-0 max-md:flex-1 max-md:basis-0",
  side: "max-md:order-1 max-md:shrink-0 max-md:text-right",
  tag: "max-md:order-3 max-md:text-[13px]",
  line: "max-md:order-3 max-md:flex max-md:basis-full max-md:items-center max-md:justify-between max-md:gap-4 max-md:text-[13px]",
  foot: "max-md:order-4 max-md:basis-full max-md:pt-2",
  hide: "max-md:hidden",
};

/**
 * Rows and columns from `md` up. On a phone each row is a small block instead; `phone` says where a
 * column goes in it: "main" (the heading, the first column by itself), "side" (on the right of the
 * heading), "tag" (one after the other below it), "line" (a line "label  value", what a column is by
 * itself), "foot" (last, for buttons) or "hide". `rowClass(row)` adds to the look of a row.
 */
export function Table({
  columns,
  rows,
  onRowClick,
  rowClass,
  empty = "Nothing here yet",
  emptyIcon,
  emptyAction,
}) {
  if (!rows?.length)
    return (
      <Empty icon={emptyIcon} action={emptyAction}>
        {empty}
      </Empty>
    );
  return (
    <div className="-mx-4 -my-4 overflow-x-auto md:-mx-6 md:-my-6">
      <table className="w-full text-left text-sm max-md:block">
        <thead className="max-md:hidden">
          <tr className="border-b border-line text-xs text-faint">
            {columns.map((c) => (
              <th
                key={c.key}
                className={cx("px-3 py-3.5 font-bold first:pl-6 last:pr-6", c.className)}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="max-md:block">
          {rows.map((row, i) => (
            <tr
              key={row.id ?? row.userId ?? row.code ?? row.key ?? i}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              onKeyDown={
                onRowClick
                  ? (e) => e.key === "Enter" && e.target === e.currentTarget && onRowClick(row)
                  : undefined
              }
              tabIndex={onRowClick ? 0 : undefined}
              className={cx(
                "border-b border-line transition-colors last:border-0 max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:gap-y-1 max-md:px-4 max-md:py-3.5",
                "max-md:after:order-2 max-md:after:basis-full max-md:after:content-['']",
                onRowClick && "cursor-pointer hover:bg-brand-50 dark:hover:bg-bg",
                rowClass?.(row),
              )}
            >
              {columns.map((c, n) => {
                const place = c.phone ?? (n > 0 ? "line" : "main");
                return (
                  <td
                    key={c.key}
                    className={cx(
                      "px-3 py-3.5 align-middle text-ink first:pl-6 last:pr-6 max-md:block max-md:!p-0",
                      PHONE[place],
                      c.className,
                    )}
                  >
                    {place === "line" && c.header ? (
                      <span className="shrink-0 text-faint md:hidden">{c.header}</span>
                    ) : null}
                    {c.render ? c.render(row) : row[c.key]}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * A window over the page; on a phone it comes up from the bottom. Closes on Escape and on a click
 * beside it, and gives the focus back to what opened it. The page behind it does not scroll.
 */
export function Modal({ title, onClose, children, wide }) {
  const box = useRef(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const opener = document.activeElement;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    // a field with autoFocus already has the focus
    if (!box.current?.contains(opener)) box.current?.focus();
    const onKey = (e) => {
      // only the window on top closes
      const all = document.querySelectorAll("[data-window]");
      if (e.key === "Escape" && all[all.length - 1] === box.current) close.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      opener?.focus?.();
    };
  }, []);
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm md:items-center md:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        ref={box}
        data-window=""
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={cx(
          "flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-card shadow-2xl outline-none md:max-h-[90dvh] md:rounded-[28px]",
          wide ? "max-w-5xl" : "max-w-lg",
        )}
      >
        <div className="flex items-center justify-between gap-4 px-5 pb-3 pt-4 md:px-6 md:pt-5">
          <h2 className="lean min-w-0 break-words text-xl font-extrabold leading-tight text-title md:text-2xl">
            {title}
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-bg hover:text-ink"
          >
            <Icon name="x" className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-1 md:px-6 md:pb-6">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** A row of round buttons of which one is on. `count` is shown behind the label of an option. */
export function Tabs({ value, onChange, options, className }) {
  return (
    <div
      className={cx(
        "flex max-w-full overflow-x-auto rounded-full border border-line bg-card p-1 [scrollbar-width:none]",
        className,
      )}
      role="tablist"
    >
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={cx(
              "flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-sm font-extrabold transition",
              on ? "bg-brand-600 text-white" : "text-muted hover:text-ink",
            )}
          >
            {o.label}
            {o.count > 0 ? (
              <span
                className={cx(
                  "min-w-5 rounded-full px-1.5 py-0.5 text-center text-[11px] leading-none",
                  on ? "bg-white text-[#D8201C]" : "bg-brand-600 text-white",
                )}
              >
                {o.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
