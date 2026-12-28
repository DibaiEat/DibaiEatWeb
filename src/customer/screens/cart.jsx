"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { Link, router } from "@/native/router";
import { useState } from "react";
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "@/native";
import { RED, VegMark } from "@/customer/components/home-parts";
import { AreaHeader } from "@/customer/components/home-ui";
import {
  AddressOption,
  Bill,
  BottomCta,
  SavingBanner,
  Section,
  SectionTitle,
  TwoColumns,
} from "@/customer/components/checkout-ui";
import { Button, Loading, Screen, errorText } from "@/customer/components/ui";
import { Stage, STAGE_RED } from "@/customer/components/stage";
import { formatAddress } from "@/customer/lib/addresses";
import { foodEmoji } from "@/customer/lib/emoji";
import { foodImage } from "@/customer/lib/food-images";
import { formatMoney, ratingCountLabel } from "@/customer/lib/format";
import { useCartDetails, useCheckout } from "@/customer/lib/use-checkout";
import { selectCount, selectDisplayTotal, useCart } from "@/customer/state/cart";
import { useSignedIn } from "@/customer/state/auth";
import { loginHref } from "@/customer/lib/api";

const COUPON = /^[A-Za-z0-9]{3,20}$/;

function Thumb({ dish, name }) {
  const art = foodImage(name, { veg: dish?.isVeg });
  return dish?.imageUrl ? (
    <Image
      source={{ uri: dish.imageUrl }}
      style={{ width: 92, height: 80 }}
      className="rounded-2xl bg-ink-100"
      resizeMode="cover"
      accessibilityIgnoresInvertColors
    />
  ) : (
    <View
      className="items-center justify-center rounded-2xl bg-brand-50"
      style={{ width: 92, height: 80 }}
    >
      {art ? (
        <Image
          source={art}
          style={{ width: 70, height: 56 }}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
      ) : (
        <Text style={{ fontSize: 34 }}>{foodEmoji(name)}</Text>
      )}
    </View>
  );
}

function Stepper({ value, onChange, label }) {
  const t = useT();
  return (
    <View className="flex-row items-center rounded-xl border border-brand-600 bg-white">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("customer.removeOneLabel", { label })}
        onPress={() => onChange(value - 1)}
        hitSlop={6}
        className="px-3 py-2 active:opacity-70"
      >
        <Ionicons name="remove" size={20} color="#B3191E" />
      </Pressable>
      <Text className="min-w-[26px] text-center text-[16px] font-extrabold text-ink-900">
        {value}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("customer.addOneMoreLabel", { label })}
        onPress={() => onChange(value + 1)}
        hitSlop={6}
        className="px-3 py-2 active:opacity-70"
      >
        <Ionicons name="add" size={20} color="#B3191E" />
      </Pressable>
    </View>
  );
}

function CartLine({ line, dish, onChange }) {
  const t = useT();
  const asListed = dish && !line.variantId && !line.addons?.length;
  const off =
    asListed && Number.isFinite(dish.mrpPaise) && dish.mrpPaise > line.unitPricePaise
      ? Math.floor(((dish.mrpPaise - line.unitPricePaise) * 100) / dish.mrpPaise)
      : 0;
  const extras = [
    line.variantName,
    ...(line.addons ?? []).map((a) => (a.quantity > 1 ? `${a.name} \u00D7${a.quantity}` : a.name)),
  ].filter(Boolean);
  return (
    <View className="flex-row border-b border-ink-100 py-3">
      <Thumb dish={dish} name={line.name} />
      <View className="ml-3 flex-1">
        <View className="flex-row items-start">
          <VegMark veg={dish?.isVeg} />
          <Text className="flex-1 text-[16px] font-extrabold text-ink-900" numberOfLines={2}>
            {line.name}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("customer.removeName", { name: line.name })}
            onPress={() => onChange(0)}
            hitSlop={8}
            className="ml-2 active:opacity-60"
          >
            <Ionicons name="trash-outline" size={20} color="#1B1B1F" />
          </Pressable>
        </View>
        {extras.length ? (
          <Text className="mt-0.5 text-[12.5px] leading-[17px] text-ink-700" numberOfLines={2}>
            {extras.join(" \u2022 ")}
          </Text>
        ) : dish?.description ? (
          <Text className="mt-0.5 text-[12.5px] leading-[17px] text-ink-700" numberOfLines={2}>
            {dish.description}
          </Text>
        ) : null}
        {line.note ? (
          <Text className="text-[12px] italic text-ink-500" numberOfLines={3}>
            {"\u201C"}
            {line.note}
            {"\u201D"}
          </Text>
        ) : null}
        <View className="mt-2 flex-row flex-wrap items-center justify-between gap-2">
          <View
            className="flex-row flex-wrap items-center"
            style={{ flexGrow: 1, flexShrink: 1, flexBasis: 72 }}
          >
            <Text className="mr-1.5 text-[16px] font-extrabold text-ink-900">
              {formatMoney(line.unitPricePaise)}
            </Text>
            {off > 0 ? (
              <>
                <Text className="mr-1.5 text-[12.5px] text-ink-300 line-through">
                  {formatMoney(dish.mrpPaise)}
                </Text>
                <View className="rounded-full bg-brand-50 px-2 py-0.5">
                  <Text className="text-[11px] font-extrabold text-brand-600">
                    {t("customer.percentPercentOff", { percent: off })}
                  </Text>
                </View>
              </>
            ) : null}
          </View>
          <Stepper value={line.quantity} onChange={onChange} label={line.name} />
        </View>
      </View>
    </View>
  );
}

