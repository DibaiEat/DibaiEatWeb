"use client";

import { fitsDiet } from "#shared";
import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocalSearchParams } from "@/native/router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Share,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "@/native";
import {
  getCategories,
  getCoupons,
  getDelivery,
  getFavorites,
  getMenu,
  getRestaurant,
  getRestaurantReviews,
  setFavorite,
} from "@/customer/api/endpoints";
import { RED, useFavoriteDishes, VegMark } from "@/customer/components/home-parts";
import { ItemSheet } from "@/customer/components/item-sheet";
import { DietChips, NutritionLine } from "@/customer/components/nutrition";
import { EmptyState, ErrorState, Loading, Screen } from "@/customer/components/ui";
import { couponBadge, couponText } from "@/customer/lib/coupons";
import { CartPanel } from "@/customer/components/cart-panel";
import { RestaurantHero } from "@/customer/components/restaurant-hero";
import { foodEmoji } from "@/customer/lib/emoji";
import { flyToCart } from "@/customer/lib/fly-to-cart";
import { foodImage } from "@/customer/lib/food-images";
import {
  etaRange,
  formatDateTime,
  formatMoney,
  minutesText,
  ratingCountLabel,
} from "@/customer/lib/format";
import { opensText } from "@/customer/lib/opening";
import { distanceText } from "@/customer/lib/orders";
import { useDeliveryArea } from "@/customer/lib/use-delivery-area";
import { useLive } from "@/customer/lib/use-live";
import { selectCount, selectDisplayTotal, useCart } from "@/customer/state/cart";
import { goBack } from "@/customer/lib/nav";
import { openLocationSheet } from "@/customer/components/location-sheet";

const INK = "#1B1B1F";
const TABS = ["menu", "offers", "reviews", "about"];
const TAB_INFO = {
  menu: { icon: "restaurant-outline", label: "customer.menu" },
  offers: { icon: "pricetag-outline", label: "customer.offers2" },
  reviews: { icon: "star-outline", label: "customer.reviews" },
  about: { icon: "information-circle-outline", label: "customer.about" },
};
const DEALS = "customer.topDeals";
/** One dish under the other on a phone, cards next to each other on a bigger screen. */
const GRID = "sm:grid sm:grid-cols-2 sm:gap-x-4 md:grid-cols-[repeat(auto-fill,minmax(250px,1fr))]";
const sectionId = (name) => `menu-${encodeURIComponent(name)}`;

/** A dish with nothing to choose (no size, no extras) can be added with one tap. */
const isPlain = (item) =>
  (item.variants ?? []).length === 0 && !(item.addons ?? []).some((a) => a.isAvailable);

/** Saving against the MRP. The MRP belongs to the base price, which a dish sold in sizes never costs. */
const percentOff = (item) =>
  (item.variants ?? []).length === 0 &&
  Number.isFinite(item.mrpPaise) &&
  item.mrpPaise > item.pricePaise
    ? Math.floor(((item.mrpPaise - item.pricePaise) * 100) / item.mrpPaise)
    : 0;

function RoundButton({ icon, label, onPress, color = INK, filled }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      className="h-10 w-10 items-center justify-center rounded-full bg-white/90 active:opacity-80"
    >
      <Ionicons name={filled ? icon.replace("-outline", "") : icon} size={22} color={color} />
    </Pressable>
  );
}

function Stars({ value }) {
  return (
    <View className="flex-row">
      {[1, 2, 3, 4, 5].map((n) => (
        <Ionicons key={n} name={n <= value ? "star" : "star-outline"} size={13} color="#F5A623" />
      ))}
    </View>
  );
}

/** The dish's picture, or a drawing of the food when the restaurant has not uploaded one. */
function DishPicture({ item }) {
  const art = foodImage(item.name, { veg: item.isVeg });
  const size = "h-[96px] w-[112px] sm:h-[156px] sm:w-full xl:h-[176px]";
  return item.imageUrl ? (
    <Image
      source={{ uri: item.imageUrl }}
      className={`rounded-2xl bg-ink-100 ${size}`}
      resizeMode="cover"
      accessibilityIgnoresInvertColors
    />
  ) : (
    <View className={`dish-plate items-center justify-center rounded-2xl ${size}`}>
      {art ? (
        <Image
          source={art}
          className="h-[74%] w-[80%] transition-transform duration-500 group-hover:-translate-y-1 group-hover:scale-110"
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
      ) : (
        <Text style={{ fontSize: 38 }}>{foodEmoji(item.name)}</Text>
      )}
    </View>
  );
}

