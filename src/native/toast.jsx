"use client";

import { useEffect, useRef, useState } from "react";
import { create } from "zustand";

const MOST = 3;
const LEAVE_MS = 220;
const STAY_MS = { error: 7000, success: 4500, info: 8000 };

const useToasts = create(() => ({ list: [] }));
let lastId = 0;

const remove = (id) => useToasts.setState((s) => ({ list: s.list.filter((x) => x.id !== id) }));

function show(tone, title, message, onPress) {
  if (!title) return;
  const entry = { id: ++lastId, tone, title: String(title), message, onPress };
  // The same thing said again takes the place of the old one, so that tapping twice does not fill the screen.
  useToasts.setState((s) => ({
    list: [...s.list.filter((x) => x.title !== entry.title || x.message !== message), entry].slice(
      -MOST,
    ),
  }));
}

/**
 * A short message in the corner that goes away by itself.
 * toast.error("Could not save", "Why")   toast.success("Saved!")   toast.info("New order", "#12", open)
 */
export const toast = {
  error: (title, message) => show("error", title, message),
  success: (title, message) => show("success", title, message),
  info: (title, message, onPress) => show("info", title, message, onPress),
};

const SIGNS = {
  error: "M12 6.5v7M12 17.4v.1",
  success: "M6.5 12.5l3.8 3.8 7.4-8.4",
  info: "M6.5 16.5h11c-1.3-1.3-1.6-2.8-1.6-5.2a3.9 3.9 0 0 0-7.8 0c0 2.4-.3 3.9-1.6 5.2ZM10.6 19.2a1.6 1.6 0 0 0 2.8 0M12 5.4v1.6",
};

function Toast({ tone, title, message, onPress, onGone, oops, closeLabel }) {
  const [leaving, setLeaving] = useState(false);
  const [paused, setPaused] = useState(false);
  const left = useRef(STAY_MS[tone]);
  const gone = useRef(onGone);
  useEffect(() => {
    gone.current = onGone;
  });

  // Waits while somebody points at it, so there is time to read it.
  useEffect(() => {
    if (paused || leaving) return undefined;
    const since = Date.now();
    const timer = setTimeout(() => setLeaving(true), left.current);
    return () => {
      clearTimeout(timer);
      left.current = Math.max(1200, left.current - (Date.now() - since));
    };
  }, [paused, leaving]);
  useEffect(() => {
    if (!leaving) return undefined;
    const timer = setTimeout(() => gone.current(), LEAVE_MS);
    return () => clearTimeout(timer);
  }, [leaving]);

  // An error that is one sentence gets a small headline.
  const head = tone === "error" && !message ? oops : title;
  const text = tone === "error" && !message ? title : message;
  const words = (
    <>
      <b>{head}</b>
      {text ? <span>{text}</span> : null}
    </>
  );
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`toast toast-${tone} ${leaving ? "toast-leaving" : ""} ${paused ? "toast-paused" : ""}`}
      style={{ "--stay": `${STAY_MS[tone]}ms` }}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <i className="toast-sign" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d={SIGNS[tone]} pathLength="1" />
        </svg>
      </i>
      {onPress ? (
        <button
          type="button"
          className="toast-words"
          onClick={() => {
            setLeaving(true);
            onPress();
          }}
        >
          {words}
        </button>
      ) : (
        <div className="toast-words">{words}</div>
      )}
      <button
        type="button"
        className="toast-close"
        aria-label={closeLabel}
        onClick={() => setLeaving(true)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 7l10 10M17 7 7 17" />
        </svg>
      </button>
      <i className="toast-time" aria-hidden="true" />
    </div>
  );
}

/** Draws the toasts. Put once in each part's layout; the look is in src/styles/toast.css. */
export function ToastHost({ oops = "Oops!", closeLabel = "Close" }) {
  const list = useToasts((s) => s.list);
  return (
    <div className="toasts">
      {list.map((entry) => (
        <Toast
          key={entry.id}
          {...entry}
          oops={oops}
          closeLabel={closeLabel}
          onGone={() => remove(entry.id)}
        />
      ))}
    </div>
  );
}