/** Step 1 of the order: review the dishes, add a coupon, see the bill, then go on to Checkout. */
export default function Cart() {
  const t = useT();
  const { width, fontScale } = useWindowDimensions();
  const narrow = width / fontScale < 350;
  const c = useCheckout();
  const signedIn = useSignedIn();
  const count = useCart(selectCount);
  const itemsTotal = useCart(selectDisplayTotal);
  const setQuantity = useCart((s) => s.setQuantity);
  const setAddress = useCart((s) => s.setAddress);
  const note = useCart((s) => s.note);
  const setNote = useCart((s) => s.setNote);
  const setCoupon = useCart((s) => s.setCoupon);
  const clear = useCart((s) => s.clear);
  const details = useCartDetails(c.restaurant?.id, c.lines, c.q);
  const [couponInput, setCouponInput] = useState("");
  const [changing, setChanging] = useState(false);
  const [noting, setNoting] = useState(false);
  const r = details.restaurant;
  const currency = c.q?.currency;

  if (c.lines.length === 0) {
    return (
      <Screen padded={false}>
        <AreaHeader back showArea={false} />
        <Stage
          art="bag"
          beside={["burger", "fries"]}
          title={t("customer.yourCartIsEmpty")}
          text={t("customer.addSomethingTastyFromARestaurant")}
        >
          <Link href="/restaurants" replace className={STAGE_RED}>
            {t("customer.browseRestaurants")}
          </Link>
        </Stage>
      </Screen>
    );
  }
  if (c.addresses.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );

  function applyCoupon() {
    const code = couponInput.trim().toUpperCase();
    if (!COUPON.test(code)) return c.setCouponError(t("customer.enterAValidCouponCode"));
    c.setCouponError(null);
    setCoupon(code);
  }

  const hasRating = r && r.rating !== null && r.rating !== undefined && r.ratingCount > 0;
  const quoteProblem =
    c.quote.isError && !c.quote.error?.code?.startsWith("coupon_")
      ? errorText(c.quote.error)
      : null;

  return (
    <Screen padded={false}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerClassName="pb-[130px] lg:pb-10"
      >
        <AreaHeader
          back
          showArea={false}
          title={t("customer.yourCart")}
          art="bag"
          subtitle={t("customer.reviewYourItemsAndPlaceYour")}
          right={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("customer.clearCart")}
              onPress={() => clear()}
              hitSlop={8}
              className="flex-row items-center active:opacity-70"
            >
              <Ionicons name="trash-outline" size={18} color="#B3191E" />
              <Text className="ml-1 text-[14px] font-bold text-brand-600">
                {t("customer.clearCart2")}
              </Text>
            </Pressable>
          }
        />

        <TwoColumns
          side={
            <>
              {/* ---- coupon ---- */}
              <Section>
                <SectionTitle
                  icon="pricetags"
                  title={t("customer.applyOffers")}
                  action={
                    <Pressable
                      accessibilityRole="button"
                      href="/coupons"
                      hitSlop={8}
                      className="flex-row items-center active:opacity-70"
                    >
                      <Text className="text-[13.5px] font-extrabold text-brand-600">
                        {t("customer.viewAllOffers")}
                      </Text>
                    </Pressable>
                  }
                />
                {c.coupon && c.q?.coupon ? (
                  <View className="flex-row items-center rounded-2xl bg-green-100 px-3.5 py-3">
                    <Ionicons name="pricetag" size={24} color="#2E9E4F" />
                    <View className="ml-3 flex-1">
                      <Text className="text-[17px] font-black text-green-700">
                        {c.q.coupon.code}
                      </Text>
                      <Text className="text-[13px] text-green-700">
                        {t("customer.youSaveAmount", {
                          amount: formatMoney(c.q.coupon.discountPaise, currency),
                        })}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setCoupon(null);
                        setCouponInput("");
                      }}
                      hitSlop={8}
                      className="active:opacity-70"
                    >
                      <Text className="text-[14px] font-extrabold text-brand-600">
                        {t("customer.remove")}
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  <View>
                    <View className="flex-row items-center rounded-2xl bg-brand-50 py-2.5 pl-3.5 pr-2.5">
                      <Ionicons name="pricetag-outline" size={26} color="#B3191E" />
                      <TextInput
                        value={couponInput}
                        onChangeText={(value) => {
                          setCouponInput(value);
                          c.setCouponError(null);
                        }}
                        placeholder={t(narrow ? "customer.couponCode" : "customer.haveACouponCode")}
                        placeholderTextColor="#6B6B76"
                        autoCapitalize="characters"
                        autoCorrect={false}
                        maxLength={20}
                        accessibilityLabel={t("customer.couponCode")}
                        onSubmitEditing={applyCoupon}
                        className="mx-3 min-w-0 flex-1 py-1.5 text-[15px] font-bold text-ink-900"
                        style={Platform.OS === "web" ? { outlineStyle: "none" } : undefined}
                      />
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t("customer.applyCoupon")}
                        onPress={applyCoupon}
                        className="rounded-xl bg-brand-600 px-5 py-2.5 active:opacity-80"
                      >
                        <Text className="text-[15px] font-extrabold text-white">
                          {t("customer.apply")}
                        </Text>
                      </Pressable>
                    </View>
                    {c.couponError ? (
                      <Text className="mt-1.5 text-[13px] text-red-600">{c.couponError}</Text>
                    ) : null}
                  </View>
                )}
              </Section>

              {/* ---- bill ---- */}
              <Section>
                <SectionTitle icon="receipt-outline" title={t("customer.billDetails")} />
                {c.quote.isLoading ? (
                  <Loading />
                ) : quoteProblem ? (
                  <Text className="rounded-xl bg-red-50 p-3 text-red-700">{quoteProblem}</Text>
                ) : c.q ? (
                  <>
                    <Bill q={c.q} count={count} currency={currency} />
                    <SavingBanner paise={details.savingsPaise} />
                  </>
                ) : (
                  <Text className="text-[14px] text-ink-700">
                    {t(signedIn ? "customer.chooseADeliveryAddressToSee" : "web.billAfterSignIn")}
                  </Text>
                )}
              </Section>

              {/* The button always says the next step, so nobody is left with a grey one. */}
              {!signedIn ? (
                <BottomCta
                  label={t("web.signInToOrder")}
                  amount={formatMoney(itemsTotal)}
                  onPress={() => router.push(loginHref("/cart"))}
                />
              ) : !c.addressId ? (
                <BottomCta
                  label={t("customer.addAnAddress")}
                  amount={formatMoney(itemsTotal)}
                  onPress={() => router.push("/addresses/new")}
                />
              ) : (
                <BottomCta
                  label={t("customer.proceedToCheckout")}
                  amount={c.q ? formatMoney(c.q.breakdown.total, currency) : null}
                  disabled={!c.q || c.quote.isFetching}
                  onPress={() => router.push("/checkout")}
                />
              )}
            </>
          }
        >
          {/* ---- the restaurant ---- */}
          <Pressable
            accessibilityRole="button"
            onPress={() => c.restaurant && router.push(`/restaurant/${c.restaurant.id}`)}
            className="active:opacity-90"
          >
            <Section className="flex-row flex-wrap items-center gap-2">
              <View
                className="flex-row items-center"
                style={{ flexGrow: 1, flexShrink: 1, flexBasis: 180 }}
              >
                {r?.logoUrl ? (
                  <Image
                    source={{ uri: r.logoUrl }}
                    style={{ width: 62, height: 62 }}
                    className="rounded-2xl bg-ink-100"
                    accessibilityIgnoresInvertColors
                  />
                ) : (
                  <View
                    className="items-center justify-center rounded-2xl bg-brand-600"
                    style={{ width: 62, height: 62 }}
                  >
                    <Text className="text-[30px] font-black text-white">
                      {(r?.name ?? c.restaurant?.name ?? "D")[0]}
                    </Text>
                  </View>
                )}
                <View className="ml-3 flex-1">
                  <View className="flex-row flex-wrap items-center">
                    <Text
                      className="mr-2 text-[17px] font-black leading-[21px] text-ink-900"
                      numberOfLines={5}
                    >
                      {r?.name ?? c.restaurant?.name}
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
                    <Text className="text-[13px] text-ink-700">
                      {r.cuisines.slice(0, 3).join(" \u00B7 ")}
                    </Text>
                  ) : null}
                  {hasRating ? (
                    <View className="mt-0.5 flex-row items-center">
                      <Ionicons name="star" size={15} color="#F5A623" />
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
              {details.eta ? (
                <View className="flex-row items-center rounded-2xl bg-brand-50 px-2 py-2">
                  <Ionicons name="time-outline" size={18} color="#E8590C" />
                  <View className="ml-1.5">
                    <Text className="text-[13px] font-extrabold text-ink-900">{details.eta}</Text>
                    <Text className="text-[11px] text-ink-700">{t("customer.deliveryTime")}</Text>
                  </View>
                </View>
              ) : null}
            </Section>
          </Pressable>

          {/* ---- the dishes ---- */}
          <Section>
            {c.lines.map((l) => (
              <CartLine
                key={l.key}
                line={l}
                dish={details.dish(l.itemId)}
                onChange={(n) => setQuantity(l.key, n)}
              />
            ))}
            <Pressable
              accessibilityRole="button"
              onPress={() => (c.restaurant ? router.push(`/restaurant/${c.restaurant.id}`) : null)}
              className="mt-1 flex-row items-center rounded-2xl bg-brand-50 px-3.5 py-3.5 active:opacity-80"
            >
              <Ionicons name="add-circle-outline" size={24} color="#B3191E" />
              <Text className="ml-2 flex-1 text-[15px] font-extrabold text-brand-600">
                {t("customer.addMoreItems")}
              </Text>
              <Text className="text-[14px] font-extrabold text-brand-600">
                {t("customer.browseMenu")}
              </Text>
            </Pressable>
          </Section>

          {/* ---- delivery address ---- */}
          <Section>
            <View className="flex-row items-center">
              <Ionicons name="location" size={26} color={RED} />
              <View className="ml-3 flex-1">
                <Text className="text-[16px] font-black text-ink-900">
                  {t("customer.deliveryTo")}
                </Text>
                {c.address ? (
                  <>
                    <Text className="text-[14.5px] font-semibold text-ink-900" numberOfLines={4}>
                      {formatAddress(c.address)}
                    </Text>
                    {c.address.landmark ? (
                      <Text className="text-[12.5px] text-ink-700" numberOfLines={2}>
                        {c.address.landmark}
                      </Text>
                    ) : null}
                  </>
                ) : (
                  <Text className="text-[14px] text-ink-700">{t("customer.noAddressYet")}</Text>
                )}
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  c.list.length ? setChanging((v) => !v) : router.push("/addresses/new")
                }
                className="rounded-2xl bg-brand-50 px-4 py-2.5 active:opacity-80"
              >
                <Text className="text-[14px] font-extrabold text-brand-600">
                  {c.list.length ? t("customer.change") : t("customer.add")}
                </Text>
              </Pressable>
            </View>
            {changing ? (
              <View className="mt-3">
                {c.list.map((a) => (
                  <AddressOption
                    key={a.id}
                    address={a}
                    selected={a.id === c.addressId}
                    onPress={() => {
                      setAddress(a.id);
                      setChanging(false);
                    }}
                  />
                ))}
              </View>
            ) : null}
          </Section>

          {/* ---- instructions ---- */}
          <Section>
            <Pressable
              accessibilityRole="button"
              onPress={() => setNoting((v) => !v)}
              className="flex-row items-center active:opacity-80"
            >
              <Ionicons name="bicycle-outline" size={26} color={RED} />
              <Text className="ml-3 flex-1 text-[16px] font-black text-ink-900">
                {t("customer.deliveryInstructions")}{" "}
                <Text className="font-medium text-ink-700">
                  {t("customer.optional")}
                  {note.trim() ? " \u2713" : ""}
                </Text>
              </Text>
              <Ionicons name={noting ? "chevron-up" : "chevron-down"} size={20} color="#1B1B1F" />
            </Pressable>
            {noting ? (
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder={t("customer.eGLeaveAtTheDoor")}
                placeholderTextColor="#6B6B76"
                maxLength={300}
                multiline
                accessibilityLabel={t("customer.deliveryInstructions2")}
                className="mt-3 min-h-[52px] rounded-xl border border-ink-100 bg-white px-3 py-2.5 text-[14px] text-ink-900"
              />
            ) : null}
          </Section>
        </TwoColumns>
      </ScrollView>
    </Screen>
  );
}
