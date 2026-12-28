"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useQuery } from "@tanstack/react-query";
import { router } from "@/native/router";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "@/native";
import { getOrders } from "@/vendor/api/endpoints";
import { OrderCard } from "@/vendor/components/order-card";
import { RejectSheet } from "@/vendor/components/reject-sheet";
import { EmptyState, ErrorState, Loading, Screen } from "@/vendor/components/ui";
import { NoRestaurant } from "@/vendor/components/no-restaurant";
import { BRAND, BigButton, Segmented } from "@/vendor/components/vendor-ui";
import { useOrderStatus } from "@/vendor/lib/order-actions";
import { useRestaurant } from "@/vendor/state/restaurant";

const POLL_MS = 10_000; // fallback when Realtime is off or disconnected

const GROUPS = {
  pending: ["placed"],
  preparing: ["accepted", "preparing"],
  ready: ["ready", "driver_assigned", "picked_up"],
};

export default function Orders() {
  const t = useT();
  const { restaurant, isLoading, isError, error, refetch } = useRestaurant();
  const restaurantId = restaurant?.id;
  const [tab, setTab] = useState("pending");
  const [rejecting, setRejecting] = useState(null); // order id
  const change = useOrderStatus(restaurantId, { onDone: () => setRejecting(null) });

  const orders = useQuery({
    queryKey: ["orders", restaurantId, "active"],
    queryFn: () => getOrders(restaurantId, { scope: "active" }),
    enabled: Boolean(restaurantId),
    refetchInterval: POLL_MS,
  });

  const list = orders.data?.orders ?? [];
  const inGroup = (key) => list.filter((o) => GROUPS[key].includes(o.status));
  const fresh = inGroup("pending");

  if (isLoading || (restaurantId && orders.isLoading))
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
  if (orders.isError)
    return (
      <Screen>
        <ErrorState error={orders.error} onRetry={orders.refetch} />
      </Screen>
    );

  const shown = inGroup(tab);
  const busyId = change.isPending ? change.variables?.orderId : null;

  return (
    <Screen wide>
      <View className="flex-row items-center justify-between py-2">
        <Text className="lean text-[25px] font-extrabold text-[#2A0F0A] lg:text-[34px] lg:leading-[42px]">
          {t("partner.newOrders", { length: fresh.length })}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("partner.orderHistory")}
          href="/history"
          hitSlop={8}
          className="flex-row items-center"
        >
          <Ionicons name="time-outline" size={22} color={BRAND} />
          <Text className="ml-1 text-[14px] font-extrabold text-brand-600">
            {t("partner.history")}
          </Text>
        </Pressable>
      </View>

      <Segmented
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "pending", label: t("partner.pending", { length: fresh.length }) },
          {
            key: "preparing",
            label: t("partner.preparing", { length: inGroup("preparing").length }),
          },
          { key: "ready", label: t("partner.ready", { length: inGroup("ready").length }) },
        ]}
      />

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
          <EmptyState
            title={tab === "pending" ? t("partner.noNewOrders") : t("customer.nothingHere")}
            message={
              tab === "pending"
                ? t("partner.newOrdersWillAppearHereInstantly")
                : t("partner.ordersShowUpHereAsYou")
            }
          />
        ) : null}
        <div className="lg:grid lg:grid-cols-2 lg:gap-x-5 lg:gap-y-1 2xl:grid-cols-3 lg:items-start">
          {shown.map((o) => (
            <OrderCard
              key={o.id}
              order={o}
              restaurantId={restaurantId}
              actions={
                o.status === "placed" ? (
                  <>
                    <View className="flex-1">
                      <BigButton
                        title={t("partner.reject")}
                        variant="outline"
                        disabled={busyId === o.id}
                        onPress={() => setRejecting(o.id)}
                      />
                    </View>
                    <View className="flex-1">
                      <BigButton
                        title={t("partner.accept")}
                        loading={busyId === o.id}
                        onPress={() => change.mutate({ orderId: o.id, status: "accepted" })}
                      />
                    </View>
                  </>
                ) : o.status === "accepted" || o.status === "preparing" ? (
                  <View className="flex-1">
                    <BigButton
                      title={
                        o.status === "accepted"
                          ? t("partner.startPreparing")
                          : t("partner.markAsReady")
                      }
                      loading={busyId === o.id}
                      onPress={() =>
                        change.mutate({
                          orderId: o.id,
                          status: o.status === "accepted" ? "preparing" : "ready",
                        })
                      }
                    />
                  </View>
                ) : undefined
              }
            />
          ))}
        </div>
      </ScrollView>

      <RejectSheet
        visible={rejecting !== null}
        busy={change.isPending}
        onClose={() => setRejecting(null)}
        onPick={(reason) => change.mutate({ orderId: rejecting, status: "rejected", reason })}
      />
    </Screen>
  );
}
