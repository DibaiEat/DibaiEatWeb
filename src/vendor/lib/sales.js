import { useQuery } from "@tanstack/react-query";
import { getSalesReport } from "@/vendor/api/endpoints";

export { axisTop, growthPercent, lastDays, sumDays } from "@/core/days";

const POLL_MS = 60_000;

/** Only the owner may see the money (the API checks it too): a manager's page must not ask for it. */
export const seesMoney = (restaurant) => restaurant?.staffRole === "vendor_owner";

/**
 * The sales report (delivered orders) of the last 30 days, or of `range` { from, to } as YYYY-MM-DD.
 * Without a range the server picks the dates in its own time zone.
 */
export function useSales(restaurant, range) {
  return useQuery({
    queryKey: ["sales", restaurant?.id, range ?? "month"],
    queryFn: () => getSalesReport(restaurant.id, range),
    enabled: seesMoney(restaurant),
    refetchInterval: POLL_MS,
  });
}
