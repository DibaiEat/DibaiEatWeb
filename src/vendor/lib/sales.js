import { useQuery } from "@tanstack/react-query";
import { getSalesReport } from "@/vendor/api/endpoints";

const POLL_MS = 60_000;

/** The sales report for the last 30 days (delivered orders). The server picks the dates in its own time zone. */
export function useSales(restaurantId) {
  return useQuery({
    queryKey: ["sales", restaurantId],
    queryFn: () => getSalesReport(restaurantId),
    enabled: Boolean(restaurantId),
    refetchInterval: POLL_MS,
  });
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
