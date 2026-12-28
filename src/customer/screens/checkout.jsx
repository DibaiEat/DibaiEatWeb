"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "@/native/uuid";
import { router } from "@/native/router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "@/native";
import { placeOrder } from "@/customer/api/endpoints";
import {
  AddressOption,
  Bill,
  BottomCta,
  Radio,
  SavingBanner,
  Section,
  SectionTitle,
  TwoColumns,
} from "@/customer/components/checkout-ui";
import { RED } from "@/customer/components/home-parts";
import { AreaHeader } from "@/customer/components/home-ui";
import { Button, EmptyState, Loading, Screen, errorText } from "@/customer/components/ui";
import { formatMoney } from "@/customer/lib/format";
import { openPaymentPage } from "@/customer/lib/payment";
import { useCartDetails, useCheckout } from "@/customer/lib/use-checkout";
import { selectCount, useCart } from "@/customer/state/cart";

/** What each payment method is called here. Online covers UPI, cards and net banking (Razorpay's page). */
const METHODS = {
  razorpay: {
    icon: "card-outline",
    title: "customer.payOnline",
    hint: "customer.upiDebitCreditCardNetBanking",
  },
  cod: {
    icon: "cash-outline",
    title: "customer.cashOnDeliveryCod",
    hint: "customer.payTheRiderWhenItArrives",
  },
  wallet: { icon: "wallet-outline", title: "profile.wallet", hint: null },
};

