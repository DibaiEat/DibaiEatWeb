"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "@/native/router";
import { useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "@/native";
import { getHome, getNearby } from "@/customer/api/endpoints";
import {
  BottomSheet,
  RED,
  FilterSheet,
  useFavoriteRestaurants,
} from "@/customer/components/home-parts";
import { AreaHeader, Promotions } from "@/customer/components/home-ui";
import { RestaurantRow } from "@/customer/components/restaurant-card";
import { EmptyState, ErrorState, Loading, Screen } from "@/customer/components/ui";
import { applyCollection, matchesText, SORTS, sortRestaurants } from "@/customer/lib/collections";
import { useDeliveryArea } from "@/customer/lib/use-delivery-area";
import { useLive } from "@/customer/lib/use-live";

/** The chips under the search bar. Each is a collection from lib/collections.js. */
const CHIPS = [
  { key: "all", label: "customer.all", icon: "grid" },
  { key: "veg", label: "customer.pureVeg", icon: "leaf" },
  { key: "top", label: "customer.topRated", icon: "star" },
  { key: "fast", label: "customer.fastDelivery", icon: "flash" },
  { key: "offers", label: "customer.offers2", icon: "pricetag" },
  { key: "nearest", label: "customer.nearby", icon: "location" },
];

const CHIP_COLORS = {
  veg: "#2E9E4F",
  top: "#E8A317",
  fast: "#E8590C",
  offers: "#E8A317",
  nearest: "#6A4CC4",
};

const EMPTY = {
  top: "customer.noRestaurantHasBeenRatedYet",
  offers: "customer.noRestaurantHasADealRight",
  veg: "customer.noPureVegRestaurantNearYou",
  fast: "customer.noRestaurantHasToldUsIts",
};

const INK = "#1B1B1F";

function Chip({ chip, selected, onPress }) {
  const t = useT();
  const narrow = useWindowDimensions().width < 350;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      className={`flex-1 items-center rounded-2xl border px-0 py-2.5 transition-colors md:flex-none md:flex-row md:gap-2 md:rounded-full md:px-5 md:py-3 ${
        selected ? "border-brand-600 bg-brand-50 md:bg-cta" : "border-ink-100 bg-white"
      }`}
    >
      {chip.icon ? (
        <Ionicons
          name={chip.icon}
          size={22}
          color={selected ? RED : CHIP_COLORS[chip.key]}
          className={selected ? "md:!text-white" : ""}
        />
      ) : null}
      <Text
        className={`mt-1 text-center md:mt-0 md:text-[15px] md:leading-5 ${narrow ? "text-[10px]" : "text-[11px]"} font-bold leading-[13px] ${selected ? "text-brand-600 md:text-white" : "text-ink-900"}`}
        numberOfLines={3}
      >
        {t(chip.label)}
      </Text>
    </Pressable>
  );
}