/** A restaurant that has not put its dishes on yet. */
function MenuSoon({ name }) {
  const t = useT();
  return (
    <div className="mx-4 my-5 grid items-center gap-2 overflow-hidden rounded-[32px] bg-white p-6 text-center shadow-[0_10px_34px_rgba(120,40,10,.09)] md:grid-cols-[1fr_1.1fr] md:gap-8 md:p-12 md:text-left lg:m-0">
      <div className="empty-art mx-auto">
        {/* eslint-disable-next-line @next/next/no-img-element -- small local picture */}
        <img
          src="/art/combo.webp"
          alt=""
          className="h-52 w-60 object-contain md:h-[300px] md:w-full"
        />
      </div>
      <div>
        <h2 className="mt-4 text-balance text-[28px] font-extrabold leading-tight tracking-tight text-ink-900 md:mt-0 md:text-[clamp(34px,3.2vw,52px)]">
          {t("customer.menuComingSoon")}
        </h2>
        <p className="mt-2.5 text-[16.5px] leading-6 text-ink-700 md:max-w-md md:text-[17px] md:leading-7">
          {t("web.menuSoonText", { name })}
        </p>
        <Link
          href="/restaurants"
          className="mt-6 inline-block rounded-full bg-cta px-8 py-4 text-[17.5px] font-extrabold text-white shadow-[0_12px_24px_rgba(216,32,28,.28)] transition-transform hover:-translate-y-0.5 active:scale-95"
        >
          {t("customer.browseRestaurants")}
        </Link>
      </div>
    </div>
  );
}

/** "Add" for a dish; once it is in the cart, a - 1 + stepper in its place. */
function AddControl({ item, disabled, line, onAdd, onChange }) {
  const t = useT();
  if (disabled) {
    return (
      <View className="rounded-xl border border-ink-100 px-4 py-2">
        <Text className="text-[14.5px] font-bold text-ink-300">{t("customer.unavailable")}</Text>
      </View>
    );
  }
  if (line) {
    return (
      <View className="animate-pop flex-row items-center rounded-xl border border-brand-600 bg-white">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("customer.removeOneName", { name: item.name })}
          onPress={() => onChange(line.quantity - 1)}
          hitSlop={6}
          className="px-2.5 py-2 active:opacity-70"
        >
          <Ionicons name="remove" size={18} color={RED} />
        </Pressable>
        <Text
          key={line.quantity}
          className="min-w-[22px] animate-pop text-center text-[16.5px] font-extrabold text-ink-900"
        >
          {line.quantity}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("customer.addOneMoreName", { name: item.name })}
          onPress={(e) => onChange(line.quantity + 1, e.currentTarget)}
          hitSlop={6}
          className="px-2.5 py-2 active:opacity-70"
        >
          <Ionicons name="add" size={18} color={RED} />
        </Pressable>
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("customer.addName", { name: item.name })}
      onPress={onAdd}
      className="flex-row items-center rounded-xl border border-brand-200 bg-brand-50 px-4 py-2 active:opacity-80"
    >
      <Ionicons name="add" size={16} color={RED} />
      <Text className="ml-1 text-[15.5px] font-extrabold text-brand-600">{t("customer.add")}</Text>
    </Pressable>
  );
}

/** A small card in the "Top Deals" row. */
function DealCard({ item, line, restaurantOpen, onAdd, onChange, onOpen }) {
  const t = useT();
  const unavailable = !item.isAvailable || item.stockQty === 0;
  const off = percentOff(item);
  const art = foodImage(item.name, { veg: item.isVeg });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.name}
      nested
      dataSet={{ dish: "" }}
      onPress={onOpen}
      disabled={unavailable || !restaurantOpen}
      className={`mr-3 w-[168px] rounded-[20px] bg-white p-2 ${unavailable ? "opacity-60" : "active:opacity-90"}`}
      style={{
        shadowColor: INK,
        shadowOpacity: 0.08,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 3 },
        elevation: 2,
      }}
    >
      <View className="h-[104px] items-center justify-center overflow-hidden rounded-2xl bg-brand-50">
        {item.imageUrl ? (
          <Image
            source={{ uri: item.imageUrl }}
            style={{ width: "100%", height: "100%" }}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
          />
        ) : art ? (
          <Image
            source={art}
            style={{ width: 90, height: 70 }}
            resizeMode="contain"
            accessibilityIgnoresInvertColors
          />
        ) : (
          <Text style={{ fontSize: 38 }}>{foodEmoji(item.name)}</Text>
        )}
        {off > 0 ? (
          <View className="absolute left-0 top-2 rounded-r-md bg-brand-600 px-2 py-0.5">
            <Text className="text-[12.5px] font-extrabold text-white">
              {t("customer.percentPercentOff", { percent: off })}
            </Text>
          </View>
        ) : null}
      </View>
      <View className="mt-2 flex-row items-center">
        <Text className="flex-1 text-[15.5px] font-extrabold text-ink-900" numberOfLines={2}>
          {item.name}
        </Text>
        <VegMark veg={item.isVeg} />
      </View>
      <View className="mt-1 flex-row items-baseline">
        <Text className="text-[16.5px] font-extrabold text-ink-900">
          {formatMoney(item.pricePaise)}
        </Text>
        {off > 0 ? (
          <Text className="ml-1.5 text-[13.5px] text-ink-500 line-through">
            {formatMoney(item.mrpPaise)}
          </Text>
        ) : null}
      </View>
      <View className="mt-2 items-end">
        <AddControl
          item={item}
          disabled={unavailable || !restaurantOpen}
          line={line}
          onAdd={onAdd}
          onChange={onChange}
        />
      </View>
    </Pressable>
  );
}

