"use client";

import { useT } from "@/core/i18n";
import { BellButton } from "@/core/partner-screens";
import { Ionicons } from "@/native/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "@/native/router";
import { Alert, Pressable, RefreshControl, ScrollView, Switch, Text, View } from "@/native";
import { getMenu, getOrders, updateRestaurant } from "@/vendor/api/endpoints";
import { ErrorState, Loading, Screen, errorText } from "@/vendor/components/ui";
import { NoRestaurant } from "@/vendor/components/no-restaurant";
import { itemsLabel } from "@/vendor/components/order-card";
import {
  BigButton,
  BRAND,
  Panel,
  StatTile,
  WelcomeBanner,
  Wordmark,
} from "@/vendor/components/vendor-ui";
import { api } from "@/vendor/lib/api";
import { formatMoney } from "@/vendor/lib/format";
import { sumDays, useSales } from "@/vendor/lib/sales";
import { useRestaurant } from "@/vendor/state/restaurant";

const TAB_ONGOING = ["placed", "accepted", "preparing", "ready", "driver_assigned", "picked_up"];
const NEXT_LABEL = {
  placed: "partner.review",
  accepted: "partner.prepare",
  preparing: "partner.markReady",
  ready: "partner.waiting",
};

/** Seven bars, one per day (the last bar is today). */
function WeekChart({ daily }) {
  const t = useT();
  const days = daily.slice(-7);
  const max = Math.max(1, ...days.map((d) => d.totalPaise));
  const names = t("partner.weekInitials").split(" "); // Sunday first
  return (
    <div className="flex h-24 justify-between lg:h-[270px]">
      {days.map((d, i) => {
        const last = i === days.length - 1;
        const dow = new Date(`${d.date}T00:00:00Z`).getUTCDay();
        const label = `${d.date}: ${formatMoney(d.totalPaise)}`;
        return (
          <div key={d.date} title={label} className="flex h-full flex-1 flex-col items-center">
            <div className="flex w-full flex-1 items-end justify-center">
              <div
                role="img"
                aria-label={label}
                className={`w-[60%] rounded-t-lg lg:rounded-t-2xl ${last ? "bg-brand-600" : "bg-brand-100"}`}
                style={{ height: `${Math.max(5, Math.round((d.totalPaise / max) * 100))}%` }}
              />
            </div>
            <Text className="mt-1 text-[11px] text-ink-500 lg:mt-2 lg:text-[13px]">
              {names[dow]}
            </Text>
          </div>
        );
      })}
    </div>
  );
}

