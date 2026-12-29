"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useT } from "@/core/i18n";
import { BellButton } from "@/core/partner-screens";
import { Alert, Pressable, RefreshControl, ScrollView, Switch, Text, View } from "@/native";
import { Ionicons } from "@/native/icons";
import { router } from "@/native/router";
import { getMenu, getOrders, getStockAlerts, updateRestaurant } from "@/vendor/api/endpoints";
import {
  BestSellers,
  Card,
  CornerLink,
  Delta,
  Kpi,
  Pills,
  SalesChart,
} from "@/vendor/components/dash";
import { restaurantGate } from "@/vendor/components/gate";
import { OrderBoard, OrderQueue } from "@/vendor/components/order-card";
import { ErrorState, Loading, Screen, errorText } from "@/vendor/components/ui";
import { BigButton, BRAND, Panel, WelcomeBanner, Wordmark } from "@/vendor/components/vendor-ui";
import { api } from "@/vendor/lib/api";
import { formatMoney } from "@/vendor/lib/format";
import { HELP, MANAGE } from "@/vendor/lib/links";
import { sortQueue } from "@/vendor/lib/queue";
import { growthPercent, seesMoney, sumDays, useSales } from "@/vendor/lib/sales";
import { useRestaurant } from "@/vendor/state/restaurant";

const SHORTCUTS = [
  { path: "/menu-item", label: "partner.addFoodItem", icon: "add-circle" },
  ...MANAGE,
  HELP.find((h) => h.path === "/support"),
];
const ON_PHONE = 4; // orders shown on a phone before "View all"

/** One tap to every part of the restaurant that has no tab of its own. */
function Shortcuts() {
  const t = useT();
  return (
    <Card title={t("partner.quickActions")}>
      <div className="grid grid-cols-4 gap-1 lg:grid-cols-8 lg:gap-3">
        {SHORTCUTS.map((s) => (
          <Pressable
            key={s.path}
            href={s.path}
            className="items-center rounded-2xl px-0.5 py-2 hover:bg-brand-50 active:opacity-70 lg:border lg:border-ink-100 lg:py-4"
          >
            <View className="h-12 w-12 items-center justify-center rounded-2xl bg-brand-50">
              <Ionicons name={`${s.icon}-outline`} size={24} color={BRAND} />
            </View>
            <Text className="mt-1.5 text-center text-[12px] font-semibold leading-4 text-ink-700 lg:text-[13px]">
              {t(s.label)}
            </Text>
          </Pressable>
        ))}
      </div>
    </Card>
  );
}

/** Dishes that are nearly sold out. Nothing at all while there are none. */
function LowStock({ restaurantId }) {
  const t = useT();
  const stock = useQuery({
    queryKey: ["stock", restaurantId],
    queryFn: () => getStockAlerts(restaurantId),
    refetchInterval: 60_000,
  });
  const items = stock.data?.items ?? [];
  if (items.length === 0) return null;
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-[20px] border border-amber-200 bg-amber-50 p-3 lg:mb-5 lg:px-5">
      <span className="flex items-center gap-2 text-[14px] font-extrabold text-amber-900">
        <Ionicons name="alert-circle" size={20} />
        {t("partner.lowStock")}
      </span>
      {items.slice(0, 6).map((i) => (
        <Pressable
          key={i.itemId}
          href={{ pathname: "/menu-item", params: { id: i.itemId } }}
          className="flex-row items-center rounded-full border border-amber-200 bg-white px-3 py-1.5 active:opacity-70"
        >
          <Text className="text-[13px] font-semibold text-ink-900">{i.name}</Text>
          <Text className="ml-2 text-[13px] font-bold text-red-700">
            {t("partner.stockLeft", { count: i.stockQty })}
          </Text>
        </Pressable>
      ))}
    </div>
  );
}

/** Sales of the last week or month: three figures and a column for every day. */
function SalesOverview({ daily }) {
  const t = useT();
  const [period, setPeriod] = useState(7);
  const now = sumDays(daily, period);
  const before = sumDays(daily, period, period);
  const whole = before.days === period;
  const each = (s) => (s.orders ? Math.round(s.totalPaise / s.orders) : 0);
  const figures = [
    {
      label: t("partner.customersPaid"),
      value: formatMoney(now.totalPaise),
      delta: whole ? growthPercent(now.totalPaise, before.totalPaise) : null,
    },
    {
      label: t("partner.ordersDelivered"),
      value: String(now.orders),
      delta: whole ? growthPercent(now.orders, before.orders) : null,
    },
    {
      label: t("partner.averageOrder"),
      value: now.orders ? formatMoney(each(now)) : "—",
      delta: whole && now.orders ? growthPercent(each(now), each(before)) : null,
    },
  ];
  return (
    <Card
      title={t("partner.salesOverview")}
      right={
        <Pills
          value={period}
          onChange={setPeriod}
          options={[
            { key: 7, label: t("partner.last7Days") },
            { key: 30, label: t("partner.last30Days") },
          ]}
        />
      }
    >
      <div className="mb-5 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
        {figures.map((f) => (
          <div key={f.label} className="border-l-[3px] border-[#F7A987] pl-3">
            <p className="text-[18px] font-extrabold leading-tight text-ink-900 xl:text-[21px]">
              {f.value}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <p className="text-[13px] leading-snug text-ink-500">{f.label}</p>
              <Delta percent={f.delta} />
            </div>
          </div>
        ))}
      </div>
      <SalesChart key={period} days={daily.slice(-period)} />
    </Card>
  );
}