/** The coupons this restaurant's customers can use (only the ones the admin chose to show). */
function CouponList({ restaurantId }) {
  const t = useT();
  const coupons = useQuery({
    queryKey: ["coupons", restaurantId],
    queryFn: () => getCoupons(restaurantId),
  });
  const list = coupons.data?.coupons ?? [];
  if (list.length === 0) return null;
  return (
    <View className="px-4">
      <Text className="mb-2.5 lean text-[22px] font-extrabold text-[#2A0F0A] md:text-[26px]">
        {t("customer.coupons")}
      </Text>
      {list.map((c) => {
        const b = couponBadge(c);
        return (
          <View
            key={c.code}
            className="mb-3 flex-row items-center rounded-[20px] border border-dashed border-brand-300 bg-brand-50 p-3"
          >
            <View className="mr-3 w-[84px] items-center rounded-2xl bg-brand-600 py-2">
              <Text className="text-[10px] font-bold text-white">{t(b.top)}</Text>
              <Text className="text-[22px] font-black text-white">{b.big}</Text>
              <Text className="text-[10px] font-bold text-white">{t(b.bottom)}</Text>
            </View>
            <View className="flex-1">
              <Text className="text-[16.5px] font-extrabold text-ink-900">{c.code}</Text>
              <Text className="mt-0.5 text-[14.5px] text-ink-700">{couponText(c, t)}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** What a dish costs at least: its cheapest size that can be ordered, or its own price. */
function cheapestPaise(item) {
  const sizes = item.variants ?? [];
  if (sizes.length === 0) return item.pricePaise;
  const available = sizes.filter((v) => v.isAvailable);
  return Math.min(...(available.length > 0 ? available : sizes).map((v) => v.pricePaise));
}

function DishRow({ item, restaurantOpen, line, liked, onLike, onAdd, onChange, onOpen }) {
  const t = useT();
  const unavailable = !item.isAvailable || item.stockQty === 0;
  const hasVariants = (item.variants ?? []).length > 0;
  const from = cheapestPaise(item);
  const off = percentOff(item);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.name}
      nested
      dataSet={{ dish: "" }}
      onPress={onOpen}
      disabled={unavailable || !restaurantOpen}
      className={`group mb-3 flex-row rounded-[22px] bg-white p-2 transition-shadow sm:mb-4 sm:flex-col sm:rounded-[26px] sm:p-3 sm:hover:shadow-xl ${unavailable ? "opacity-60" : "active:opacity-90"}`}
      style={{
        shadowColor: "#1B1B1F",
        shadowOpacity: 0.07,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 3 },
        elevation: 2,
      }}
    >
      <DishPicture item={item} />
      <View className="ml-3 flex-1 justify-between sm:mx-1 sm:mt-3">
        <View>
          <View className="flex-row items-center">
            <VegMark veg={item.isVeg} />
            <Text className="flex-1 text-[17.5px] font-extrabold text-ink-900" numberOfLines={2}>
              {item.name}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                liked
                  ? t("customer.removeNameFromSavedItems", { name: item.name })
                  : t("customer.saveName", { name: item.name })
              }
              onPress={onLike}
              hitSlop={8}
              className="ml-1.5 active:opacity-60"
            >
              <Ionicons
                name={liked ? "heart" : "heart-outline"}
                size={20}
                color={liked ? RED : "#6B6B76"}
              />
            </Pressable>
          </View>
          {item.description ? (
            <Text className="mt-0.5 text-[14px] leading-5 text-ink-700" numberOfLines={2}>
              {item.description}
            </Text>
          ) : null}
          <NutritionLine nutrition={item.nutrition} className="mt-1" />
          {item.ratingCount > 0 && Number.isFinite(item.rating) ? (
            <View className="mt-1 flex-row items-center">
              <Ionicons name="star" size={12} color="#F5A623" />
              <Text className="ml-1 text-[13.5px] font-bold text-ink-900">
                {item.rating.toFixed(1)}{" "}
                <Text className="font-normal text-ink-700">
                  ({ratingCountLabel(item.ratingCount)})
                </Text>
              </Text>
            </View>
          ) : null}
        </View>
        <View className="mt-1.5 flex-row items-center justify-between">
          <View className="flex-1 flex-row flex-wrap items-center pr-2">
            <Text className="mr-1.5 text-[17.5px] font-extrabold text-ink-900">
              {hasVariants
                ? t("customer.fromPrice", { price: formatMoney(from) })
                : formatMoney(from)}
            </Text>
            {off > 0 ? (
              <>
                <Text className="mr-1.5 text-[14px] text-ink-300 line-through">
                  {formatMoney(item.mrpPaise)}
                </Text>
                <View className="rounded-full bg-brand-50 px-2 py-0.5">
                  <Text className="text-[12.5px] font-extrabold text-brand-600">
                    {t("customer.percentPercentOff", { percent: off })}
                  </Text>
                </View>
              </>
            ) : null}
          </View>
          {restaurantOpen ? (
            <AddControl
              item={item}
              disabled={unavailable}
              line={line}
              onAdd={onAdd}
              onChange={onChange}
            />
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

function ReviewsTab({ restaurantId, rating, ratingCount }) {
  const t = useT();
  const reviews = useQuery({
    queryKey: ["restaurant-reviews", restaurantId],
    queryFn: () => getRestaurantReviews(restaurantId, { limit: 30 }),
  });
  if (reviews.isLoading) return <Loading />;
  if (reviews.isError) return <ErrorState error={reviews.error} onRetry={reviews.refetch} />;
  const list = reviews.data?.reviews ?? [];
  return (
    <View className="px-4 pt-4">
      {ratingCount > 0 && rating !== null ? (
        <View className="mb-3 flex-row items-center">
          <Text className="text-[34px] font-black text-ink-900">{Number(rating).toFixed(1)}</Text>
          <View className="ml-3">
            <Stars value={Math.round(rating)} />
            <Text className="mt-0.5 text-[14px] text-ink-700">
              {ratingCount === 1
                ? t("customer.countRatings2One")
                : t("customer.countRatings2", { count: ratingCountLabel(ratingCount) })}
            </Text>
          </View>
        </View>
      ) : null}
      {list.length === 0 ? (
        <EmptyState
          title={t("customer.noReviewsYet")}
          message={t("customer.dishesCanBeRatedAfterAn")}
        />
      ) : (
        list.map((rv) => (
          <View key={rv.id} className="mb-3 rounded-2xl border border-ink-100 bg-white p-3.5">
            <View className="flex-row items-center justify-between">
              <Text className="text-[15.5px] font-extrabold text-ink-900">{rv.reviewer}</Text>
              <Stars value={rv.rating} />
            </View>
            {rv.itemName ? (
              <Text className="mt-0.5 text-[13.5px] font-semibold text-brand-600">{rv.itemName}</Text>
            ) : null}
            {rv.comment ? (
              <Text className="mt-1.5 text-[15px] leading-5 text-ink-700">{rv.comment}</Text>
            ) : null}
            <Text className="mt-1.5 text-[13px] text-ink-500">
              {formatDateTime(rv.createdAt)}
            </Text>
          </View>
        ))
      )}
    </View>
  );
}

function AboutTab({ r }) {
  const t = useT();
  return (
    <View className="px-4 pt-4">
      {r.description ? (
        <Text className="mb-4 text-[15.5px] leading-6 text-ink-700">{r.description}</Text>
      ) : null}
      <View className="rounded-2xl border border-ink-100 bg-white p-4">
        <View className="flex-row">
          <Ionicons name="location-outline" size={20} color={RED} />
          <Text className="ml-2.5 flex-1 text-[15.5px] text-ink-900">
            {[r.addressLine, r.city].filter(Boolean).join(", ")}
          </Text>
        </View>
        {r.cuisines?.length ? (
          <View className="mt-3 flex-row">
            <Ionicons name="restaurant-outline" size={20} color={RED} />
            <Text className="ml-2.5 flex-1 text-[15.5px] text-ink-900">{r.cuisines.join(", ")}</Text>
          </View>
        ) : null}
        {r.phone ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("customer.callTheRestaurant")}
            onPress={() => Linking.openURL(`tel:${r.phone}`)}
            className="mt-3 flex-row active:opacity-70"
          >
            <Ionicons name="call-outline" size={20} color={RED} />
            <Text className="ml-2.5 flex-1 text-[15.5px] font-semibold text-brand-600">
              {r.phone}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export default function RestaurantScreen() {
  // A small phone, or enlarged system text: the icon goes above the word on the tabs.
  const { width, fontScale } = useWindowDimensions();
  const narrow = width / fontScale < 350;
  const t = useT();
  const { id, item: wantedDish } = useLocalSearchParams();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState(null);
  const [tab, setTab] = useState("menu");
  const [activeSection, setActiveSection] = useState(null);
  const [find, setFind] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [diet, setDiet] = useState(null);
  const savedDishes = useFavoriteDishes();
  const cartCount = useCart(selectCount);
  const cartTotal = useCart(selectDisplayTotal);
  const cartRestaurantId = useCart((s) => s.restaurant?.id);
  const lines = useCart((s) => s.lines);
  const { where } = useDeliveryArea();
  // Closing, a new price or a sold-out dish shows up while the menu is open.
  const live = useLive(20_000);

  const restaurant = useQuery({
    queryKey: ["restaurant", id],
    queryFn: () => getRestaurant(id),
    refetchInterval: live,
  });
  const menu = useQuery({
    queryKey: ["menu", id],
    queryFn: () => getMenu(id),
    refetchInterval: live,
  });
  const categories = useQuery({ queryKey: ["categories"], queryFn: getCategories });
  const favorites = useQuery({ queryKey: ["favorites"], queryFn: getFavorites });
  // The distance and delivery fee depend on where the customer is.
  const delivery = useQuery({
    queryKey: ["delivery", id, where?.lat?.toFixed(3), where?.lng?.toFixed(3)],
    queryFn: () => getDelivery(id, where),
    enabled: Boolean(where),
  });
  const near = delivery.data;

  const isFavorite = favorites.data?.restaurants?.some((r) => r.id === id) ?? false;
  const toggleFavorite = useMutation({
    mutationFn: () => setFavorite("restaurants", id, !isFavorite),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["favorites"] }),
  });

  const sections = useMemo(() => {
    const names = new Map();
    for (const c of categories.data?.categories ?? []) {
      names.set(c.id, c.name);
      for (const child of c.children ?? []) names.set(child.id, child.name);
    }
    const groups = new Map();
    for (const item of menu.data?.items ?? []) {
      if (!item.isActive) continue;
      const name = (item.categoryId && names.get(item.categoryId)) || "customer.menu";
      groups.set(name, [...(groups.get(name) ?? []), item]);
    }
    return [...groups.entries()];
  }, [menu.data, categories.data]);

  // Opened from a dish (Home, Search, Saved items): show that dish straight away, once.
  const openedDish = useRef(null);
  const canOrder = restaurant.data?.restaurant?.isOpen;
  useEffect(() => {
    if (typeof wantedDish !== "string" || openedDish.current === wantedDish || !canOrder) return;
    const dish = (menu.data?.items ?? []).find((i) => i.id === wantedDish && i.isActive);
    if (!dish) return;
    openedDish.current = wantedDish;
    if (dish.isAvailable && dish.stockQty !== 0) setSelected(dish);
  }, [wantedDish, menu.data, canOrder]);

  if (restaurant.isLoading || menu.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (restaurant.isError)
    return (
      <Screen>
        <ErrorState error={restaurant.error} onRetry={restaurant.refetch} />
      </Screen>
    );
  if (menu.isError)
    return (
      <Screen>
        <ErrorState error={menu.error} onRetry={menu.refetch} />
      </Screen>
    );

  const r = restaurant.data.restaurant;
  const rest = { id: r.id, name: r.name };
  const showCartBar = cartCount > 0 && cartRestaurantId === r.id;
  const items = sections.flatMap(([, list]) => list);
  // The dishes with the biggest discount first. Only dishes that actually have an MRP above their price.
  const dealItems = items
    .filter((i) => percentOff(i) > 0 && i.isAvailable)
    .sort((a, b) => percentOff(b) - percentOff(a));
  const words = find.trim().toLowerCase();
  const narrowed = Boolean(words) || vegOnly || Boolean(diet);
  // While searching the menu only the matching dishes are listed (no deals row, no category tiles).
  const listed = narrowed
    ? sections
        .map(([name, list]) => [
          name,
          list.filter(
            (i) =>
              (!vegOnly || i.isVeg) &&
              (!diet || fitsDiet(i.nutrition, diet)) &&
              (!words || i.name.toLowerCase().includes(words)),
          ),
        ])
        .filter(([, list]) => list.length > 0)
    : sections;
  const mixedMenu = items.some((i) => i.isVeg) && items.some((i) => !i.isVeg);
  const chips = dealItems.length > 0 ? [[DEALS, dealItems], ...sections] : sections;
  const dishProps = (item) => ({
    item,
    restaurantOpen: r.isOpen,
    line: isPlain(item) ? plainLine(item) : null,
    liked: savedDishes.has(item.id),
    onLike: () => savedDishes.toggle(item.id),
    onOpen: () => setSelected(item),
    onAdd: (e) => (isPlain(item) ? addPlain(item, e.currentTarget) : setSelected(item)),
    onChange: (q, plusButton) => {
      const line = plainLine(item);
      if (!line) return;
      useCart.getState().setQuantity(line.key, q);
      if (plusButton && quantityOf(line.key) > line.quantity)
        flyToCart(plusButton, { emoji: foodEmoji(item.name) });
    },
  });
  const hasRating = r.rating !== null && r.rating !== undefined && r.ratingCount > 0;
  const bestOff = items.reduce((m, i) => Math.max(m, percentOff(i)), 0);
  const pureVeg = items.length > 0 && items.every((i) => i.isVeg);
  const eta = etaRange(r.avgPrepMinutes, near?.distanceKm);
  const fee = near?.deliveryFeePaise;
  const withCart = items.length > 0 || cartCount > 0;
  const facts = [
    {
      icon: "time-outline",
      value: eta ?? (r.avgPrepMinutes ? `~${minutesText(r.avgPrepMinutes)}` : null),
      label: "customer.deliveryTime",
    },
    {
      icon: "cash-outline",
      value: r.minOrderPaise ? formatMoney(r.minOrderPaise) : t("customer.none"),
      label: "customer.minOrder",
    },
    {
      icon: "bicycle-outline",
      value: typeof fee !== "number" ? null : fee === 0 ? t("customer.free") : formatMoney(fee),
      label: "customer.deliveryFee",
    },
  ].filter((fact) => fact.value);

  const plainLine = (item) =>
    lines.find((l) => l.itemId === item.id && !l.variantId && !(l.addons ?? []).length && !l.note);

  /** How many of a line the cart holds now: it stops at 50. */
  const quantityOf = (key) =>
    useCart.getState().lines.find((l) => l.key === key)?.quantity ?? 0;

  function addPlain(item, button) {
    const added = useCart.getState().add(rest, {
      itemId: item.id,
      name: item.name,
      variantId: null,
      variantName: null,
      addons: [],
      note: null,
      quantity: 1,
      unitPricePaise: item.pricePaise,
    });
    // The cart holds another restaurant: the sheet asks whether to start a new cart.
    if (added) flyToCart(button, { emoji: foodEmoji(item.name) });
    else setSelected(item);
  }

  function jumpTo(name) {
    setActiveSection(name);
    document.getElementById(sectionId(name))?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <Screen padded={false}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: showCartBar ? 120 : 32 }}
        showsVerticalScrollIndicator={false}
      >
        <RestaurantHero
          restaurant={r}
          facts={facts}
          badges={
            <>
              {pureVeg ? (
                <span className="flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[14.5px] font-extrabold text-green-700">
                  <Ionicons name="leaf" size={14} color="#2E9E4F" /> {t("customer.pureVeg")}
                </span>
              ) : null}
              <span className="flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-[14.5px] font-extrabold">
                <Ionicons name="star" size={14} color="#FFC21A" />
                {hasRating
                  ? `${Number(r.rating).toFixed(1)} ${t("customer.countRatings", { count: ratingCountLabel(r.ratingCount) })}`
                  : t("customer.new2")}
              </span>
              {bestOff > 0 ? (
                <span className="rounded-full bg-white px-3 py-1.5 text-[14.5px] font-extrabold text-brand-600">
                  {t("customer.upToPercentPercentOff", { percent: bestOff })}
                </span>
              ) : null}
            </>
          }
          actions={
            <View className="flex-row items-center justify-between">
              <RoundButton icon="arrow-back" label={t("customer.back")} onPress={goBack} />
              <View className="flex-row gap-2">
                <RoundButton
                  icon={isFavorite ? "heart" : "heart-outline"}
                  label={
                    isFavorite ? t("customer.removeFromFavorites") : t("customer.addToFavorites")
                  }
                  onPress={() => toggleFavorite.mutate()}
                  color={isFavorite ? RED : INK}
                />
                <RoundButton
                  icon="share-social-outline"
                  label={t("customer.share")}
                  onPress={() =>
                    Share.share({
                      message: t("customer.nameOnDibaieat", { name: r.name }),
                      url: window.location.origin + window.location.pathname,
                    }).catch(() => {})
                  }
                />
              </View>
            </View>
          }
        />

        <View className="px-4">
          {!r.isOpen ? (
            <Text className="mt-3 rounded-xl bg-red-50 p-2.5 text-[14.5px] text-red-700">
              {t("customer.thisRestaurantIsClosedRightNow")}
              {opensText(r, t) ? <Text className="font-extrabold"> {opensText(r, t)}.</Text> : null}
            </Text>
          ) : null}

          {near?.delivers === false ? (
            <Pressable
              accessibilityRole="button"
              onPress={openLocationSheet}
              className="mt-3 rounded-xl bg-amber-50 p-2.5 active:opacity-80"
            >
              <Text className="text-[14.5px] text-amber-800">
                {t("customer.doesNotDeliverToYou", { distance: distanceText(near.distanceKm) })}
              </Text>
              <Text className="mt-0.5 text-[14.5px] font-extrabold text-brand-600">
                {t("customer.changeDeliveryAddress")}
              </Text>
            </Pressable>
          ) : null}
        </View>

        <div
          className={`lg:grid lg:items-start lg:gap-6 lg:px-4 lg:pt-6 ${
            withCart
              ? "lg:grid-cols-[216px_minmax(0,1fr)_300px] xl:grid-cols-[240px_minmax(0,1fr)_330px] 2xl:grid-cols-[250px_minmax(0,1fr)_360px]"
              : "lg:grid-cols-[216px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)] 2xl:grid-cols-[250px_minmax(0,1fr)]"
          }`}
        >
          {/* ---- a computer: everything on this page, in one list on the left ---- */}
          <nav
            aria-label={r.name}
            className="sticky top-[104px] hidden rounded-[28px] bg-white p-3 shadow-[0_10px_34px_rgba(120,40,10,.09)] lg:block"
          >
            {TABS.map((id) => {
              const on = tab === id;
              return (
                <div key={id}>
                  <button
                    type="button"
                    aria-current={on ? "true" : undefined}
                    onClick={() => setTab(id)}
                    className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-[16.5px] font-extrabold transition-colors ${on ? "bg-cta text-white" : "text-ink-900 hover:bg-brand-50"}`}
                  >
                    <Ionicons name={TAB_INFO[id].icon} size={19} /> {t(TAB_INFO[id].label)}
                  </button>
                  {id === "menu" && on && chips.length > 1 && !narrowed ? (
                    <ul className="my-1.5 max-h-[46dvh] overflow-y-auto">
                      {chips.map(([name, list]) => {
                        const here = (activeSection ?? chips[0][0]) === name;
                        const art = foodImage(name);
                        return (
                          <li key={name}>
                            <button
                              type="button"
                              onClick={() => jumpTo(name)}
                              className={`flex w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-left text-[15.5px] font-bold transition-colors hover:bg-brand-50 ${here ? "bg-brand-50 text-brand-600" : "text-ink-700"}`}
                            >
                              {art ? (
                                // eslint-disable-next-line @next/next/no-img-element -- small local picture
                                <img src={art} alt="" className="h-9 w-10 object-contain" />
                              ) : (
                                <span className="w-10 text-center text-[24px] leading-9">
                                  {name === DEALS ? "\uD83D\uDD25" : foodEmoji(name)}
                                </span>
                              )}
                              <span className="min-w-0 flex-1">{t(name)}</span>
                              <span className="text-[13.5px] text-ink-500">{list.length}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </div>
              );
            })}
          </nav>

          <div className="min-w-0">
            {/* ---- a phone or tablet: tabs ---- */}
            <View className="mx-4 mt-4 flex-row rounded-2xl bg-white p-1 shadow-[0_4px_16px_rgba(120,40,10,.07)] lg:hidden">
              {TABS.map((id) => {
                const on = tab === id;
                return (
                  <Pressable
                    key={id}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    onPress={() => setTab(id)}
                    className={`flex-1 items-center justify-center rounded-xl ${narrow ? "py-1.5" : "flex-row py-2.5"} ${
                      on ? "bg-brand-600" : ""
                    }`}
                  >
                    <Ionicons name={TAB_INFO[id].icon} size={17} color={on ? "#fff" : "#3B3B42"} />
                    <Text
                      className={`text-[13px] font-extrabold ${narrow ? "mt-0.5" : "ml-1.5"} ${on ? "text-white" : "text-ink-700"}`}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {t(TAB_INFO[id].label)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {tab === "reviews" ? (
              <ReviewsTab restaurantId={r.id} rating={r.rating} ratingCount={r.ratingCount} />
            ) : tab === "about" ? (
              <AboutTab r={r} />
            ) : tab === "offers" ? (
              <View className="pt-4">
                <CouponList restaurantId={r.id} />
                <View className="px-4">
                  <Text className="mb-2.5 lean text-[22px] font-extrabold text-[#2A0F0A] md:text-[26px]">
                    {t("customer.dishDeals")}{" "}
                    {dealItems.length > 0 ? (
                      <Text className="font-medium text-ink-500">({dealItems.length})</Text>
                    ) : null}
                  </Text>
                  {dealItems.length === 0 ? (
                    <EmptyState
                      title={t("customer.noDishDealsRightNow")}
                      message={t("customer.thisRestaurantHasNoDiscountedDishes")}
                    />
                  ) : (
                    <View className={GRID}>
                      {dealItems.map((item) => (
                        <DishRow key={item.id} {...dishProps(item)} />
                      ))}
                    </View>
                  )}
                </View>
              </View>
            ) : (
              <View>
                {items.length > 0 ? (
                  <View
                    className="flex-row items-center px-4 pt-4 lg:pb-5 lg:pt-0"
                    style={{ gap: 8 }}
                  >
                    <View className="h-11 flex-1 flex-row items-center rounded-full border border-ink-100 bg-white px-3.5">
                      <Ionicons name="search" size={19} color={RED} />
                      <TextInput
                        value={find}
                        onChangeText={setFind}
                        placeholder={t("customer.searchInThisMenu")}
                        placeholderTextColor="#6B6B76"
                        autoCorrect={false}
                        maxLength={60}
                        accessibilityLabel={t("customer.searchInThisMenu")}
                        className="ml-2 h-11 flex-1 text-[15.5px] text-ink-900"
                        style={Platform.OS === "web" ? { outlineStyle: "none" } : undefined}
                      />
                      {find ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={t("customer.clearSearch")}
                          onPress={() => setFind("")}
                          hitSlop={8}
                        >
                          <Ionicons name="close-circle" size={20} color="#6B6B76" />
                        </Pressable>
                      ) : null}
                    </View>
                    {mixedMenu ? (
                      <Pressable
                        accessibilityRole="switch"
                        accessibilityState={{ checked: vegOnly }}
                        accessibilityLabel={t("customer.vegOnly2")}
                        onPress={() => setVegOnly((v) => !v)}
                        className={`h-11 flex-row items-center rounded-full border px-3.5 ${
                          vegOnly ? "border-green-600 bg-green-100" : "border-ink-100 bg-white"
                        }`}
                      >
                        <VegMark veg />
                        <Text className="text-[14.5px] font-bold text-ink-900">
                          {t("customer.veg")}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}

                {items.some((i) => i.nutrition) ? (
                  <DietChips
                    value={diet}
                    onChange={setDiet}
                    className="px-4 pt-3 lg:pb-5 lg:pt-0"
                  />
                ) : null}

                {narrowed ? (
                  <View className="h-4" />
                ) : chips.length > 1 ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    className="sticky top-0 z-20 bg-[#fff9f5]/95 backdrop-blur md:top-[84px] lg:hidden"
                    contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 12 }}
                  >
                    {chips.map(([name, list]) => {
                      const on = (activeSection ?? chips[0][0]) === name;
                      return (
                        <Pressable
                          key={name}
                          accessibilityRole="button"
                          accessibilityState={{ selected: on }}
                          onPress={() => jumpTo(name)}
                          className={`mr-2 min-w-[78px] items-center rounded-2xl border px-2.5 pb-2 pt-2 ${
                            on ? "border-brand-600 bg-brand-50" : "border-ink-100 bg-white"
                          }`}
                        >
                          {foodImage(name) ? (
                            <Image
                              source={foodImage(name)}
                              style={{ width: 34, height: 34 }}
                              resizeMode="contain"
                              accessibilityIgnoresInvertColors
                            />
                          ) : (
                            <Text style={{ fontSize: 26, height: 34, lineHeight: 34 }}>
                              {name === DEALS ? "\uD83D\uDD25" : foodEmoji(name)}
                            </Text>
                          )}
                          <Text
                            className={`mt-1 text-[13.5px] font-bold ${on ? "text-brand-600" : "text-ink-900"}`}
                          >
                            {t(name)}
                            <Text className="font-medium text-ink-500"> {list.length}</Text>
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                ) : (
                  <View className="h-3 lg:h-0" />
                )}

                {sections.length === 0 ? <MenuSoon name={r.name} /> : null}

                {sections.length > 0 && listed.length === 0 ? (
                  <EmptyState
                    title={t("customer.nothingFound")}
                    message={t("customer.noDishOnThisMenuMatches")}
                  />
                ) : null}

                {!narrowed && dealItems.length > 0 ? (
                  <View
                    id={sectionId(DEALS)}
                    className="mb-3 scroll-mt-28 md:scroll-mt-48 lg:scroll-mt-28"
                  >
                    <Text className="mb-2.5 px-4 lean text-[22px] font-extrabold text-[#2A0F0A] md:text-[26px]">
                      {"\uD83D\uDD25 "}
                      {t("customer.topDeals")}
                    </Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12 }}
                    >
                      {dealItems.slice(0, 8).map((item) => (
                        <DealCard key={item.id} {...dishProps(item)} />
                      ))}
                    </ScrollView>
                  </View>
                ) : null}

                {listed.map(([name, list]) => (
                  <View
                    key={name}
                    id={sectionId(name)}
                    className="mb-2 scroll-mt-28 px-4 md:scroll-mt-48 lg:scroll-mt-28"
                  >
                    <Text className="mb-2.5 lean text-[22px] font-extrabold text-[#2A0F0A] md:text-[26px]">
                      {t(name)} <Text className="font-medium text-ink-500">({list.length})</Text>
                    </Text>
                    <View className={GRID}>
                      {list.map((item) => (
                        <DishRow key={item.id} {...dishProps(item)} />
                      ))}
                    </View>
                  </View>
                ))}
              </View>
            )}
          </div>

          {withCart ? (
            <aside className="sticky top-[104px] hidden lg:block">
              <CartPanel />
            </aside>
          ) : null}
        </div>
      </ScrollView>

      {showCartBar ? (
        <View className="!fixed inset-x-0 bottom-0 z-30 mx-auto animate-fade w-full max-w-2xl px-3 pb-safe lg:hidden">
          <View
            className="flex-row items-center rounded-full bg-brand-600 py-2.5 pl-4 pr-2.5"
            style={{
              shadowColor: "#7A0F12",
              shadowOpacity: 0.3,
              shadowRadius: 14,
              shadowOffset: { width: 0, height: 6 },
              elevation: 8,
            }}
          >
            <View dataSet={{ cart: "" }}>
              <Ionicons name="cart-outline" size={30} color="#fff" />
              <View className="absolute -right-2 -top-2 h-5 min-w-[20px] items-center justify-center rounded-full bg-white px-1">
                <Text className="text-[11px] font-black text-brand-600">{cartCount}</Text>
              </View>
            </View>
            <Text className="ml-4 flex-1 text-[15px] font-bold text-white" numberOfLines={2}>
              {cartCount} {cartCount === 1 ? t("customer.item") : t("customer.items")} {"  |  "}{" "}
              {formatMoney(cartTotal)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("customer.viewCart")}
              href="/cart"
              className="flex-row items-center rounded-full bg-white px-5 py-3 active:opacity-80"
            >
              <Text className="text-[15px] font-extrabold text-brand-600">
                {t("customer.viewCart2")}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {selected ? (
        <ItemSheet item={selected} restaurant={rest} eta={eta} onClose={() => setSelected(null)} />
      ) : null}
    </Screen>
  );
}
