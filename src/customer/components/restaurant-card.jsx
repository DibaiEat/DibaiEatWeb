import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { router } from "@/native/router";
import { Image, Pressable, Text, View } from "@/native";
import { coverOf } from "@/customer/lib/food-images";
import { ShopCover } from "@/customer/components/shop-cover";
import {
  costForTwoPaise,
  etaRange,
  formatMoney,
  kmText,
  ratingCountLabel,
} from "@/customer/lib/format";
import { opensText } from "@/customer/lib/opening";
import { RED } from "@/customer/components/home-parts";
import { Pill } from "@/customer/components/ui";

function Fact({ icon, children }) {
  return (
    <View className="flex-row items-center">
      <Ionicons name={icon} size={18} color="#D8201C" />
      <Text className="ml-1.5 text-[13px] font-semibold text-ink-700 md:text-[14px]">
        {children}
      </Text>
    </View>
  );
}

/** Why nothing can be ordered here right now (shown over the picture), or null when it can. */
function whyNotNow(restaurant, t) {
  if (!restaurant.isOpen) return t("customer.closed");
  return restaurant.hasMenu === false ? t("customer.menuComingSoon") : null;
}

export function RestaurantCard({ restaurant, currency, isFavorite = false, onToggleFavorite }) {
  const t = useT();
  const cuisines = (restaurant.cuisines ?? []).slice(0, 3).join(" • ");
  const notNow = whyNotNow(restaurant, t);
  const opens = opensText(restaurant, t);
  const eta = etaRange(restaurant.avgPrepMinutes, restaurant.distanceKm);
  const cover = coverOf(restaurant);
  const rated = restaurant.ratingCount > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${restaurant.name}${notNow ? `, ${opens ?? notNow}` : ""}`}
      nested
      href={`/restaurant/${restaurant.id}`}
      className="group overflow-hidden rounded-[26px] bg-[#FFFDF9] shadow-lg shadow-brand-600/10 transition duration-300 hover:-translate-y-1.5 hover:shadow-2xl active:opacity-90 md:rounded-[34px]"
    >
      <View className="overflow-hidden">
        {cover ? (
          <Image
            source={{ uri: cover }}
            className="h-36 w-full bg-ink-100 [object-position:50%_25%] !transition-transform !duration-500 group-hover:scale-105 md:h-[clamp(150px,13.4vw,230px)]"
            resizeMode="cover"
            accessibilityIgnoresInvertColors
          />
        ) : (
          <ShopCover
            restaurant={restaurant}
            className="h-36 w-full md:h-[clamp(150px,13.4vw,230px)]"
          />
        )}
        {/* only when delivered orders of the last 30 days show it */}
        {restaurant.popularRank ? (
          <View className="absolute left-0 top-3 flex-row items-center rounded-r-full bg-[#FFC21A] py-1.5 pl-3 pr-4 shadow">
            <Ionicons name="flame" size={16} color="#D8201C" />
            <Text className="ml-1.5 text-[13px] font-extrabold text-ink-900">
              {t("web.popular")}
            </Text>
          </View>
        ) : null}
        {onToggleFavorite ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              isFavorite ? t("customer.removeFromFavorites") : t("customer.addToFavorites")
            }
            onPress={onToggleFavorite}
            className="absolute right-2.5 top-2.5 h-11 w-11 items-center justify-center rounded-full bg-black/50 transition-transform hover:scale-110 active:scale-90"
          >
            <Ionicons
              name={isFavorite ? "heart" : "heart-outline"}
              size={23}
              color={isFavorite ? "#FF5A4D" : "#fff"}
            />
          </Pressable>
        ) : null}
      </View>
      <View className="flex-1 p-4 md:px-6 md:pb-5 md:pt-4">
        <View className="flex-row items-start justify-between">
          <View className="flex-1 pr-2">
            <Text
              className="text-[18px] font-extrabold leading-6 text-ink-900 md:text-[clamp(18px,1.5vw,25px)] md:leading-[1.25]"
              numberOfLines={2}
            >
              {restaurant.name}
            </Text>
            {cuisines ? (
              <Text className="mt-1 text-[14px] text-ink-500 md:text-[15px]" numberOfLines={2}>
                {cuisines}
              </Text>
            ) : null}
          </View>
          <View className="items-end">
            <View className="mb-1.5 flex-row items-center rounded-full bg-[#FFE9BF] px-2.5 py-1">
              <Ionicons name="star" size={15} color="#F2A100" />
              <Text className="ml-1 text-[13px] font-extrabold text-ink-900">
                {rated
                  ? `${Number(restaurant.rating).toFixed(1)} (${ratingCountLabel(restaurant.ratingCount)})`
                  : t("customer.new2")}
              </Text>
            </View>
            {/* a row, because the pill itself always sits at the start */}
            <View className="flex-row">
              <Pill
                label={notNow ?? t("customer.open")}
                tone={!restaurant.isOpen ? "red" : notNow ? "neutral" : "green"}
              />
            </View>
          </View>
        </View>
        {opens ? <Text className="mt-1 text-[13px] text-red-700">{opens}</Text> : null}
        <View className="mt-auto pt-3">
          <View className="flex-row flex-wrap items-center gap-x-5 gap-y-1.5">
            {typeof restaurant.distanceKm === "number" ? (
              <Fact icon="location">{kmText(restaurant.distanceKm)}</Fact>
            ) : null}
            {typeof restaurant.deliveryFeePaise === "number" ? (
              <Fact icon="bicycle">
                {t("customer.deliveryAmount", {
                  amount: formatMoney(restaurant.deliveryFeePaise, currency),
                })}
              </Fact>
            ) : null}
            {eta ? <Fact icon="time-outline">{eta}</Fact> : null}
          </View>
        </View>
      </View>
    </Pressable>
  );
}

/** The card in the home screen's horizontal "Popular Restaurants" row: picture, name, rating, time. */
export function RestaurantTile({ restaurant, isFavorite = false, onToggleFavorite }) {
  const t = useT();
  const cover = coverOf(restaurant);
  const hasRating =
    restaurant.rating !== null && restaurant.rating !== undefined && restaurant.ratingCount > 0;
  const eta = etaRange(restaurant.avgPrepMinutes, restaurant.distanceKm);
  const notNow = whyNotNow(restaurant, t);
  const opens = opensText(restaurant, t);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${restaurant.name}${notNow ? `, ${opens ?? notNow}` : ""}`}
      href={`/restaurant/${restaurant.id}`}
      className="mr-3 rounded-[22px] bg-white p-1.5 active:opacity-90 md:!mr-0 md:!w-auto"
      style={{
        width: 176,
        shadowColor: "#1B1B1F",
        shadowOpacity: 0.1,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 4,
      }}
    >
      <View className="overflow-hidden rounded-2xl">
        {cover ? (
          <Image
            source={{ uri: cover }}
            style={{ width: "100%", height: 108 }}
            className="bg-ink-100"
            resizeMode="cover"
            accessibilityIgnoresInvertColors
          />
        ) : (
          <ShopCover restaurant={restaurant} className="h-[108px] w-full" />
        )}
        {notNow ? (
          <View className="absolute inset-x-0 bottom-0 items-center bg-black/70 py-1">
            <Text className="px-1 text-center text-[11px] font-bold leading-[14px] text-white">
              {notNow}
            </Text>
            {opens ? (
              <Text className="mt-0.5 px-2 text-center text-[11px] font-semibold text-white">
                {opens}
              </Text>
            ) : null}
          </View>
        ) : null}
        {onToggleFavorite ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              isFavorite ? t("customer.removeFromFavorites") : t("customer.addToFavorites")
            }
            onPress={onToggleFavorite}
            hitSlop={6}
            className="absolute right-2 top-2 h-9 w-9 items-center justify-center rounded-full bg-white active:opacity-80"
          >
            <Ionicons
              name={isFavorite ? "heart" : "heart-outline"}
              size={20}
              color={isFavorite ? "#F2511E" : "#1B1B1F"}
            />
          </Pressable>
        ) : null}
      </View>
      <View className="px-2 pb-2 pt-2.5">
        <View style={{ minHeight: 38 }} className="justify-center">
          <Text
            className="text-[15px] font-extrabold leading-[18px] text-ink-900"
            numberOfLines={3}
          >
            {restaurant.name}
          </Text>
        </View>
        <View className="mt-2 flex-row items-center">
          <Ionicons name="star" size={16} color="#F5A623" />
          <Text className="ml-1.5 text-[13px] font-semibold text-ink-700" numberOfLines={1}>
            {hasRating
              ? `${Number(restaurant.rating).toFixed(1)} (${ratingCountLabel(restaurant.ratingCount)})`
              : t("customer.new2")}
          </Text>
        </View>
        {eta ? (
          <View className="mt-1.5 flex-row items-center">
            <Ionicons name="time-outline" size={16} color="#3B3B42" />
            <Text className="ml-1.5 text-[13px] font-semibold text-ink-700">{eta}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/** One restaurant as a row: photo on the left, the facts on the right. Only real facts are shown. */
export function RestaurantRow({ restaurant, isFavorite, onToggleFavorite }) {
  const t = useT();
  const cover = coverOf(restaurant);
  const hasRating =
    restaurant.rating !== null && restaurant.rating !== undefined && restaurant.ratingCount > 0;
  const eta = etaRange(restaurant.avgPrepMinutes, restaurant.distanceKm);
  const notNow = whyNotNow(restaurant, t);
  const opens = opensText(restaurant, t);
  const two = costForTwoPaise(restaurant.avgPricePaise);
  const cuisines = (restaurant.cuisines ?? []).slice(0, 3).join(" \u00B7 ");
  const off = restaurant.bestDealPercent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${restaurant.name}${notNow ? `, ${opens ?? notNow}` : ""}`}
      href={`/restaurant/${restaurant.id}`}
      className="group mb-3 flex-row rounded-[22px] bg-white p-2 transition-transform active:opacity-90 md:mb-4 md:flex-col md:rounded-[28px] md:p-2.5 md:hover:-translate-y-1"
      style={{
        shadowColor: "#1B1B1F",
        shadowOpacity: 0.08,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 3,
      }}
    >
      <View className="h-[112px] w-[104px] overflow-hidden rounded-2xl md:h-[190px] md:w-full md:rounded-[22px]">
        {cover ? (
          <Image
            source={{ uri: cover }}
            className="h-full w-full bg-ink-100"
            resizeMode="cover"
            accessibilityIgnoresInvertColors
          />
        ) : (
          <ShopCover restaurant={restaurant} className="h-full w-full" />
        )}
        {notNow ? (
          <View className="absolute inset-x-0 bottom-0 items-center bg-black/70 py-1">
            <Text className="px-1 text-center text-[11px] font-bold leading-[14px] text-white">
              {notNow}
            </Text>
            {opens ? (
              <Text className="mt-0.5 px-2 text-center text-[11px] font-semibold text-white">
                {opens}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>

      <View className="ml-3 flex-1 justify-between py-0.5 md:mx-2 md:mb-1.5 md:mt-3">
        <View>
          <View className="flex-row items-start">
            <Text
              className="flex-1 text-[16px] font-extrabold leading-5 text-ink-900 md:text-[19px] md:leading-6"
              numberOfLines={3}
            >
              {restaurant.name}
            </Text>
            {onToggleFavorite ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  isFavorite ? t("customer.removeFromFavorites") : t("customer.addToFavorites")
                }
                onPress={onToggleFavorite}
                hitSlop={8}
                className="ml-1 active:opacity-70"
              >
                <Ionicons
                  name={isFavorite ? "heart" : "heart-outline"}
                  size={22}
                  color={isFavorite ? RED : "#1B1B1F"}
                />
              </Pressable>
            ) : null}
          </View>
          {cuisines ? (
            <Text className="mt-0.5 text-[12.5px] text-ink-700" numberOfLines={2}>
              {cuisines}
            </Text>
          ) : null}
          <View className="mt-1.5 flex-row flex-wrap items-center">
            {restaurant.isPureVeg ? (
              <View className="mr-2 flex-row items-center rounded-full bg-green-100 px-2 py-0.5">
                <Ionicons name="leaf" size={11} color="#2E9E4F" />
                <Text className="ml-1 text-[11px] font-bold text-green-700">
                  {t("customer.pureVeg")}
                </Text>
              </View>
            ) : null}
            {off > 0 ? (
              <View className="rounded-full bg-brand-50 px-2 py-0.5">
                <Text className="text-[11px] font-extrabold text-brand-600">
                  {t("customer.upToPercentPercentOff", { percent: off })}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        <View className="mt-2 flex-row flex-wrap items-center">
          <View className="mr-2 flex-row items-center">
            <Ionicons name="star" size={14} color="#F5A623" />
            <Text className="ml-1 text-[12px] font-semibold text-ink-700">
              {hasRating
                ? `${Number(restaurant.rating).toFixed(1)} (${ratingCountLabel(restaurant.ratingCount)})`
                : t("customer.new2")}
            </Text>
          </View>
          {eta ? (
            <View className="mr-2 flex-row items-center">
              <Ionicons name="time-outline" size={14} color="#3B3B42" />
              <Text className="ml-1 text-[12px] font-semibold text-ink-700">{eta}</Text>
            </View>
          ) : null}
          {two ? (
            <Text className="text-[12px] font-semibold text-ink-700">
              {t("customer.amountForTwo", { amount: formatMoney(two) })}
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}
