"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useQuery } from "@tanstack/react-query";
import { router } from "@/native/router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "@/native";
import { getCoupons } from "@/customer/api/endpoints";
import { AreaHeader } from "@/customer/components/home-ui";
import { EmptyState, ErrorState, Loading, Screen } from "@/customer/components/ui";
import { bestOffer, couponBadge, couponText } from "@/customer/lib/coupons";
import { formatDateTime } from "@/customer/lib/format";
import { useDeliveryArea } from "@/customer/lib/use-delivery-area";
import { useCart } from "@/customer/state/cart";

const CARD = {
  shadowColor: "#1B1B1F",
  shadowOpacity: 0.07,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 3,
};
const TINTS = [
  { bg: "#FDE6EA", fg: "#B3191E" },
  { bg: "#FFF3D6", fg: "#B26A00" },
  { bg: "#EEE8FB", fg: "#5B3FB5" },
  { bg: "#E4F6E8", fg: "#2E7D43" },
];
const FILTERS = [
  { key: "all", label: "customer.allOffers", icon: "pricetags-outline" },
  { key: "percent", label: "customer.percentOff", icon: "pricetag-outline" },
  { key: "flat", label: "customer.flatOff", icon: "cash-outline" },
];

/** "20%" is big, "\u20B91,000" a little smaller: the number always fits its coloured part. */
const bigText = (text) => {
  if (text.length <= 4) return "text-[26px]";
  return text.length <= 6 ? "text-[21px]" : "text-[16px]";
};

