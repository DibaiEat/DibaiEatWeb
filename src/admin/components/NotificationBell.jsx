import { useEffect, useRef, useState } from "react";
import { Link } from "@/admin/router";
import { Icon } from "./icons.jsx";

/**
 * The bell: what is waiting for a person right now. `items` come from the API's attention counts
 * (real numbers only); with nothing waiting there is no red dot and the panel says so.
 * items: [{ key, text, to, icon }]
 */
export default function NotificationBell({ items }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const total = items.length;

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => box.current && !box.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={
          total > 0 ? `Notifications: ${total} waiting` : "Notifications: nothing waiting"
        }
        className="relative flex h-11 w-11 items-center justify-center rounded-full border border-line bg-card text-ink hover:border-brand-500"
      >
        <Icon name="bell" className="h-[18px] w-[18px]" />
        {total > 0 ? (
          <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-brand-600 text-center text-[11px] font-bold leading-5 text-white">
            {total}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 top-12 z-40 w-[min(20rem,calc(100vw-2rem))] rounded-[24px] border border-line bg-card p-2 shadow-xl"
        >
          <div className="px-3 pb-1 pt-2 text-sm font-bold text-ink">Needs your attention</div>
          {total === 0 ? (
            <p className="px-3 pb-4 pt-2 text-sm text-muted">
              Nothing is waiting. You are all caught up.
            </p>
          ) : (
            <ul>
              {items.map((i) => (
                <li key={i.key}>
                  <Link
                    to={i.to}
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-ink hover:bg-brand-50 dark:hover:bg-bg"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-bg">
                      <Icon name={i.icon} className="h-4 w-4" />
                    </span>
                    {i.text}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
