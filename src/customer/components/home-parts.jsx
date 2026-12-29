import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "@/native/router";
import { useState } from "react";
import { Image, KeyboardAvoidingView, Modal, Pressable, Switch, Text, View } from "@/native";
import { getFavorites, getMenu, setFavorite } from "@/customer/api/endpoints";
import { foodEmoji } from "@/customer/lib/emoji";
import { flyToCart } from "@/customer/lib/fly-to-cart";
import { Sparks } from "@/customer/components/landing/section-head";
import { foodImage } from "@/customer/lib/food-images";
import { formatMoney, ratingCountLabel } from "@/customer/lib/format";
import { useCart } from "@/customer/state/cart";
import { Button } from "@/customer/components/ui";

export const BRAND = "#F2511E";
/** The red of the main buttons (brand-600), for icons. */
export const RED = "#D8201C";

/** Which restaurants the customer has hearted, and a way to flip one. */
export function useFavoriteRestaurants() {
  const queryClient = useQueryClient();
  const favorites = useQuery({ queryKey: ["favorites"], queryFn: getFavorites });
  const ids = new Set((favorites.data?.restaurants ?? []).map((r) => r.id));
  const toggle = useMutation({
    mutationFn: (id) => setFavorite("restaurants", id, !ids.has(id)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["favorites"] }),
  });
  return { has: (id) => ids.has(id), toggle: (id) => toggle.mutate(id) };
}

/** The dishes you hearted: `has(id)` and `toggle(id)`. Shares the cache with the Favourites screen. */
export function useFavoriteDishes() {
  const queryClient = useQueryClient();
  const favorites = useQuery({ queryKey: ["favorites"], queryFn: getFavorites });
  const ids = new Set((favorites.data?.items ?? []).map((i) => i.id));
  const toggle = useMutation({
    mutationFn: (id) => setFavorite("items", id, !ids.has(id)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["favorites"] }),
  });
  return { has: (id) => ids.has(id), toggle: (id) => toggle.mutate(id) };
}

/** A sheet that slides up from the bottom; tapping outside it closes it. */
export function BottomSheet({ visible, onClose, title, children }) {
  const t = useT();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" className="flex-1">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("common.close")}
          className="flex-1"
          onPress={onClose}
        />
        <View className="rounded-t-3xl bg-white px-5 pb-8 pt-3">
          <View className="mb-3 h-1 w-10 self-center rounded-full bg-ink-100" />
          <Text className="mb-3 text-xl font-extrabold text-ink-900">{title}</Text>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const MENU_LINKS = [
  { icon: "receipt-outline", label: "customer.myOrders2", path: "/orders" },
  { icon: "heart-outline", label: "customer.favorites", path: "/favorites" },
  { icon: "location-outline", label: "customer.deliveryAddresses", path: "/addresses" },
  { icon: "wallet-outline", label: "customer.wallet", path: "/wallet" },
  { icon: "repeat-outline", label: "profile.subscriptions", path: "/subscriptions" },
  { icon: "notifications-outline", label: "profile.notifications", path: "/notifications" },
  { icon: "chatbubbles-outline", label: "customer.supportChat", path: "/support" },
  { icon: "person-outline", label: "tabs.profile", path: "/profile" },
];

/** The hamburger menu: shortcuts to the screens that are not in the tab bar. */
export function MenuSheet({ visible, onClose }) {
  const t = useT();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t("customer.menu")}>
      {MENU_LINKS.map((l) => (
        <Pressable
          key={l.path}
          accessibilityRole="button"
          onPress={() => {
            onClose();
            router.push(l.path);
          }}
          className="flex-row items-center rounded-2xl px-2 py-3 active:bg-brand-50"
        >
          <View className="h-10 w-10 items-center justify-center rounded-xl bg-brand-50">
            <Ionicons name={l.icon} size={20} color={BRAND} />
          </View>
          <Text className="ml-3 flex-1 text-base font-semibold text-ink-900">{t(l.label)}</Text>
          <Ionicons name="chevron-forward" size={18} color="#B8B8C0" />
        </Pressable>
      ))}
    </BottomSheet>
  );
}

function SwitchRow({ title, hint, value, onChange }) {
  return (
    <View className="flex-row items-center rounded-2xl border border-ink-100 p-3.5">
      <View className="flex-1 pr-3">
        <Text className="text-base font-bold text-ink-900">{title}</Text>
        <Text className="text-xs text-ink-500">{hint}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: "#EDEDF0", true: "#FFB59B" }}
        thumbColor={value ? BRAND : "#fff"}
        accessibilityLabel={title}
      />
    </View>
  );
}

