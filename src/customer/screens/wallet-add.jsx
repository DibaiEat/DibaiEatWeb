"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toHref } from "@/native/router";
import { useState } from "react";
import { Platform, Pressable, ScrollView, Text, TextInput, View, toast } from "@/native";
import { createTopup, getTopupOptions, getWallet } from "@/customer/api/endpoints";
import { Section, SectionTitle } from "@/customer/components/checkout-ui";
import { AreaHeader } from "@/customer/components/home-ui";
import { BalanceCard } from "@/customer/components/wallet-ui";
import { ErrorState, Loading, Screen, errorText } from "@/customer/components/ui";
import { formatMoney } from "@/customer/lib/format";
import { openPaymentPage } from "@/customer/lib/payment";

const WAYS = [
  { icon: "flash-outline", title: "UPI", hint: "customer.googlePayPhonepePaytmMore" },
  {
    icon: "card-outline",
    title: "customer.debitCreditCard",
    hint: "customer.visaMastercardRupayMore",
  },
  {
    icon: "business-outline",
    title: "customer.netBanking",
    hint: "customer.payUsingYourBankAccount2",
  },
  { icon: "wallet-outline", title: "customer.wallets", hint: "customer.paytmAmazonPayMore" },
];

/** Put money into the DEat wallet. The payment happens on Razorpay's own secure page. */
export default function AddMoney() {
  const t = useT();
  const options = useQuery({ queryKey: ["topup-options"], queryFn: getTopupOptions });
  const wallet = useQuery({ queryKey: ["wallet"], queryFn: getWallet });
  const [amount, setAmount] = useState(50000); // paise
  const [custom, setCustom] = useState(false);
  const [text, setText] = useState("");

  const pay = useMutation({
    mutationFn: () => createTopup(amount),
    onSuccess: ({ topup }) => {
      // Back from the payment page: the success screen waits for the bank's confirmation.
      const back = toHref({ pathname: "/wallet-success", params: { id: topup.paymentId } });
      if (!openPaymentPage(topup.url, back)) toast.error(t("customer.couldNotOpenThePaymentPage"));
    },
    onError: (e) => toast.error(errorText(e)),
  });

  if (options.isLoading || wallet.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (options.isError)
    return (
      <Screen>
        <ErrorState error={options.error} onRetry={options.refetch} />
      </Screen>
    );

  const o = options.data;
  const valid = Number.isInteger(amount) && amount >= o.minPaise && amount <= o.maxPaise;

  function onCustom(value) {
    const digits = value.replace(/[^0-9]/g, "").slice(0, 6);
    setText(digits);
    setAmount(digits ? Number(digits) * 100 : 0);
  }

  return (
    <Screen padded={false}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <AreaHeader
          back
          showArea={false}
          title={t("customer.addMoneyToDeatWallet")}
          art="wallet"
          subtitle={t("customer.addBalanceToYourWalletFor")}
        />
        <BalanceCard paise={wallet.data?.balancePaise ?? 0} action={false} />

        <View className="mb-2.5 flex-row items-center px-5">
          <Ionicons name="layers-outline" size={24} color="#B3191E" />
          <Text className="ml-2 lean text-[19px] font-extrabold text-[#2A0F0A] md:text-[23px]">
            {t("customer.selectAmount")}
          </Text>
        </View>
        <div className="mb-4 grid grid-cols-4 gap-2 px-4 min-[360px]:gap-2.5 md:grid-cols-8">
          {o.presetsPaise.map((p) => {
            const on = !custom && amount === p;
            return (
              <Pressable
                key={p}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  setCustom(false);
                  setAmount(p);
                }}
                className={`items-center justify-center rounded-2xl border py-3.5 ${
                  on ? "border-brand-600 bg-brand-50" : "border-ink-100 bg-white"
                }`}
              >
                <Text
                  className={`!whitespace-nowrap text-[clamp(14px,4vw,15.5px)] font-extrabold ${on ? "text-brand-600" : "text-ink-900"}`}
                >
                  {formatMoney(p)}
                </Text>
                {on ? (
                  <View className="absolute -right-1.5 -top-1.5 rounded-full bg-white">
                    <Ionicons name="checkmark-circle" size={18} color="#D92D20" />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: custom }}
            onPress={() => {
              setCustom(true);
              setText("");
              setAmount(0);
            }}
            className={`col-span-2 flex-row items-center justify-center rounded-2xl border py-3.5 ${
              custom ? "border-brand-600 bg-brand-50" : "border-ink-100 bg-white"
            }`}
          >
            <Ionicons name="pencil-outline" size={18} color="#1B1B1F" />
            <Text className="ml-1.5 text-[clamp(13.5px,3.9vw,15px)] text-ink-900">
              {t("customer.customAmount")}
            </Text>
          </Pressable>
        </div>
        {custom ? (
          <View className="mx-4 mb-3 flex-row items-center rounded-2xl border border-brand-600 bg-white px-4">
            <Text className="text-[22px] font-black text-ink-900">{"\u20B9"}</Text>
            <TextInput
              value={text}
              onChangeText={onCustom}
              keyboardType="number-pad"
              placeholder={t("customer.minToMax", { min: o.minPaise / 100, max: o.maxPaise / 100 })}
              placeholderTextColor="#6B6B76"
              accessibilityLabel={t("customer.amountInRupees")}
              autoFocus
              className="ml-2 h-14 flex-1 text-[20px] font-extrabold text-ink-900"
              style={Platform.OS === "web" ? { outlineStyle: "none" } : undefined}
            />
          </View>
        ) : null}
        {amount > 0 && !valid ? (
          <Text className="mx-5 mb-3 text-[13px] text-red-600">
            {t("customer.youCanAddBetweenMinAnd", {
              min: formatMoney(o.minPaise),
              max: formatMoney(o.maxPaise),
            })}
          </Text>
        ) : null}

        <Section>
          <SectionTitle icon="card" title={t("customer.paymentMethod")} />
          <Text className="mb-2.5 text-[13px] text-ink-700">
            {t("customer.youChooseHowToPayOn")}
          </Text>
          {WAYS.map((w) => (
            <View
              key={w.title}
              className="mb-2 flex-row items-center rounded-2xl border border-ink-100 bg-white px-3 py-3"
            >
              <Ionicons name={w.icon} size={26} color="#B3191E" />
              <View className="ml-3 flex-1">
                <Text className="text-[15.5px] font-extrabold text-ink-900">{t(w.title)}</Text>
                <Text className="text-[12.5px] text-ink-700">{t(w.hint)}</Text>
              </View>
            </View>
          ))}
        </Section>

        <Section>
          <SectionTitle icon="receipt-outline" title={t("customer.paymentSummary")} />
          <View className="flex-row items-center justify-between py-1">
            <Text className="text-[15px] text-ink-900">{t("customer.addAmount")}</Text>
            <Text className="text-[15px] font-semibold text-ink-900">
              {valid ? formatMoney(amount) : "\u2014"}
            </Text>
          </View>
          <View className="my-2 h-px bg-ink-100" />
          <View className="flex-row items-center justify-between">
            <Text className="lean text-[19px] font-extrabold text-[#2A0F0A] md:text-[23px]">
              {t("customer.totalToPay")}
            </Text>
            <Text className="shrink-0 !whitespace-nowrap text-[clamp(21px,6.4vw,24px)] font-black text-brand-700">
              {valid ? formatMoney(amount) : "\u2014"}
            </Text>
          </View>
        </Section>

        {!o.enabled ? (
          <Text className="mx-4 mb-3 rounded-xl bg-amber-50 p-3 text-amber-800">
            {t("customer.addingMoneyIsNotAvailableRight")}
          </Text>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !valid || !o.enabled || pay.isPending }}
          disabled={!valid || !o.enabled || pay.isPending}
          onPress={() => {
            pay.mutate();
          }}
          className={`mx-4 flex-row items-center justify-center rounded-full bg-brand-600 px-4 py-4 active:opacity-90 ${
            !valid || !o.enabled || pay.isPending ? "opacity-50" : ""
          }`}
        >
          <Ionicons name="shield-checkmark-outline" size={26} color="#fff" />
          <Text className="ml-2.5 text-[clamp(17px,5vw,19px)] font-extrabold text-white">
            {pay.isPending
              ? t("customer.pleaseWait")
              : valid
                ? t("customer.proceedToPayAmount", { amount: formatMoney(amount) })
                : t("customer.proceedToPay")}
          </Text>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}
