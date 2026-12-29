import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useRef, useState } from "react";
import { Alert, Image, Modal, Pressable, ScrollView, Text, TextInput, View } from "@/native";
import { useSafeAreaInsets } from "@/native/safe-area";
import { foodEmoji } from "@/customer/lib/emoji";
import { flyToCart } from "@/customer/lib/fly-to-cart";
import { foodImage } from "@/customer/lib/food-images";
import { formatMoney, ratingCountLabel } from "@/customer/lib/format";
import { useCart } from "@/customer/state/cart";
import { RED, useFavoriteDishes, VegMark } from "@/customer/components/home-parts";
import { Logo } from "@/customer/components/home-ui";
import { Sparks } from "@/customer/components/landing/section-head";
import { NutritionBox } from "@/customer/components/nutrition";

const INK = "#1B1B1F";

const LINE = "border-t border-[#EAD6D0]";
const ROUND =
  "h-[46px] w-[46px] items-center justify-center rounded-full border border-[#F6E3DD] bg-white shadow-[0_4px_12px_rgba(150,50,20,.12)] active:scale-95";

function SectionHead({ icon, title, hint }) {
  return (
    <View className={`mb-3 mt-4 flex-row items-center pt-4 ${LINE}`}>
      <Ionicons name={icon} size={25} color={RED} />
      <Text className="ml-3.5 text-[18px] font-extrabold text-ink-900 md:text-[19px]">{title}</Text>
      {hint ? <Text className="ml-2 text-[15px] text-ink-500 md:text-[16px]">{hint}</Text> : null}
    </View>
  );
}

/** The two yellow waves behind a dish that has no photo of its own. */
function PictureWaves() {
  return (
    <svg
      viewBox="0 0 526 238"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="absolute inset-0 h-full w-full"
    >
      <defs>
        <linearGradient id="dish-wave" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFCF5C" />
          <stop offset="1" stopColor="#FFE3A0" />
        </linearGradient>
      </defs>
      <path d="M0 186c62-14 92 26 152 52H0Z" fill="url(#dish-wave)" />
      <path d="M526 104c-46 82-104 78-150 92-32 10-52 24-78 42h228Z" fill="url(#dish-wave)" />
    </svg>
  );
}

/** The yellow corners of the red bar with the price. */
function BarWaves() {
  return (
    <svg
      viewBox="0 0 526 86"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="absolute inset-0 h-full w-full"
      fill="#FFB71C"
    >
      <path d="M0 56c30 16 62 12 92 13 28 2 44 10 66 17H0Z" />
      <path d="M526 64c-22 12-44 2-68 8-14 3-24 8-36 14h104Z" />
    </svg>
  );
}

/** - 1 + with round buttons. */
function Stepper({ value, onChange, min = 0, max }) {
  const t = useT();
  const round = "h-11 w-11 items-center justify-center rounded-full active:scale-90";
  return (
    <View className="flex-row items-center">
      <Pressable
        accessibilityLabel={t("common.decrease")}
        disabled={value <= min}
        onPress={() => onChange(value - 1)}
        className={`bg-[#FFD9D3] shadow-[0_2px_0_#F3BDB4] ${round}`}
      >
        <Ionicons name="remove" size={22} color={RED} />
      </Pressable>
      <Text
        key={value}
        className="w-[52px] animate-pop text-center text-[20px] font-extrabold text-ink-900"
      >
        {value}
      </Text>
      <Pressable
        accessibilityLabel={t("common.increase")}
        disabled={value >= max}
        onPress={() => onChange(value + 1)}
        className={`bg-cta shadow-[0_2px_0_#A91217] ${value >= max ? "opacity-50" : ""} ${round}`}
      >
        <Ionicons name="add" size={24} color="#fff" />
      </Pressable>
    </View>
  );
}

/**
 * Dish detail: photo, price, the option to choose (e.g. size), extras and quantity.
 * The price shown here is a convenience; the server recomputes it from the database.
 * Not shown because nothing backs them: "Bestseller", photo gallery, "save more" offer.
 */
