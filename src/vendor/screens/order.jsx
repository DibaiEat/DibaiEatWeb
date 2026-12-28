"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "@/native/router";
import { useState } from "react";
import { Image, Linking, Pressable, ScrollView, Text, View } from "@/native";
import { getMenu, getOrder } from "@/vendor/api/endpoints";
import { RejectSheet } from "@/vendor/components/reject-sheet";
import { EmptyState, ErrorState, Loading, Screen } from "@/vendor/components/ui";
import { BRAND, BigButton, PageHeader, Panel } from "@/vendor/components/vendor-ui";
import { ApiError } from "@/vendor/lib/api";
import { formatDateTime, formatMoney } from "@/vendor/lib/format";
import { NEXT, useOrderStatus } from "@/vendor/lib/order-actions";
import { useRestaurant } from "@/vendor/state/restaurant";

const PHONE = /^\+[1-9]\d{6,14}$/;

const timeOf = (history, status) => {
  const h = (history ?? []).find((x) => x.to === status);
  return h ? formatDateTime(h.at) : null;
};

const CAN_GO_WRONG = ["accepted", "preparing", "ready", "driver_assigned"];

/** The three kitchen steps: accepted, preparing, ready. */
function KitchenSteps({ o }) {
  const t = useT();
  const rank = { placed: 0, accepted: 1, preparing: 2 };
  const at = rank[o.status] ?? 3; // 3 = ready or later
  const steps = [
    { key: "accepted", label: t("partner.orderAccepted"), state: at >= 2 ? "done" : "now" },
    {
      key: "preparing",
      label: t("customer.preparing"),
      state: at > 2 ? "done" : at === 2 ? "now" : "todo",
    },
    { key: "ready", label: t("customer.readyForPickup"), state: at >= 3 ? "done" : "todo" },
  ];
  return (
    <View className="mt-4 w-full px-2">
      {steps.map((s) => (
        <View key={s.key} className="flex-row items-center py-2">
          <Ionicons
            name={
              s.state === "done"
                ? "checkmark-circle"
                : s.state === "now"
                  ? "radio-button-on"
                  : "ellipse-outline"
            }
            size={24}
            color={s.state === "todo" ? "#B8B8C0" : s.state === "done" ? "#16A34A" : BRAND}
          />
          <Text
            className={`ml-3 flex-1 text-[15px] ${s.state === "todo" ? "text-ink-500" : "font-bold text-ink-900"}`}
          >
            {s.label}
          </Text>
          <Text className="text-[12px] text-ink-500">
            {s.state === "now" && s.key === "preparing"
              ? t("customer.inProgress")
              : (timeOf(o.history, s.key) ?? "")}
          </Text>
        </View>
      ))}
    </View>
  );
}

/**
 * Opened from a list (which knows the restaurant) or from a notification (which only has the order
 * id). In the second case, look the order up in each restaurant this person works at; the server
 * answers only for orders they are allowed to see.
 */
