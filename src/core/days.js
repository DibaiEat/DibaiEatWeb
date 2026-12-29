/** The dates of the last `n` days of a report, for asking for exactly those days. */
export function lastDays(daily = [], n) {
  const days = daily.slice(-n);
  return days.length ? { from: days[0].date, to: days[days.length - 1].date } : null;
}

/** Adds up the last `n` days (the last entry of `daily` is today), starting `skip` days back. */
export function sumDays(daily = [], n, skip = 0) {
  const end = daily.length - skip;
  const days = daily.slice(Math.max(0, end - n), Math.max(0, end));
  return {
    orders: days.reduce((s, d) => s + d.orders, 0),
    totalPaise: days.reduce((s, d) => s + d.totalPaise, 0),
    days: days.length,
  };
}

/** Percent change from `before` to `now`, or null when there is nothing to compare with. */
export function growthPercent(now, before) {
  if (!before || before <= 0) return null;
  return Math.round(((now - before) * 100) / before);
}

/** The next round number of rupees (in paise) that a chart axis can end at. */
export function axisTop(paise) {
  const rupees = Math.max(100, paise / 100);
  const ten = 10 ** Math.floor(Math.log10(rupees));
  return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((n) => n * ten).find((n) => n >= rupees) * 100;
}
