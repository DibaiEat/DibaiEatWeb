"use client";

import { BoldIn } from "@/customer/components/bold-in";
import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "@/native/router";
import { useEffect } from "react";
import { Pressable, ScrollView, Text, View } from "@/native";
import { getTopup } from "@/customer/api/endpoints";
import { Section, SectionTitle } from "@/customer/components/checkout-ui";
import { BalanceCard } from "@/customer/components/wallet-ui";
import { AreaHeader } from "@/customer/components/home-ui";
import { Loading, Screen, ErrorState } from "@/customer/components/ui";
import { formatDateTime, formatMoney } from "@/customer/lib/format";

const Row = ({ label, value, bold }) => (
  <View className="flex-row items-center justify-between border-b border-ink-100 py-2.5 last:border-b-0">
    <Text
      className={`min-w-0 shrink pr-3 text-[15px] ${bold ? "font-extrabold text-ink-900" : "text-ink-700"}`}
    >
      {label}
    </Text>
    <Text
      className={`shrink-0 !whitespace-nowrap text-[15px] ${bold ? "font-extrabold" : "font-semibold"} text-ink-900`}
    >
      {value}
    </Text>
  </View>
);

const NavRow = ({ icon, title, hint, onPress }) => (
  <Pressable
    accessibilityRole="button"
    onPress={onPress}
    className="mx-4 mb-2.5 flex-row items-center rounded-2xl bg-white px-4 py-3.5 active:opacity-80"
    style={{
      elevation: 3,
      shadowColor: "#1B1B1F",
      shadowOpacity: 0.07,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 3 },
    }}
  >
    <Ionicons name={icon} size={30} color="#B3191E" />
    <View className="ml-4 flex-1">
      <Text className="text-[17px] font-extrabold text-ink-900">{title}</Text>
      <Text className="text-[13px] text-ink-700">{hint}</Text>
    </View>
    <Ionicons name="chevron-forward" size={22} color="#1B1B1F" />
  </Pressable>
);

/** Where the customer lands after the payment page: waits for the bank's confirmation, then says so. */
export default function WalletSuccess() {
  const t = useT();
  const { id } = useLocalSearchParams();
  const queryClient = useQueryClient();
  const topup = useQuery({
    queryKey: ["topup", id],
    queryFn: () => getTopup(id),
    // The wallet is credited by the payment webhook, a moment after paying: keep asking while pending.
    refetchInterval: (q) => (q.state.data?.topup?.status === "created" ? 3000 : false),
  });
  const topUp = topup.data?.topup;

  useEffect(() => {
    if (topUp?.status === "paid") queryClient.invalidateQueries({ queryKey: ["wallet"] });
  }, [topUp?.status, queryClient]);

  if (topup.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (topup.isError)
    return (
      <Screen>
        <ErrorState error={topup.error} onRetry={topup.refetch} />
      </Screen>
    );

  const paid = topUp.status === "paid";
  const pending = topUp.status === "created";
  const failed = !paid && !pending;

  return (
    <Screen padded={false}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <AreaHeader
          back
          showArea={false}
          title={
            paid
              ? t("customer.moneyAddedSuccessfully")
              : pending
                ? t("customer.waitingForYourPayment")
                : t("customer.paymentNotCompleted")
          }
          art="wallet"
          subtitle={
            paid ? (
              <BoldIn
                id="customer.valueHasBeenAddedToYour"
                value={formatMoney(topUp.amountPaise)}
              />
            ) : pending ? (
              t("customer.weAddTheMoneyAsSoon")
            ) : (
              t("customer.noMoneyWasAddedIfYour")
            )
          }
        />
        <BalanceCard
          paise={topUp.balancePaise}
          href="/wallet"
          label={t("customer.viewWallet")}
          icon="wallet-outline"
        />

        <Section>
          <SectionTitle icon="receipt-outline" title={t("customer.transactionDetails")} />
          <Row label={t("customer.addedAmount")} value={formatMoney(topUp.amountPaise)} />
          <Row
            label={t("customer.totalAdded")}
            value={paid ? formatMoney(topUp.amountPaise) : formatMoney(0)}
            bold
          />
          <Row
            label={t("customer.status")}
            value={
              paid
                ? t("customer.paid")
                : pending
                  ? t("customer.pending")
                  : t("customer.notCompleted")
            }
          />
          {topUp.paidAt ? (
            <Row label={t("customer.dateTime")} value={formatDateTime(topUp.paidAt)} />
          ) : null}
        </Section>

        <NavRow
          icon="wallet-outline"
          title={t("customer.walletTransactions")}
          hint={t("customer.viewAllYourWalletActivity")}
          onPress={() => router.replace("/wallet")}
        />
        <NavRow
          icon="help-circle-outline"
          title={t("customer.needHelp")}
          hint={t("customer.getSupportForYourPayment")}
          onPress={() => router.push("/support")}
        />

        <Pressable
          accessibilityRole="button"
          onPress={() => router.replace("/")}
          className="mx-4 mb-2.5 mt-2 flex-row items-center justify-center rounded-full bg-brand-600 py-4 active:opacity-90"
        >
          <Ionicons name="cart-outline" size={26} color="#fff" />
          <Text className="ml-2.5 text-[19px] font-extrabold text-white">
            {t("customer.continueShopping")}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.replace("/wallet-add")}
          className="mx-4 flex-row items-center justify-center rounded-full bg-brand-50 py-4 active:opacity-80"
        >
          <Ionicons name="add" size={24} color="#B3191E" />
          <Text className="ml-2 text-[17px] font-extrabold text-brand-600">
            {t("customer.addMoreMoney")}
          </Text>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}
