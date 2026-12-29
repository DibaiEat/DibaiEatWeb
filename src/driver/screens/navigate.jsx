"use client";

import { useT } from "@/core/i18n";
import { MapView } from "@/core/map";
import { BRAND, BigButton, PageHeader } from "@/core/partner-ui";
import { Ionicons } from "@/native/icons";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "@/native/router";
import { useWindowDimensions } from "@/native";
import { getActiveOrder } from "@/driver/api/endpoints";
import { EmptyState, ErrorState, Loading, Screen } from "@/driver/components/ui";
import { openDirections } from "@/driver/lib/links";
import { useTrip } from "@/driver/lib/use-trip";

/**
 * Where to go: a real map with the rider's own position and the restaurant or the customer. The
 * turn-by-turn route opens in the phone's maps app.
 */
export default function Navigate() {
  const t = useT();
  const { target } = useLocalSearchParams();
  const toCustomer = target === "customer";
  const { height } = useWindowDimensions();
  const active = useQuery({ queryKey: ["active-order"], queryFn: getActiveOrder });
  const { place, address, markers, away } = useTrip(active.data?.order, toCustomer);

  const title = toCustomer ? t("partner.deliverToCustomer") : t("partner.navigateToRestaurant");
  if (active.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (active.isError)
    return (
      <Screen>
        <PageHeader title={title} />
        <ErrorState error={active.error} onRetry={active.refetch} />
      </Screen>
    );

  return (
    <Screen padded={false} wide>
      <div className="px-4">
        <PageHeader title={title} />
      </div>
      {place ? (
        <div className="flex flex-1 flex-col md:px-4">
          {markers.length > 0 ? (
            <div className="overflow-hidden md:rounded-[28px]">
              <MapView markers={markers} height={Math.max(260, height - 270)} />
            </div>
          ) : null}
          {/* the address lies over the foot of the map */}
          <div className="relative z-10 -mt-7 flex-1 rounded-t-[28px] bg-white p-5 shadow-[0_-8px_24px_rgba(42,15,10,.1)] md:mx-auto md:-mt-16 md:mb-4 md:w-full md:max-w-[760px] md:flex-none md:rounded-[28px] md:p-6 md:shadow-[0_10px_34px_rgba(42,15,10,.16)]">
            <div className="flex items-start gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-50">
                <Ionicons
                  name={toCustomer ? "home-outline" : "storefront-outline"}
                  size={24}
                  color={BRAND}
                />
              </span>
              <div className="min-w-0">
                <p className="break-words text-[19px] font-extrabold leading-snug text-ink-900">
                  {place.name}
                </p>
                <p className="break-words text-[15px] leading-snug text-ink-700">
                  {address}
                  {toCustomer && place.landmark
                    ? ` · ${t("partner.landmark", { landmark: place.landmark })}`
                    : ""}
                </p>
                <p className="mt-0.5 text-[13px] text-ink-500">
                  {away ?? t("partner.turnOnLocationToSeeYourself")}
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-col">
              <BigButton
                title={t("partner.startNavigation")}
                icon="navigate"
                onPress={() => openDirections(place.latitude, place.longitude)}
              />
            </div>
          </div>
        </div>
      ) : (
        <EmptyState art="scooter" title={t("partner.noActiveDelivery")} />
      )}
    </Screen>
  );
}
