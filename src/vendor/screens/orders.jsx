"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useT } from "@/core/i18n";
import { RefreshControl, ScrollView, View } from "@/native";
import { getMenu, getOrders } from "@/vendor/api/endpoints";
import { CornerLink, PageTitle, SearchBox } from "@/vendor/components/dash";
import { restaurantGate } from "@/vendor/components/gate";
import { OrderQueue } from "@/vendor/components/order-card";
import { EmptyState, ErrorState, Loading, Screen } from "@/vendor/components/ui";
import { BRAND } from "@/vendor/components/vendor-ui";
import { groupOf, matchesOrder, sortQueue } from "@/vendor/lib/queue";
import { useRestaurant } from "@/vendor/state/restaurant";

const POLL_MS = 10_000; // fallback when Realtime is off or disconnected
const TABS = [
  { key: "all", label: "partner.allCount", dot: "" },
  { key: "new", label: "partner.newCount", dot: "bg-brand-600" },
  { key: "preparing", label: "partner.preparing", dot: "bg-[#F5A524]" },
  { key: "ready", label: "partner.ready", dot: "bg-green-600" },
];

/** Every open order, the most urgent first, each with its next step as a button. */
export default function Orders() {
  const t = useT();
  const mine = useRestaurant();
  const restaurantId = mine.restaurant?.id;
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");

  const orders = useQuery({
    queryKey: ["orders", restaurantId, "active"],
    queryFn: () => getOrders(restaurantId, { scope: "active" }),
    enabled: Boolean(restaurantId),
    refetchInterval: POLL_MS,
  });
  // Only for the pictures: the list never waits for it.
  const menu = useQuery({
    queryKey: ["menu", restaurantId],
    queryFn: () => getMenu(restaurantId),
    enabled: Boolean(restaurantId),
  });

  const gate = restaurantGate(mine);
  if (gate) return gate;
  if (orders.isLoading || orders.isError)
    return (
      <Screen>
        {orders.isLoading ? (
          <Loading />
        ) : (
          <ErrorState error={orders.error} onRetry={orders.refetch} />
        )}
      </Screen>
    );

  const all = sortQueue(orders.data.orders);
  const inTab = (key) => (key === "all" ? all : all.filter((o) => groupOf(o) === key));
  const shown = inTab(tab).filter((o) => matchesOrder(o, search));

  return (
    <Screen wide>
      <PageTitle title={t("tabs.orders")}>
        <CornerLink href="/history" label={t("partner.orderHistory2")} />
      </PageTitle>
      <div className="mb-3 flex flex-col gap-3 lg:mb-5 lg:flex-row lg:items-center">
        <div
          role="tablist"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:shrink-0 lg:px-0"
        >
          {TABS.map((x) => {
            const on = x.key === tab;
            const count = inTab(x.key).length;
            return (
              <button
                key={x.key}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setTab(x.key)}
                className={`flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-[14px] font-extrabold ${on ? "border-brand-600 bg-brand-600 text-white" : "border-ink-100 bg-white text-ink-700 hover:border-brand-300"}`}
              >
                {x.dot && !on ? <span className={`h-2 w-2 rounded-full ${x.dot}`} /> : null}
                {t(x.label, { count, length: count })}
              </button>
            );
          })}
        </div>
        <SearchBox value={search} onChange={setSearch} label={t("partner.searchOrders")} />
      </div>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={orders.isRefetching}
            onRefresh={orders.refetch}
            tintColor={BRAND}
          />
        }
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        {shown.length === 0 ? (
          <View className="py-8">
            <EmptyState
              title={
                search || tab === "preparing" || tab === "ready"
                  ? t("customer.nothingHere")
                  : t("partner.noNewOrders")
              }
              message={
                search
                  ? undefined
                  : tab === "preparing" || tab === "ready"
                    ? t("partner.ordersShowUpHereAsYou")
                    : t("partner.newOrdersWillAppearHereInstantly")
              }
            />
          </View>
        ) : null}
        <OrderQueue orders={shown} restaurantId={restaurantId} menuItems={menu.data?.items ?? []} />
      </ScrollView>
    </Screen>
  );
}
