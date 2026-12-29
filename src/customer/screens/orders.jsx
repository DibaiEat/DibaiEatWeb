"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect } from "@/native/router";
import { useCallback, useState } from "react";
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "@/native";
import { getOrders } from "@/customer/api/endpoints";
import { Section } from "@/customer/components/checkout-ui";
import { AreaHeader } from "@/customer/components/home-ui";
import { OrderTracker } from "@/customer/components/order-ui";
import { Button, EmptyState, ErrorState, Loading, Screen } from "@/customer/components/ui";
import { RestaurantPhoto } from "@/customer/components/restaurant-photo";
import { ACTIVE_STATUSES, dateLocale, formatMoney } from "@/customer/lib/format";
import {
  addressLine,
  isAwaitingPayment,
  isClosed,
  isUnanswered,
  orderEta,
} from "@/customer/lib/orders";
import { buildReorder } from "@/customer/lib/reorder";
import { useCart } from "@/customer/state/cart";

const PAGE = 20;

const TABS = [
  { key: "all", label: "customer.all", icon: "bag-handle-outline" },
  { key: "active", label: "customer.active", icon: "sync-outline" },
  { key: "delivered", label: "customer.deliveredTab", icon: "checkmark-circle-outline" },
  { key: "cancelled", label: "customer.cancelled", icon: "close-circle-outline" },
];

const inTab = (key, o) =>
  key === "all" ||
  (key === "active" && ACTIVE_STATUSES.includes(o.status)) ||
  (key === "delivered" && o.status === "delivered") ||
  (key === "cancelled" && isClosed(o.status));

