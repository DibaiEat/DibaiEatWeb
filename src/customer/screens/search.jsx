"use client";

import { DIETS } from "#shared";
import { useT } from "@/core/i18n";
import { useSiteConfig } from "@/core/site-config";
import { Ionicons } from "@/native/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "@/native/router";
import { useEffect, useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  Platform,
} from "@/native";
import {
  addSearchHistory,
  clearSearchHistory,
  getHome,
  getNearby,
  getSearchHistory,
  search,
} from "@/customer/api/endpoints";
import { BRAND, useFavoriteRestaurants, VegMark } from "@/customer/components/home-parts";
import { AreaHeader, Promotions, SectionHeader } from "@/customer/components/home-ui";
import { DietChips, NutritionLine } from "@/customer/components/nutrition";
import { RestaurantRow, RestaurantTile } from "@/customer/components/restaurant-card";
import { EmptyState, ErrorState, Loading, Screen, SectionTitle } from "@/customer/components/ui";
import { foodEmoji } from "@/customer/lib/emoji";
import { FOOD_ART, foodImage } from "@/customer/lib/food-images";
import { formatMoney } from "@/customer/lib/format";
import { sortRestaurants } from "@/customer/lib/collections";
import { useDeliveryArea } from "@/customer/lib/use-delivery-area";
import { useLive } from "@/customer/lib/use-live";

const openList = (filter) => router.push({ pathname: "/restaurants", params: { filter } });

/** The quick filters under the search bar. Each opens the matching list of nearby restaurants. */
const QUICK = [
  {
    filter: "all",
    label: "customer.seeAll2",
    icon: "storefront-outline",
    color: "#F2511E",
    bg: "#FFE9DF",
  },
  {
    filter: "top",
    label: "customer.topRated",
    icon: "star-outline",
    color: "#2E9E4F",
    bg: "#E4F6E8",
  },
  {
    filter: "nearest",
    label: "customer.nearest",
    icon: "location-outline",
    color: "#6A4CC4",
    bg: "#EEE8FB",
  },
  {
    filter: "offers",
    label: "customer.offers2",
    icon: "pricetag-outline",
    color: "#E8A317",
    bg: "#FFF3D6",
  },
  { filter: "veg", label: "customer.pureVeg", icon: "leaf", color: "#2E9E4F", bg: "#FDE6EA" },
];

/** The "collections": a coloured card with a title and a dish; opens the list that fits. */
const COLLECTION_TILES = [
  { filter: "loved", title: "customer.mostLoved", art: FOOD_ART.paneer },
  { filter: "new", title: "customer.newlyAddedRestaurants", art: FOOD_ART.biryani },
  { filter: "budget", title: "customer.budgetFriendly", art: FOOD_ART.burger },
  { filter: "offers", title: "customer.greatOffersDeals", art: FOOD_ART.pizza },
];

const TILE_COLORS = [
  "linear-gradient(145deg,#F4524A,#D3161C)",
  "linear-gradient(145deg,#FF9F43,#F2691B)",
  "linear-gradient(145deg,#FFD65C,#F6B200)",
];

/** A category: its picture on red, orange or yellow, the name below. */
function GridTile({ name, imageUrl, index, onPress }) {
  const own = imageUrl ? { uri: imageUrl } : foodImage(name);
  return (
    <button
      type="button"
      onClick={onPress}
      className="group flex flex-col rounded-[20px] bg-white text-center shadow-[0_8px_22px_rgba(120,40,10,.1)] transition-transform hover:-translate-y-1 active:scale-95 md:rounded-[24px]"
    >
      <span
        className="flex aspect-[1.24] w-full items-center justify-center overflow-hidden rounded-[20px] md:rounded-[24px]"
        style={{ backgroundImage: TILE_COLORS[index % 3] }}
      >
        {own ? (
          // eslint-disable-next-line @next/next/no-img-element -- small local picture, or one of the admin
          <img
            src={own.uri ?? own}
            alt=""
            className={
              imageUrl
                ? "h-full w-full object-cover"
                : "h-[82%] w-[82%] object-contain drop-shadow-[0_6px_6px_rgba(60,10,0,.35)] transition-transform duration-300 group-hover:scale-110"
            }
          />
        ) : (
          <span className="text-[30px] md:text-[40px]">{foodEmoji(name)}</span>
        )}
      </span>
      <span className="flex min-h-[40px] flex-1 items-center justify-center px-1 py-1.5 text-[11.5px] font-extrabold leading-[14px] text-ink-900 md:min-h-[46px] md:text-[14px] md:leading-[17px]">
        {name}
      </span>
    </button>
  );
}

