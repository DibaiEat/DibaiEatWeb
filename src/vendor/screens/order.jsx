"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "@/native/router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "@/native";
import { getMenu, getOrder } from "@/vendor/api/endpoints";
import { Card, DishPhoto } from "@/vendor/components/dash";
import { StatusPill, itemsLabel } from "@/vendor/components/order-card";
import { Receipt } from "@/vendor/components/receipt";
import { RejectSheet } from "@/vendor/components/reject-sheet";
import { EmptyState, ErrorState, Loading, Screen } from "@/vendor/components/ui";
import { BRAND, BigButton, PageHeader, Panel } from "@/vendor/components/vendor-ui";
import { ApiError } from "@/vendor/lib/api";
import { dateLocale, formatDateTime, formatMoney } from "@/vendor/lib/format";
import { NEXT, useOrderStatus } from "@/vendor/lib/order-actions";
import { canPrintReceipt } from "@/vendor/lib/receipt";
import { useRestaurant } from "@/vendor/state/restaurant";

const PHONE = /^\+[1-9]\d{6,14}$/;

const clock = (iso) =>
  new Date(iso).toLocaleTimeString(dateLocale(), { hour: "numeric", minute: "2-digit" });

const CAN_GO_WRONG = ["accepted", "preparing", "ready", "driver_assigned"];

const STEPS = [
  { key: "placed", label: "partner.stepPlaced", icon: "receipt" },
  { key: "preparing", label: "customer.preparing", icon: "flame" },
  { key: "ready", label: "partner.stepReady", icon: "bag-check" },
  { key: "delivered", label: "status.delivered", icon: "checkmark-done" },
];
/** How many steps are behind the order, and which one is going on. */
const AT = {
  placed: [1, null],
  accepted: [1, "preparing"],
  preparing: [1, "preparing"],
  ready: [3, null],
  driver_assigned: [3, null],
  picked_up: [3, "delivered"],
  delivered: [4, null],
};

