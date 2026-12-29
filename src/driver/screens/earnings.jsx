"use client";

import { Card, Kpi, PageTitle, Pills, SalesChart } from "@/core/dash";
import { growthPercent, sumDays } from "@/core/days";
import { useT } from "@/core/i18n";
import { BRAND, OwedPanel, Panel } from "@/core/partner-ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "@/native";
import { getEarnings } from "@/driver/api/endpoints";
import { ErrorState, Loading, Screen } from "@/driver/components/ui";
import { chartDays, countDeliveries } from "@/driver/lib/earnings";
import { formatDateTime, formatMoney, kmText } from "@/driver/lib/format";

const PERIODS = {
  today: { label: "partner.today", title: "partner.todaysEarnings" },
  week: { label: "partner.week", title: "partner.last7Days" },
  month: { label: "partner.month", title: "partner.last30Days" },
};

export default function Earnings() {
  const t = useT();
  const [period, setPeriod] = useState("today");
  const earnings = useQuery({
    queryKey: ["earnings"],
    queryFn: getEarnings,
    refetchInterval: 60_000,
  });

  if (earnings.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (earnings.isError)
    return (
      <Screen>
        <ErrorState error={earnings.error} onRetry={earnings.refetch} />
      </Screen>
    );

  const e = earnings.data[period];
  const { cash, pay } = earnings.data;
  const days = chartDays(earnings.data.daily);
  const full = period === "month";
  // The week can be compared with the week before it. Today is not over yet, and there is no data
  // before the month.
  const before = period === "week" ? sumDays(days, 7, 7) : null;
  const change = (now, then) => (before ? growthPercent(now, then) : null);
  return (
    <Screen wide>
      <PageTitle title={t("partner.earnings")}>
        <Pills
          value={period}
          onChange={setPeriod}
          options={Object.entries(PERIODS).map(([key, p]) => ({ key, label: t(p.label) }))}
        />
      </PageTitle>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={earnings.isRefetching}
            onRefresh={earnings.refetch}
            tintColor={BRAND}
          />
        }
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <div className="mb-3 grid grid-cols-2 gap-3 lg:mb-5 lg:grid-cols-4 lg:gap-5">
          <Kpi
            icon="cash-outline"
            value={formatMoney(e.feePaise)}
            label={t(PERIODS[period].title)}
            delta={change(e.feePaise, before?.totalPaise)}
          />
          <Kpi
            icon="bag-check-outline"
            value={String(e.deliveries)}
            label={t("partner.deliveriesCompleted")}
            delta={change(e.deliveries, before?.orders)}
          />
          <Kpi
            icon="navigate-outline"
            value={kmText((e.distanceM / 1000).toFixed(1))}
            label={t("partner.distanceCovered")}
          />
          <Kpi
            icon="receipt-outline"
            value={e.deliveries ? formatMoney(Math.round(e.feePaise / e.deliveries)) : "—"}
            label={t("partner.averagePerDelivery")}
          />
        </div>
        <div className="lg:grid lg:grid-cols-[1.6fr_1fr] lg:items-start lg:gap-5">
          <Card
            title={t("partner.earningsPerDay")}
            right={
              <Text className="text-[13px] text-ink-500">
                {t(full ? "partner.last30Days" : "partner.last7Days")}
              </Text>
            }
          >
            <SalesChart
              key={full}
              days={days.slice(full ? -30 : -7)}
              className="h-[210px] lg:h-[300px]"
              caption={t("partner.earningsPerDay")}
              count={(n) => countDeliveries(t, n)}
            />
          </Card>
          <div className="flex flex-col lg:gap-2">
            <OwedPanel duePaise={pay.duePaise} payouts={pay.payouts}>
              <Text className="mt-1 text-[13px] text-ink-500">
                {pay.duePaise > 0
                  ? t("partner.yourDeliveryFeesThatAreNot")
                  : t("partner.everythingYouEarnedHasBeenPaid")}
              </Text>
            </OwedPanel>
            <Panel
              className={`mb-3 ${cash.inHandPaise > 0 ? "border-[#F6DC9A] bg-[#FFF3DC]" : ""}`}
            >
              <View className="flex-row items-center justify-between">
                <Text className="text-[15px] font-bold text-ink-900">
                  {t("partner.cashWithYou")}
                </Text>
                <Text className="text-[20px] font-extrabold text-ink-900">
                  {formatMoney(cash.inHandPaise)}
                </Text>
              </View>
              <Text className="mt-1 text-[12px] text-ink-500">
                {cash.inHandPaise > 0
                  ? t("partner.collectedOnCashOrdersHandIt")
                  : t("partner.noCashToHandOverRight")}
              </Text>
              {cash.handedOver.map((r) => (
                <View
                  key={r.id}
                  className="mt-2 flex-row justify-between border-t border-ink-100 pt-2"
                >
                  <Text className="text-[13px] text-ink-700">
                    {t("partner.handedOver", { at: formatDateTime(r.at) })}
                  </Text>
                  <Text className="text-[13px] font-bold text-ink-900">
                    {formatMoney(r.amountPaise)}
                  </Text>
                </View>
              ))}
            </Panel>
          </div>
        </div>

        <Text className="px-1 lg:mt-4 text-[12px] text-ink-500">
          {t("partner.earningsAreTheDeliveryFeesOf")}
        </Text>
      </ScrollView>
    </Screen>
  );
}