/** Step 2 of the order: pick the address and how to pay, check the summary, place the order. */
export default function Checkout() {
  const t = useT();
  // Two boxes side by side; one under the other on a small phone or with enlarged text.
  const half = { flexGrow: 1, flexShrink: 1, flexBasis: 135 };
  const queryClient = useQueryClient();
  const c = useCheckout();
  const count = useCart(selectCount);
  const note = useCart((s) => s.note);
  const setAddress = useCart((s) => s.setAddress);
  const clear = useCart((s) => s.clear);
  const details = useCartDetails(c.restaurant?.id, c.lines, c.q);
  const [method, setMethod] = useState("cod");
  const [placeError, setPlaceError] = useState(null);
  const [placed, setPlaced] = useState(false); // on the way to the order page
  const q = c.q;
  const currency = q?.currency;

  const balance = q?.wallet?.balancePaise ?? 0;
  const total = q?.breakdown.total ?? 0;
  const methods = q?.paymentMethods ?? ["cod"];
  const walletOk = balance >= total && total > 0;
  // Never keep a method that is not usable any more (e.g. the wallet after the total went up).
  const effectiveMethod =
    method === "wallet" && !walletOk ? "cod" : methods.includes(method) ? method : "cod";

  // One idempotency key per distinct order. Retrying / double-tapping the same order reuses it, so the
  // server can never create two orders from one tap.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const idempotencyKey = useMemo(() => randomUUID(), [c.signature, effectiveMethod, note]);

  const place = useMutation({
    mutationFn: () =>
      placeOrder(
        {
          restaurantId: c.restaurant.id,
          addressId: c.addressId,
          items: c.items,
          paymentMethod: effectiveMethod,
          ...(c.coupon ? { couponCode: c.coupon } : {}),
          ...(note.trim() ? { customerNote: note.trim() } : {}),
        },
        idempotencyKey,
      ),
    onSuccess: ({ order }) => {
      setPlaced(true);
      clear();
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["wallet"] });
      // Online payment: pay on Razorpay's own page. We only learn it succeeded from the server.
      // Back from there (or from the order) never lands on an empty checkout.
      const here = `/order/${order.id}`;
      if (order.payment?.url && openPaymentPage(order.payment.url, here)) return;
      router.replace(here);
    },
    onError: (e) => {
      if (e?.code?.startsWith("coupon_")) useCart.getState().setCoupon(null);
      setPlaceError(errorText(e));
      if (e?.code === "prices_changed") c.quote.refetch();
    },
  });

  if (placed)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (c.lines.length === 0) {
    return (
      <Screen>
        <EmptyState
          art="bag"
          title={t("customer.yourCartIsEmpty")}
          message={t("customer.addSomethingTastyFromARestaurant")}
          action={
            <Button title={t("customer.browseRestaurants")} onPress={() => router.replace("/")} />
          }
        />
      </Screen>
    );
  }
  if (c.addresses.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );

  const quoteProblem =
    c.quote.isError && !c.quote.error?.code?.startsWith("coupon_")
      ? errorText(c.quote.error)
      : null;

  return (
    <Screen padded={false}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerClassName="pb-[130px] lg:pb-10"
      >
        <AreaHeader
          back
          showArea={false}
          title={t("customer.checkout")}
          art="scooter"
          subtitle={t("customer.completeYourOrderByAddingAddress")}
        />

        <TwoColumns
          side={
            <>
              {/* ---- summary ---- */}
              <Section>
                <SectionTitle icon="receipt-outline" title={t("customer.orderSummary")} />
                {c.quote.isLoading ? (
                  <Loading />
                ) : quoteProblem ? (
                  <Text className="rounded-xl bg-red-50 p-3 text-red-700">{quoteProblem}</Text>
                ) : q ? (
                  <>
                    <Bill q={q} count={count} currency={currency} />
                    <SavingBanner paise={details.savingsPaise} />
                  </>
                ) : (
                  <Text className="text-[14px] text-ink-700">
                    {t("customer.addADeliveryAddressToSee")}
                  </Text>
                )}
                {placeError ? (
                  <Text className="mt-3 rounded-xl bg-red-50 p-3 text-red-700">{placeError}</Text>
                ) : null}
              </Section>

              <BottomCta
                label={t("customer.placeOrder")}
                amount={q ? formatMoney(q.breakdown.total, currency) : null}
                loading={place.isPending}
                disabled={!q || c.quote.isFetching || !c.addressId}
                onPress={() => {
                  setPlaceError(null);
                  place.mutate();
                }}
              />
            </>
          }
        >
          {/* ---- address ---- */}
          <Section>
            <SectionTitle
              icon="location"
              title={t("customer.deliveryAddress")}
              action={
                <Pressable
                  accessibilityRole="button"
                  href="/addresses/new"
                  hitSlop={8}
                  className="flex-row items-center active:opacity-70"
                >
                  <Ionicons name="add" size={20} color="#B3191E" />
                  <Text className="text-[14px] font-extrabold text-brand-600">
                    {t("customer.addNew")}
                  </Text>
                </Pressable>
              }
            />
            {c.list.length === 0 ? (
              <Text className="py-2 text-[14px] text-ink-700">
                {t("customer.youHaveNoSavedAddressYet")}
              </Text>
            ) : (
              c.list.map((a) => (
                <AddressOption
                  key={a.id}
                  address={a}
                  selected={a.id === c.addressId}
                  onPress={() => setAddress(a.id)}
                />
              ))
            )}
          </Section>

          {/* ---- delivery time ---- */}
          <Section>
            <SectionTitle icon="time-outline" title={t("customer.deliveryTime2")} />
            <View className="flex-row flex-wrap gap-2.5">
              <View
                className="flex-row items-center rounded-2xl border border-brand-600 bg-brand-50 px-2.5 py-3"
                style={half}
              >
                <Ionicons name="bicycle-outline" size={24} color={RED} />
                <View className="ml-2 flex-1">
                  <Text className="text-[15px] font-extrabold text-ink-900">
                    {t("customer.standard")}
                  </Text>
                  <Text className="text-[12.5px] text-ink-700" numberOfLines={2}>
                    {details.eta ?? t("customer.asSoonAsReady")}
                  </Text>
                </View>
                <Ionicons name="checkmark-circle" size={22} color="#B3191E" />
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  router.push({ pathname: "/schedule", params: { addressId: c.addressId } })
                }
                disabled={!c.addressId}
                className="flex-row items-center rounded-2xl border border-ink-100 bg-white px-2.5 py-3 active:opacity-80"
                style={half}
              >
                <Ionicons name="calendar-outline" size={24} color={RED} />
                <View className="ml-2 flex-1">
                  <Text className="text-[15px] font-extrabold text-ink-900" numberOfLines={2}>
                    {t("customer.schedule")}
                  </Text>
                  <Text className="text-[12.5px] text-ink-700" numberOfLines={2}>
                    {t("customer.setDaysTime")}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#6B6B76" />
              </Pressable>
            </View>
          </Section>

          {/* ---- payment ---- */}
          <Section>
            <SectionTitle icon="card" title={t("customer.paymentMethod")} />
            {methods.map((m) => {
              const meta = METHODS[m] ?? { icon: "card-outline", title: m, hint: null };
              const disabled = m === "wallet" && !walletOk;
              const on = effectiveMethod === m;
              return (
                <Pressable
                  key={m}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on, disabled }}
                  disabled={disabled}
                  onPress={() => setMethod(m)}
                  className={`mb-2 flex-row items-center rounded-2xl border px-3 py-3 ${
                    on ? "border-brand-600 bg-brand-50" : "border-ink-100 bg-white"
                  } ${disabled ? "opacity-50" : "active:opacity-90"}`}
                >
                  <Ionicons name={meta.icon} size={28} color={on ? RED : "#3B3B42"} />
                  <View className="ml-3 flex-1">
                    <Text className="text-[15.5px] font-extrabold text-ink-900">
                      {t(meta.title)}
                    </Text>
                    <Text className="text-[12.5px] text-ink-700">
                      {m === "wallet"
                        ? disabled
                          ? t("customer.balanceAmountNotEnough", {
                              amount: formatMoney(balance, currency),
                            })
                          : t("customer.balanceAmount", { amount: formatMoney(balance, currency) })
                        : t(meta.hint)}
                    </Text>
                  </View>
                  <Radio on={on} />
                </Pressable>
              );
            })}
          </Section>
        </TwoColumns>
      </ScrollView>
    </Screen>
  );
}
