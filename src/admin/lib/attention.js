import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../state/auth.jsx";
import { useScope } from "../state/scope.jsx";
import { api } from "./api.js";

/** What is waiting for a person: real counts from the API, refreshed every 30 seconds. */
export function useAttention() {
  const { isSuperAdmin } = useAuth();
  const restaurantId = useScope().current?.id ?? null;
  const query = useQuery({
    // a super admin's counts are for all restaurants, whichever one is picked
    queryKey: ["attention", isSuperAdmin ? "all" : restaurantId],
    queryFn: () =>
      api.get(isSuperAdmin ? "/v1/admin/attention" : `/v1/restaurants/${restaurantId}/attention`),
    enabled: isSuperAdmin || Boolean(restaurantId),
    refetchInterval: 30_000,
  });
  return query.data?.attention;
}
