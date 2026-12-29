import { useId, useState } from "react";

/** Digits in a sign-in code. Has to match the "Email OTP length" setting of Supabase. */
export const CODE_LENGTH = 6;

const digits = (text) => text.replace(/\D/g, "").slice(0, CODE_LENGTH);

/**
 * The one-time code, a box for each digit. It is one real field over drawn boxes, so pasting, the code
 * a phone suggests above its keyboard, and screen readers all work.
 * @param {{ label: string, value: string, onChange: (code: string) => void, onSubmit: () => void,
 *           wrong?: boolean, error?: string | null }} props
 */
export function CodeField({ label, value, onChange, onSubmit, wrong = false, error }) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const active = focused ? Math.min(value.length, CODE_LENGTH - 1) : -1;

  // Typing always goes on at the end: a caret between two boxes would not be visible.
  function toEnd(e) {
    const { selectionStart, selectionEnd, value: now } = e.currentTarget;
    if (selectionStart === selectionEnd && selectionEnd !== now.length)
      e.currentTarget.setSelectionRange(now.length, now.length);
  }

  return (
    <div className="mb-5">
      <label htmlFor={id} className="mb-2.5 block text-base font-bold text-[#2A0F0A]">
        {label}
      </label>
      <div className="relative">
        <div aria-hidden="true" className={`code-boxes ${wrong ? "wrong" : ""}`}>
          {Array.from({ length: CODE_LENGTH }, (_, i) => (
            <span
              key={i}
              className={`code-box ${value[i] ? "full" : ""} ${i === active ? "active" : ""}`}
            >
              {value[i] ? (
                <b key={value[i]}>{value[i]}</b>
              ) : i === active ? (
                <i className="code-caret" />
              ) : null}
            </span>
          ))}
        </div>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          value={value}
          aria-invalid={wrong || undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => onChange(digits(e.target.value))}
          onPaste={(e) => {
            // "Your code is 123 456" works too
            e.preventDefault();
            const pasted = digits(e.clipboardData.getData("text"));
            if (pasted) onChange(pasted);
          }}
          onSelect={toEnd}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.key === "Enter") onSubmit();
          }}
          className="absolute inset-0 h-full w-full cursor-text text-base opacity-0"
        />
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-2 text-sm text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}
