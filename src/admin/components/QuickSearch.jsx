import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@/admin/router";
import { Icon } from "./icons.jsx";
import { Input, Modal } from "./ui.jsx";

/** A search button (and Ctrl+K) that jumps to any page the signed-in role may open. */
export default function QuickSearch({ links, wide = false }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const navigate = useNavigate();
  const button = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        if (!button.current?.offsetParent) return;
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return links.filter((l) => l.label.toLowerCase().includes(needle));
  }, [links, q]);

  function close() {
    setOpen(false);
    setQ("");
  }
  function go(link) {
    close();
    navigate(link.to);
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search pages (Ctrl+K)"
        title="Search pages (Ctrl+K)"
        className={`flex h-11 items-center gap-2.5 rounded-full border border-line bg-card text-ink hover:border-brand-500 ${
          wide ? "w-60 px-4 text-sm text-muted" : "w-11 justify-center"
        }`}
      >
        <Icon name="search" className="h-[18px] w-[18px]" />
        {wide ? (
          <>
            <span className="flex-1 text-left">Go to page…</span>
            <kbd className="rounded-md bg-bg px-1.5 py-0.5 font-sans text-[11px] font-bold text-faint">
              Ctrl K
            </kbd>
          </>
        ) : null}
      </button>

      {open ? (
        <Modal title="Go to page" onClose={close}>
          <Input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && shown[0]) go(shown[0]);
            }}
            placeholder="Type a page name, e.g. orders"
            aria-label="Page name"
          />
          <ul className="mt-3 max-h-72 space-y-0.5 overflow-y-auto">
            {shown.map((l) => (
              <li key={l.to}>
                <button
                  type="button"
                  onClick={() => go(l)}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-ink hover:bg-brand-50 dark:hover:bg-bg"
                >
                  <Icon name={l.icon} className="h-[18px] w-[18px] text-brand-600" />
                  {l.label}
                </button>
              </li>
            ))}
            {shown.length === 0 ? (
              <li className="px-3 py-6 text-center text-sm text-muted">No page matches.</li>
            ) : null}
          </ul>
        </Modal>
      ) : null}
    </>
  );
}