export default function Home() {
  const t = useT();
  const queryClient = useQueryClient();
  const { restaurant, isLoading, isError, error, refetch } = useRestaurant();
  const restaurantId = restaurant?.id;
  const sales = useSales(restaurantId);
  const active = useQuery({
    queryKey: ["orders", restaurantId, "active"],
    queryFn: () => getOrders(restaurantId, { scope: "active" }),
    enabled: Boolean(restaurantId),
    refetchInterval: 10_000,
  });
  const menu = useQuery({
    queryKey: ["menu", restaurantId],
    queryFn: () => getMenu(restaurantId),
    enabled: Boolean(restaurantId),
  });
  const setOpen = useMutation({
    mutationFn: (isOpen) => updateRestaurant(restaurantId, { isOpen }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["my-restaurants"] }),
    onError: (e) => Alert.alert(t("partner.couldNotUpdate"), errorText(e)),
  });

  if (isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (isError)
    return (
      <Screen>
        <ErrorState error={error} onRetry={refetch} />
      </Screen>
    );
  if (!restaurant)
    return (
      <Screen>
        <NoRestaurant />
      </Screen>
    );

  const daily = sales.data?.report?.daily ?? [];
  const today = sumDays(daily, 1);
  const ongoing = (active.data?.orders ?? []).filter((o) => TAB_ONGOING.includes(o.status));
  const hasRating = restaurant.rating !== null && restaurant.ratingCount > 0;
  const refreshing = sales.isRefetching || active.isRefetching;

  return (
    <Screen wide>
      <View className="flex-row items-center justify-between pb-2 pt-1 md:justify-end">
        {/* a big screen has the name in the menu on the left */}
        <div className="md:hidden">
          <Wordmark size={22} />
        </div>
        <BellButton api={api} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              sales.refetch();
              active.refetch();
            }}
            tintColor={BRAND}
          />
        }
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <WelcomeBanner
          small={t("partner.hello")}
          title={restaurant.name}
          text={t("web.vendorHome")}
          art="combo"
        >
          <View className="flex-row items-center rounded-full bg-white px-3 py-1.5 border border-ink-100">
            <Text
              className={`mr-2 text-[13px] font-extrabold ${restaurant.isOpen ? "text-green-700" : "text-ink-500"}`}
            >
              {restaurant.isOpen ? t("customer.open") : t("customer.closed")}
            </Text>
            <Switch
              value={restaurant.isOpen}
              disabled={setOpen.isPending || restaurant.status !== "active"}
              onValueChange={(v) => setOpen.mutate(v)}
              trackColor={{ true: "#16A34A" }}
              accessibilityLabel={t("partner.acceptingOrders")}
            />
          </View>
        </WelcomeBanner>

        {restaurant.status !== "active" ? (
          <Text className="mb-3 rounded-xl bg-amber-50 p-3 text-amber-800">
            {restaurant.status === "pending"
              ? t("partner.addYourMenuAndDetailsNow")
              : t("partner.yourRestaurantIsPausedByDeat")}
          </Text>
        ) : null}

        {menu.data && !menu.data.items.some((i) => i.isActive) ? (
          <Panel className="mb-3">
            <Text className="text-[16px] font-extrabold text-ink-900">
              {t("partner.yourMenuIsEmpty")}
            </Text>
            <Text className="mb-3 mt-0.5 text-[13px] text-ink-500">
              {t("partner.customersSeeMenuComingSoonAnd")}
            </Text>
            <BigButton
              title={t("partner.addYourFirstDish")}
              onPress={() => router.push("/menu-item")}
            />
          </Panel>
        ) : restaurant.status === "active" && !restaurant.isOpen ? (
          <Text className="mb-3 rounded-xl bg-amber-50 p-3 text-[13px] text-amber-800">
            {t("partner.youAreClosedCustomersCanSee")}
          </Text>
        ) : null}

        <div className="mb-4 grid grid-cols-2 gap-3 lg:mb-5 lg:grid-cols-4 lg:gap-5">
          <StatTile
            icon="cash-outline"
            value={formatMoney(today.totalPaise)}
            label={t("partner.todaysSales")}
          />
          <StatTile
            icon="bag-handle-outline"
            value={String(today.orders)}
            label={t("partner.deliveredToday")}
          />
          <StatTile
            icon="star"
            value={hasRating ? restaurant.rating.toFixed(1) : "—"}
            label={t("customer.rating")}
          />
          <StatTile
            icon="chatbubbles-outline"
            value={String(restaurant.ratingCount)}
            label={t("customer.reviews")}
          />
        </div>

        <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-5">
          <Panel className="mb-4 lg:!p-6">
            <View className="mb-2 flex-row items-center justify-between">
              <Text className="text-[16px] font-extrabold text-ink-900">
                {t("partner.last7Days")}
              </Text>
              <Text className="text-[13px] font-bold text-ink-700">
                {formatMoney(sumDays(daily, 7).totalPaise)}
              </Text>
            </View>
            {sales.isLoading ? (
              <Loading />
            ) : daily.length ? (
              <WeekChart daily={daily} />
            ) : (
              <Text className="py-6 text-center text-ink-500">{t("partner.noSalesYet")}</Text>
            )}
          </Panel>

          <View>
            <View className="mb-2 flex-row items-center justify-between lg:mb-3">
              <Text className="text-[18px] font-extrabold text-ink-900">
                {t("partner.ongoingOrders", { length: ongoing.length })}
              </Text>
              <Pressable href="/orders" hitSlop={8}>
                <Text className="text-[14px] font-extrabold text-brand-600">
                  {t("partner.viewAll")}
                </Text>
              </Pressable>
            </View>
            {active.isError ? (
              <ErrorState error={active.error} onRetry={active.refetch} />
            ) : ongoing.length === 0 ? (
              <Panel>
                <Text className="text-center text-ink-500">
                  {t("partner.noOngoingOrdersNewOnesAppear")}
                </Text>
              </Panel>
            ) : (
              ongoing.slice(0, 5).map((o) => (
                <Panel
                  key={o.id}
                  className="mb-2.5"
                  onPress={() =>
                    router.push({ pathname: "/order/[id]", params: { id: o.id, restaurantId } })
                  }
                >
                  <View className="flex-row items-center">
                    <View className="mr-3 h-11 w-11 items-center justify-center rounded-xl bg-brand-50">
                      <Ionicons name="receipt-outline" size={22} color={BRAND} />
                    </View>
                    <View className="flex-1">
                      <Text className="whitespace-nowrap text-[15px] font-extrabold text-ink-900">
                        #{o.orderNumber}
                      </Text>
                      <Text className="text-[13px] text-ink-500">
                        {itemsLabel(o, t)} · {formatMoney(o.totalPaise)}
                      </Text>
                    </View>
                    <View
                      className={`ml-2 max-w-[5.5rem] rounded-2xl px-3 py-2 sm:max-w-none sm:px-4 ${o.status === "placed" ? "bg-brand-600" : "bg-brand-50"}`}
                    >
                      <Text
                        className={`text-center text-[13px] font-extrabold ${o.status === "placed" ? "text-white" : "text-brand-600"}`}
                      >
                        {t(NEXT_LABEL[o.status] ?? `status.${o.status}`)}
                      </Text>
                    </View>
                  </View>
                </Panel>
              ))
            )}
          </View>
        </div>
      </ScrollView>
    </Screen>
  );
}