export default function Explore() {
  const t = useT();
  const params = useLocalSearchParams();
  const queryClient = useQueryClient();
  const [text, setText] = useState(typeof params.q === "string" ? params.q : "");
  const [term, setTerm] = useState(text.trim());
  const [chosenDiet, setDiet] = useState(() =>
    Object.hasOwn(DIETS, String(params.diet)) ? params.diet : null,
  );
  const { nutritionSearch } = useSiteConfig();
  const diet = nutritionSearch ? chosenDiet : null;
  const [allCategories, setAllCategories] = useState(false);
  const favorites = useFavoriteRestaurants();
  const { where, city } = useDeliveryArea();
  const live = useLive(45_000);

  // A category tapped on Home arrives as ?q=...: show it in the box (the debounce below runs the search).
  useEffect(() => {
    if (typeof params.q === "string") setText(params.q);
  }, [params.q]);

  // Debounce so we don't hit the API on every keystroke.
  useEffect(() => {
    const timer = setTimeout(() => setTerm(text.trim()), 400);
    return () => clearTimeout(timer);
  }, [text]);

  const key = [where?.lat?.toFixed(3), where?.lng?.toFixed(3)];
  const results = useQuery({
    // Only places that deliver to where the customer is.
    queryKey: ["search", term, diet, ...key],
    queryFn: () => search(term.length >= 2 ? term : "", where, diet),
    enabled: term.length >= 2 || Boolean(diet),
  });
  const history = useQuery({ queryKey: ["search-history"], queryFn: getSearchHistory });
  const remember = useMutation({
    mutationFn: addSearchHistory,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["search-history"] }),
  });
  const clear = useMutation({
    mutationFn: clearSearchHistory,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["search-history"] }),
  });

  const home = useQuery({
    queryKey: ["home", ...key],
    queryFn: () => getHome(where.lat, where.lng),
    enabled: Boolean(where),
    refetchInterval: live,
  });
  const nearby = useQuery({
    queryKey: ["nearby", ...key],
    queryFn: () => getNearby({ lat: where.lat, lng: where.lng, limit: 50 }),
    enabled: Boolean(where),
    refetchInterval: live,
  });

  const data = results.data;
  const empty = data && !data.restaurants.length && !data.items.length && !data.categories.length;
  const searching = term.length >= 2 || Boolean(diet);

  const restaurants = nearby.data?.restaurants ?? home.data?.restaurants ?? [];
  const everyCategory = home.data?.categories ?? [];
  const categories = allCategories ? everyCategory : everyCategory.slice(0, 12);
  const cuisines = [...new Set(restaurants.flatMap((r) => r.cuisines ?? []))].slice(0, 12);

  return (
    <Screen padded={false}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 36 }}
      >
        <AreaHeader
          title={city ? t("web.exploreTitle", { city }) : t("customer.explore")}
          art="combo"
          subtitle={
            city
              ? t("customer.discoverRestaurantsCuisinesAndAmazingFood", { city })
              : t("customer.discoverRestaurantsCuisinesAndAmazingFood2")
          }
        />

        {/* ---- search ---- */}
        <View
          className="-mt-0.5 mx-4 mb-3 flex-row items-center rounded-full border border-brand-100 bg-white p-1.5"
          style={{
            shadowColor: BRAND,
            shadowOpacity: 0.2,
            shadowRadius: 16,
            shadowOffset: { width: 0, height: 8 },
            elevation: 8,
          }}
        >
          <View className="h-11 w-11 items-center justify-center rounded-full bg-brand-50">
            <Ionicons name="search" size={22} color={BRAND} />
          </View>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={t("customer.searchForRestaurantsDishesOrCuisines2")}
            placeholderTextColor="#6B6B76"
            returnKeyType="search"
            autoCorrect={false}
            maxLength={60}
            accessibilityLabel={t("customer.searchRestaurantsDishesOrCuisines")}
            onSubmitEditing={() => text.trim().length >= 2 && remember.mutate(text.trim())}
            className="mx-3 flex-1 py-2 text-[14px] font-medium text-ink-900"
            style={Platform.OS === "web" ? { outlineStyle: "none" } : undefined}
          />
          {text ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("customer.clearSearch")}
              onPress={() => setText("")}
              hitSlop={8}
              className="mr-2 h-8 w-8 items-center justify-center rounded-full bg-ink-100 active:opacity-70"
            >
              <Ionicons name="close" size={18} color="#3B3B42" />
            </Pressable>
          ) : null}
        </View>

        {nutritionSearch ? (
          <DietChips value={diet} onChange={setDiet} className="mb-4 px-4" />
        ) : null}

        {searching ? (
          <View className="px-4">
            {results.isLoading ? (
              <Loading />
            ) : results.isError ? (
              <ErrorState error={results.error} onRetry={results.refetch} />
            ) : empty ? (
              <EmptyState
                art="bag"
                title={t("customer.noResults")}
                message={diet ? t("web.dietNothing") : t("customer.nothingFoundForTerm", { term })}
              />
            ) : data ? (
              <View className="pb-8">
                {data.restaurants.length > 0 ? (
                  <SectionTitle>{t("customer.restaurants")}</SectionTitle>
                ) : null}
                <View className="md:grid md:grid-cols-2 md:gap-x-5 lg:grid-cols-3 xl:grid-cols-4">
                  {data.restaurants.map((r) => (
                    <RestaurantRow
                      key={r.id}
                      restaurant={r}
                      isFavorite={favorites.has(r.id)}
                      onToggleFavorite={() => favorites.toggle(r.id)}
                    />
                  ))}
                </View>
                {data.items.length > 0 ? <SectionTitle>{t("rating.dishes")}</SectionTitle> : null}
                <View className="lg:grid lg:grid-cols-3 lg:gap-x-4">
                  {data.items.map((i) => (
                    <Pressable
                      key={i.id}
                      onPress={() =>
                        router.push({
                          pathname: "/restaurant/[id]",
                          params: { id: i.restaurant.id, item: i.id },
                        })
                      }
                      className="mb-2 flex-row items-center justify-between rounded-xl border border-ink-100 bg-white p-3"
                    >
                      <View className="h-12 w-14 items-center justify-center overflow-hidden rounded-xl bg-brand-50">
                        {i.imageUrl || foodImage(i.name, { veg: i.isVeg }) ? (
                          <Image
                            source={
                              i.imageUrl ? { uri: i.imageUrl } : foodImage(i.name, { veg: i.isVeg })
                            }
                            style={
                              i.imageUrl ? { width: 56, height: 48 } : { width: 44, height: 36 }
                            }
                            resizeMode={i.imageUrl ? "cover" : "contain"}
                            accessibilityIgnoresInvertColors
                          />
                        ) : (
                          <Text style={{ fontSize: 24 }}>{foodEmoji(i.name)}</Text>
                        )}
                      </View>
                      <View className="ml-3 flex-1 pr-3">
                        <View className="flex-row items-center">
                          <VegMark veg={i.isVeg} />
                          <Text className="flex-1 font-bold text-ink-900" numberOfLines={2}>
                            {i.name}
                          </Text>
                        </View>
                        <Text className="mt-0.5 text-xs text-ink-500" numberOfLines={2}>
                          {i.restaurant.name}
                          {i.isAvailable === false || i.restaurant.isOpen === false
                            ? ` \u2022 ${t("customer.notAvailableNow")}`
                            : ""}
                        </Text>
                        <NutritionLine nutrition={i.nutrition} className="mt-1" />
                      </View>
                      <Text className="font-semibold text-ink-700">
                        {i.hasVariants
                          ? t("customer.fromPrice", { price: formatMoney(i.pricePaise) })
                          : formatMoney(i.pricePaise)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                {data.categories.length > 0 ? (
                  <SectionTitle>{t("customer.categories")}</SectionTitle>
                ) : null}
                <View className="flex-row flex-wrap">
                  {data.categories.map((c) => (
                    <Pressable
                      key={c.id}
                      onPress={() => setText(c.name)}
                      className="mb-2 mr-2 rounded-full bg-brand-50 px-3 py-1.5"
                    >
                      <Text className="font-semibold text-brand-700">{c.name}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        ) : (
          <>
            {/* ---- recent searches ---- */}
            {history.data?.history?.length ? (
              <View className="px-4">
                <SectionTitle
                  action={
                    <Pressable onPress={() => clear.mutate()}>
                      <Text className="font-semibold text-brand-600">{t("customer.clear")}</Text>
                    </Pressable>
                  }
                >
                  {t("customer.recentSearches")}
                </SectionTitle>
                <View className="flex-row flex-wrap">
                  {history.data.history.map((h) => (
                    <Pressable
                      key={h.id}
                      onPress={() => setText(h.query)}
                      className="mb-2 mr-2 rounded-full bg-ink-100 px-3 py-1.5"
                    >
                      <Text className="text-ink-700">{h.query}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            {/* ---- quick filters ---- */}
            <View
              className="mx-4 flex-row rounded-[26px] bg-white p-1.5 shadow-[0_8px_24px_rgba(120,40,10,.1)] md:p-2.5"
              style={{ gap: 6 }}
            >
              {QUICK.map((q) => (
                <Pressable
                  key={q.filter}
                  accessibilityRole="button"
                  accessibilityLabel={t(q.label)}
                  onPress={() => openList(q.filter)}
                  className="flex-1 items-center rounded-[20px] px-0.5 py-3 transition-transform hover:scale-[1.03] active:opacity-80 md:py-4"
                  style={{ backgroundColor: q.bg }}
                >
                  <Ionicons name={q.icon} size={26} color={q.color} />
                  <Text
                    className="mt-1.5 text-center text-[11px] font-extrabold leading-[14px] text-ink-900 md:text-[16px] md:leading-5"
                    numberOfLines={2}
                  >
                    {t(q.label)}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* ---- food categories ---- */}
            {categories.length > 0 ? (
              <>
                <SectionHeader
                  title={t("customer.foodCategories")}
                  actionLabel={allCategories ? t("customer.showLess") : t("customer.seeAll2")}
                  onAction={
                    everyCategory.length > 12 ? () => setAllCategories((v) => !v) : undefined
                  }
                />
                <View className="grid grid-cols-4 gap-2 px-4 min-[480px]:grid-cols-6 md:gap-4 xl:grid-cols-12">
                  {categories.map((c, i) => (
                    <GridTile
                      key={c.id}
                      name={c.name}
                      imageUrl={c.imageUrl}
                      index={i}
                      onPress={() => setText(c.name)}
                    />
                  ))}
                </View>
              </>
            ) : null}

            {/* ---- offers ---- */}
            <Promotions
              banners={home.data?.banners ?? []}
              city={city}
              fallback={{
                badge: t("customer.exploreNearbyFood"),
                headline: t("customer.findLocalFavourites"),
                subtitle: t("customer.popularPlacesNearYou"),
                ctaLabel: t("customer.orderNow"),
              }}
              onPress={() => openList("all")}
            />

            {/* ---- cuisines ---- */}
            {cuisines.length > 0 ? (
              <>
                <SectionHeader
                  title={t("customer.cuisinesAroundYou")}
                  onAction={() => openList("all")}
                  actionLabel={t("customer.seeAll2")}
                />
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{
                    paddingHorizontal: 16,
                    paddingTop: 4,
                    paddingBottom: 18,
                  }}
                >
                  {cuisines.map((name, i) => (
                    <Pressable
                      key={name}
                      accessibilityRole="button"
                      accessibilityLabel={name}
                      onPress={() => setText(name)}
                      className="items-center rounded-[22px] bg-white px-1 pb-2.5 pt-3 shadow-[0_6px_16px_rgba(120,40,10,.09)] transition-transform hover:-translate-y-1 active:opacity-80"
                      style={{
                        width: 96,
                        height: 100,
                        marginRight: i === cuisines.length - 1 ? 0 : 10,
                      }}
                    >
                      <View
                        style={{ width: 52, height: 52 }}
                        className="items-center justify-center"
                      >
                        {foodImage(name) ? (
                          <Image
                            source={foodImage(name)}
                            style={{ width: 52, height: 52 }}
                            resizeMode="contain"
                            accessibilityIgnoresInvertColors
                          />
                        ) : (
                          <Text style={{ fontSize: 38, height: 52, lineHeight: 52 }}>
                            {foodEmoji(name)}
                          </Text>
                        )}
                      </View>
                      <View className="mt-1 flex-1 justify-center">
                        <Text
                          className="text-center text-[12px] font-extrabold leading-4 text-ink-900"
                          numberOfLines={2}
                        >
                          {name}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
                </ScrollView>
              </>
            ) : null}

            {/* ---- collections ---- */}
            <SectionHeader title={t("customer.restaurantsByCollection")} />
            <div className="grid grid-cols-2 gap-3 px-4 md:gap-5 lg:grid-cols-4">
              {COLLECTION_TILES.map((tile, i) => (
                <button
                  key={tile.title}
                  type="button"
                  onClick={() => openList(tile.filter)}
                  className={`group relative isolate flex h-[132px] items-start overflow-hidden rounded-[24px] p-3.5 text-left shadow-[0_10px_24px_rgba(120,40,10,.14)] transition-transform hover:-translate-y-1 active:scale-95 md:h-[168px] md:rounded-[30px] md:p-6 ${i % 3 === 2 ? "text-ink-900" : "text-white"}`}
                  style={{ backgroundImage: TILE_COLORS[i % 3] }}
                >
                  <span className="lean block max-w-[80%] text-[16px] font-extrabold leading-[19px] md:text-[23px] md:leading-[28px]">
                    {t(tile.title)}
                  </span>
                  {/* eslint-disable-next-line @next/next/no-img-element -- small local picture */}
                  <img
                    src={tile.art}
                    alt=""
                    loading="lazy"
                    className="absolute -bottom-2 -right-3 -z-10 h-[60%] w-[52%] object-contain object-bottom drop-shadow-[0_8px_8px_rgba(60,10,0,.35)] transition-transform duration-300 group-hover:scale-110 md:-right-2 md:h-[80%] md:w-[52%]"
                  />
                </button>
              ))}
            </div>

            {/* ---- popular near you ---- */}
            <SectionHeader
              title={t(
                restaurants.some((r) => r.popularRank)
                  ? "customer.popularNearYou"
                  : "customer.nearestToYou",
              )}
              onAction={() => openList("all")}
              actionLabel={t("customer.seeAll2")}
            />
            {restaurants.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12 }}
              >
                {sortRestaurants("popular", restaurants)
                  .slice(0, 12)
                  .map((r) => (
                    <div key={r.id} className="shrink-0 md:mr-4 md:w-[250px]">
                      <RestaurantTile
                        restaurant={r}
                        isFavorite={favorites.has(r.id)}
                        onToggleFavorite={() => favorites.toggle(r.id)}
                      />
                    </div>
                  ))}
              </ScrollView>
            ) : (
              <View className="px-4">
                <EmptyState
                  title={
                    where ? t("customer.noRestaurantsNearby") : t("customer.whereShouldWeDeliver")
                  }
                  message={
                    where
                      ? t("customer.weDontDeliverToThisArea")
                      : t("customer.allowLocationAccessOrAddA")
                  }
                />
              </View>
            )}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
