"use client";

import { Card, CornerLink, Kpi, SalesChart } from "@/core/dash";
import { sumDays } from "@/core/days";
import { useT } from "@/core/i18n";
import { BellButton } from "@/core/partner-screens";
import { BRAND, BigButton, WelcomeBanner, Wordmark } from "@/core/partner-ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "@/native/router";
import { Alert, RefreshControl, ScrollView, Text, View } from "@/native";
import { getActiveOrder, getEarnings, getProfile, respondToOffer } from "@/driver/api/endpoints";
import { OfferCard } from "@/driver/components/offer-card";
import { Collect, OnlineSwitch, Route, WaitingCard } from "@/driver/components/parts";
import { ErrorState, Loading, Screen, errorText } from "@/driver/components/ui";
import { formatMoney } from "@/driver/lib/format";
import { api } from "@/driver/lib/api";
import { chartDays, countDeliveries } from "@/driver/lib/earnings";
import { useOffer } from "@/driver/lib/use-offer-alert";
import { useOnline } from "@/driver/lib/use-online";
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
  const { me, online, approved, busy, setOnline } = useOnline();
  const profile = useQuery({ queryKey: ["profile"], queryFn: getProfile });
  const earnings = useQuery({
    queryKey: ["earnings"],
    queryFn: getEarnings,
    refetchInterval: 60_000,
  });
  const activeOrderId = me.data?.activeOrderId;

  const active = useQuery({
    queryKey: ["active-order"],
    queryFn: getActiveOrder,
    enabled: Boolean(activeOrderId),
  });

  const currentOffer = useOffer(online && !activeOrderId); // also asked for (with a sound) on every page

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

  const fullName = profile.data?.profile?.fullName;
  const firstName = (fullName ?? user?.email?.split("@")[0] ?? "").split(" ")[0];
  const today = earnings.data?.today;
  const days = chartDays(earnings.data?.daily);
  const yesterday = days.length > 1 ? sumDays(days, 1, 1) : null;
  const cash = earnings.data?.cash.inHandPaise;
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
          small={firstName ? `${t(greeting())},` : null}
          title={`${firstName || t(greeting())} 👋`}
          text={t(online ? "partner.keepPageOpen" : "web.driverHome")}
          art="deliver"
        >
          <OnlineSwitch online={online} disabled={busy || !approved} onChange={setOnline} />
        </WelcomeBanner>

        {!approved ? (
          <Text className="mb-3 rounded-2xl bg-[#FFE7A8] p-4 font-bold text-[#5C3A00] lg:mb-5">
            {t("partner.yourAccountIsYouCanGo", { value: t(`accountStatus.${me.data.status}`) })}
          </Text>
        ) : null}

        <div className="flex flex-col">
          <div className="order-2 mb-3 grid grid-cols-2 gap-3 lg:order-1 lg:mb-5 lg:grid-cols-4 lg:gap-5">
            <Kpi
              icon="cash-outline"
              value={today ? formatMoney(today.feePaise) : "—"}
              label={t("partner.todaysEarnings")}
              sub={
                yesterday
                  ? t("partner.yesterdayWas", { value: formatMoney(yesterday.totalPaise) })
                  : null
              }
            />
            <Kpi
              icon="bag-check-outline"
              value={today ? String(today.deliveries) : "—"}
              label={t("partner.deliveredToday")}
              sub={yesterday ? t("partner.yesterdayWas", { value: yesterday.orders }) : null}
            />
            <Kpi
              icon="wallet-outline"
              value={cash === undefined ? "—" : formatMoney(cash)}
              label={t("partner.cashWithYou")}
            />
            <Kpi
              icon="star"
              value={me.data.ratingCount > 0 ? Number(me.data.rating).toFixed(1) : "—"}
              label={t("customer.rating")}
            />
          </div>

          {/* On a phone the delivery comes before the figures: it is what the rider opens this for. */}
          <div className="contents lg:order-2 lg:grid lg:grid-cols-[1fr_1.15fr] lg:gap-5">
            <div className="order-1 min-w-0">
              {activeOrderId ? (
                <Card
                  title={t("partner.currentOrder")}
                  className="lg:h-full"
                  right={
                    <span className="rounded-full bg-brand-600 px-3 py-1 text-[13px] font-extrabold text-white">
                      {o?.status === "driver_assigned"
                        ? t("partner.goToRestaurant")
                        : t("customer.onTheWay2")}
                    </span>
                  }
                >
                  {o ? (
                    <>
                      <p className="-mt-2 mb-4 text-[14px] font-bold text-ink-500">
                        #{o.orderNumber}
                      </p>
                      <Route
                        stops={[
                          {
                            icon: "storefront-outline",
                            title: o.restaurant.name,
                            text: o.restaurant.addressLine,
                            done: o.status === "picked_up",
                          },
                          // The customer's address shows once the food is picked up.
                          o.status === "picked_up" && o.customer
                            ? {
                                icon: "home-outline",
                                title: o.customer.name,
                                text: [o.customer.line1, o.customer.city]
                                  .filter(Boolean)
                                  .join(", "),
                              }
                            : {
                                icon: "home-outline",
                                title: t("partner.deliverToCustomer"),
                                text: t("partner.kmToDrop", {
                                  km: (o.distanceM / 1000).toFixed(1),
                                }),
                              },
                        ]}
                      />
                      <div className="mt-4">
                        <Collect paise={o.collectPaise} />
                      </div>
                    </>
                  ) : (
                    <p className="text-ink-500">{t("partner.deliveryInProgress")}</p>
                  )}
                  <div className="mt-4 flex flex-col">
                    <BigButton
                      title={t("partner.viewOrder")}
                      onPress={() => router.push(`/delivery/${activeOrderId}`)}
                    />
                  </div>
                </Card>
              ) : (
                <WaitingCard
                  online={online}
                  approved={approved}
                  busy={busy}
                  onGoOnline={() => setOnline(true)}
                />
              )}
            </div>
            <div className="order-3 min-w-0">
              <Card
                title={t("partner.last7Days")}
                right={<CornerLink href="/earnings" label={t("partner.viewAll")} />}
              >
                {days.length > 0 ? (
                  <SalesChart
                    days={days.slice(-7)}
                    caption={t("partner.earningsPerDay")}
                    count={(n) => countDeliveries(t, n)}
                  />
                ) : earnings.isError ? (
                  <ErrorState error={earnings.error} onRetry={earnings.refetch} />
                ) : (
                  <Loading />
                )}
              </Card>
            </div>
          </div>
        </div>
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