/** The way of an order from left to right, with the time of every step that is done. */
function Progress({ o }) {
  const t = useT();
  const [done, now] = AT[o.status];
  return (
    <ol className="mt-5 flex">
      {STEPS.map((s, i) => {
        const state = i < done ? "done" : s.key === now ? "now" : "todo";
        const at = (o.history ?? []).find((h) => h.to === s.key)?.at;
        const label = s.key === now && o.status === "picked_up" ? "status.picked_up" : s.label;
        return (
          <li
            key={s.key}
            aria-current={state === "now" ? "step" : undefined}
            className="relative flex min-w-0 flex-1 flex-col items-center text-center"
          >
            {i > 0 ? (
              <span
                className={`absolute right-1/2 top-[19px] h-[3px] w-full ${state === "todo" ? "bg-ink-100" : state === "now" ? "bg-[#F5A524]" : "bg-green-600"}`}
              />
            ) : null}
            <span
              className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-full ring-4 ring-white ${state === "done" ? "bg-green-600 text-white" : state === "now" ? "bg-[#F5A524] text-[#2A0F0A]" : "bg-ink-100 text-ink-500"}`}
            >
              <Ionicons name={state === "done" ? "checkmark" : s.icon} size={20} />
            </span>
            <span
              className={`mt-2 px-0.5 text-[12px] leading-tight lg:text-[14px] ${state === "todo" ? "text-ink-500" : "font-extrabold text-ink-900"}`}
            >
              {t(label)}
            </span>
            <span className="mt-0.5 text-[11px] leading-tight text-ink-500 lg:text-[12px]">
              {state === "now" ? t("customer.inProgress") : at ? clock(at) : ""}
            </span>
          </li>
        );
      })}
    </ol>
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
  const { restaurants } = useRestaurant();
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
  const dishes = new Map((menu.data?.items ?? []).map((m) => [m.id, m]));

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
  const itemCount = (o.items ?? []).reduce((n, i) => n + i.quantity, 0);
  const inStore = o.paymentMethod?.startsWith("pos_");
  const over = ["cancelled", "rejected"].includes(o.status);
  const address = o.deliveryAddress;

  return (
    <Screen wide>
      <PageHeader
        title={t("customer.orderDetails")}
        right={
          canPrintReceipt(o) ? (
            <button
              type="button"
              onClick={() => window.print()}
              aria-label={t("partner.printReceipt")}
              className="ml-2 flex h-11 shrink-0 items-center gap-2 rounded-full border-2 border-brand-600 bg-white px-3 text-[14px] font-extrabold text-brand-600 hover:bg-brand-50 active:opacity-80 sm:px-5"
            >
              <Ionicons name="print-outline" size={20} />
              <span className="hidden sm:inline">{t("partner.printReceipt")}</span>
            </button>
          ) : null
        }
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <Panel className="mb-3 lg:mb-5 lg:!p-7">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <h2 className="whitespace-nowrap text-[19px] font-extrabold text-ink-900 lg:text-[24px]">
                  #{o.orderNumber}
                </h2>
                <StatusPill status={o.status} />
              </div>
              <p className="mt-1 text-[13px] text-ink-500">{formatDateTime(o.placedAt)}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[20px] font-extrabold leading-tight text-ink-900 lg:text-[26px]">
                {formatMoney(o.totalPaise)}
              </p>
              <p className="text-[13px] text-ink-500">{itemsLabel(o, t)}</p>
            </div>
          </div>
          {over ? (
            o.cancelReason ? (
              <p className="mt-3 rounded-xl bg-red-50 p-3 text-[14px] text-red-800">
                {t("partner.reason", { cancelReason: o.cancelReason })}
              </p>
            ) : null
          ) : inStore ? null : (
            <Progress o={o} />
          )}
        </Panel>

        {o.customerNote ? (
          <div className="mb-3 flex items-start gap-3 rounded-[20px] border border-amber-200 bg-amber-50 p-4 lg:mb-5 lg:px-6">
            <Ionicons name="chatbox-ellipses-outline" size={22} color="#92400E" />
            <div className="min-w-0">
              <p className="text-[14px] font-extrabold text-amber-900">
                {t("partner.customerNote")}
              </p>
              <p className="text-[15px] text-amber-900">“{o.customerNote}”</p>
            </div>
          </div>
        ) : null}

        {/* a big screen: the dishes on the left, what to do next on the right */}
        <div className="lg:grid lg:grid-cols-[1.6fr_1fr] lg:items-start lg:gap-5">
          <Card title={t("partner.orderItems", { itemCount })}>
            {o.items?.map((i) => (
              <div key={i.id} className="border-b border-ink-100 py-3 first:pt-0">
                <div className="flex items-center gap-3">
                  <DishPhoto
                    dish={dishes.get(i.itemId) ?? { name: i.name }}
                    className="h-14 w-14 rounded-xl lg:h-16 lg:w-16"
                    width={64}
                  />
                  <p className="min-w-0 flex-1 text-[15px] font-bold leading-snug text-ink-900 lg:text-[16px]">
                    {i.name}
                    {i.variantName ? ` (${i.variantName})` : ""}
                    {i.addons?.length ? (
                      <span className="block text-[13px] font-normal text-ink-500">
                        + {i.addons.map((a) => `${a.name} ×${a.qty}`).join(", ")}
                      </span>
                    ) : null}
                    {i.note ? (
                      <span className="block text-[13px] font-normal italic text-amber-800">
                        “{i.note}”
                      </span>
                    ) : null}
                  </p>
                  <span className="shrink-0 rounded-lg bg-brand-50 px-2.5 py-1 text-[15px] font-extrabold text-brand-700">
                    ×{i.quantity}
                  </span>
                  <span className="min-w-[56px] shrink-0 text-right text-[15px] font-bold text-ink-900">
                    {formatMoney(i.lineTotalPaise)}
                  </span>
                </div>
              </div>
            ))}
            <View className="mt-3">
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
            <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-brand-50 px-4 py-3">
              <div>
                <p className="text-[16px] font-extrabold text-ink-900">
                  {t("partner.totalAmount")}
                </p>
                <p className="text-[12.5px] leading-snug text-ink-700">
                  {t(PAYMENT[o.paymentMethod] ?? PAYMENT.razorpay)}
                </p>
              </div>
              <p className="shrink-0 text-[22px] font-extrabold text-brand-700">
                {formatMoney(o.totalPaise)}
              </p>
            </div>
            {o.commission ? (
              <div className="mt-3 rounded-2xl border border-green-200 bg-green-50 px-4 py-3">
                <BillLine
                  label={t("partner.foodSoldThroughDeat")}
                  paise={o.commission.salesPaise}
                />
                <BillLine
                  label={t("partner.deatCommission", { value: o.commission.commissionBps / 100 })}
                  paise={-o.commission.commissionPaise}
                />
                <div className="mt-1 flex items-center justify-between gap-3">
                  <p className="text-[16px] font-extrabold text-ink-900">{t("partner.youGet")}</p>
                  <p className="text-[19px] font-extrabold text-green-800">
                    {formatMoney(o.commission.earnedPaise)}
                  </p>
                </div>
                {o.commission.final ? null : (
                  <p className="text-[12.5px] leading-snug text-ink-700">
                    {t("partner.addedOnceDelivered")}
                  </p>
                )}
              </div>
            ) : null}
          </Card>

          <div className="lg:flex lg:flex-col lg:gap-5">
            <Card title={t("partner.customer")}>
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-50">
                  <Ionicons name="person" size={20} color={BRAND} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[16px] font-extrabold leading-snug text-ink-900">
                    {address?.contactName ??
                      (inStore ? t("partner.inStoreSale") : t("partner.customer"))}
                  </p>
                  <p className="text-[14px] leading-snug text-ink-500">
                    {[address?.line1, address?.city].filter(Boolean).join(", ")}
                    {Number.isFinite(o.distanceM)
                      ? t("partner.km", { value: (o.distanceM / 1000).toFixed(1) })
                      : ""}
                  </p>
                </div>
                {phone && PHONE.test(phone) ? (
                  <a
                    href={`tel:${phone}`}
                    aria-label={t("partner.call", { phone })}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white active:opacity-80"
                  >
                    <Ionicons name="call" size={19} />
                  </a>
                ) : null}
              </div>
            </Card>

            {o.history?.length > 1 ? (
              <Card title={t("partner.whatHappened")}>
                <ol>
                  {o.history.map((h, i) => (
                    <li key={`${h.to}-${i}`} className="relative flex gap-3 pb-3 last:pb-0">
                      {i < o.history.length - 1 ? (
                        <span className="absolute bottom-0 left-[5px] top-3 w-0.5 bg-ink-100" />
                      ) : null}
                      <span className="relative mt-1 h-3 w-3 shrink-0 rounded-full bg-[#F28C28]" />
                      <p className="min-w-0 flex-1 text-[14px] leading-snug text-ink-900">
                        {t(`status.${h.to}`)}
                      </p>
                      <p className="shrink-0 text-[13px] text-ink-500">{clock(h.at)}</p>
                    </li>
                  ))}
                </ol>
              </Card>
            ) : null}

            {/* what to do next stays in reach at the bottom of a phone */}
            {next ? (
              <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2.5 border-t border-ink-100 bg-white px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 md:static md:mb-3 md:border-0 md:bg-transparent md:p-0 lg:order-first lg:mb-0">
                {o.status === "placed" ? (
                  <View className="flex-1">
                    <BigButton
                      title={t("partner.reject")}
                      variant="outline"
                      disabled={change.isPending}
                      onPress={() => setRejecting(true)}
                    />
                  </View>
                ) : null}
                <View className="flex-1">
                  <BigButton
                    title={o.status === "placed" ? t("partner.acceptOrder") : t(next.label)}
                    loading={change.isPending}
                    onPress={() => change.mutate({ orderId: id, status: next.to })}
                  />
                </View>
              </div>
            ) : (
              <p className="mb-3 rounded-2xl bg-white p-4 text-center text-[14px] text-ink-700 lg:order-first lg:mb-0">
                {o.status === "ready" || o.status === "driver_assigned"
                  ? t("partner.waitingForTheDeliveryPartnerTo")
                  : t("partner.noActionNeededForThisOrder")}
              </p>
            )}
            {CAN_GO_WRONG.includes(o.status) ? (
              // Only the DEat team can cancel an order that was already accepted.
              <Pressable
                accessibilityRole="button"
                href="/support"
                className="items-center py-2 active:opacity-60"
              >
                <Text className="text-center text-[14px] font-bold text-brand-600">
                  {t("partner.cannotCompleteThisOrderContactDeat")}
                </Text>
              </Pressable>
            ) : null}
          </div>
        </div>
        {next ? <div className="h-20 md:hidden" /> : null}
        {canPrintReceipt(o) ? (
          <Receipt order={o} restaurant={restaurants.find((r) => r.id === restaurantId)} />
        ) : null}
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
