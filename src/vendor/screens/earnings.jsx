"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "@/native";
import { getSettlement } from "@/vendor/api/endpoints";
import { ErrorState, Loading, Screen } from "@/vendor/components/ui";
import { NoRestaurant } from "@/vendor/components/no-restaurant";
import { BRAND, OwedPanel, Panel, Segmented } from "@/vendor/components/vendor-ui";
import { formatMoney } from "@/vendor/lib/format";
import { growthPercent, sumDays, useSales } from "@/vendor/lib/sales";
import { useRestaurant } from "@/vendor/state/restaurant";

const PERIODS = {
  today: { label: "partner.today", days: 1, title: "partner.todaysSales" },
  week: { label: "partner.week", days: 7, title: "partner.last7Days" },
  month: { label: "partner.month", days: 30, title: "partner.last30Days" },
};
const METHOD = {
  cod: "subs.cod",
  razorpay: "customer.online",
  wallet: "customer.wallet",
  pos_cash: "partner.inStoreCash",
  pos_upi: "partner.inStoreUpi",
};

function Line({ label, value, bold }) {
  return (
    <View className="flex-row items-center justify-between py-1.5">
      <Text className={`text-[15px] ${bold ? "font-extrabold text-ink-900" : "text-ink-700"}`}>
        {label}
      </Text>
      <Text
        className={`text-[15px] ${bold ? "font-extrabold text-ink-900" : "font-semibold text-ink-900"}`}
      >
        {value}
      </Text>
    </View>
  );
}