export default function Home() {
  const t = useT();
  const queryClient = useQueryClient();
  const mine = useRestaurant();
  const { restaurant } = mine;
  const restaurantId = restaurant?.id;
  const sales = useSales(restaurant);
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

  const gate = restaurantGate(mine);
  if (gate) return gate;

  const owner = seesMoney(restaurant);
  const daily = sales.data?.report?.daily ?? [];
  const today = sumDays(daily, 1);
  const yesterday = sumDays(daily, 1, 1);
  const known = daily.length > 0;
  const open = sortQueue(active.data?.orders);
  const menuItems = menu.data?.items ?? [];
  const hasRating = restaurant.rating !== null && restaurant.ratingCount > 0;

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
            refreshing={sales.isRefetching || active.isRefetching}
            onRefresh={() => {
              if (owner) sales.refetch();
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
          <View className="flex-row items-center rounded-full border border-ink-100 bg-white px-3 py-1.5">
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

        {menu.data && !menuItems.some((i) => i.isActive) ? (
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

        <div
          className={`mb-3 grid grid-cols-2 gap-3 lg:mb-5 lg:gap-5 ${owner ? "lg:grid-cols-4" : ""}`}
        >
          {owner ? (
            <>
              <Kpi
                icon="cash-outline"
                value={known ? formatMoney(today.totalPaise) : "—"}
                label={t("partner.customersPaidToday")}
                sub={
                  yesterday.days
                    ? t("partner.yesterdayWas", { value: formatMoney(yesterday.totalPaise) })
                    : null
                }
              />
              <Kpi
                icon="bag-check-outline"
                value={known ? String(today.orders) : "—"}
                label={t("partner.deliveredToday")}
                sub={
                  yesterday.days
                    ? t("partner.yesterdayWas", { value: String(yesterday.orders) })
                    : null
                }
              />
            </>
          ) : null}
          <Kpi
            icon="star"
            value={hasRating ? restaurant.rating.toFixed(1) : "—"}
            label={t("customer.rating")}
          />
          <Kpi
            icon="chatbubbles-outline"
            value={String(restaurant.ratingCount)}
            label={t("customer.reviews")}
          />
        </div>

        <LowStock restaurantId={restaurantId} />

        <div className="flex flex-col lg:gap-5">
          <section className="mb-4 lg:mb-0 lg:rounded-[20px] lg:border lg:border-ink-100 lg:bg-white lg:p-6 lg:shadow-[0_3px_10px_rgba(27,27,31,.06)]">
            <div className="mb-3 flex items-center justify-between gap-3 lg:mb-4">
              <h2 className="lean text-[19px] font-extrabold text-[#2A0F0A] lg:text-[21px]">
                {t("partner.ongoingOrders", { length: open.length })}
              </h2>
              <CornerLink href="/orders" label={t("partner.viewAll")} />
            </div>
            {active.isLoading ? (
              <Loading />
            ) : active.isError ? (
              <ErrorState error={active.error} onRetry={active.refetch} />
            ) : (
              <>
                <div className="lg:hidden">
                  {open.length === 0 ? (
                    <Panel>
                      <Text className="text-center text-ink-500">
                        {t("partner.noOngoingOrdersNewOnesAppear")}
                      </Text>
                    </Panel>
                  ) : (
                    <OrderQueue
                      orders={open.slice(0, ON_PHONE)}
                      restaurantId={restaurantId}
                      menuItems={menuItems}
                    />
                  )}
                </div>
                <div className="hidden lg:block">
                  <OrderBoard orders={open} restaurantId={restaurantId} />
                </div>
              </>
            )}
          </section>

          {owner ? (
            <div className="lg:grid lg:grid-cols-[1.7fr_1fr] lg:items-stretch lg:gap-5">
              {sales.isLoading ? (
                <Loading />
              ) : sales.isError ? (
                <ErrorState error={sales.error} onRetry={sales.refetch} />
              ) : (
                <>
                  <SalesOverview daily={daily} />
                  <Card
                    title={t("partner.bestSellingDishes")}
                    right={
                      <Text className="text-[13px] text-ink-500">{t("partner.last30Days")}</Text>
                    }
                  >
                    <BestSellers items={sales.data.report.topItems} menuItems={menuItems} />
                  </Card>
                </>
              )}
            </div>
          ) : null}

          <Shortcuts />
        </div>
      </ScrollView>
    </Screen>
  );
}
