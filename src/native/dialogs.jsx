"use client";

import { useEffect, useRef } from "react";
import { create } from "zustand";
import { toast } from "./toast";

const useDialogs = create(() => ({ queue: [] }));

/** Alert.alert(title, message, buttons): a small dialog in the look of the website. With nothing to choose it is a toast. */
export const Alert = {
  alert(title, message, buttons) {
    if (!buttons?.length) return toast.error(title, message);
    const entry = { id: Math.random(), title, message, buttons };
    return useDialogs.setState((s) => ({ queue: [...s.queue, entry] }));
  },
};

/** Draws the dialogs. Put once in each part's layout. */
export function DialogHost() {
  const current = useDialogs((s) => s.queue[0]);
  const box = useRef(null);
  const buttons = current?.buttons ?? [];
  const close = (button) => {
    useDialogs.setState((s) => ({ queue: s.queue.slice(1) }));
    button?.onPress?.();
  };
  const cancel = () => close(buttons.find((b) => b.style === "cancel"));

  useEffect(() => {
    if (!current) return undefined;
    const before = document.activeElement;
    box.current?.querySelector("button:last-of-type")?.focus();
    return () => before?.focus?.();
  }, [current]);

  if (!current) return null;
  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-black/50 p-4 sm:items-center"
      onClick={(e) => e.target === e.currentTarget && cancel()}
      onKeyDown={(e) => e.key === "Escape" && cancel()}
    >
      <div
        ref={box}
        role="alertdialog"
        aria-modal="true"
        aria-label={current.title}
        className="animate-pop w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl"
      >
        <p className="text-[18px] font-extrabold text-ink-900">{current.title}</p>
        {current.message ? (
          <p className="mt-1.5 text-[15px] leading-[21px] text-ink-700">{current.message}</p>
        ) : null}
        <div className="mt-5 flex flex-wrap gap-2.5">
          {buttons.map((b) => (
            <button
              key={b.text}
              type="button"
              onClick={() => close(b)}
              className={`min-h-[48px] flex-1 whitespace-nowrap rounded-full px-5 text-[15px] font-extrabold ${
                b.style === "cancel" ? "bg-brand-50 text-brand-600" : "bg-brand-600 text-white"
              }`}
            >
              {b.text}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
