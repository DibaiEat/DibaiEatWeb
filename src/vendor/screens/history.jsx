"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useT } from "@/core/i18n";
import { ScrollView } from "@/native";
import { getMenu, getOrders } from "@/vendor/api/endpoints";
import { SearchBox } from "@/vendor/components/dash";
import { restaurantGate } from "@/vendor/components/gate";
import { OrderRow } from "@/vendor/components/order-card";
import { Button, EmptyState, ErrorState, Loading, Screen } from "@/vendor/components/ui";
import { PageHeader, Segmented } from "@/vendor/components/vendor-ui";
import { formatDateTime } from "@/vendor/lib/format";
import { matchesOrder } from "@/vendor/lib/queue";
import { useRestaurant } from "@/vendor/state/restaurant";

const PAGE = 30;

export default function History() {
  const t = useT();
  const mine = useRestaurant();
  const restaurantId = mine.restaurant?.id;
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");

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
  const menu = useQuery({
    queryKey: ["menu", restaurantId],
    queryFn: () => getMenu(restaurantId),
    enabled: Boolean(restaurantId),
  });

  const gate = restaurantGate(mine, t("partner.orderHistory2"));
  if (gate) return gate;
  if (history.isLoading || history.isError)
    return (
      <Screen>
        <PageHeader title={t("partner.orderHistory2")} />
        {history.isLoading ? (
          <Loading />
        ) : (
          <ErrorState error={history.error} onRetry={history.refetch} />
        )}
      </Screen>
    );

  const orders = history.data.pages
    .flatMap((p) => p.orders)
    .filter((o) => tab === "all" || (o.status === "delivered") === (tab === "completed"))
    .filter((o) => matchesOrder(o, search));

  return (
    <Screen wide>
      <PageHeader title={t("partner.orderHistory2")} />
      <div className="mb-3 lg:mb-2 lg:grid lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)] lg:items-start lg:gap-5">
        <Segmented
          value={tab}
          onChange={setTab}
          tabs={[
            { key: "all", label: t("customer.all") },
            { key: "completed", label: t("partner.completed") },
            { key: "cancelled", label: t("customer.cancelled") },
          ]}
        />
        <SearchBox value={search} onChange={setSearch} label={t("partner.searchOrders")} />
      </div>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <div className="flex flex-col gap-3">
          {orders.map((o) => (
            <OrderRow
              key={o.id}
              order={o}
              restaurantId={restaurantId}
              menuItems={menu.data?.items}
              time={formatDateTime(o.placedAt)}
            />
          ))}
        </div>
        {orders.length === 0 ? (
          <EmptyState title={search ? t("customer.nothingHere") : t("partner.noOrdersHereYet")} />
        ) : null}
        {history.hasNextPage ? (
          <div className="mt-3">
            <Button
              title={t("partner.loadMore")}
              variant="secondary"
              loading={history.isFetchingNextPage}
              onPress={() => history.fetchNextPage()}
            />
          </div>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