export function ItemSheet({ item, restaurant, currency, eta, onClose }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const add = useCart((s) => s.add);
  const replaceWith = useCart((s) => s.replaceWith);
  const favorites = useFavoriteDishes();

  const variants = (item.variants ?? []).filter((v) => v.isAvailable);
  const [variantId, setVariantId] = useState(
    (variants.find((v) => v.isDefault) ?? variants[0])?.id ?? null,
  );
  const [extras, setExtras] = useState({}); // addonId -> quantity
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const picture = useRef(null);

  const variant = variants.find((v) => v.id === variantId);
  const addons = (item.addons ?? []).filter((a) => a.isAvailable);
  const chosen = addons.filter((a) => (extras[a.id] ?? 0) > 0);
  const unit =
    (variant?.pricePaise ?? item.pricePaise) +
    chosen.reduce((sum, a) => sum + a.pricePaise * extras[a.id], 0);
  const needsVariant = (item.variants ?? []).length > 0;
  const canAdd =
    item.isAvailable &&
    (!needsVariant || variant) &&
    (!Number.isInteger(item.stockQty) || item.stockQty > 0);

  // A listed MRP belongs to the dish's own price, so a discount is only shown for the base price.
  const hasMrp = !needsVariant && Number.isFinite(item.mrpPaise) && item.mrpPaise > item.pricePaise;
  const offPercent = hasMrp
    ? Math.floor(((item.mrpPaise - item.pricePaise) * 100) / item.mrpPaise)
    : 0;
  const extrasPaise = unit - (variant?.pricePaise ?? item.pricePaise);
  const mrpTotal = hasMrp ? (item.mrpPaise + extrasPaise) * quantity : 0;
  const savedPaise = hasMrp ? (item.mrpPaise - item.pricePaise) * quantity : 0;
  const art = foodImage(item.name, { veg: item.isVeg });

  function addToCart(e) {
    const button = e.currentTarget;
    const done = () => {
      flyToCart(button, { box: picture.current, emoji: foodEmoji(item.name) });
      onClose();
    };
    const line = {
      itemId: item.id,
      name: item.name,
      variantId: variant?.id ?? null,
      variantName: variant?.name ?? null,
      addons: chosen.map((a) => ({
        addonId: a.id,
        name: a.name,
        quantity: extras[a.id],
        pricePaise: a.pricePaise,
      })),
      note: note.trim() || null,
      quantity,
      unitPricePaise: unit,
    };
    if (add(restaurant, line)) return done();
    Alert.alert(t("customer.startANewCart"), t("customer.yourCartHasItemsFromAnother"), [
      { text: t("customer.keepCurrentCart"), style: "cancel" },
      {
        text: t("customer.startNewCart"),
        style: "destructive",
        onPress: () => {
          replaceWith(restaurant, line);
          done();
        },
      },
    ]);
  }

  const liked = favorites.has(item.id);

  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <View
        className="dish-sheet min-h-0 flex-1 bg-gradient-to-b from-white to-[#FFF5EF]"
        style={{ paddingTop: insets.top }}
      >
        <View className="flex-row items-center px-4 pb-2.5 pt-3 md:px-6">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("common.close")}
            onPress={onClose}
            hitSlop={8}
            className={ROUND}
          >
            <Ionicons name="arrow-back" size={24} color={INK} />
          </Pressable>
          <View className="flex-1 items-center">
            <Logo />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              liked ? t("customer.removeFromSavedItems") : t("customer.saveThisItem")
            }
            onPress={() => favorites.toggle(item.id)}
            hitSlop={8}
            className={ROUND}
          >
            <Ionicons name={liked ? "heart" : "heart-outline"} size={26} color={RED} />
          </Pressable>
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 14 }}
        >
          <View
            ref={picture}
            className="h-[220px] items-center justify-end overflow-hidden rounded-[30px] bg-[radial-gradient(circle_at_50%_55%,#FFF9EF,#FDEBCB)] md:h-[238px]"
          >
            {item.imageUrl ? (
              <Image
                source={{ uri: item.imageUrl }}
                style={{ width: "100%", height: "100%" }}
                resizeMode="cover"
                accessibilityIgnoresInvertColors
              />
            ) : (
              <>
                <PictureWaves />
                {art ? (
                  <Image
                    source={art}
                    className="page-art mb-1 h-[93%] w-[62%] object-bottom"
                    resizeMode="contain"
                    accessibilityIgnoresInvertColors
                  />
                ) : (
                  <Text style={{ fontSize: 110, marginBottom: 34 }}>{foodEmoji(item.name)}</Text>
                )}
                <Sparks className="right-[21%] top-[3%] !h-12 !w-12" />
              </>
            )}
            {typeof item.isVeg === "boolean" ? (
              <View className="absolute left-3.5 top-3.5 flex-row items-center rounded-xl bg-white px-2.5 py-1.5 shadow-[0_3px_10px_rgba(120,60,10,.14)]">
                <VegMark veg={item.isVeg} />
                <Text
                  className={`text-[14px] font-extrabold ${item.isVeg ? "text-green-700" : "text-red-700"}`}
                >
                  {item.isVeg ? t("customer.pureVeg") : t("customer.nonVeg")}
                </Text>
              </View>
            ) : null}
          </View>

          <View className="md:px-3.5">
            <View className="mt-4 flex-row items-start">
              <View className="flex-1 pr-3">
                <Text className="text-[28px] font-extrabold leading-[1.12] tracking-tight text-[#2A0F0A] md:text-[34px]">
                  {item.name}
                </Text>
                {item.description ? (
                  <Text className="mt-1 text-[16px] leading-6 text-ink-500 md:text-[18px]">
                    {item.description}
                  </Text>
                ) : null}
                {Number.isFinite(item.rating) && item.ratingCount > 0 ? (
                  <View className="mt-2 flex-row items-center">
                    <Ionicons name="star" size={17} color="#F5A623" />
                    <Text className="ml-1.5 text-[14px] font-extrabold text-ink-900">
                      {item.rating.toFixed(1)}
                    </Text>
                    <Text className="ml-1 text-[13px] text-ink-700">
                      {t("customer.countRatings", { count: ratingCountLabel(item.ratingCount) })}
                    </Text>
                  </View>
                ) : null}
              </View>
              <View className="items-end">
                <Text className="rounded-full bg-gradient-to-b from-[#FFE79A] to-[#FFD768] px-5 py-1.5 text-[25px] font-extrabold text-[#C90F14] shadow-[0_2px_0_#F0BC3E,0_10px_20px_rgba(255,190,50,.28)] md:px-6 md:text-[29px]">
                  {formatMoney(variant?.pricePaise ?? item.pricePaise, currency)}
                </Text>
                {hasMrp ? (
                  <View className="mt-2.5 flex-row items-center">
                    <Text className="text-[14px] text-ink-500 line-through">
                      {formatMoney(item.mrpPaise, currency)}
                    </Text>
                    {offPercent > 0 ? (
                      <Text className="ml-2 text-[14px] font-extrabold text-brand-600">
                        {t("customer.percentPercentOff", { percent: offPercent })}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
            </View>

            {eta ? (
              <View className="mt-3 flex-row items-center self-start rounded-full bg-[#FFE0DC] px-4 py-1.5">
                <Ionicons name="bicycle" size={24} color={RED} />
                <Text className="ml-2.5 text-[16px] font-extrabold text-[#8E1014]">{eta}</Text>
              </View>
            ) : null}

            <NutritionBox nutrition={item.nutrition} />

            {needsVariant ? (
              <>
                <SectionHead icon="layers-outline" title={t("customer.chooseOne")} />
                <View className="flex-row flex-wrap" style={{ marginHorizontal: -4 }}>
                  {variants.map((v) => {
                    const on = variantId === v.id;
                    return (
                      <View
                        key={v.id}
                        style={{ width: variants.length === 1 ? "100%" : "50%", padding: 4 }}
                      >
                        <Pressable
                          accessibilityRole="radio"
                          accessibilityState={{ selected: on }}
                          onPress={() => setVariantId(v.id)}
                          className={`rounded-2xl border-2 p-3 active:opacity-80 ${
                            on ? "border-brand-600 bg-brand-50" : "border-[#F3E2DC] bg-white"
                          }`}
                        >
                          <View className="flex-row items-center justify-between">
                            <Text
                              className="flex-1 text-[15px] font-extrabold text-ink-900"
                              numberOfLines={2}
                            >
                              {v.name}
                            </Text>
                            <Ionicons
                              name={on ? "radio-button-on" : "radio-button-off"}
                              size={22}
                              color={on ? RED : "#B8B8C0"}
                            />
                          </View>
                          <Text className="mt-1 text-[16px] font-extrabold text-ink-900">
                            {formatMoney(v.pricePaise, currency)}
                          </Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              </>
            ) : null}

            {addons.length > 0 ? (
              <>
                <SectionHead
                  icon="add-circle-outline"
                  title={t("customer.addExtras")}
                  hint={t("customer.optional")}
                />
                {addons.map((a) => {
                  const q = extras[a.id] ?? 0;
                  const single = !(a.maxQty > 1);
                  return (
                    <View
                      key={a.id}
                      className="mb-2 flex-row items-center rounded-2xl border border-[#F3E2DC] bg-white px-3.5 py-3"
                    >
                      <View className="flex-1 pr-3">
                        <Text className="text-[15px] font-bold text-ink-900">{a.name}</Text>
                        <Text className="text-[14px] font-semibold text-brand-600">
                          + {formatMoney(a.pricePaise, currency)}
                        </Text>
                      </View>
                      {single ? (
                        <Pressable
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: q > 0 }}
                          accessibilityLabel={a.name}
                          onPress={() => setExtras((e) => ({ ...e, [a.id]: q > 0 ? 0 : 1 }))}
                          hitSlop={8}
                        >
                          <Ionicons
                            name={q > 0 ? "checkbox" : "square-outline"}
                            size={26}
                            color={q > 0 ? RED : "#B8B8C0"}
                          />
                        </Pressable>
                      ) : (
                        <Stepper
                          value={q}
                          max={a.maxQty}
                          onChange={(n) => setExtras((e) => ({ ...e, [a.id]: n }))}
                        />
                      )}
                    </View>
                  );
                })}
              </>
            ) : null}

            <SectionHead
              icon="chatbox-ellipses-outline"
              title={t("customer.specialRequest")}
              hint={t("customer.optional")}
            />
            <View className="flex-row items-start rounded-[18px] border-[1.5px] border-[#D9BDBA] bg-white px-4 transition-colors focus-within:border-brand-600">
              <Ionicons name="create-outline" size={24} color="#6B6B76" className="mt-3.5" />
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder={t("customer.eGLessSpicyNoOnions")}
                placeholderTextColor="#6B6B76"
                accessibilityLabel={t("customer.specialRequest")}
                maxLength={200}
                multiline
                className="ml-3 min-h-[52px] flex-1 py-3.5 text-[16px] leading-6 text-ink-900"
              />
            </View>

            <View className={`mt-4 pt-3.5 ${LINE}`}>
              <View className="flex-row items-center justify-between rounded-[24px] bg-[#FFF0E8] py-3 pl-[clamp(12px,5vw,20px)] pr-[clamp(10px,3.5vw,14px)] md:-mx-1.5">
                <View className="flex-row items-center">
                  <Ionicons name="layers-outline" size={27} color={RED} />
                  <Text className="ml-[clamp(8px,3.4vw,14px)] text-[clamp(16px,4.7vw,18px)] font-extrabold text-ink-900 md:text-[20px]">
                    {t("customer.quantity")}
                  </Text>
                </View>
                <Stepper
                  value={quantity}
                  min={1}
                  max={
                    Number.isInteger(item.stockQty) ? Math.max(1, Math.min(50, item.stockQty)) : 50
                  }
                  onChange={setQuantity}
                />
              </View>
            </View>
          </View>
        </ScrollView>

        <View style={{ paddingBottom: Math.max(insets.bottom, 16) }} className="px-4 pt-2">
          <View
            className="isolate min-h-[82px] flex-row items-center overflow-hidden rounded-[32px] bg-gradient-to-b from-[#E5141B] to-[#CC0A12] p-2.5 pl-[clamp(16px,5.5vw,24px)] shadow-[0_10px_24px_rgba(200,20,20,.22)] md:pl-8"
            style={{ opacity: canAdd ? 1 : 0.6 }}
          >
            <BarWaves />
            <View className="flex-1 pb-1">
              <View className="flex-row flex-wrap items-baseline">
                <Text className="!whitespace-nowrap text-[clamp(20px,6.4vw,25px)] font-extrabold leading-8 text-white md:text-[30px]">
                  {formatMoney(unit * quantity, currency)}
                </Text>
                {mrpTotal > 0 ? (
                  <Text className="ml-2 text-[14px] text-white/80 line-through">
                    {formatMoney(mrpTotal, currency)}
                  </Text>
                ) : null}
              </View>
              {savedPaise > 0 ? (
                <Text className="text-[13px] text-white">
                  {t("customer.youSaveAmount", { amount: formatMoney(savedPaise, currency) })}
                </Text>
              ) : null}
            </View>
            <View className="mx-2 h-9 w-px bg-white/60 min-[360px]:mx-3 md:mr-10" />
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !canAdd }}
              disabled={!canAdd}
              onPress={addToCart}
              className="min-h-[56px] flex-row items-center justify-center shrink-0 rounded-full bg-white px-4 min-[360px]:px-5 shadow-[0_4px_10px_rgba(90,0,0,.22)] transition-transform active:scale-95 md:min-w-[248px]"
            >
              <Ionicons name="cart" size={26} color={RED} className="hidden min-[360px]:block" />
              <Text className="!whitespace-nowrap text-[clamp(15.5px,4.5vw,17px)] font-extrabold text-[#C90F14] min-[360px]:ml-2.5 md:text-[20px]">
                {canAdd ? t("customer.addToCart") : t("customer.unavailable")}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
