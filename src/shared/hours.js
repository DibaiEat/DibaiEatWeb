/**
 * Weekly opening hours: 7 entries, Sunday first. `null` = closed that day, `["09:00", "22:30"]` =
 * open from, until. When "until" is not later than "from" it is on the next day; equal = all day.
 * The database moves the open/closed switch at these times; the apps only explain it.
 */
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const isTime = (t) => typeof t === "string" && HM.test(t);

export function validHours(hours) {
  return (
    Array.isArray(hours) &&
    hours.length === 7 &&
    hours.every((d) => d === null || (Array.isArray(d) && d.length === 2 && d.every(isTime)))
  );
}

/**
 * Weekday (0 = Sunday) and "HH:MM" of a moment in India, whatever the phone's own clock zone is.
 * India has one time zone and no summer time, so this is plain arithmetic (no Intl needed).
 */
export function localMoment(date = new Date()) {
  const india = new Date(date.getTime() + 330 * 60_000);
  return { day: india.getUTCDay(), time: india.toISOString().slice(11, 16) };
}

/** When it next begins to be open: `{ inDays: 0..7, day, time }`, or null (never / always open). */
export function nextOpening(hours, date = new Date()) {
  if (!validHours(hours)) return null;
  const now = localMoment(date);
  for (let inDays = 0; inDays <= 7; inDays++) {
    const day = (now.day + inDays) % 7;
    const slot = hours[day];
    if (!slot || (inDays === 0 && slot[0] <= now.time)) continue;
    // straight on from the day before (a 24-hour restaurant): nothing begins here
    const before = hours[(day + 6) % 7];
    if (before && before[1] <= before[0] && before[1] >= slot[0]) continue;
    return { inDays, day, time: slot[0] };
  }
  return null;
}

/** "09:05" -> "9:05 AM" */
export function clock12(time) {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