function CouponCard({ coupon, tint, onApply }) {
  const t = useT();
  const b = couponBadge(coupon);
  return (
    <View
      className="mx-4 mb-3 flex-row overflow-hidden rounded-2xl bg-white md:mx-0 md:mb-0"
      style={CARD}
    >
      <View
        className="w-[27%] min-w-[84px] max-w-[120px] items-center justify-center px-1 py-4"
        style={{ backgroundColor: tint.bg }}
      >
        <Text className="text-center text-[12px] font-extrabold" style={{ color: tint.fg }}>
          {t(b.top)}
        </Text>
        <Text
          className={`!whitespace-nowrap font-black leading-8 ${bigText(b.big)}`}
          style={{ color: tint.fg }}
        >
          {b.big}
        </Text>
        <Text className="text-center text-[13px] font-extrabold" style={{ color: tint.fg }}>
          {t(b.bottom)}
        </Text>
      </View>
      <View className="min-w-0 flex-1 px-3 py-3.5">
        <View className="max-w-full self-start rounded-lg border border-dashed border-brand-600 px-2.5 py-1">
          <Text className="break-all text-[clamp(14px,4.1vw,16px)] font-black text-ink-900">
            {coupon.code}
          </Text>
        </View>
        <Text className="mt-1.5 text-[13.5px] leading-[18px] text-ink-900">
          {coupon.description || couponText(coupon, t)}
        </Text>
        {coupon.description ? (
          <Text className="mt-0.5 text-[12.5px] text-ink-700">{couponText(coupon, t)}</Text>
        ) : null}
        {coupon.restaurant?.name ? (
          <Text className="mt-0.5 text-[12px] font-semibold text-brand-600">
            {t("customer.onlyAtName", { name: coupon.restaurant.name })}
          </Text>
        ) : null}
        <View className="mt-auto flex-row items-center justify-between pt-2">
          <Text className="min-w-0 flex-1 pr-2 text-[12px] text-ink-700">
            {coupon.endsAt
              ? t("customer.endsWhen", { when: formatDateTime(coupon.endsAt) })
              : ""}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("customer.applyCode", { code: coupon.code })}
            onPress={onApply}
            className="shrink-0 rounded-full bg-brand-600 px-5 py-2.5 active:opacity-80"
          >
            <Text className="text-[15px] font-extrabold text-white">{t("customer.apply")}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

/** The coupons the DEat team chose to show. "Apply" puts the code on the cart; the server checks it. */
export default function Coupons() {
  const t = useT();
  const { city } = useDeliveryArea();
  const [filter, setFilter] = useState("all");
  const cartRestaurantId = useCart((s) => s.restaurant?.id);
  const hasCart = useCart((s) => s.lines.length > 0);
  const setCoupon = useCart((s) => s.setCoupon);
  const coupons = useQuery({
    queryKey: ["coupons", cartRestaurantId ?? "all"],
    queryFn: () => getCoupons(cartRestaurantId),
  });

  function apply(code) {
    if (!hasCart) {
      return Alert.alert(t("customer.yourCartIsEmpty"), t("customer.addSomethingToYourCartFirst"), [
        { text: "OK", style: "cancel" },
        { text: t("customer.browseRestaurants"), onPress: () => router.push("/restaurants") },
      ]);
    }
    setCoupon(code);
    router.push("/cart");
  }

  const all = coupons.data?.coupons ?? [];
  const best = bestOffer(all);
  const shown = all.filter((c) => filter === "all" || c.discountType === filter);

  return (
    <Screen padded={false}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <AreaHeader
          back
          showArea={false}
          title={t("customer.couponsOffers")}
          art="ticket"
          subtitle={
            city
              ? t("customer.saveMoreOnYourFoodOrders", { city })
              : t("customer.saveMoreOnYourFoodOrders2")
          }
        />

        {best ? (
          <div className="relative mx-4 mb-5 overflow-hidden rounded-3xl bg-[linear-gradient(105deg,#7C0909_20%,#D8201C_62%,#FF7A2E)] px-5 py-5 md:mb-8 md:rounded-[32px] md:px-9 md:py-8">
            <img
              src="/art/gift.webp"
              alt=""
              className="page-art pointer-events-none absolute -right-3 bottom-2 h-[clamp(88px,30vw,120px)] w-[clamp(88px,30vw,120px)] object-contain md:right-[7%] md:top-3 md:h-[calc(100%-24px)] md:w-[230px]"
            />
            <Text className="text-[22px] font-black text-white md:text-[26px]">
              {t("customer.getUpTo")}
            </Text>
            <Text className="relative text-[clamp(35px,11.3vw,44px)] font-black leading-[1.3] text-yellow-300 md:text-[68px] md:leading-[84px]">
              {best.big} <Text className="text-white">{t("customer.off")}</Text>
            </Text>
            <Text className="pr-[clamp(76px,26vw,100px)] text-[15px] font-bold text-white md:text-[18px]">
              {t("customer.onYourFavouriteRestaurants")}
            </Text>
          </div>
        ) : null}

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
                className={`mr-2 items-center rounded-[20px] border px-5 py-3 md:flex-row md:gap-2 md:rounded-full md:px-7 md:py-3.5 ${
                  on ? "border-brand-600 bg-brand-600" : "border-ink-100 bg-white"
                }`}
              >
                <Ionicons name={f.icon} size={26} color={on ? "#fff" : "#1B1B1F"} />
                <Text
                  className={`mt-1 text-[13.5px] font-bold md:mt-0 md:text-[15px] ${on ? "text-white" : "text-ink-900"}`}
                >
                  {t(f.label)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View className="mb-2.5 flex-row items-center px-5">
          <Ionicons name="ticket-outline" size={26} color="#D92D20" />
          <Text className="lean ml-2 text-[21px] font-extrabold text-[#2A0F0A] md:text-[26px]">
            {t("customer.availableCoupons")}
          </Text>
        </View>

        {coupons.isLoading ? (
          <Loading />
        ) : coupons.isError ? (
          <ErrorState error={coupons.error} onRetry={coupons.refetch} />
        ) : shown.length === 0 ? (
          <EmptyState
            art="gift"
            title={t("customer.noCouponsRightNow")}
            message={t("customer.newOffersShowUpHereYou")}
          />
        ) : (
          <div className="md:grid md:grid-cols-2 md:gap-4 md:px-4 xl:grid-cols-3">
            {shown.map((c, i) => (
              <CouponCard
                key={c.code}
                coupon={c}
                tint={TINTS[i % TINTS.length]}
                onApply={() => apply(c.code)}
              />
            ))}
          </div>
        )}

        <View className="mb-2.5 mt-2 flex-row items-center px-5">
          <Ionicons name="gift-outline" size={26} color="#D92D20" />
          <Text className="lean ml-2 text-[21px] font-extrabold text-[#2A0F0A] md:text-[26px]">
            {t("customer.moreWaysToSave")}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          href={{ pathname: "/restaurants", params: { filter: "offers" } }}
          className="mx-4 flex-row items-center rounded-2xl bg-white p-4 active:opacity-80"
          style={CARD}
        >
          <Ionicons name="storefront-outline" size={32} color="#E8A317" />
          <View className="ml-3 flex-1">
            <Text className="text-[16px] font-extrabold text-ink-900">
              {t("customer.restaurantDeals")}
            </Text>
            <Text className="text-[13px] text-ink-700">
              {t("customer.restaurantsSellingDishesBelowTheirMrp")}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color="#1B1B1F" />
        </Pressable>
      </ScrollView>
    </Screen>
  );
}