export default function OrderScreen() {
  const t = useT();
  const { id, restaurantId: given } = useLocalSearchParams();
  const { restaurants, isLoading, isError, error, refetch } = useRestaurant();
  const lookup = useQuery({
    queryKey: ["order-restaurant", id],
    enabled: !given && restaurants.length > 0,
    staleTime: Infinity,
    queryFn: async () => {
      for (const r of restaurants) {
        try {
          await getOrder(r.id, id);
          return r.id;
        } catch (e) {
          if (!(e instanceof ApiError && (e.status === 403 || e.status === 404))) throw e;
        }
      }
      return null;
    },
  });
  const restaurantId = given ?? lookup.data;

  if (restaurantId) return <OrderDetails id={id} restaurantId={restaurantId} />;
  if (isLoading || lookup.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  return (
    <Screen>
      <PageHeader title={t("partner.order")} />
      {isError || lookup.isError ? (
        <ErrorState error={error ?? lookup.error} onRetry={isError ? refetch : lookup.refetch} />
      ) : (
        <EmptyState title={t("partner.orderNotFound")} />
      )}
    </Screen>
  );
}

/** How the money reaches the restaurant, in words. */
const PAYMENT = {
  cod: "partner.cashOnDeliveryCollectedByThe",
  razorpay: "partner.paidOnline",
  wallet: "partner.paidFromTheCustomersDeatWallet",
  pos_cash: "partner.paidInCashAtTheRestaurant",
  pos_upi: "partner.paidByUpiAtTheRestaurant",
};

function BillLine({ label, paise }) {
  return (
    <View className="flex-row justify-between py-0.5">
      <Text className="flex-1 pr-3 text-[13px] text-ink-500">{label}</Text>
      <Text className="text-[13px] text-ink-700">
        {paise < 0 ? "- " : ""}
        {formatMoney(Math.abs(paise))}
      </Text>
    </View>
  );
}

function OrderDetails({ id, restaurantId }) {
  const t = useT();
  const [rejecting, setRejecting] = useState(false);
  const change = useOrderStatus(restaurantId, { onDone: () => setRejecting(false) });

  const order = useQuery({
    queryKey: ["orders", restaurantId, "detail", id],
    queryFn: () => getOrder(restaurantId, id),
    refetchInterval: 10_000,
  });

  // The pictures of the dishes come from the menu (the order itself only keeps names and prices).
  const menu = useQuery({
    queryKey: ["menu", restaurantId],
    queryFn: () => getMenu(restaurantId),
    enabled: Boolean(restaurantId),
  });
  const pictures = new Map((menu.data?.items ?? []).map((m) => [m.id, m.imageUrl]));

  if (order.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (order.isError)
    return (
      <Screen>
        <PageHeader title={t("partner.order")} />
        <ErrorState error={order.error} onRetry={order.refetch} />
      </Screen>
    );

  const o = order.data.order;
  const next = NEXT[o.status];
  const phone = o.deliveryAddress?.contactPhone;
  const kitchen = o.status === "preparing";
  const itemCount = (o.items ?? []).reduce((n, i) => n + i.quantity, 0);

  return (
    <Screen wide>
      <PageHeader title={kitchen ? t("partner.preparingOrder") : t("customer.orderDetails")} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        {/* a big screen: the dishes on the left, what to do next on the right */}
        <div className="lg:grid lg:grid-cols-[1.5fr_1fr] lg:items-start lg:gap-5">
          <View>
            {kitchen ? (
              <Panel className="mb-3 items-center">
                <View className="h-20 w-20 items-center justify-center rounded-full bg-brand-50">
                  <Ionicons name="restaurant" size={40} color={BRAND} />
                </View>
                <Text className="mt-3 text-[22px] font-extrabold text-ink-900">
                  #{o.orderNumber}
                </Text>
                <Text className="mt-1 text-[16px] font-bold text-ink-700">
                  {t("partner.preparingTheOrder")}
                </Text>
                <KitchenSteps o={o} />
              </Panel>
            ) : (
              <Panel className="mb-3">
                <View className="flex-row items-center justify-between">
                  <Text className="text-[16px] font-extrabold text-brand-600">
                    #{o.orderNumber}
                  </Text>
                  <Text
                    className={`rounded-full px-3 py-1 text-[12px] font-extrabold ${
                      ["cancelled", "rejected"].includes(o.status)
                        ? "bg-red-100 text-red-700"
                        : "bg-green-100 text-green-800"
                    }`}
                  >
                    {t(`status.${o.status}`)}
                  </Text>
                </View>
                <Text className="mt-1 text-[12px] text-ink-500">{formatDateTime(o.placedAt)}</Text>
                <View className="mt-3 flex-row items-start">
                  <Ionicons name="person-circle-outline" size={22} color={BRAND} />
                  <View className="ml-2 flex-1">
                    <Text className="text-[15px] font-bold text-ink-900">
                      {o.deliveryAddress?.contactName ??
                        (o.paymentMethod?.startsWith("pos_")
                          ? t("partner.inStoreSale")
                          : t("partner.customer"))}
                    </Text>
                    <Text className="text-[13px] text-ink-500">
                      {[o.deliveryAddress?.line1, o.deliveryAddress?.city]
                        .filter(Boolean)
                        .join(", ")}
                      {Number.isFinite(o.distanceM)
                        ? t("partner.km", { value: (o.distanceM / 1000).toFixed(1) })
                        : ""}
                    </Text>
                  </View>
                  {phone && PHONE.test(phone) ? (
                    <Text
                      accessibilityRole="button"
                      accessibilityLabel={t("partner.call", { phone })}
                      onPress={() => Linking.openURL(`tel:${phone}`)}
                      className="h-9 w-9 rounded-full bg-brand-50 text-center text-[18px] leading-9"
                    >
                      📞
                    </Text>
                  ) : null}
                </View>
              </Panel>
            )}

            <Text className="mb-2 mt-1 text-[17px] font-extrabold text-ink-900">
              {t("partner.orderItems", { itemCount })}
            </Text>
            <Panel className="mb-3">
              {o.items?.map((i, idx) => (
                <View
                  key={i.id}
                  className={`py-2.5 ${idx < o.items.length - 1 ? "border-b border-ink-100" : ""}`}
                >
                  <View className="flex-row items-center">
                    {pictures.get(i.itemId) ? (
                      <Image
                        source={{ uri: pictures.get(i.itemId) }}
                        style={{ width: 52, height: 52 }}
                        className="mr-3 rounded-xl bg-ink-100"
                        accessibilityIgnoresInvertColors
                      />
                    ) : null}
                    <View className="flex-1 pr-2">
                      <Text className="text-[15px] font-bold text-ink-900">
                        {i.name}
                        {i.variantName ? ` (${i.variantName})` : ""}
                      </Text>
                      <Text className="text-[13px] text-ink-500">
                        {formatMoney(i.lineTotalPaise)}
                      </Text>
                    </View>
                    <Text className="text-[15px] font-extrabold text-ink-900">×{i.quantity}</Text>
                  </View>
                  {i.addons?.length ? (
                    <Text className="mt-1 text-[13px] text-ink-500">
                      + {i.addons.map((a) => `${a.name} ×${a.qty}`).join(", ")}
                    </Text>
                  ) : null}
                  {i.note ? (
                    <Text className="mt-1 text-[13px] italic text-amber-700">“{i.note}”</Text>
                  ) : null}
                </View>
              ))}
              <View className="mt-2 border-t border-ink-100 pt-2.5">
                <BillLine label={t("customer.items")} paise={o.subtotalPaise} />
                {o.discountPaise > 0 ? (
                  <BillLine
                    label={
                      o.couponCode
                        ? t("partner.discount", { couponCode: o.couponCode })
                        : t("partner.discount2")
                    }
                    paise={-o.discountPaise}
                  />
                ) : null}
                {o.taxPaise > 0 ? <BillLine label={t("partner.tax")} paise={o.taxPaise} /> : null}
                {o.deliveryFeePaise > 0 ? (
                  <BillLine label={t("customer.deliveryFee")} paise={o.deliveryFeePaise} />
                ) : null}
              </View>
              <View className="mt-2 flex-row items-center justify-between border-t border-ink-100 pt-3">
                <Text className="text-[16px] font-bold text-ink-900">
                  {t("partner.totalAmount")}
                </Text>
                <Text className="text-[20px] font-extrabold text-ink-900">
                  {formatMoney(o.totalPaise)}
                </Text>
              </View>
              <Text className="mt-1 text-[12px] text-ink-500">
                {t(PAYMENT[o.paymentMethod] ?? PAYMENT.razorpay)}
              </Text>
            </Panel>
          </View>
          <View>
            {o.customerNote ? (
              <Panel className="mb-3">
                <Text className="font-bold text-ink-900">{t("partner.customerNote")}</Text>
                <Text className="text-amber-700">“{o.customerNote}”</Text>
              </Panel>
            ) : null}

            {!kitchen && o.history?.length ? (
              <Panel className="mb-3">
                {o.history.map((h, i) => (
                  <Text key={`${h.to}-${i}`} className="py-0.5 text-ink-700">
                    {t(`status.${h.to}`)}{" "}
                    <Text className="text-xs text-ink-500">• {formatDateTime(h.at)}</Text>
                  </Text>
                ))}
                {o.cancelReason ? (
                  <Text className="mt-1 text-xs text-ink-500">
                    {t("partner.reason", { cancelReason: o.cancelReason })}
                  </Text>
                ) : null}
              </Panel>
            ) : null}

            {next ? (
              <View style={{ gap: 10 }}>
                <BigButton
                  title={o.status === "placed" ? t("partner.acceptOrder") : t(next.label)}
                  loading={change.isPending}
                  onPress={() => change.mutate({ orderId: id, status: next.to })}
                />
                {o.status === "placed" ? (
                  <BigButton
                    title={t("partner.rejectOrder")}
                    variant="outline"
                    disabled={change.isPending}
                    onPress={() => setRejecting(true)}
                  />
                ) : null}
              </View>
            ) : (
              <Text className="text-center text-ink-500">
                {o.status === "ready" || o.status === "driver_assigned"
                  ? t("partner.waitingForTheDeliveryPartnerTo")
                  : t("partner.noActionNeededForThisOrder")}
              </Text>
            )}
            {CAN_GO_WRONG.includes(o.status) ? (
              // Only the DEat team can cancel an order that was already accepted.
              <Pressable
                accessibilityRole="button"
                href="/support"
                className="mt-3 items-center py-2 active:opacity-60"
              >
                <Text className="text-[14px] font-bold text-brand-600">
                  {t("partner.cannotCompleteThisOrderContactDeat")}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </div>
      </ScrollView>

      <RejectSheet
        visible={rejecting}
        busy={change.isPending}
        onClose={() => setRejecting(false)}
        onPick={(reason) => change.mutate({ orderId: id, status: "rejected", reason })}
      />
    </Screen>
  );
}
