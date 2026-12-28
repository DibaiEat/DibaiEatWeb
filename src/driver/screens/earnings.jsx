"use client";

import { useT } from "@/core/i18n";
import { BRAND, OwedPanel, Panel, Segmented } from "@/core/partner-ui";
import { Ionicons } from "@/native/icons";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "@/native";
import { getEarnings } from "@/driver/api/endpoints";
import { ErrorState, Loading, Screen } from "@/driver/components/ui";
import { formatDateTime, formatMoney, kmText } from "@/driver/lib/format";

const PERIODS = {
  today: { label: "partner.today", title: "partner.todaysEarnings" },
  week: { label: "partner.week", title: "partner.last7Days" },
  month: { label: "partner.month", title: "partner.last30Days" },
};

function Line({ label, value }) {
  return (
    <View className="flex-row items-center justify-between py-2">
      <Text className="text-[15px] text-ink-700">{label}</Text>
      <Text className="text-[15px] font-extrabold text-ink-900">{value}</Text>
    </View>
  );
}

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
  return (
    <Screen wide>
      <Text className="lean mb-2 mt-1 text-[25px] font-extrabold text-[#2A0F0A] lg:text-[34px] lg:leading-[42px]">
        {t("partner.myEarnings")}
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
            refreshing={earnings.isRefetching}
            onRefresh={earnings.refetch}
            tintColor={BRAND}
          />
        }
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <div className="lg:columns-2 lg:gap-5 lg:[&>*]:break-inside-avoid">
          <Panel className="mb-3 bg-brand-50">
            <View className="flex-row items-center">
              <View className="flex-1">
                <Text className="text-[14px] text-ink-700">{t(PERIODS[period].title)}</Text>
                <Text className="text-[32px] font-extrabold text-ink-900">
                  {formatMoney(e.feePaise)}
                </Text>
              </View>
              <Ionicons name="wallet" size={44} color={BRAND} />
            </View>
          </Panel>
          <Panel className="mb-3">
            <Line label={t("partner.deliveriesCompleted")} value={String(e.deliveries)} />
            <Line
              label={t("partner.distanceCovered")}
              value={kmText((e.distanceM / 1000).toFixed(1))}
            />
            <Line
              label={t("partner.averagePerDelivery")}
              value={e.deliveries ? formatMoney(Math.round(e.feePaise / e.deliveries)) : "—"}
            />
          </Panel>
          <OwedPanel duePaise={pay.duePaise} payouts={pay.payouts}>
            <Text className="mt-1 text-[12px] text-ink-500">
              {pay.duePaise > 0
                ? t("partner.yourDeliveryFeesThatAreNot")
                : t("partner.everythingYouEarnedHasBeenPaid")}
            </Text>
          </OwedPanel>
          <Panel className={`mb-3 ${cash.inHandPaise > 0 ? "bg-amber-50" : ""}`}>
            <View className="flex-row items-center justify-between">
              <Text className="text-[15px] font-bold text-ink-900">{t("partner.cashWithYou")}</Text>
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

        <Text className="px-1 text-[12px] text-ink-500">
          {t("partner.earningsAreTheDeliveryFeesOf")}
        </Text>
      </ScrollView>
    </Screen>
  );
}
