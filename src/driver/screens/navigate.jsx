"use client";

import { useT } from "@/core/i18n";
import { MapView } from "@/core/map";
import { BRAND, BigButton, PageHeader, Panel } from "@/core/partner-ui";
import { Ionicons } from "@/native/icons";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "@/native/router";
import { kmText, metresText } from "@/driver/lib/format";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, Text, View, useWindowDimensions } from "@/native";
import { getActiveOrder } from "@/driver/api/endpoints";
import { ErrorState, Loading, Screen } from "@/driver/components/ui";
import { openDirections, straightKm } from "@/driver/lib/links";
import { watchCoords } from "@/driver/lib/tracking";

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
  const [here, setHere] = useState(null);

  useEffect(() => watchCoords(setHere), []);

  const o = active.data?.order;
  const place = o ? (toCustomer ? o.customer : o.restaurant) : null;
  const markers = useMemo(() => {
    const list = [];
    if (place && Number.isFinite(place.latitude) && Number.isFinite(place.longitude))
      list.push({
        id: "target",
        kind: toCustomer ? "home" : "restaurant",
        latitude: place.latitude,
        longitude: place.longitude,
        label: place.name,
      });
    if (here) list.push({ id: "me", kind: "rider", ...here, label: t("support.you") });
    return list;
  }, [place, here, toCustomer, t]);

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
  const km = place && here ? straightKm(here, place) : null;

  return (
    <Screen padded={false}>
      <View className="px-4">
        <PageHeader title={title} />
      </View>
      <ScrollView showsVerticalScrollIndicator={false}>
        {markers.length > 0 ? (
          <MapView markers={markers} height={Math.max(260, height - 330)} />
        ) : null}
        <View className="px-4 pb-5 pt-3">
          <Panel>
            <View className="flex-row items-center">
              <Ionicons name="location" size={26} color={BRAND} />
              <View className="ml-3 flex-1">
                <Text className="text-[17px] font-extrabold text-ink-900" numberOfLines={3}>
                  {place?.name ?? t("partner.noActiveDelivery")}
                </Text>
                {place ? (
                  <Text className="text-[13px] text-ink-500">
                    {toCustomer
                      ? [place.line1, place.line2, place.landmark, place.city]
                          .filter(Boolean)
                          .join(", ")
                      : o.restaurant.addressLine}
                  </Text>
                ) : null}
                {km !== null ? (
                  <Text className="mt-0.5 text-[13px] font-bold text-ink-700">
                    {t("partner.awayStraightLine", {
                      value: km < 1 ? metresText(Math.round(km * 1000)) : kmText(km.toFixed(1)),
                    })}
                  </Text>
                ) : place ? (
                  <Text className="mt-0.5 text-[13px] text-ink-500">
                    {t("partner.turnOnLocationToSeeYourself")}
                  </Text>
                ) : null}
              </View>
            </View>
            <View className="mt-4">
              <BigButton
                title={t("partner.startNavigation")}
                icon="navigate"
                disabled={!place}
                onPress={() => place && openDirections(place.latitude, place.longitude)}
              />
            </View>
          </Panel>
        </View>
      </ScrollView>
    </Screen>
  );
}
