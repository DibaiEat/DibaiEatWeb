"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useInfiniteQuery } from "@tanstack/react-query";
import { router } from "@/native/router";
import { useState } from "react";
import { FlatList, Text, View } from "@/native";
import { getOrders } from "@/vendor/api/endpoints";
import { Button, EmptyState, ErrorState, Loading, Screen } from "@/vendor/components/ui";
import { PageHeader, Panel, Segmented } from "@/vendor/components/vendor-ui";
import { formatDateTime, formatMoney } from "@/vendor/lib/format";
import { restaurantGate } from "@/vendor/components/gate";
import { useRestaurant } from "@/vendor/state/restaurant";

const PAGE = 30;

export default function History() {
  const t = useT();
  const mine = useRestaurant();
  const { restaurant } = mine;
  const restaurantId = restaurant?.id;
  const [tab, setTab] = useState("all");

  const history = useInfiniteQuery({
    queryKey: ["orders", restaurantId, "history"],
    enabled: Boolean(restaurantId),
    initialPageParam: undefined,
    queryFn: ({ pageParam }) =>
      getOrders(restaurantId, { scope: "history", limit: PAGE, before: pageParam }),
    // Cursor = placedAt of the last order on the page (newest first).
    getNextPageParam: (last) =>
      last.orders.length === PAGE ? last.orders[last.orders.length - 1].placedAt : undefined,
  });

  const gate = restaurantGate(mine, t("partner.orderHistory2"));
  if (gate) return gate;
  if (history.isLoading)
    return (
      <Screen>
        <PageHeader title={t("partner.orderHistory2")} />
        <Loading />
      </Screen>
    );
  if (history.isError)
    return (
      <Screen>
        <PageHeader title={t("partner.orderHistory2")} />
        <ErrorState error={history.error} onRetry={history.refetch} />
      </Screen>
    );

  const orders = history.data.pages
    .flatMap((p) => p.orders)
    .filter((o) =>
      tab === "completed"
        ? o.status === "delivered"
        : tab === "cancelled"
          ? o.status !== "delivered"
          : true,
    );

  return (
    <Screen wide>
      <PageHeader title={t("partner.orderHistory2")} />
      <Segmented
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "all", label: t("customer.all") },
          { key: "completed", label: t("partner.completed") },
          { key: "cancelled", label: t("customer.cancelled") },
        ]}
      />
      <FlatList
        data={orders}
        keyExtractor={(o) => o.id}
        showsVerticalScrollIndicator={false}
        listClassName="lg:grid lg:grid-cols-2 lg:gap-x-5 lg:gap-y-1 2xl:grid-cols-3"
        renderItem={({ item: o }) => {
          const ok = o.status === "delivered";
          return (
            <Panel
              className="mb-2.5 !p-3"
              onPress={() =>
                router.push({ pathname: "/order/[id]", params: { id: o.id, restaurantId } })
              }
            >
              <View className="flex-row items-center">
                <Ionicons
                  name={ok ? "checkmark-circle-outline" : "close-circle-outline"}
                  size={30}
                  color={ok ? "#16A34A" : "#D92D20"}
                />
                <View className="ml-3 flex-1">
                  <Text className="text-[15px] font-extrabold text-ink-900">#{o.orderNumber}</Text>
                  <Text
                    className={`text-[12px] font-bold ${ok ? "text-green-700" : "text-red-600"}`}
                  >
                    {ok
                      ? t("partner.completed")
                      : o.status === "rejected"
                        ? t("customer.rejected")
                        : t("customer.cancelled")}
                    <Text className="font-normal text-ink-500">
                      {" "}
                      · {formatDateTime(o.placedAt)}
                    </Text>
                  </Text>
                </View>
                <Text className="mr-1 text-[15px] font-extrabold text-ink-900">
                  {formatMoney(o.totalPaise)}
                </Text>
                <Ionicons name="chevron-forward" size={18} color="#B8B8C0" />
              </View>
            </Panel>
          );
        }}
        ListEmptyComponent={<EmptyState title={t("partner.noOrdersHereYet")} />}
        ListFooterComponent={
          history.hasNextPage ? (
            <Button
              title={t("partner.loadMore")}
              variant="secondary"
              loading={history.isFetchingNextPage}
              onPress={() => history.fetchNextPage()}
            />
          ) : null
        }
        contentContainerStyle={{ paddingBottom: 24 }}
      />
    </Screen>
  );
}