const when = (iso) =>
  new Date(iso).toLocaleString(dateLocale("en-IN"), {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

const Logo = ({ order }) => (
  <RestaurantPhoto
    restaurant={order.restaurant}
    className="h-14 w-14 shrink-0 rounded-2xl md:h-[72px] md:w-[72px]"
  />
);

const itemsLine = (o, t) =>
  `${o.itemCount ?? 0} ${t(o.itemCount === 1 ? "customer.item" : "customer.items")}`;

export default function Orders() {
  const t = useT();
  const { width, fontScale } = useWindowDimensions();
  const narrow = width < 430; // icon above the word, so nothing is cut
  const stacked = width / fontScale < 430; // time and address under each other
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("all");
  const [busyId, setBusyId] = useState(null);
  const [pulling, setPulling] = useState(false);
  const [inFront, setInFront] = useState(true);
  const orders = useInfiniteQuery({
    queryKey: ["orders"],
    queryFn: ({ pageParam }) =>
      getOrders({ limit: PAGE, ...(pageParam ? { before: pageParam } : {}) }),
    initialPageParam: null,
    getNextPageParam: (last) =>
      last.orders.length === PAGE ? last.orders[PAGE - 1].placedAt : undefined,
    // An order on its way moves on by itself while you look at it.
    refetchInterval: (q) =>
      inFront &&
      q.state.data?.pages.some((p) => p.orders.some((o) => ACTIVE_STATUSES.includes(o.status)))
        ? 15_000
        : false,
  });

  // Refresh whenever the tab is shown, so a just-placed order appears.
  useFocusEffect(
    useCallback(() => {
      setInFront(true);
      orders.refetch();
      return () => setInFront(false);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  async function reorder(o) {
    if (busyId) return;
    setBusyId(o.id);
    try {
      const { restaurant, lines, skipped } = await buildReorder(queryClient, o.id);
      if (lines.length === 0) {
        Alert.alert(t("customer.notAvailableRightNow"), t("customer.noneOfTheseDishesCanBe"), [
          {
            text: t("customer.openRestaurant"),
            onPress: () => router.push(`/restaurant/${o.restaurantId}`),
          },
        ]);
        return;
      }
      const go = () => {
        const cart = useCart.getState();
        cart.clear();
        for (const line of lines) cart.add(restaurant, line);
        router.push("/cart");
        if (skipped > 0)
          Alert.alert(
            t("customer.someDishesWereLeftOut"),
            skipped === 1
              ? t("customer.1DishIsNotAvailableAny")
              : t("customer.countDishesAreNotAvailableAny", {
                  count: skipped,
                }),
          );
      };
      const current = useCart.getState();
      if (current.lines.length > 0 && current.restaurant?.id !== restaurant.id) {
        Alert.alert(t("customer.startANewCart"), t("customer.yourCartHasItemsFromAnother"), [
          { text: t("customer.keepCurrentCart"), style: "cancel" },
          { text: t("customer.startNewCart"), style: "destructive", onPress: go },
        ]);
      } else go();
    } catch {
      Alert.alert(t("customer.couldNotReorder"), t("customer.pleaseTryAgainInAMoment"));
    } finally {
      setBusyId(null);
    }
  }

  if (orders.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (orders.isError)
    return (
      <Screen>
        <ErrorState error={orders.error} onRetry={orders.refetch} />
      </Screen>
    );

  const all = orders.data.pages.flatMap((p) => p.orders);
  const activeCount = all.filter((o) => ACTIVE_STATUSES.includes(o.status)).length;
  const shown = all.filter((o) => inTab(tab, o));
  const ongoing = shown.filter((o) => ACTIVE_STATUSES.includes(o.status));
  const past = shown.filter((o) => !ACTIVE_STATUSES.includes(o.status));
  const lastDelivered = all.find((o) => o.status === "delivered");

  return (
    <Screen padded={false}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={pulling}
            onRefresh={async () => {
              setPulling(true);
              await orders.refetch();
              setPulling(false);
            }}
            tintColor="#F2511E"
          />
        }
      >
        <AreaHeader
          back
          showArea={false}
          title={t("customer.myOrders")}
          art="bag"
          subtitle={t("customer.trackReorderOrViewYourPast")}
        />

        {/* ---- filter tabs ---- */}
        <View
          className={`mx-4 mb-4 flex-row bg-white p-1 ${narrow ? "rounded-3xl" : "rounded-full"}`}
          style={{
            elevation: 3,
            shadowColor: "#1B1B1F",
            shadowOpacity: 0.07,
            shadowRadius: 10,
            shadowOffset: { width: 0, height: 3 },
          }}
        >
          {TABS.map((item) => {
            const on = tab === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => setTab(item.key)}
                className={`flex-1 items-center justify-center px-0.5 ${narrow ? "rounded-2xl py-2" : "flex-row rounded-full py-2.5"} ${on ? "bg-brand-600" : ""}`}
              >
                <Ionicons name={item.icon} size={16} color={on ? "#fff" : "#B3191E"} />
                <Text
                  className={`text-[12px] font-extrabold ${narrow ? "mt-0.5" : "ml-1"} ${on ? "text-white" : "text-ink-900"}`}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {item.key === "active"
                    ? t("customer.activeCount", { count: activeCount })
                    : t(item.label)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {shown.length === 0 ? (
          <EmptyState
            art="scooter"
            title={all.length === 0 ? t("customer.noOrdersYet") : t("customer.nothingHere")}
            message={
              all.length === 0
                ? t("customer.yourOrdersWillShowUpHere")
                : t("customer.noOrdersInThisList")
            }
          />
        ) : null}

        {/* ---- ongoing ---- */}
        {ongoing.length > 0 ? (
          <View>
            <View className="mb-2.5 flex-row items-center px-5">
              <Ionicons name="bicycle-outline" size={26} color="#D8201C" />
              <Text className="ml-2 lean text-[20px] font-extrabold text-[#2A0F0A] md:text-[23px]">
                {t("customer.ongoingOrder")}
              </Text>
            </View>
            {ongoing.map((o) => {
              const unpaid = isAwaitingPayment(o);
              const eta = orderEta(o);
              const unanswered = isUnanswered(o);
              return (
                <Pressable
                  key={o.id}
                  accessibilityRole="button"
                  href={`/order/${o.id}`}
                  className="active:opacity-90"
                >
                  <Section>
                    <View className="flex-row items-center">
                      <Logo order={o} />
                      <View className="ml-3 flex-1">
                        <Text
                          className="text-[clamp(16px,4.9vw,18px)] font-black leading-[1.2] text-ink-900"
                          numberOfLines={7}
                        >
                          {o.restaurant?.name}
                        </Text>
                        <Text className="mt-0.5 text-[clamp(11.5px,3.5vw,13px)] text-ink-700">
                          {t("customer.orderId")}
                          {o.orderNumber}
                        </Text>
                        <Text className="text-[13.5px] text-ink-900">
                          {itemsLine(o, t)} {"\u2022"} {formatMoney(o.totalPaise)}
                        </Text>
                      </View>
                    </View>
                    <View className="my-3 h-px bg-ink-100" />
                    {unpaid ? (
                      <View className="flex-row items-center">
                        <Ionicons name="time" size={24} color="#F59E0B" />
                        <Text className="ml-2 flex-1 text-[15px] font-extrabold text-ink-900">
                          {t("customer.paymentPending")}
                        </Text>
                        <Text className="text-[14px] font-extrabold text-brand-600">
                          {t("customer.payNow")}
                        </Text>
                      </View>
                    ) : (
                      <OrderTracker status={o.status} placedAt={o.placedAt} />
                    )}
                    {eta || unanswered ? (
                      <View className="mt-3 flex-row items-center border-t border-ink-100 pt-3">
                        <View className={`flex-1 ${stacked ? "" : "flex-row items-center"}`}>
                          <View
                            className={`flex-row items-center ${stacked ? "mb-2.5" : "mr-2 flex-1 border-r border-ink-100 pr-2"}`}
                          >
                            <Ionicons name="time-outline" size={26} color="#B3191E" />
                            <View className="ml-2 flex-1">
                              <Text className="text-[12.5px] text-ink-900">
                                {t("customer.estimatedDelivery")}
                              </Text>
                              <Text
                                className={`font-black text-brand-700 ${eta ? "text-[20px]" : "text-[15px]"}`}
                              >
                                {eta ?? t("customer.waitingForTheRestaurant")}
                              </Text>
                            </View>
                          </View>
                          <View className={`flex-row items-center ${stacked ? "" : "flex-1"}`}>
                            <Ionicons name="location" size={24} color="#D8201C" />
                            <View className="ml-1.5 flex-1">
                              <Text className="text-[12.5px] text-ink-900">
                                {t("customer.deliveringTo")}
                              </Text>
                              <Text
                                className="text-[13.5px] font-extrabold text-ink-900"
                                numberOfLines={7}
                              >
                                {o.deliveryAddress
                                  ? addressLine(o.deliveryAddress, t)
                                  : t("customer.yourAddress")}
                              </Text>
                            </View>
                          </View>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color="#B3191E" />
                      </View>
                    ) : null}
                  </Section>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {/* ---- past ---- */}
        {past.length > 0 ? (
          <View className="mt-1">
            <View className="mb-2.5 flex-row items-center px-5">
              <Ionicons name="time-outline" size={26} color="#D8201C" />
              <Text className="ml-2 lean text-[20px] font-extrabold text-[#2A0F0A] md:text-[23px]">
                {t("customer.pastOrders")}
              </Text>
            </View>
            {past.map((o) => {
              const ok = o.status === "delivered";
              return (
                <Pressable
                  key={o.id}
                  accessibilityRole="button"
                  href={`/order/${o.id}`}
                  className="active:opacity-90"
                >
                  {/* a phone: the restaurant, then a line with the result and the button */}
                  <Section className="gap-3 md:flex-row md:items-center">
                    <View className="min-w-0 flex-row items-center md:flex-1">
                      <Logo order={o} />
                      <View className="ml-3 flex-1">
                        <Text
                          className="text-[15.5px] font-black leading-[19px] text-ink-900"
                          numberOfLines={7}
                        >
                          {o.restaurant?.name}
                        </Text>
                        <Text className="text-[12.5px] text-ink-700">#{o.orderNumber}</Text>
                        <Text className="text-[13.5px] text-ink-900">
                          {itemsLine(o, t)} {"\u2022"} {formatMoney(o.totalPaise)}
                        </Text>
                      </View>
                    </View>
                    <View className="flex-row items-center justify-between gap-2 border-t border-ink-100 pt-3 md:flex-col md:items-end md:justify-center md:border-0 md:pt-0">
                      <View className="min-w-0 md:items-end">
                        <View className="flex-row items-center">
                          <Ionicons
                            name={ok ? "checkmark-circle" : "close-circle"}
                            size={20}
                            color={ok ? "#2E9E4F" : "#D92D20"}
                          />
                          <Text
                            className={`ml-1 text-[14px] font-extrabold ${ok ? "text-green-700" : "text-red-600"}`}
                          >
                            {ok
                              ? t("customer.delivered")
                              : o.status === "rejected"
                                ? t("customer.rejected")
                                : t("customer.cancelled")}
                          </Text>
                        </View>
                        <Text className="mt-0.5 text-[12px] text-ink-700">{when(o.placedAt)}</Text>
                      </View>
                      {ok ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={t("customer.reorderFromName", {
                            name: o.restaurant?.name,
                          })}
                          onPress={() => reorder(o)}
                          disabled={busyId !== null}
                          className="shrink-0 flex-row items-center rounded-full border border-brand-200 bg-brand-50 px-4 py-2.5 active:opacity-70 md:py-2"
                        >
                          <Ionicons name="refresh" size={16} color="#B3191E" />
                          <Text className="ml-1.5 text-[13.5px] font-extrabold text-brand-600">
                            {busyId === o.id ? "..." : t("customer.reorder")}
                          </Text>
                        </Pressable>
                      ) : (
                        <View className="shrink-0 rounded-full border border-brand-200 bg-brand-50 px-4 py-2.5 md:py-2">
                          <Text className="text-[13.5px] font-extrabold text-brand-600">
                            {t("customer.viewDetails")}
                          </Text>
                        </View>
                      )}
                    </View>
                  </Section>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {orders.hasNextPage ? (
          <View className="mx-4 mb-3">
            <Button
              title={t("customer.showOlderOrders")}
              variant="secondary"
              loading={orders.isFetchingNextPage}
              onPress={() => orders.fetchNextPage()}
            />
          </View>
        ) : null}

        {/* ---- order again ---- */}
        {lastDelivered ? (
          <View className="mx-4 mt-2 overflow-hidden rounded-3xl bg-brand-50 p-5">
            <Text className="text-[26px] font-black italic leading-8 text-ink-900">
              {t("customer.orderAgain")}
            </Text>
            <Text className="text-[26px] font-black italic leading-8 text-brand-600">
              {t("customer.yourFavourites")}
            </Text>
            <Text className="mt-2 w-[75%] text-[14px] leading-5 text-ink-900">
              {t("customer.quicklyReorderFromYourPastOrders")}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => reorder(lastDelivered)}
              disabled={busyId !== null}
              className="mt-3 flex-row items-center self-start rounded-full bg-brand-600 px-6 py-3 active:opacity-80"
            >
              <Text className="text-[15px] font-extrabold text-white">
                {t("customer.reorderNow")}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
