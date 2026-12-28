import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useState } from "react";
import { Alert, Image, Modal, Pressable, ScrollView, Text, TextInput, View } from "@/native";
import { useSafeAreaInsets } from "@/native/safe-area";
import { foodEmoji } from "@/customer/lib/emoji";
import { foodImage } from "@/customer/lib/food-images";
import { formatMoney, ratingCountLabel } from "@/customer/lib/format";
import { useCart } from "@/customer/state/cart";
import { RED, useFavoriteDishes, VegMark } from "@/customer/components/home-parts";
import { Logo } from "@/customer/components/home-ui";
import { NutritionBox } from "@/customer/components/nutrition";
import { Stepper } from "@/customer/components/ui";

const INK = "#1B1B1F";

function SectionHead({ icon, title, hint }) {
  return (
    <View className="mb-3 mt-5 flex-row items-center border-t border-ink-100 pt-4">
      <Ionicons name={icon} size={22} color={RED} />
      <Text className="ml-3 text-[18px] font-extrabold text-ink-900">{title}</Text>
      {hint ? <Text className="ml-2 text-[14px] text-ink-500">{hint}</Text> : null}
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

  function addToCart() {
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
    if (add(restaurant, line)) return onClose();
    Alert.alert(t("customer.startANewCart"), t("customer.yourCartHasItemsFromAnother"), [
      { text: t("customer.keepCurrentCart"), style: "cancel" },
      {
        text: t("customer.startNewCart"),
        style: "destructive",
        onPress: () => {
          replaceWith(restaurant, line);
          onClose();
        },
      },
    ]);
  }

  const liked = favorites.has(item.id);

  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 bg-white" style={{ paddingTop: insets.top }}>
        <View className="flex-row items-center px-3 py-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("common.close")}
            onPress={onClose}
            hitSlop={8}
            className="h-10 w-10 items-center justify-center active:opacity-60"
          >
            <Ionicons name="chevron-back" size={28} color={INK} />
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
            className="h-10 w-10 items-center justify-center active:opacity-60"
          >
            <Ionicons name={liked ? "heart" : "heart-outline"} size={26} color={RED} />
          </Pressable>
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
        >
          <View className="h-[220px] overflow-hidden rounded-3xl bg-brand-50">
            {item.imageUrl ? (
              <Image
                source={{ uri: item.imageUrl }}
                style={{ width: "100%", height: "100%" }}
                resizeMode="cover"
                accessibilityIgnoresInvertColors
              />
            ) : (
              <View className="flex-1 items-center justify-center">
                {art ? (
                  <Image
                    source={art}
                    style={{ width: 180, height: 150 }}
                    resizeMode="contain"
                    accessibilityIgnoresInvertColors
                  />
                ) : (
                  <Text style={{ fontSize: 72 }}>{foodEmoji(item.name)}</Text>
                )}
              </View>
            )}
            <View className="absolute left-3 top-3 rounded bg-white p-1">
              <VegMark veg={item.isVeg} />
            </View>
          </View>

          <View className="mt-4 flex-row items-start">
            <View className="flex-1 pr-3">
              <Text className="text-[26px] font-extrabold leading-8 text-ink-900">{item.name}</Text>
              {item.description ? (
                <Text className="mt-1 text-[15px] leading-5 text-ink-700">{item.description}</Text>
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
              <View className="flex-row items-baseline">
                <Text className="text-[26px] font-extrabold text-brand-600">
                  {formatMoney(variant?.pricePaise ?? item.pricePaise, currency)}
                </Text>
                {hasMrp ? (
                  <Text className="ml-2 text-[15px] text-ink-500 line-through">
                    {formatMoney(item.mrpPaise, currency)}
                  </Text>
                ) : null}
              </View>
              {offPercent > 0 ? (
                <View className="mt-1 rounded-full bg-brand-50 px-3 py-1.5">
                  <Text className="text-[14px] font-extrabold text-brand-600">
                    {t("customer.percentPercentOff", { percent: offPercent })}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          <NutritionBox nutrition={item.nutrition} />

          {eta ? (
            <View className="mt-3 flex-row items-center">
              <Ionicons name="bicycle" size={22} color={RED} />
              <Text className="ml-2 text-[15px] font-bold text-ink-900">{eta}</Text>
            </View>
          ) : null}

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
                          on ? "border-brand-600 bg-white" : "border-ink-100 bg-white"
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
                    className="mb-2 flex-row items-center rounded-2xl border border-ink-100 bg-white px-3 py-3"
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
            icon="create-outline"
            title={t("customer.specialRequest")}
            hint={t("customer.optional")}
          />
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder={t("customer.eGLessSpicyNoOnions")}
            placeholderTextColor="#B8B8C0"
            maxLength={200}
            multiline
            className="min-h-[52px] rounded-2xl border border-ink-100 px-3 py-2 text-ink-900"
          />

          <View className="mt-5 flex-row items-center justify-between border-t border-ink-100 pt-4">
            <View className="flex-row items-center">
              <Ionicons name="albums-outline" size={22} color={RED} />
              <Text className="ml-3 text-[18px] font-extrabold text-ink-900">
                {t("customer.quantity")}
              </Text>
            </View>
            <Stepper
              value={quantity}
              min={1}
              max={Number.isInteger(item.stockQty) ? Math.max(1, Math.min(50, item.stockQty)) : 50}
              onChange={setQuantity}
            />
          </View>
        </ScrollView>

        <View style={{ paddingBottom: Math.max(insets.bottom, 12) }} className="px-3 pt-2">
          <View
            className="flex-row items-center rounded-3xl bg-brand-600 p-2 pl-5"
            style={{ opacity: canAdd ? 1 : 0.6 }}
          >
            <View className="flex-1">
              <View className="flex-row items-baseline">
                <Text className="text-[22px] font-extrabold text-white">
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
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !canAdd }}
              disabled={!canAdd}
              onPress={addToCart}
              className="flex-row items-center rounded-full bg-white px-6 py-3.5 active:opacity-80"
            >
              <Ionicons name="cart" size={22} color="#B3191E" />
              <Text className="ml-2 text-[16px] font-extrabold text-brand-600">
                {canAdd ? t("customer.addToCart") : t("customer.unavailable")}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