/** Filters that apply to what the home screen shows (they are not saved anywhere). */
export function FilterSheet({
  visible,
  onClose,
  filters,
  onChange,
  vegLabel = "customer.vegDishesOnly",
  vegHint = "customer.showOnlyVegetarianDishesInPopular",
}) {
  const t = useT();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t("customer.filters")}>
      <View className="gap-3">
        <SwitchRow
          title={t("customer.openNowOnly")}
          hint={t("customer.hideRestaurantsThatAreClosedRight")}
          value={filters.openOnly}
          onChange={(openOnly) => onChange({ ...filters, openOnly })}
        />
        <SwitchRow
          title={t(vegLabel)}
          hint={t(vegHint)}
          value={filters.vegOnly}
          onChange={(vegOnly) => onChange({ ...filters, vegOnly })}
        />
      </View>
      <View className="mt-5 flex-row gap-3">
        <View className="flex-1">
          <Button
            title={t("customer.clear")}
            variant="secondary"
            onPress={() => onChange({ openOnly: false, vegOnly: false })}
          />
        </View>
        <View className="flex-1">
          <Button title={t("customer.done")} onPress={onClose} />
        </View>
      </View>
    </BottomSheet>
  );
}

/** The red/green "veg or non-veg" mark used on food packaging in India. Nothing when it is not known. */
export function VegMark({ veg }) {
  if (typeof veg !== "boolean") return null;
  const color = veg ? "border-green-600" : "border-red-600";
  const dot = veg ? "bg-green-600" : "bg-red-600";
  return (
    <View className={`mr-1.5 h-3.5 w-3.5 items-center justify-center rounded-sm border ${color}`}>
      <View className={`h-1.5 w-1.5 rounded-full ${dot}`} />
    </View>
  );
}

const ADD = "ml-1.5 !whitespace-nowrap text-[15px] font-extrabold text-white md:text-[18px]";
const DISH_TOPS = [
  "from-[#F0453C] to-[#B80F14]",
  "from-[#FF9A4A] to-[#F2511E]",
  "from-[#FFD75E] to-[#FFAE0D]",
];

/**
 * A dish card with an "Add" button. The button puts a plain dish in the cart at once; a dish that
 * needs a choice (size, extras), or a cart that already holds another restaurant, opens the restaurant
 * page instead, where those choices are made.
 */
