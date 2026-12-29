"use client";

import { BoldIn } from "@/customer/components/bold-in";
import { useT } from "@/core/i18n";
import { MapView } from "@/core/map";
import { Ionicons } from "@/native/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "@/native/router";
import {
  Alert,
  Image,
  Linking,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "@/native";
import { cancelOrder, getOrder, getOrderReviews, payOrder } from "@/customer/api/endpoints";
import { Bill, Section, SectionTitle } from "@/customer/components/checkout-ui";
import { VegMark } from "@/customer/components/home-parts";
import { AreaHeader, Promotions } from "@/customer/components/home-ui";
import { OrderTracker } from "@/customer/components/order-ui";
import { Button, ErrorState, Loading, Screen, errorText } from "@/customer/components/ui";
import { foodEmoji } from "@/customer/lib/emoji";
import { RestaurantPhoto } from "@/customer/components/restaurant-photo";
import { foodImage } from "@/customer/lib/food-images";
import {
  ACTIVE_STATUSES,
  CANCELLABLE_STATUSES,
  formatDateTime,
  formatMoney,
  ratingCountLabel,
  vehicleText,
} from "@/customer/lib/format";
import {
  HEADLINE,
  addressLine,
  distanceText,
  isAwaitingPayment,
  isClosed,
  mapPoints,
  isUnanswered,
  orderEta,
  riderInfo,
} from "@/customer/lib/orders";
import { openPaymentPage } from "@/customer/lib/payment";
import { useCartDetails } from "@/customer/lib/use-checkout";
import { isDialablePhone } from "@/shared/links";

/** What stands on the table beside the title, by the state of the order. */
const ART = {
  placed: "choose",
  accepted: "cook",
  preparing: "cook",
  ready: "cook",
  picked_up: "scooter",
  driver_assigned: "scooter",
  cancelled: "support",
  rejected: "support",
};

const MAP_COLORS = { restaurant: "#D9430F", home: "#1B1B1F", rider: "#15803D" };

const THUMB = "h-[50px] w-[60px] shrink-0 rounded-xl min-[360px]:h-14 min-[360px]:w-[70px]";

function Thumb({ dish, name }) {
  const art = foodImage(name, { veg: dish?.isVeg });
  return dish?.imageUrl ? (
    <Image
      source={{ uri: dish.imageUrl }}
      className={`${THUMB} bg-ink-100`}
      resizeMode="cover"
      accessibilityIgnoresInvertColors
    />
  ) : (
    <View className={`${THUMB} items-center justify-center bg-brand-50`}>
      {art ? (
        <Image
          source={art}
          style={{ width: 52, height: 40 }}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
      ) : (
        <Text style={{ fontSize: 26 }}>{foodEmoji(name)}</Text>
      )}
    </View>
  );
}

export default function OrderScreen() {
  const t = useT();
  const { width, fontScale } = useWindowDimensions();
  const narrow = width / fontScale < 430; // time and address under each other
  const { id } = useLocalSearchParams();
  const queryClient = useQueryClient();

  const order = useQuery({
    queryKey: ["order", id],
    queryFn: () => getOrder(id),
    // Live-ish tracking: poll while the order is still active.
    refetchInterval: (query) =>
      ACTIVE_STATUSES.includes(query.state.data?.order?.status) ? 5000 : false,
  });
  const o = order.data?.order;
  const details = useCartDetails(o?.restaurantId, [], null);

  const delivered = o?.status === "delivered";
  const mine = useQuery({
    queryKey: ["reviews", id],
    queryFn: () => getOrderReviews(id),
    enabled: delivered,
  });
  const rated = (mine.data?.reviews ?? []).length > 0;

  const cancel = useMutation({
    mutationFn: () => cancelOrder(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["order", id] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
    onError: (e) => Alert.alert(t("customer.couldNotCancel"), errorText(e)),
  });

  // (Re)open the secure Razorpay page. The order only becomes "paid" when the server hears from
  // Razorpay; this app can never mark it paid.
  const pay = useMutation({
    mutationFn: () => payOrder(id),
    onSuccess: ({ order: updated }) => {
      queryClient.setQueryData(["order", id], { order: updated });
      if (updated.payment?.url) openPaymentPage(updated.payment.url);
    },
    onError: (e) => Alert.alert(t("customer.couldNotStartThePayment"), errorText(e)),
  });

  if (order.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (order.isError)
    return (
      <Screen>
        <ErrorState error={order.error} onRetry={order.refetch} />
      </Screen>
    );

  const closed = isClosed(o.status);
  const active = ACTIVE_STATUSES.includes(o.status);
  const canCancel = CANCELLABLE_STATUSES.includes(o.status);
  const awaitingPayment = isAwaitingPayment(o);
  const rider = active ? riderInfo(o) : null;
  const eta = orderEta(o);
  const unanswered = isUnanswered(o);
  const points = active && !awaitingPayment ? mapPoints(o, t) : [];
  const r = details.restaurant;
  const hasRating = r && r.rating !== null && r.rating !== undefined && r.ratingCount > 0;
  // Shown as soon as the restaurant has saved its phone number (restaurant panel, or the admin panel).
  const canCall = isDialablePhone(o.restaurant?.phone);
  const count = o.items?.reduce((n, i) => n + i.quantity, 0) ?? 0;
  const paidWith =
    o.paymentMethod === "cod"
      ? t("subs.cod")
      : o.paymentMethod === "wallet"
        ? t("customer.wallet")
        : t("customer.online");
  const bill = {
    breakdown: {
      subtotal: o.subtotalPaise,
      discount: o.discountPaise,
      deliveryFee: o.deliveryFeePaise,
      tax: o.taxPaise,
      total: o.totalPaise,
    },
  };

  return (
    <Screen padded={false}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 32 }}
      >
        <AreaHeader
          back
          showArea={false}
          title={t(
            awaitingPayment
              ? "customer.waitingForYourPayment"
              : (HEADLINE[o.status] ?? "customer.yourOrder"),
          )}
          art={ART[o.status] ?? "bag"}
          subtitle={
            <BoldIn
              id={
                delivered
                  ? "customer.thankYouForOrderingFromValue"
                  : closed
                    ? "customer.yourOrderFromValueDidNot"
                    : "customer.yourOrderFromValue"
              }
              value={o.restaurant?.name}
              className="font-extrabold text-ink-900"
            />
          }
        />

        <View className="xl:grid xl:grid-cols-2 xl:items-start">
          <View>
            {/* ---- number and time ---- */}
            <View className="flex-row items-center gap-3 px-5 pb-4">
              <View
                className={`h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                  closed ? "bg-red-600" : awaitingPayment ? "bg-amber-500" : "bg-green-600"
                }`}
              >
                <Ionicons
                  name={closed ? "close" : awaitingPayment ? "time" : "checkmark"}
                  size={26}
                  color="#fff"
                />
              </View>
              {/* the time stands under the number on a phone, beside it on a big screen */}
              <View className="min-w-0 items-start gap-1 md:flex-row md:items-center md:gap-3">
                <View className="rounded-full bg-white px-3.5 py-2 shadow-[0_6px_16px_rgba(120,40,10,.08)] md:px-4 md:py-2.5">
                  <Text className="text-[clamp(12.5px,3.9vw,14px)] text-ink-900">
                    {t("customer.orderId2")}{" "}
                    <Text className="font-extrabold text-brand-600" selectable>
                      #{o.orderNumber}
                    </Text>
                  </Text>
                </View>
                <Text className="px-3.5 text-[13px] text-ink-700 md:px-0">
                  {formatDateTime(o.placedAt)}
                </Text>
              </View>
            </View>

            {awaitingPayment ? (
              <Section className="border border-amber-400">
                <Text className="font-extrabold text-ink-900">{t("customer.paymentPending")}</Text>
                <Text className="mb-3 mt-1 text-ink-700">
                  {t("customer.payNowToConfirmYourOrder")}
                </Text>
                <Button
                  title={t("customer.payNow")}
                  loading={pay.isPending}
                  onPress={() => pay.mutate()}
                />
              </Section>
            ) : null}
            {o.paymentStatus === "refunded" ? (
              <Text className="mx-4 mb-3 rounded-xl bg-green-50 p-3 text-green-800">
                {t("customer.amountWasRefundedToYourDeat", {
                  amount: formatMoney(o.totalPaise),
                })}
              </Text>
            ) : null}
            {closed && o.cancelReason ? (
              <Text className="mx-4 mb-3 rounded-xl bg-red-50 p-3 text-red-700">
                {t("customer.reason")} {o.cancelReason}
              </Text>
            ) : null}

            {/* ---- estimate + address ---- */}
            <Section className={narrow ? "" : "flex-row items-center"}>
              {(eta || unanswered) && !awaitingPayment ? (
                <View
                  className={`flex-row items-center ${narrow ? "mb-3 border-b border-ink-100 pb-3" : "mr-2 flex-1 border-r border-ink-100 pr-2"}`}
                >
                  <Ionicons name="bicycle-outline" size={38} color="#B3191E" />
                  <View className="ml-2.5 flex-1">
                    <Text className="text-[13px] text-ink-900">
                      {t("customer.estimatedDelivery")}
                    </Text>
                    <Text
                      className={`font-black text-brand-700 ${eta ? "text-[22px]" : "text-[15px]"}`}
                    >
                      {eta ?? t("customer.waitingForTheRestaurant")}
                    </Text>
                  </View>
                </View>
              ) : null}
              <View className={`flex-row items-center ${narrow ? "" : "flex-1"}`}>
                <Ionicons name="location" size={28} color="#D8201C" />
                <View className="ml-2 flex-1">
                  <Text className="text-[13px] text-ink-900">{t("customer.deliveringTo")}</Text>
                  <Text className="text-[14px] font-extrabold text-ink-900" numberOfLines={7}>
                    {addressLine(o.deliveryAddress, t)}
                  </Text>
                </View>
              </View>
            </Section>

            {/* ---- tracker ---- */}
            {closed || awaitingPayment ? null : (
              <Section>
                <SectionTitle
                  icon="time-outline"
                  title={t("customer.trackYourOrder")}
                  action={
                    active ? (
                      <View className="ml-1.5 shrink-0 flex-row items-center rounded-full bg-green-100 px-2 py-1 min-[360px]:px-3">
                        <View className="mr-1.5 h-2 w-2 rounded-full bg-green-600" />
                        <Text className="!whitespace-nowrap text-[clamp(11px,3.4vw,12.5px)] font-bold text-green-700">
                          {t("customer.liveUpdates")}
                        </Text>
                      </View>
                    ) : null
                  }
                />
                <OrderTracker status={o.status} history={o.history} placedAt={o.placedAt} />
                {points.length > 1 ? (
                  <View className="mt-4 overflow-hidden rounded-2xl">
                    <MapView markers={points} height={230} />
                  </View>
                ) : null}
                {points.length > 1 ? (
                  <View className="mt-2 flex-row flex-wrap">
                    {points.map((p) => (
                      <View key={p.id} className="mr-4 flex-row items-center">
                        <View
                          className="mr-1.5 h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: MAP_COLORS[p.kind] }}
                        />
                        <Text className="text-[12.5px] text-ink-700">{p.label}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </Section>
            )}

            {/* ---- delivery partner and handover code ---- */}
            {o.delivery ? (
              <Section className="border border-brand-600">
                <Text className="text-[16px] font-extrabold text-ink-900">
                  {t("customer.yourDeliveryPartner")}
                </Text>
                <Text className="text-ink-700">
                  {o.delivery.driver.name}
                  {o.delivery.driver.vehicleType
                    ? ` \u2022 ${vehicleText(o.delivery.driver.vehicleType, t)}`
                    : ""}
                  {/* the number plate stays in one piece */}
                  {o.delivery.driver.vehicleNumber
                    ? ` ${o.delivery.driver.vehicleNumber.replaceAll(" ", "\u00A0")}`
                    : ""}
                </Text>
                {rider ? (
                  <View className="mt-3 flex-row items-center rounded-xl bg-surface p-3">
                    <Ionicons
                      name="navigate-circle-outline"
                      size={30}
                      color={rider.live ? "#2E9E4F" : "#6B6B76"}
                    />
                    <View className="ml-2.5 flex-1">
                      <Text className="text-[15px] font-extrabold text-ink-900">
                        {rider.km === null
                          ? t("customer.onTheMap")
                          : t("customer.aboutDistanceFromYou", {
                              distance: distanceText(rider.km),
                            })}
                      </Text>
                      <Text className="text-[12.5px] text-ink-700">
                        {rider.live
                          ? t("customer.liveLocation")
                          : t("customer.lastSeenMinutesMinAgo", { minutes: rider.minutesOld })}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => Linking.openURL(rider.mapUrl).catch(() => {})}
                      className="ml-2 shrink-0 flex-row items-center rounded-full border border-brand-600 bg-white px-3.5 py-2 active:opacity-70"
                    >
                      <Ionicons name="map-outline" size={17} color="#B3191E" />
                      <Text className="ml-1.5 text-[13.5px] font-extrabold text-brand-600">
                        {t("customer.map")}
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
                {o.delivery.code ? (
                  <View className="mt-3 items-center rounded-xl bg-brand-50 p-3">
                    <Text className="text-xs text-ink-500">{t("customer.deliveryCode")}</Text>
                    <Text className="text-3xl font-extrabold tracking-widest text-brand-700">
                      {o.delivery.code}
                    </Text>
                    <Text className="mt-1 text-center text-xs text-ink-500">
                      {t("customer.tellThisCodeToTheDelivery")}
                    </Text>
                  </View>
                ) : null}
              </Section>
            ) : null}
          </View>
          <View>
            {/* ---- restaurant ---- */}
            <Section className={`items-center gap-3 md:flex-row xl:flex-wrap ${canCall ? "" : "flex-row"}`}>
              <View className={`min-w-0 flex-row items-center ${canCall ? "w-full md:w-auto md:flex-1 xl:w-full xl:flex-none" : "flex-1"}`}>
                <RestaurantPhoto
                  restaurant={o.restaurant}
                  className="h-14 w-14 shrink-0 rounded-2xl md:h-[66px] md:w-[66px]"
                />
                <View className="ml-3 flex-1">
                  <View className="flex-row flex-wrap items-center gap-x-2 gap-y-1">
                    <Text
                      className="text-[clamp(15px,4.7vw,17px)] font-black leading-[21px] text-ink-900"
                      numberOfLines={4}
                    >
                      {o.restaurant?.name}
                    </Text>
                    {details.isPureVeg ? (
                      <View className="flex-row items-center rounded-full bg-green-100 px-2 py-0.5">
                        <Ionicons name="leaf" size={11} color="#2E9E4F" />
                        <Text className="ml-1 text-[11px] font-bold text-green-700">
                          {t("customer.pureVeg")}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  {r?.cuisines?.length ? (
                    <Text className="mt-1 text-[13px] text-ink-700" numberOfLines={3}>
                      {r.cuisines.slice(0, 3).join(" \u00B7 ")}
                    </Text>
                  ) : null}
                  {hasRating ? (
                    <View className="flex-row items-center">
                      <Ionicons name="star" size={14} color="#F5A623" />
                      <Text className="ml-1 text-[13px] font-semibold text-ink-900">
                        {Number(r.rating).toFixed(1)}{" "}
                        <Text className="font-normal text-ink-700">
                          {r.ratingCount === 1
                            ? t("customer.countRatingsOne")
                            : t("customer.countRatings", {
                                count: ratingCountLabel(r.ratingCount),
                              })}
                        </Text>
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
              <View
                className={`shrink-0 flex-row gap-2.5 ${canCall ? "w-full md:w-auto xl:w-full" : ""}`}
              >
                {canCall ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("customer.callTheRestaurant")}
                    onPress={() => Linking.openURL(`tel:${o.restaurant.phone}`)}
                    className="h-12 min-w-0 flex-1 flex-row items-center justify-center gap-2 rounded-full bg-brand-600 px-4 active:opacity-90 md:px-6"
                  >
                    <Ionicons name="call" size={19} color="#fff" />
                    <Text className="text-[14.5px] font-extrabold text-white">
                      {t("customer.callTheRestaurant")}
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("profile.support")}
                  href="/support"
                  className="h-12 w-12 shrink-0 items-center justify-center rounded-full border border-brand-600 active:opacity-70"
                >
                  <Ionicons name="chatbubble-ellipses-outline" size={22} color="#B3191E" />
                </Pressable>
              </View>
            </Section>

            {/* ---- order details ---- */}
            <Section>
              <SectionTitle
                icon="receipt-outline"
                title={t("customer.orderDetails")}
                action={
                  <View className="rounded-full bg-brand-50 px-3 py-1">
                    <Text className="text-[12.5px] font-bold text-brand-600">
                      {count} {count === 1 ? t("customer.item") : t("customer.items")}
                    </Text>
                  </View>
                }
              />
              {o.items?.map((i) => {
                const dish = i.itemId ? details.dish(i.itemId) : null;
                const extras = [
                  i.variantName,
                  ...(i.addons ?? []).map((a) => (a.qty > 1 ? `${a.name} \u00D7${a.qty}` : a.name)),
                ].filter(Boolean);
                return (
                  <View key={i.id} className="flex-row items-center py-2">
                    <Thumb dish={dish} name={i.name} />
                    <View className="ml-2.5 flex-1">
                      <View className="flex-row items-center">
                        <VegMark veg={dish?.isVeg} />
                        <Text className="flex-1 text-[15px] font-extrabold text-ink-900">
                          {i.name}
                        </Text>
                      </View>
                      <Text className="text-[13px] text-ink-700">
                        {formatMoney(i.unitPricePaise)} {"\u00D7"} {i.quantity}
                        {extras.length ? `  \u2022  ${extras.join(", ")}` : ""}
                      </Text>
                    </View>
                    <Text className="ml-2.5 shrink-0 !whitespace-nowrap text-[clamp(14.5px,4.6vw,16px)] font-extrabold text-ink-900">
                      {formatMoney(i.lineTotalPaise)}
                    </Text>
                  </View>
                );
              })}
              <View className="my-2 h-px bg-ink-100" />
              <Bill
                q={bill}
                count={count}
                totalLabel={
                  o.paymentStatus === "paid"
                    ? t("customer.totalPaidMethod", { method: paidWith })
                    : closed
                      ? t("customer.orderTotalMethod", { method: paidWith })
                      : t("customer.totalPayableMethod", { method: paidWith })
                }
                couponCode={o.couponCode}
              />
            </Section>

            {/* ---- actions ---- */}
            <View className="mx-4 mb-3 flex-row overflow-hidden rounded-2xl bg-brand-50">
              {canCancel ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    Alert.alert(t("customer.cancelOrder"), t("customer.thisCannotBeUndone"), [
                      { text: t("customer.keepOrder"), style: "cancel" },
                      {
                        text: t("customer.cancelOrder2"),
                        style: "destructive",
                        onPress: () => cancel.mutate(),
                      },
                    ])
                  }
                  disabled={cancel.isPending}
                  className="flex-1 flex-row items-center justify-center border-r border-brand-100 px-2 py-4 active:opacity-70"
                >
                  <Ionicons name="close-circle-outline" size={24} color="#B3191E" />
                  <Text className="ml-1.5 shrink text-[clamp(13px,4vw,14.5px)] font-bold text-ink-900">
                    {t("customer.cancelOrder3")}
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                href="/support"
                className="flex-1 flex-row items-center justify-center px-2 py-4 active:opacity-70"
              >
                <Ionicons name="headset-outline" size={24} color="#B3191E" />
                <Text className="ml-1.5 shrink text-[clamp(13px,4vw,14.5px)] font-bold text-ink-900">
                  {t("customer.helpSupport")}
                </Text>
              </Pressable>
            </View>

            {delivered ? (
              <View className="mx-4 mb-3">
                {rated ? (
                  <Text className="rounded-xl bg-green-50 p-3 text-green-800">
                    {t("rating.alreadyRated")}
                  </Text>
                ) : (
                  <Button
                    title={t("rating.rateOrder")}
                    onPress={() => router.push(`/rate/${id}`)}
                  />
                )}
              </View>
            ) : null}

            {active ? (
              <Promotions
                banners={[]}
                fallback={{
                  badge: t("customer.whileYouWait"),
                  headline: t("customer.exploreMore"),
                  subtitle: t("customer.browseTheMenuAgain"),
                  ctaLabel: t("customer.exploreMenu"),
                }}
                onPress={() => router.push(`/restaurant/${o.restaurantId}`)}
              />
            ) : null}
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}
