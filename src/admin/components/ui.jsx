import { useEffect, useId } from "react";
import { Stand } from "@/core/stand";
import { Headline } from "./brand.jsx";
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
        "inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-bold transition active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50",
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
      {label ? <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span> : null}
      {typeof children === "function" ? children(id) : children}
      {hint && !error ? <span className="mt-1 block text-xs text-faint">{hint}</span> : null}
      {error ? <span className="mt-1 block text-xs text-red-600">{error}</span> : null}
    </label>
  );
}

const inputClass =
  "h-10 w-full rounded-xl border border-line bg-card px-3 text-sm text-ink placeholder:text-faint transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/25";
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
        "rounded-3xl border border-transparent bg-card p-5 shadow-soft dark:border-line",
        className,
      )}
    >
      {title || actions ? (
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {title ? <h2 className="lean text-lg font-extrabold text-title">{title}</h2> : <span />}
          {actions}
        </header>
      ) : null}
      {children}
    </section>
  );
}

/** What stands on the table beside a page title, and which word of the title is red. */
const TITLES = {
  Orders: { art: "bag" },
  "Point of sale": { art: "pos", word: "sale" },
  "Menu and stock": { art: "cook", word: "Menu" },
  Restaurants: { art: "shop" },
  Applications: { art: "owner" },
  "Categories and banners": { art: "combo", word: "Categories" },
  "Delivery partners": { art: "deliver", word: "partners" },
  Payouts: { art: "wallet" },
  Coupons: { art: "ticket" },
  Customers: { art: "choose" },
  Support: { art: "chat" },
  Reviews: { art: "heart" },
  Languages: { art: "languages" },
  "Push broadcast": { art: "megaphone", word: "broadcast" },
  Settings: { art: "gear" },
};

export function PageHeader({ title, subtitle, actions }) {
  const { art = "cloche", word } = TITLES[title] ?? {};
  return (
    <div className="mb-5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 md:min-h-[150px] lg:pr-[15%]">
      <div className="min-w-0 md:pl-2">
        <h1 className="lean relative isolate text-[27px] font-extrabold leading-[1.2] text-title md:text-[42px]">
          <Headline text={title} word={word} />
        </h1>
        {subtitle ? (
          <p className="mt-1.5 max-w-xl text-sm text-muted md:mt-2.5 md:text-base">{subtitle}</p>
        ) : null}
      </div>
      <Stand art={art} className="w-[118px] md:row-span-2 md:w-[210px]" />
      {actions ? (
        <div className="flex flex-wrap items-center gap-2 max-md:col-span-2 md:pl-2">{actions}</div>
      ) : null}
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
      className={cx("mb-4 flex items-start gap-2 rounded-xl border p-3 text-sm", tones[tone])}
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
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#FFC21A] text-[#7C0909]">
        <Icon name={icon} className="h-6 w-6" />
      </span>
      <p className="max-w-sm text-sm text-muted">{children}</p>
      {action}
    </div>
  );
}

export function QueryState({ query, children }) {
  if (query.isLoading) return <Loading />;
  if (query.isError) return <Notice>{errorMessage(query.error)}</Notice>;
  return children;
}

/**
 * Rows and columns from `md` up. On a phone the columns do not fit side by side, so each row becomes
 * a small block instead: the first column as its heading, then one "label  value" line per column.
 */
export function Table({
  columns,
  rows,
  onRowClick,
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
    <div className="-mx-1 overflow-x-auto">
      <table className="w-full text-left text-sm max-md:block">
        <thead className="max-md:hidden">
          <tr className="border-b border-line text-[11px] uppercase tracking-wider text-faint">
            {columns.map((c) => (
              <th key={c.key} className={cx("px-3 pb-2.5 pt-1 font-semibold", c.className)}>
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
              onKeyDown={onRowClick ? (e) => e.key === "Enter" && onRowClick(row) : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              className={cx(
                "border-b border-line transition-colors last:border-0 max-md:block max-md:px-1 max-md:py-3 max-md:first:pt-0 max-md:last:pb-0",
                onRowClick ? "cursor-pointer hover:bg-brand-50 dark:hover:bg-bg" : "hover:bg-bg",
              )}
            >
              {columns.map((c, n) => {
                const label = n > 0 && c.header; // the first column is the block's own heading
                return (
                  <td
                    key={c.key}
                    className={cx(
                      "px-3 py-3 align-middle text-ink max-md:px-0 max-md:py-1",
                      label ? "max-md:flex max-md:justify-between max-md:gap-4" : "max-md:block",
                      c.className,
                    )}
                  >
                    {label ? (
                      <span className="shrink-0 pt-0.5 text-xs text-faint md:hidden">{label}</span>
                    ) : null}
                    <div className={cx("min-w-0 md:contents", label && "max-md:text-right")}>
                      {c.render ? c.render(row) : row[c.key]}
                    </div>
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

/** Modal / side panel. Closes on Escape and on backdrop click; focus returns to the trigger. */
export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-sm"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className={cx(
          "my-8 w-full rounded-[28px] border border-transparent bg-card p-6 shadow-2xl dark:border-line",
          wide ? "max-w-3xl" : "max-w-lg",
        )}
      >
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="lean text-xl font-extrabold text-title">{title}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="rounded-full p-2 text-muted hover:bg-bg hover:text-ink"
          >
            <Icon name="x" className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Tabs({ value, onChange, options }) {
  return (
    <div
      className="inline-flex max-w-full overflow-x-auto rounded-full bg-card p-1 shadow-soft"
      role="tablist"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            "whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-bold transition",
            value === o.value ? "bg-brand-600 text-white shadow-sm" : "text-muted hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
