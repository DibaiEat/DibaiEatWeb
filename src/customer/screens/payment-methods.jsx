"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useQuery } from "@tanstack/react-query";
import { ScrollView, Text, View } from "@/native";
import { getTopupOptions, getWallet } from "@/customer/api/endpoints";
import { AreaHeader } from "@/customer/components/home-ui";
import { BalanceCard } from "@/customer/components/wallet-ui";
import { Screen } from "@/customer/components/ui";

const CARD = {
  shadowColor: "#1B1B1F",
  shadowOpacity: 0.07,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 3,
};

function Block({ icon, title, hint, badge }) {
  return (
    <View className="mx-4 mb-3 flex-row items-center rounded-2xl bg-white px-4 py-4" style={CARD}>
      <Ionicons name={icon} size={32} color="#B3191E" />
      <View className="ml-4 flex-1">
        <Text className="text-[17px] font-extrabold text-ink-900">{title}</Text>
        <Text className="text-[13.5px] leading-5 text-ink-700">{hint}</Text>
      </View>
      {badge ? (
        <View className="ml-2 rounded-full bg-brand-50 px-3 py-1">
          <Text className="text-[12px] font-extrabold text-brand-600">{badge}</Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * What you can pay with. Card and UPI details are never saved here: online payments happen on the
 * bank-grade Razorpay page, so there is no list of saved cards or UPI ids to manage.
 */
export default function PaymentMethods() {
  const t = useT();
  const wallet = useQuery({ queryKey: ["wallet"], queryFn: getWallet });
  const options = useQuery({ queryKey: ["topup-options"], queryFn: getTopupOptions });
  return (
    <Screen padded={false}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <AreaHeader
          back
          showArea={false}
          title={t("customer.paymentMethods")}
          art="wallet"
          subtitle={t("customer.manageYourPaymentOptionsForQuick")}
        />
        <BalanceCard paise={wallet.data?.balancePaise ?? 0} />

        <View className="mb-2.5 flex-row items-center px-5">
          <Ionicons name="flash-outline" size={24} color="#B3191E" />
          <Text className="ml-2 flex-1 lean text-[20px] font-extrabold text-[#2A0F0A] md:text-[23px]">
            {t("customer.payOnline2")}
          </Text>
          {options.data?.enabled ? (
            <View className="rounded-full bg-brand-50 px-3 py-1">
              <Text className="text-[12px] font-extrabold text-brand-600">
                {t("customer.recommended")}
              </Text>
            </View>
          ) : null}
        </View>
        {options.data?.enabled ? (
          <>
            <Block
              icon="flash-outline"
              title="UPI"
              hint={t("customer.googlePayPhonepePaytmMoreChosen")}
            />
            <Block
              icon="card-outline"
              title={t("customer.debitCreditCard")}
              hint={t("customer.visaMastercardRupayMoreCardDetails")}
            />
            <Block
              icon="business-outline"
              title={t("customer.netBanking")}
              hint={t("customer.payUsingYourBankAccount")}
            />
          </>
        ) : (
          <Block
            icon="alert-circle-outline"
            title={t("customer.notAvailableRightNow")}
            hint={t("customer.onlinePaymentIsSwitchedOffAt")}
          />
        )}

        <View className="mb-2.5 mt-2 flex-row items-center px-5">
          <Ionicons name="cash-outline" size={24} color="#B3191E" />
          <Text className="ml-2 lean text-[20px] font-extrabold text-[#2A0F0A] md:text-[23px]">
            {t("customer.other")}
          </Text>
        </View>
        <Block
          icon="wallet-outline"
          title={t("customer.deatWallet")}
          hint={t("customer.payWithYourBalanceAtCheckout")}
        />
        <Block
          icon="cash-outline"
          title={t("customer.cashOnDeliveryCod")}
          hint={t("customer.payInCashWhenYouReceive")}
        />

        <View
          className="mx-4 mt-1 flex-row items-center rounded-2xl bg-brand-50 p-4"
          accessibilityLabel={t("customer.securePayments")}
        >
          <Ionicons name="shield-checkmark-outline" size={34} color="#B3191E" />
          <View className="ml-3 flex-1">
            <Text className="text-[17px] font-extrabold text-ink-900">
              {t("customer.100PercentSecurePayments")}
            </Text>
            <Text className="text-[13px] text-ink-700">
              {t("customer.onlinePaymentsAreMadeOnRazorpays")}
            </Text>
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}