export function DishCard({ dish, currency, index = 0 }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [state, setState] = useState("idle"); // idle | busy | added
  const openRestaurant = () =>
    router.push({ pathname: "/restaurant/[id]", params: { id: dish.restaurantId, item: dish.id } });

  async function quickAdd(e) {
    if (state === "busy") return;
    const button = e.currentTarget;
    setState("busy");
    try {
      const menu = await queryClient.fetchQuery({
        queryKey: ["home-menu", dish.restaurantId],
        queryFn: () => getMenu(dish.restaurantId),
        staleTime: 30_000,
      });
      const item = (menu.items ?? []).find((i) => i.id === dish.id);
      const hasChoices =
        (item?.variants ?? []).length > 0 || (item?.addons ?? []).some((a) => a.isAvailable);
      if (!item || !item.isAvailable || hasChoices) {
        setState("idle");
        return openRestaurant();
      }
      const added = useCart.getState().add(
        { id: dish.restaurantId, name: dish.restaurantName },
        {
          itemId: item.id,
          name: item.name,
          variantId: null,
          variantName: null,
          addons: [],
          note: null,
          quantity: 1,
          unitPricePaise: item.pricePaise,
        },
      );
      if (!added) {
        setState("idle");
        return openRestaurant(); // the cart holds another restaurant: the page asks what to do
      }
      flyToCart(button, { emoji: foodEmoji(dish.name) });
      setState("added");
      setTimeout(() => setState("idle"), 1400);
    } catch {
      setState("idle");
      openRestaurant();
    }
  }

  const hasDeal = Number.isFinite(dish.mrpPaise) && dish.mrpPaise > dish.pricePaise;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${dish.name}, ${formatMoney(dish.pricePaise, currency)}`}
      nested
      dataSet={{ dish: "" }}
      onPress={openRestaurant}
      className="group mr-3.5 w-[176px] active:opacity-90 md:!mr-0 md:!w-auto"
    >
      <View className="flex-1 rounded-[28px] bg-[#FFFDF9] shadow-lg shadow-brand-600/10 transition-shadow duration-300 group-hover:shadow-2xl md:rounded-[40px]">
        <View
          className={`h-[168px] items-center justify-end rounded-[28px] bg-gradient-to-b md:h-[clamp(200px,18.2vw,320px)] md:rounded-[40px] ${DISH_TOPS[index % DISH_TOPS.length]}`}
        >
          {dish.trending || hasDeal ? (
            <View className="absolute left-2.5 top-2.5 z-10 flex-row items-center rounded-full bg-white px-2.5 py-1 shadow md:left-4 md:top-4 md:px-3.5 md:py-1.5">
              <Ionicons name={dish.trending ? "flame" : "pricetag"} size={15} color="#F2511E" />
              <Text className="ml-1.5 text-[12px] font-extrabold text-ink-900 md:text-[14px]">
                {dish.trending
                  ? t("web.trending")
                  : t("customer.percentPercentOff", {
                      percent: Math.round((1 - dish.pricePaise / dish.mrpPaise) * 100),
                    })}
              </Text>
            </View>
          ) : null}
          <Sparks color="#FFE9A8" className="right-[7%] top-[9%] !h-6 !w-6 md:!h-9 md:!w-9" />
          {dish.imageUrl ? (
            <Image
              source={{ uri: dish.imageUrl }}
              className="mb-3 h-[136px] w-[136px] rounded-full border-4 border-white bg-ink-100 shadow-lg !transition-transform !duration-500 group-hover:scale-105 md:mb-5 md:h-[clamp(164px,14.6vw,256px)] md:w-[clamp(164px,14.6vw,256px)]"
              resizeMode="cover"
              accessibilityIgnoresInvertColors
            />
          ) : foodImage(dish.name, { veg: dish.isVeg }) ? (
            <Image
              source={foodImage(dish.name, { veg: dish.isVeg })}
              className="mb-1.5 h-[146px] w-[90%] drop-shadow-[0_10px_10px_rgba(0,0,0,.3)] !transition-transform !duration-500 group-hover:-translate-y-2 group-hover:-rotate-3 md:mb-3 md:h-[clamp(174px,16.4vw,288px)]"
              resizeMode="contain"
              accessibilityIgnoresInvertColors
            />
          ) : (
            <Text style={{ fontSize: 72, marginBottom: 40 }}>{foodEmoji(dish.name)}</Text>
          )}
        </View>
        <View className="flex-1 px-3 pb-3.5 pt-3 md:px-5 md:pb-5 md:pt-4">
          <View className="flex-1 flex-row items-center justify-center" style={{ minHeight: 30 }}>
            <VegMark veg={dish.isVeg} />
            <Text
              className="text-[16px] font-extrabold leading-[19px] text-ink-900 md:text-[clamp(17px,1.45vw,24px)] md:leading-[1.2]"
              numberOfLines={2}
            >
              {dish.name}
            </Text>
          </View>
          {/* only a rating that customers really gave; until then, who cooks it */}
          <View className="mt-1 flex-row items-center justify-center" style={{ minHeight: 20 }}>
            {dish.ratingCount > 0 ? <Ionicons name="star" size={16} color="#F5A623" /> : null}
            <Text
              className="ml-1 text-[13px] font-semibold text-ink-500 md:text-[12.5px] xl:text-[15px]"
              numberOfLines={1}
            >
              {dish.ratingCount > 0
                ? `${Number(dish.rating).toFixed(1)} (${ratingCountLabel(dish.ratingCount)})`
                : dish.restaurantName}
            </Text>
          </View>
          <View className="mt-1 flex-row flex-wrap items-baseline justify-center">
            <Text className="text-[24px] font-extrabold leading-8 text-brand-600 md:text-[clamp(26px,2.3vw,38px)] md:leading-[1.3]">
              {dish.hasVariants
                ? t("customer.fromPrice", { price: formatMoney(dish.pricePaise, currency) })
                : formatMoney(dish.pricePaise, currency)}
            </Text>
            {hasDeal ? (
              <Text className="ml-1.5 text-[13px] text-ink-500 line-through" numberOfLines={1}>
                {formatMoney(dish.mrpPaise, currency)}
              </Text>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("customer.addNameToCart", { name: dish.name })}
            onPress={quickAdd}
            className={`mt-2.5 min-h-11 flex-row items-center justify-center rounded-full px-4 transition-transform hover:scale-[1.03] active:scale-95 md:mt-3.5 md:min-h-[50px] ${
              state === "added" ? "bg-green-600" : "bg-cta"
            }`}
          >
            {state === "added" ? (
              <>
                <Ionicons name="checkmark" size={20} color="#fff" />
                <Text className={ADD}>{t("web.dishAdded")}</Text>
              </>
            ) : (
              <>
                <Ionicons name="cart-outline" size={21} color="#fff" />
                <Text className={ADD}>{t("customer.add")}</Text>
                <View className="ml-4 h-5 w-px bg-white/40 md:ml-5 md:max-xl:hidden" />
                <Ionicons name="add" size={20} color="#fff" className="ml-3 md:ml-4 md:max-xl:hidden" />
              </>
            )}
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}
