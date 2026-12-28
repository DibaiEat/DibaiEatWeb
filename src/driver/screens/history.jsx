"use client";

import { useT } from "@/core/i18n";
import { PageHeader, Panel } from "@/core/partner-ui";
import { Ionicons } from "@/native/icons";
import { useInfiniteQuery } from "@tanstack/react-query";
import { FlatList, Text, View } from "@/native";
import { getHistory } from "@/driver/api/endpoints";
import { Button, EmptyState, ErrorState, Loading, Screen } from "@/driver/components/ui";
import { formatDateTime, formatMoney } from "@/driver/lib/format";

const PAGE = 20;

export default function History() {
  const t = useT();
  const history = useInfiniteQuery({
    queryKey: ["history"],
    initialPageParam: undefined,
    queryFn: ({ pageParam }) => getHistory({ limit: PAGE, before: pageParam }),
    getNextPageParam: (last) =>
      last.orders.length === PAGE ? last.orders[last.orders.length - 1].deliveredAt : undefined,
  });

  if (history.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (history.isError)
    return (
      <Screen>
        <ErrorState error={history.error} onRetry={history.refetch} />
      </Screen>
    );

  const orders = history.data.pages.flatMap((p) => p.orders);
  return (
    <Screen wide>
      <PageHeader title={t("customer.myOrders")} back={false} />
      <FlatList
        data={orders}
        keyExtractor={(o) => o.id}
        showsVerticalScrollIndicator={false}
        listClassName="lg:grid lg:grid-cols-2 lg:gap-x-5 lg:gap-y-1 2xl:grid-cols-3"
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={
          <EmptyState
            title={t("partner.noDeliveriesYet")}
            message={t("partner.completedDeliveriesShowUpHere")}
          />
        }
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
        renderItem={({ item: o }) => (
          <Panel className="mb-2.5 !p-3">
            <View className="flex-row items-center">
              <View className="mr-3 h-11 w-11 items-center justify-center rounded-xl bg-brand-50">
                <Ionicons name="bag-check-outline" size={22} color="#D9430F" />
              </View>
              <View className="flex-1">
                <Text className="text-[15px] font-extrabold text-ink-900">#{o.orderNumber}</Text>
                <Text className="text-[12px] text-ink-500">
                  <Text className="font-bold text-green-700">{t("status.delivered")}</Text>
                  {` · ${formatDateTime(o.deliveredAt)} · `}
                  {t("partner.kilometres", { km: (o.distanceM / 1000).toFixed(1) })}
                </Text>
                <Text className="text-[12px] text-ink-500" numberOfLines={3}>
                  {[o.restaurant?.name, o.customer?.city].filter(Boolean).join(" · ")}
                </Text>
              </View>
              <Text className="text-[16px] font-extrabold text-ink-900">
                {formatMoney(o.deliveryFeePaise)}
              </Text>
            </View>
          </Panel>
        )}
      />
    </Screen>
  );
}