export default function Earnings() {
  const t = useT();
  const { restaurant, isLoading, isError, error, refetch } = useRestaurant();
  const sales = useSales(restaurant?.id);
  const [period, setPeriod] = useState("today");
  // Only the owner may see the money between the restaurant and DEat (the API checks it too).
  const owner = restaurant?.staffRole === "vendor_owner";
  const owed = useQuery({
    queryKey: ["settlement", restaurant?.id],
    queryFn: () => getSettlement(restaurant.id),
    enabled: owner,
    refetchInterval: 60_000,
  });

  if (isLoading || (restaurant && sales.isLoading))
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
  if (sales.isError)
    return (
      <Screen>
        <ErrorState error={sales.error} onRetry={sales.refetch} />
      </Screen>
    );

  const report = sales.data.report;
  const { days } = PERIODS[period];
  const now = sumDays(report.daily, days);
  const before = sumDays(report.daily, days, days);
  // Compare with the period just before, only when we have that many days of data.
  const growth = before.days === days ? growthPercent(now.totalPaise, before.totalPaise) : null;
  // The report's totals cover 30 days; the day-by-day list is what the shorter periods add up.
  const full = period === "month";
  const sum = report.totals;

  return (
    <Screen wide>
      <Text className="lean mb-2 mt-1 text-[25px] font-extrabold text-[#2A0F0A] lg:text-[34px] lg:leading-[42px]">
        {t("partner.earnings")}
      </Text>
      <Segmented
        value={period}
        onChange={setPeriod}
        tabs={Object.entries(PERIODS).map(([key, p]) => ({ key, label: t(p.label) }))}
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={sales.isRefetching}
            onRefresh={() => {
              sales.refetch();
              if (owner) owed.refetch();
            }}
            tintColor={BRAND}
          />
        }
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <div className="lg:columns-2 lg:gap-5 lg:[&>*]:break-inside-avoid">
          <Panel className="mb-3">
            <View className="flex-row items-center">
              <View className="flex-1">
                <Text className="text-[30px] font-extrabold text-ink-900">
                  {formatMoney(now.totalPaise)}
                </Text>
                <Text className="text-[14px] text-ink-500">{t(PERIODS[period].title)}</Text>
              </View>
              {growth !== null ? (
                <View className="items-end">
                  <View className="h-12 w-12 items-center justify-center rounded-full bg-brand-50">
                    <Ionicons
                      name={growth >= 0 ? "trending-up" : "trending-down"}
                      size={24}
                      color={BRAND}
                    />
                  </View>
                  <Text
                    className={`mt-1 text-[13px] font-extrabold ${growth >= 0 ? "text-green-700" : "text-red-600"}`}
                  >
                    {growth >= 0 ? "↑" : "↓"} {Math.abs(growth)}%
                  </Text>
                </View>
              ) : null}
            </View>
            <View className="my-2 h-px bg-ink-100" />
            <Line label={t("partner.ordersDelivered")} value={String(now.orders)} />
            <Line
              label={t("partner.averageOrder")}
              value={now.orders ? formatMoney(Math.round(now.totalPaise / now.orders)) : "—"}
            />
          </Panel>

          {owner && owed.isError ? (
            <Text className="mb-3 rounded-xl bg-red-50 p-3 text-[13px] text-red-700">
              {t("partner.couldNotLoadWhatDeatOwes")}
            </Text>
          ) : null}
          {owner && owed.data ? (
            <OwedPanel duePaise={owed.data.duePaise} payouts={owed.data.payouts}>
              <View className="mt-2">
                <Line
                  label={t("partner.foodSoldThroughDeat")}
                  value={formatMoney(owed.data.salesPaise)}
                />
                <Line
                  label={t("partner.deatCommissionNow", { value: owed.data.commissionBps / 100 })}
                  value={`− ${formatMoney(owed.data.commissionPaise)}`}
                />
                <Line
                  label={t("partner.alreadyPaidToYou")}
                  value={`− ${formatMoney(owed.data.paidPaise)}`}
                />
              </View>
            </OwedPanel>
          ) : null}

          {full ? (
            <>
              <Panel className="mb-3">
                <Text className="mb-1 text-[16px] font-extrabold text-ink-900">
                  {t("partner.breakdown")}
                </Text>
                <Line label={t("customer.items")} value={formatMoney(sum.subtotalPaise)} />
                {sum.discountPaise > 0 ? (
                  <Line
                    label={t("partner.discountsGiven")}
                    value={`− ${formatMoney(sum.discountPaise)}`}
                  />
                ) : null}
                <Line label={t("partner.tax")} value={formatMoney(sum.taxPaise)} />
                <Line label={t("partner.deliveryFees")} value={formatMoney(sum.deliveryFeePaise)} />
                <View className="my-1 h-px bg-ink-100" />
                <Line
                  label={t("partner.totalCollected")}
                  value={formatMoney(sum.totalPaise)}
                  bold
                />
                {report.cancelled > 0 ? (
                  <Text className="mt-1 text-[12px] text-ink-500">
                    {t("partner.cancelledOrRejectedInThisPeriod", { cancelled: report.cancelled })}
                  </Text>
                ) : null}
              </Panel>

              {report.byPayment?.length ? (
                <Panel className="mb-3">
                  <Text className="mb-1 text-[16px] font-extrabold text-ink-900">
                    {t("partner.howCustomersPaid")}
                  </Text>
                  {report.byPayment.map((m) => (
                    <Line
                      key={m.method}
                      label={`${METHOD[m.method] ? t(METHOD[m.method]) : m.method} (${m.orders})`}
                      value={formatMoney(m.totalPaise)}
                    />
                  ))}
                </Panel>
              ) : null}

              {report.topItems?.length ? (
                <Panel className="mb-3">
                  <Text className="mb-1 text-[16px] font-extrabold text-ink-900">
                    {t("partner.bestSellingDishes")}
                  </Text>
                  {report.topItems.slice(0, 5).map((i) => (
                    <Line
                      key={i.name}
                      label={`${i.name} ×${i.quantity}`}
                      value={formatMoney(i.totalPaise)}
                    />
                  ))}
                </Panel>
              ) : null}
            </>
          ) : null}
        </div>

        <Text className="px-1 text-[12px] text-ink-500">
          {t("partner.salesCountDeliveredOrdersOnlyTax")}
        </Text>
      </ScrollView>
    </Screen>
  );
}
