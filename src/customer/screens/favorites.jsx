"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "@/native/router";
import { useState } from "react";
import { Image, Platform, Pressable, ScrollView, Text, TextInput, View } from "@/native";
import { getFavorites, getNearby, setFavorite } from "@/customer/api/endpoints";
import { RED, VegMark } from "@/customer/components/home-parts";
import { AreaHeader } from "@/customer/components/home-ui";
import { RestaurantRow } from "@/customer/components/restaurant-card";
import { EmptyState, ErrorState, Loading, Screen } from "@/customer/components/ui";
import { foodEmoji } from "@/customer/lib/emoji";
import { foodImage } from "@/customer/lib/food-images";
import { formatMoney } from "@/customer/lib/format";
import { useDeliveryArea } from "@/customer/lib/use-delivery-area";

const norm = (v) => String(v ?? "").toLowerCase();

/** The restaurants and dishes you hearted. Restaurants show the same facts as the All Restaurants list. */
export default function Favorites() {
  const t = useT();
  const params = useLocalSearchParams();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState(params.tab === "dishes" ? "dishes" : "restaurants");
  const [text, setText] = useState("");
  const [cuisine, setCuisine] = useState(null);
  const { where, city } = useDeliveryArea();

  const favorites = useQuery({ queryKey: ["favorites"], queryFn: getFavorites });
  // The facts that depend on where you are (rating, delivery time, deals) come from the nearby list.
  const nearby = useQuery({
    queryKey: ["nearby", where?.lat?.toFixed(3), where?.lng?.toFixed(3)],
    queryFn: () => getNearby({ lat: where.lat, lng: where.lng, limit: 50 }),
    enabled: Boolean(where),
  });
  const unheart = useMutation({
    mutationFn: ({ kind, id }) => setFavorite(kind, id, false),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["favorites"] }),
  });

  if (favorites.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (favorites.isError)
    return (
      <Screen>
        <ErrorState error={favorites.error} onRetry={favorites.refetch} />
      </Screen>
    );

  const { restaurants, items } = favorites.data;
  const near = new Map((nearby.data?.restaurants ?? []).map((r) => [r.id, r]));
  const rich = restaurants.map((r) => ({
    ...r,
    ...near.get(r.id),
    coverUrl: near.get(r.id)?.coverUrl ?? r.coverUrl,
  }));

  // Chips: the cuisines that appear most among your favourites.
  const counts = new Map();
  for (const r of rich)
    for (const c of new Set(r.cuisines ?? [])) counts.set(c, (counts.get(c) ?? 0) + 1);
  const topCuisines = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);

  const q = norm(text.trim());
  const shownRestaurants = rich.filter(
    (r) =>
      (!cuisine || (r.cuisines ?? []).includes(cuisine)) &&
      (!q || norm(r.name).includes(q) || (r.cuisines ?? []).some((c) => norm(c).includes(q))),
  );
  const shownItems = items.filter((i) => !q || norm(i.name).includes(q));

  return (
    <Screen padded={false}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <AreaHeader
          back
          showArea={false}
          art="heart"
          title={tab === "dishes" ? t("customer.savedItems") : t("customer.favouriteRestaurants")}
          subtitle={
            tab === "dishes"
              ? t("customer.yourLikedFoodItems2")
              : city
                ? t("customer.yourSavedRestaurantsInCity", { city })
                : t("customer.yourSavedRestaurants")
          }
        />

        <View className="mx-4 mb-3 flex-row items-center rounded-full border border-ink-100 bg-white px-4">
          <Ionicons name="search" size={22} color="#D92D20" />
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={t("customer.searchInFavourites")}
            placeholderTextColor="#6B6B76"
            autoCorrect={false}
            maxLength={60}
            accessibilityLabel={t("customer.searchInFavourites2")}
            className="ml-3 h-12 flex-1 text-[15px] text-ink-900"
            style={Platform.OS === "web" ? { outlineStyle: "none" } : undefined}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16 }}
          className="mb-3"
        >
          {[
            {
              key: "restaurants",
              label: t("customer.restaurantsCount", { count: restaurants.length }),
            },
            { key: "dishes", label: t("customer.dishesCount", { count: items.length }) },
          ].map((item) => {
            const on = tab === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => setTab(item.key)}
                className={`mr-2 rounded-full border px-4 py-2.5 ${
                  on ? "border-brand-600 bg-brand-600" : "border-ink-100 bg-white"
                }`}
              >
                <Text
                  className={`text-[14px] font-extrabold ${on ? "text-white" : "text-ink-900"}`}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
          {tab === "restaurants"
            ? topCuisines.map(([name, n]) => {
                const on = cuisine === name;
                return (
                  <Pressable
                    key={name}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => setCuisine(on ? null : name)}
                    className={`mr-2 rounded-full border px-4 py-2.5 ${
                      on ? "border-brand-600 bg-brand-50" : "border-ink-100 bg-white"
                    }`}
                  >
                    <Text className="text-[14px] font-bold text-ink-900">
                      {name} ({n})
                    </Text>
                  </Pressable>
                );
              })
            : null}
        </ScrollView>

        <View className="px-4">
          {tab === "restaurants" ? (
            shownRestaurants.length === 0 ? (
              <EmptyState
                art="heart"
                title={
                  restaurants.length === 0
                    ? t("customer.noFavouritesYet")
                    : t("customer.nothingFound")
                }
                message={
                  restaurants.length === 0
                    ? t("customer.tapTheHeartOnARestaurant")
                    : t("customer.noFavouriteMatchesYourSearch")
                }
              />
            ) : (
              <View className="md:grid md:grid-cols-2 md:gap-x-5 xl:grid-cols-3">
                {shownRestaurants.map((r) => (
                  <RestaurantRow
                    key={r.id}
                    restaurant={r}
                    isFavorite
                    onToggleFavorite={() => unheart.mutate({ kind: "restaurants", id: r.id })}
                  />
                ))}
              </View>
            )
          ) : shownItems.length === 0 ? (
            <EmptyState
              art="heart"
              title={
                items.length === 0 ? t("customer.noSavedItemsYet") : t("customer.nothingFound")
              }
              message={
                items.length === 0
                  ? t("customer.tapTheHeartOnADish")
                  : t("customer.noSavedItemMatchesYourSearch")
              }
            />
          ) : (
            shownItems.map((i) => (
              <Pressable
                key={i.id}
                accessibilityRole="button"
                accessibilityLabel={i.name}
                nested
                onPress={() =>
                  router.push({
                    pathname: "/restaurant/[id]",
                    params: { id: i.restaurantId, item: i.id },
                  })
                }
                className="mb-3 flex-row items-center rounded-[22px] bg-white p-2 active:opacity-90"
                style={{
                  shadowColor: "#1B1B1F",
                  shadowOpacity: 0.07,
                  shadowRadius: 10,
                  shadowOffset: { width: 0, height: 3 },
                  elevation: 2,
                }}
              >
                {i.imageUrl ? (
                  <Image
                    source={{ uri: i.imageUrl }}
                    style={{ width: 84, height: 72 }}
                    className="rounded-2xl bg-ink-100"
                    accessibilityIgnoresInvertColors
                  />
                ) : (
                  <View
                    className="items-center justify-center rounded-2xl bg-brand-50"
                    style={{ width: 84, height: 72 }}
                  >
                    {foodImage(i.name, { veg: i.isVeg }) ? (
                      <Image
                        source={foodImage(i.name, { veg: i.isVeg })}
                        style={{ width: 64, height: 52 }}
                        resizeMode="contain"
                        accessibilityIgnoresInvertColors
                      />
                    ) : (
                      <Text style={{ fontSize: 30 }}>{foodEmoji(i.name)}</Text>
                    )}
                  </View>
                )}
                <View className="ml-3 flex-1">
                  <View className="flex-row items-center">
                    <VegMark veg={i.isVeg} />
                    <Text
                      className="flex-1 text-[16px] font-extrabold leading-5 text-ink-900"
                      numberOfLines={4}
                    >
                      {i.name}
                    </Text>
                  </View>
                  <Text className="mt-0.5 text-[15px] font-bold text-ink-900">
                    {i.hasVariants
                      ? t("customer.fromPrice", { price: formatMoney(i.pricePaise) })
                      : formatMoney(i.pricePaise)}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("customer.removeNameFromSavedItems", { name: i.name })}
                  onPress={() => unheart.mutate({ kind: "items", id: i.id })}
                  hitSlop={8}
                  className="p-2 active:opacity-60"
                >
                  <Ionicons name="heart" size={24} color={RED} />
                </Pressable>
              </Pressable>
            ))
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}