/** A list of the restaurants near you, with chips, a text filter and a sort order. */
export default function Restaurants() {
  const t = useT();
  const params = useLocalSearchParams();
  const initial =
    typeof params.filter === "string" && CHIPS.some((c) => c.key === params.filter)
      ? params.filter
      : "all";
  const [chip, setChip] = useState(initial);
  const [text, setText] = useState("");
  const [sort, setSort] = useState("popular");
  const [filters, setFilters] = useState({ openOnly: false, vegOnly: false });
  const [sortOpen, setSortOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const favorites = useFavoriteRestaurants();
  const { where, city, addresses, status } = useDeliveryArea();
  const live = useLive(45_000);

  const key = [where?.lat?.toFixed(3), where?.lng?.toFixed(3)];
  const nearby = useQuery({
    queryKey: ["nearby", ...key],
    queryFn: () => getNearby({ lat: where.lat, lng: where.lng, limit: 50 }),
    enabled: Boolean(where),
    refetchInterval: live,
    placeholderData: keepPreviousData,
  });
  const home = useQuery({
    queryKey: ["home", ...key],
    queryFn: () => getHome(where.lat, where.lng),
    enabled: Boolean(where),
  });

  // The chip picks (and for Top Rated / Fast Delivery / Nearby, orders) the restaurants; the search
  // box and the filter sheet narrow them; "Sort by" re-orders (Popular leaves a chip's own order).
  const base = applyCollection(
    chip,
    (nearby.data?.restaurants ?? []).filter(
      (r) =>
        matchesText(r, text) &&
        (!filters.openOnly || r.isOpen) &&
        (!filters.vegOnly || r.isPureVeg),
    ),
  );
  const ownOrder = chip === "top" || chip === "fast" || chip === "nearest";
  const shown = sort === "popular" && ownOrder ? base : sortRestaurants(sort, base);
  const filtersOn = filters.openOnly || filters.vegOnly;

  return (
    <Screen padded={false}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 36 }}
      >
        <AreaHeader
          back
          title={t("customer.allRestaurants")}
          art="shop"
          subtitle={
            city
              ? t("customer.exploreAllRestaurantsDeliveringInCity", { city })
              : t("customer.exploreAllRestaurantsDeliveringNearYou")
          }
        />

        {/* ---- search + filters ---- */}
        <View
          className="-mt-0.5 mx-4 mb-3 flex-row items-center rounded-full border border-brand-100 bg-white p-1.5"
          style={{
            shadowColor: RED,
            shadowOpacity: 0.2,
            shadowRadius: 16,
            shadowOffset: { width: 0, height: 8 },
            elevation: 8,
          }}
        >
          <View className="h-11 w-11 items-center justify-center rounded-full bg-brand-50">
            <Ionicons name="search" size={22} color={RED} />
          </View>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={t("customer.searchRestaurantsOrCuisines")}
            placeholderTextColor="#6B6B76"
            returnKeyType="search"
            autoCorrect={false}
            maxLength={60}
            accessibilityLabel={t("customer.searchRestaurantsOrCuisines2")}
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("customer.filters")}
            onPress={() => setFilterOpen(true)}
            className={`h-11 w-11 items-center justify-center rounded-full active:opacity-80 ${
              filtersOn ? "bg-brand-500" : "bg-brand-50"
            }`}
          >
            <Ionicons name="options-outline" size={22} color={filtersOn ? "#fff" : RED} />
          </Pressable>
        </View>

        <View className="mb-3 flex-row gap-1.5 px-4 md:mb-6 md:mt-2 md:flex-wrap md:gap-2.5">
          {CHIPS.map((c) => (
            <Chip key={c.key} chip={c} selected={chip === c.key} onPress={() => setChip(c.key)} />
          ))}
        </View>

        {!where ? (
          status === "loading" || status === "idle" || addresses.isLoading ? (
            <Loading />
          ) : (
            <EmptyState
              art="place"
              title={t("customer.whereShouldWeDeliver")}
              message={t("customer.allowLocationAccessOrAddA")}
            />
          )
        ) : nearby.isLoading ? (
          <Loading />
        ) : nearby.isError ? (
          <ErrorState error={nearby.error} onRetry={nearby.refetch} />
        ) : (
          <View className="px-4">
            <View className="mb-3 flex-row items-center justify-between">
              <Text className="flex-1 pr-2 text-[14px] font-extrabold text-ink-900">
                {city
                  ? t("customer.restaurantsInPlaceCount", { place: city, count: shown.length })
                  : t("customer.restaurantsCount2", { count: shown.length })}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("customer.sortBy")}
                onPress={() => setSortOpen(true)}
                className="flex-row items-center active:opacity-70"
              >
                <Text className="text-[13px] text-ink-700">
                  {t("customer.sortBy2")}{" "}
                  <Text className="font-bold text-ink-900">{t(SORTS[sort].label)}</Text>
                </Text>
                <Ionicons name="chevron-down" size={14} color={INK} style={{ marginLeft: 3 }} />
              </Pressable>
            </View>

            {shown.length === 0 ? (
              <EmptyState
                art="bag"
                title={t("customer.nothingHereYet")}
                message={
                  text.trim() || filtersOn
                    ? t("customer.noRestaurantMatchesTryClearingThe")
                    : t(EMPTY[chip] ?? "customer.weDontDeliverToThisArea")
                }
              />
            ) : (
              <View className="md:grid md:grid-cols-2 md:gap-x-5 lg:grid-cols-3 xl:grid-cols-4">
                {shown.map((r) => (
                  <RestaurantRow
                    key={r.id}
                    restaurant={r}
                    isFavorite={favorites.has(r.id)}
                    onToggleFavorite={() => favorites.toggle(r.id)}
                  />
                ))}
              </View>
            )}

            <View className="-mx-4">
              <Promotions
                banners={home.data?.banners ?? []}
                city={city}
                fallback={{
                  badge: t("customer.couponsOffers2"),
                  headline: t("customer.saveOnYourOrder"),
                  subtitle: t("customer.codesYouCanUseNow"),
                  ctaLabel: t("customer.seeCoupons"),
                }}
                onPress={() => router.push("/coupons")}
              />
            </View>
          </View>
        )}
      </ScrollView>

      <FilterSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        filters={filters}
        onChange={setFilters}
        vegLabel={t("customer.pureVegRestaurantsOnly")}
        vegHint={t("customer.hideRestaurantsThatAlsoSellNon")}
      />
      <BottomSheet
        visible={sortOpen}
        onClose={() => setSortOpen(false)}
        title={t("customer.sortBy")}
      >
        {Object.entries(SORTS).map(([k, s]) => (
          <Pressable
            key={k}
            accessibilityRole="button"
            accessibilityState={{ selected: sort === k }}
            onPress={() => {
              setSort(k);
              setSortOpen(false);
            }}
            className="flex-row items-center rounded-2xl px-2 py-3.5 active:bg-brand-50"
          >
            <Text
              className={`flex-1 text-base ${sort === k ? "font-extrabold text-brand-600" : "font-semibold text-ink-900"}`}
            >
              {t(s.label)}
            </Text>
            {sort === k ? <Ionicons name="checkmark" size={20} color={RED} /> : null}
          </Pressable>
        ))}
      </BottomSheet>
    </Screen>
  );
}
