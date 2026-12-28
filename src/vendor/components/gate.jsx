import { NoRestaurant } from "@/vendor/components/no-restaurant";
import { ErrorState, Loading, Screen } from "@/vendor/components/ui";
import { PageHeader } from "@/vendor/components/vendor-ui";

/**
 * What a screen shows while there is no restaurant to work with, or null when there is one:
 * loading, a failed request (with "try again"), or the way to register. A failed request must never
 * look like "you have no restaurant".
 * @param {ReturnType<typeof import("../state/restaurant").useRestaurant>} r
 * @param {string} [title] page title with a back button; leave it out on the tabs
 */
export function restaurantGate(r, title) {
  if (r.restaurant) return null;
  return (
    <Screen>
      {title ? <PageHeader title={title} /> : null}
      {r.isLoading ? (
        <Loading />
      ) : r.isError ? (
        <ErrorState error={r.error} onRetry={r.refetch} />
      ) : (
        <NoRestaurant />
      )}
    </Screen>
  );
}
