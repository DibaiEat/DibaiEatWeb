"use client";

import { useT } from "@/core/i18n";
import { BellButton } from "@/core/partner-screens";
import { BRAND, Panel, StatTile, WelcomeBanner, Wordmark } from "@/core/partner-ui";
import { Ionicons } from "@/native/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "@/native/router";
import { Alert, RefreshControl, ScrollView, Switch, Text, View } from "@/native";
import {
  getActiveOrder,
  getEarnings,
  getMe,
  getProfile,
  respondToOffer,
  setOnline,
} from "@/driver/api/endpoints";
import { OfferCard } from "@/driver/components/offer-card";
import { ErrorState, Loading, Screen, errorText } from "@/driver/components/ui";
import { BigButton } from "@/core/partner-ui";
import { formatMoney } from "@/driver/lib/format";
import { api } from "@/driver/lib/api";
import { getCurrentCoords } from "@/driver/lib/tracking";
import { useOffer } from "@/driver/lib/use-offer-alert";
import { useAuth } from "@/driver/state/auth";

const greeting = () => {
  const h = new Date().getHours();
  if (h < 12) return "partner.goodMorning";
  return h < 17 ? "partner.goodAfternoon" : "partner.goodEvening";
};

export default function Home() {
  const t = useT();
  const queryClient = useQueryClient();
  const user = useAuth((s) => s.user);
  const me = useQuery({ queryKey: ["me"], queryFn: getMe, refetchInterval: 15_000 });
  const profile = useQuery({ queryKey: ["profile"], queryFn: getProfile });
  const earnings = useQuery({
    queryKey: ["earnings"],
    queryFn: getEarnings,
    refetchInterval: 60_000,
  });
  const online = Boolean(me.data?.isOnline);
  const activeOrderId = me.data?.activeOrderId;

  const active = useQuery({
    queryKey: ["active-order"],
    queryFn: getActiveOrder,
    enabled: Boolean(activeOrderId),
  });

  const currentOffer = useOffer(online && !activeOrderId); // also asked for (with a sound) on every page

  const toggle = useMutation({
    mutationFn: async (goOnline) => {
      if (!goOnline) return setOnline({ online: false });
      const coords = await getCurrentCoords();
      if (!coords) throw new Error(t("partner.locationPermissionIsNeededToReceive"));
      return setOnline({ online: true, ...coords });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["me"] }),
    onError: (e) => Alert.alert(t("partner.couldNotChangeStatus"), errorText(e)),
  });

  const respond = useMutation({
    mutationFn: ({ id, ...body }) => respondToOffer(id, body),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["me"] });
      queryClient.invalidateQueries({ queryKey: ["offer"] });
      queryClient.invalidateQueries({ queryKey: ["active-order"] });
      if (result.result === "accepted") router.push(`/delivery/${result.order.id}`);
    },
    onError: (e) => {
      Alert.alert(t("partner.offer"), errorText(e));
      queryClient.invalidateQueries({ queryKey: ["offer"] });
    },
  });

  if (me.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (me.isError)
    return (
      <Screen>
        <ErrorState error={me.error} onRetry={me.refetch} />
      </Screen>
    );

  const approved = me.data.status === "approved";
  const fullName = profile.data?.profile?.fullName;
  const firstName = (fullName ?? user?.email?.split("@")[0] ?? "").split(" ")[0];
  const today = earnings.data?.today;
  const o = active.data?.order;
  const refreshing = me.isRefetching || earnings.isRefetching;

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
              me.refetch();
              earnings.refetch();
            }}
            tintColor={BRAND}
          />
        }
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <WelcomeBanner
          title={`${t(greeting())}${firstName ? `, ${firstName}` : ""} 👋`}
          text={t("web.driverHome")}
          art="deliver"
        >
          <View className="flex-row items-center rounded-full border border-ink-100 bg-white px-3 py-1.5">
            <Text
              className={`mr-2 text-[13px] font-extrabold ${online ? "text-green-700" : "text-ink-500"}`}
            >
              {online ? t("customer.online") : t("partner.offline")}
            </Text>
            <Switch
              value={online}
              disabled={toggle.isPending || !approved}
              onValueChange={(v) => toggle.mutate(v)}
              trackColor={{ true: "#16A34A" }}
              accessibilityLabel={t("customer.online")}
            />
          </View>
        </WelcomeBanner>

        {!approved ? (
          <Text className="mb-3 rounded-xl bg-amber-50 p-3 text-amber-800">
            {t("partner.yourAccountIsYouCanGo", { value: t(`accountStatus.${me.data.status}`) })}
          </Text>
        ) : null}

        <div className="mb-4 grid grid-cols-2 gap-3 lg:mb-6 lg:grid-cols-4 lg:gap-5">
          <StatTile
            icon="cash-outline"
            value={today ? formatMoney(today.feePaise) : "—"}
            label={t("partner.todaysEarnings")}
          />
          <StatTile
            icon="bag-handle-outline"
            value={today ? String(today.deliveries) : "—"}
            label={t("partner.deliveries")}
          />
          <StatTile
            icon="bicycle"
            value={activeOrderId ? "1" : "0"}
            label={t("partner.onDelivery")}
          />
          <StatTile
            icon="star"
            value={me.data.ratingCount > 0 ? Number(me.data.rating).toFixed(1) : "—"}
            label={t("customer.rating")}
          />
        </div>

        <Text className="mb-2 text-[18px] font-extrabold text-ink-900">
          {t("partner.currentOrder")}
        </Text>
        {activeOrderId ? (
          <Panel>
            <View className="flex-row items-center justify-between">
              <Text className="text-[15px] font-extrabold text-ink-900">
                {o ? `#${o.orderNumber}` : t("partner.deliveryInProgress")}
              </Text>
              <Text className="rounded-full bg-brand-50 px-3 py-1 text-[12px] font-extrabold text-brand-700">
                {o?.status === "driver_assigned"
                  ? t("partner.goToRestaurant")
                  : t("customer.onTheWay2")}
              </Text>
            </View>
            {o ? (
              <View className="mt-3">
                <View className="flex-row items-start">
                  <Ionicons name="storefront-outline" size={18} color={BRAND} />
                  <View className="ml-2 flex-1">
                    <Text className="text-[14px] font-bold text-ink-900">{o.restaurant.name}</Text>
                    <Text className="text-[12px] text-ink-500">{o.restaurant.addressLine}</Text>
                  </View>
                </View>
                {o.status === "picked_up" && o.customer ? (
                  <View className="mt-2 flex-row items-start">
                    <Ionicons name="home-outline" size={18} color={BRAND} />
                    <Text className="ml-2 flex-1 text-[12px] text-ink-500">
                      {t("partner.deliverTo", { line1: o.customer.line1, city: o.customer.city })}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}
            <View className="mt-4">
              <BigButton
                title={t("partner.viewOrder")}
                onPress={() => router.push(`/delivery/${activeOrderId}`)}
              />
            </View>
          </Panel>
        ) : (
          <Panel>
            <Text className="text-center text-ink-500">
              {!approved
                ? t("partner.youWillSeeDeliveriesHereOnce")
                : online
                  ? t("partner.waitingForTheNextDeliveryKeep")
                  : t("partner.goOnlineToStartReceivingDeliveries")}
            </Text>
          </Panel>
        )}
      </ScrollView>

      {currentOffer && !activeOrderId ? (
        <OfferCard
          offer={currentOffer}
          busy={respond.isPending}
          onAccept={() => respond.mutate({ id: currentOffer.id, accept: true })}
          onReject={(reason) => respond.mutate({ id: currentOffer.id, accept: false, reason })}
        />
      ) : null}
    </Screen>
  );
}
