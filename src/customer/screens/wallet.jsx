"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useQuery } from "@tanstack/react-query";
import { router } from "@/native/router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "@/native";
import { getWallet } from "@/customer/api/endpoints";
import { Section } from "@/customer/components/checkout-ui";
import { BalanceCard } from "@/customer/components/wallet-ui";
import { AreaHeader } from "@/customer/components/home-ui";
import { EmptyState, ErrorState, Loading, Screen } from "@/customer/components/ui";
import { dateLocale, formatMoney } from "@/customer/lib/format";

/** How each ledger reason looks. Only reasons the wallet really has. */
const KINDS = {
  topup: {
    title: "customer.moneyAddedToWallet",
    icon: "wallet-outline",
    tint: "#2E9E4F",
    bg: "#E4F6E8",
  },
  order_payment: {
    title: "customer.orderPayment",
    icon: "restaurant-outline",
    tint: "#E8590C",
    bg: "#FFEBDD",
  },
  refund: {
    title: "customer.orderRefund",
    icon: "restaurant-outline",
    tint: "#E8590C",
    bg: "#FFEBDD",
  },
  adjustment: {
    title: "customer.adjustment",
    icon: "construct-outline",
    tint: "#6A4CC4",
    bg: "#EEE8FB",
  },
};

const FILTERS = [
  { key: "all", label: "customer.allTransactions" },
  { key: "topup", label: "customer.addedMoney" },
  { key: "order_payment", label: "customer.spent" },
  { key: "refund", label: "customer.refund" },
];

const dayKey = (iso) => new Date(iso).toDateString();
const dayLabel = (iso, t) => {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  const text = d.toLocaleDateString(dateLocale("en-IN"), {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  if (d.toDateString() === today.toDateString()) return t("customer.todayDate", { date: text });
  if (d.toDateString() === yesterday.toDateString())
    return t("customer.yesterdayDate", { date: text });
  return text;
};
const clock = (iso) =>
  new Date(iso).toLocaleTimeString(dateLocale("en-IN"), { hour: "2-digit", minute: "2-digit" });

export default function Wallet() {
  const t = useT();
  const wallet = useQuery({ queryKey: ["wallet"], queryFn: getWallet });
  const [filter, setFilter] = useState("all");

  if (wallet.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (wallet.isError)
    return (
      <Screen>
        <ErrorState error={wallet.error} onRetry={wallet.refetch} />
      </Screen>
    );

  const { balancePaise, transactions } = wallet.data;
  const shown = transactions.filter((tx) => filter === "all" || tx.reason === filter);
  const groups = [];
  for (const tx of shown) {
    const last = groups[groups.length - 1];
    if (last && last.key === dayKey(tx.createdAt)) last.items.push(tx);
    else groups.push({ key: dayKey(tx.createdAt), label: dayLabel(tx.createdAt, t), items: [tx] });
  }

  return (
    <Screen padded={false}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <AreaHeader
          back
          showArea={false}
          title={t("customer.deatWalletTransactions")}
          art="wallet"
          subtitle={t("customer.viewYourWalletPaymentHistoryAnd")}
        />
        <BalanceCard paise={balancePaise} />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16 }}
          className="mb-3"
        >
          {FILTERS.map((f) => {
            const on = filter === f.key;
            return (
              <Pressable
                key={f.key}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setFilter(f.key)}
                className={`mr-2 rounded-full border px-4 py-2.5 ${
                  on ? "border-brand-600 bg-brand-600" : "border-ink-100 bg-white"
                }`}
              >
                <Text className={`text-[14px] font-bold ${on ? "text-white" : "text-ink-900"}`}>
                  {t(f.label)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {groups.length === 0 ? (
          <EmptyState
            art="wallet"
            title={t("customer.noTransactionsYet")}
            message={t("customer.yourWalletActivityShowsUpHere")}
          />
        ) : null}

        {groups.map((g) => (
          <View key={g.key}>
            <View className="mx-4 mb-1.5 px-2 py-1">
              <Text className="text-[15px] font-extrabold text-ink-900">{g.label}</Text>
            </View>
            <Section className="py-1">
              {g.items.map((tx, i) => {
                const kind = KINDS[tx.reason] ?? KINDS.adjustment;
                const credit = tx.kind === "credit";
                const title = tx.reason === "refund" ? KINDS.refund.title : kind.title;
                return (
                  <Pressable
                    key={tx.id}
                    accessibilityRole="button"
                    disabled={!tx.orderId}
                    href={`/order/${tx.orderId}`}
                    className={`flex-row items-center py-3 ${i > 0 ? "border-t border-ink-100" : ""}`}
                  >
                    <View
                      className="h-10 w-10 items-center justify-center rounded-full min-[360px]:h-12 min-[360px]:w-12"
                      style={{ backgroundColor: kind.bg }}
                    >
                      <Ionicons name={kind.icon} size={22} color={kind.tint} />
                    </View>
                    <View className="ml-2.5 min-w-0 flex-1 min-[360px]:ml-3">
                      <View className="flex-row items-baseline justify-between">
                        <Text className="min-w-0 flex-1 pr-2 text-[clamp(14.5px,4.2vw,16px)] font-extrabold leading-5 text-ink-900">
                          {t(title)}
                        </Text>
                        <Text
                          className={`shrink-0 !whitespace-nowrap text-[clamp(15px,4.3vw,17px)] font-extrabold ${credit ? "text-green-700" : "text-red-600"}`}
                        >
                          {credit ? "+" : "-"} {formatMoney(tx.amountPaise)}
                        </Text>
                      </View>
                      <View className="mt-0.5 flex-row items-baseline justify-between">
                        <Text
                          className="min-w-0 flex-1 pr-2 text-[13px] leading-[17px] text-ink-700"
                          numberOfLines={5}
                        >
                          {tx.note ?? ""}
                        </Text>
                        <Text className="shrink-0 !whitespace-nowrap text-[12.5px] text-ink-700">
                          {clock(tx.createdAt)}
                        </Text>
                      </View>
                    </View>
                    {tx.orderId ? (
                      <Ionicons
                        name="chevron-forward"
                        size={18}
                        color="#1B1B1F"
                        style={{ marginLeft: 6 }}
                      />
                    ) : null}
                  </Pressable>
                );
              })}
            </Section>
          </View>
        ))}

        <View className="mx-4 mt-1 flex-row items-center rounded-2xl bg-brand-50 p-4">
          <Ionicons name="information-circle-outline" size={26} color="#B3191E" />
          <Text className="ml-3 flex-1 text-[13.5px] leading-5 text-ink-900">
            <Text className="font-extrabold text-brand-700">{t("customer.note")} </Text>
            {t("customer.walletTransactionsMayTakeAFew")}
          </Text>
        </View>
      </ScrollView>
    </Screen>
  );
}
