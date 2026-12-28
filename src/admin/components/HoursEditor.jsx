import { DAYS } from "@/shared/hours";
import { Input } from "./ui.jsx";

const WEEK = [1, 2, 3, 4, 5, 6, 0]; // shown Monday first; stored Sunday first
const USUAL = ["10:00", "22:00"];

/** Weekly opening hours. `value`: 7 entries (Sunday first, null = closed), or null = no fixed hours. */
export function HoursEditor({ value, onChange }) {
  const setDay = (day, slot) => onChange(value.map((v, i) => (i === day ? slot : v)));
  return (
    <fieldset className="mb-4 rounded-xl border border-line p-3">
      <legend className="px-1 text-sm font-semibold text-ink">Opening hours</legend>
      <label className="flex items-center gap-2 text-sm text-ink">
        <input
          type="checkbox"
          checked={value !== null}
          onChange={(e) => onChange(e.target.checked ? DAYS.map(() => USUAL) : null)}
        />
        Open and close by itself at these times
      </label>
      {value ? (
        <>
          <ul className="mt-3 space-y-2">
            {WEEK.map((day) => {
              const slot = value[day];
              const time = (i) => (
                <Input
                  type="time"
                  aria-label={`${DAYS[day]} ${i ? "until" : "from"}`}
                  value={slot[i]}
                  onChange={(e) =>
                    e.target.value && setDay(day, slot.with(i, e.target.value.slice(0, 5)))
                  }
                />
              );
              return (
                <li key={day} className="flex min-h-10 items-center gap-2 text-sm">
                  <label className="flex w-28 shrink-0 items-center gap-2 text-ink">
                    <input
                      type="checkbox"
                      checked={slot !== null}
                      onChange={(e) => setDay(day, e.target.checked ? USUAL : null)}
                    />
                    {DAYS[day]}
                  </label>
                  {slot ? (
                    <>
                      {time(0)}
                      <span className="text-muted">to</span>
                      {time(1)}
                    </>
                  ) : (
                    <span className="text-muted">Closed</span>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-muted">
            A closing time after midnight is fine (18:00 to 02:00). The same time twice means open
            all day. The restaurant can still close early or open late by hand.
          </p>
        </>
      ) : (
        <p className="mt-1 text-xs text-muted">Off: the restaurant is opened and closed by hand.</p>
      )}
    </fieldset>
  );
}
