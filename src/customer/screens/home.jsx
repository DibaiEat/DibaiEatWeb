"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useT } from "@/core/i18n";
import { RefreshControl, ScrollView } from "@/native";
import { Ionicons } from "@/native/icons";
import { Link } from "@/native/router";
import { getHome, getNotifications } from "@/customer/api/endpoints";
import {
  BRAND,
  DishCard,
  FilterSheet,
  MenuSheet,
  useFavoriteRestaurants,
} from "@/customer/components/home-parts";
import { HomeBar, Promotions } from "@/customer/components/home-ui";
import { AppSoon } from "@/customer/components/landing/app-soon";
import { Hero } from "@/customer/components/landing/hero";
import { HungryBand, Ribbon } from "@/customer/components/landing/scenes";
import { Craving } from "@/customer/components/landing/craving";
import { Band, CORNER, SectionHead, Waves } from "@/customer/components/landing/section-head";
import { TownMap } from "@/customer/components/landing/town";
import { Everyday, HowItWorks, Partners, Questions } from "@/customer/components/landing/sections";
import { Tracking } from "@/customer/components/landing/tracking";
import { RestaurantCard, RestaurantTile } from "@/customer/components/restaurant-card";
import { Button, EmptyState, ErrorState, Loading, Screen } from "@/customer/components/ui";
import { sortRestaurants } from "@/customer/lib/collections";
import { foodImage } from "@/customer/lib/food-images";
import { useDeliveryArea } from "@/customer/lib/use-delivery-area";
import { useLive } from "@/customer/lib/use-live";
import { useCart } from "@/customer/state/cart";

const NO_FILTERS = { openOnly: false, vegOnly: false };
const WRAP = "wide-list";
/** A row to swipe on a phone; on a big screen everything is there at once. */
const TILES = "md:!grid md:!w-auto md:grid-cols-4 md:gap-5 lg:grid-cols-5";
const CHIP =
  "mr-2 flex h-11 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[14px] font-extrabold shadow-md shadow-black/10 transition-colors md:mr-3 md:h-[52px] md:px-5 md:text-[16px]";
const searchHref = (q) => ({ pathname: "/search", params: { q } });

/** Everything under the stage: what is really on offer near this address. */
function Nearby({ data, city, filters, onClearFilters }) {
  const t = useT();
  const favorites = useFavoriteRestaurants();
  const {
    banners,
    categories,
    restaurants: allRestaurants,
    dishes: allDishes = [],
    currency,
  } = data;
  const restaurants = allRestaurants.filter((r) => !filters.openOnly || r.isOpen);
  const dishes = allDishes.filter((d) => !filters.vegOnly || d.isVeg);
  const cuisines = [...new Set(allRestaurants.flatMap((r) => r.cuisines ?? []))].slice(0, 12);
  const filtersOn = filters.openOnly || filters.vegOnly;
  // "Popular" and "Trending" are only said when delivered orders of the last 30 days show it.
  const popular = restaurants.some((r) => r.popularRank);
  const trending = dishes.some((d) => d.trending);
  const names = [...new Set([...categories.map((c) => c.name), ...cuisines])];

  return (
    <>
      {banners.length > 0 ? (
        <section className={WRAP}>
          <Promotions banners={banners} city={city} />
        </section>
      ) : null}

      {dishes.length > 0 ? (
        <Band wide={WRAP}>
          <Waves size={CORNER} />
          <Waves side="left" className="bottom-0" size={CORNER} />
          <SectionHead
            italic
            badge={t("web.dishesBadge")}
            badgeIcon="fast-food"
            text={t("web.dishesText")}
            className="mb-4 px-4 md:mb-8"
            href="/search"
            action={t("customer.seeAll")}
            title={t(trending ? "customer.trendingNow" : "customer.dishesYouCanOrder")}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12 }}
            contentContainerClassName={`grow-row ${TILES}`}
          >
            {dishes.map((d, i) => (
              <DishCard key={d.id} dish={d} currency={currency} index={i} />
            ))}
          </ScrollView>
        </Band>
      ) : null}

      {popular ? (
        <Band wide={WRAP}>
          <SectionHead
            className="mb-5 px-4 md:mb-10"
            href="/restaurants"
            action={t("customer.seeAll")}
            title={t("customer.popularRestaurants")}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12 }}
            contentContainerClassName={`grow-row ${TILES}`}
          >
            {sortRestaurants("popular", restaurants)
              .slice(0, 10)
              .map((r) => (
                <RestaurantTile
                  key={r.id}
                  restaurant={r}
                  isFavorite={favorites.has(r.id)}
                  onToggleFavorite={() => favorites.toggle(r.id)}
                />
              ))}
          </ScrollView>
        </Band>
      ) : null}

      <Band
        wide={WRAP}
        crumbs={[
          ["mint", "-left-3 top-[34%] w-12 md:left-[.6%] md:w-[5vw]"],
          ["onion", "-right-3 top-[66%] w-12 md:right-[.6%] md:w-[5vw]"],
        ]}
      >
        <Waves size={CORNER} />
        <SectionHead
          badge={t("web.exploreRestaurants")}
          badgeIcon="storefront"
          text={t("web.restaurantsText")}
          className="mb-5 px-4 md:mb-10"
          href="/restaurants"
          action={t("customer.seeAll")}
          title={city ? t("web.cityRestaurants", { city }) : t("customer.allRestaurantsNearYou")}
        />
        {cuisines.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }}
          >
            <Link href="/restaurants" className={`${CHIP} bg-cta text-white`}>
              <Ionicons name="grid" size={18} />
              {t("customer.all")}
            </Link>
            {cuisines.map((name) => (
              <Link
                key={name}
                href={searchHref(name)}
                className={`${CHIP} bg-white hover:bg-cta hover:text-white active:bg-cta active:text-white`}
              >
                {foodImage(name) ? (
                  <img
                    src={foodImage(name)}
                    alt=""
                    loading="lazy"
                    className="h-7 w-7 object-contain"
                  />
                ) : null}
                {name}
              </Link>
            ))}
          </ScrollView>
        ) : null}
        <div className="px-4">
          {restaurants.length > 0 ? (
            <div className="stagger grid gap-4 md:grid-cols-2 md:gap-7 lg:grid-cols-3">
              {restaurants.slice(0, 6).map((r) => (
                <RestaurantCard
                  key={r.id}
                  restaurant={r}
                  currency={currency}
                  isFavorite={favorites.has(r.id)}
                  onToggleFavorite={() => favorites.toggle(r.id)}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              title={t(
                filtersOn
                  ? "customer.noRestaurantsMatchYourFilters"
                  : "customer.noRestaurantsNearby",
              )}
              message={t(
                filtersOn ? "customer.tryTurningAFilterOff" : "customer.weDontDeliverToThisArea",
              )}
              action={
                filtersOn ? (
                  <Button
                    title={t("customer.clearFilters")}
                    variant="secondary"
                    onPress={onClearFilters}
                  />
                ) : null
              }
            />
          )}
        </div>
      </Band>

      <Ribbon names={names} />
      <TownMap restaurants={allRestaurants} />
    </>
  );
}

export default function Home() {
  const t = useT();
  const { where, city, pincode, areaLabel } = useDeliveryArea();
  const cartCount = useCart((s) => s.lines.reduce((n, l) => n + l.quantity, 0));
  const [menuOpen, setMenuOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filters, setFilters] = useState(NO_FILTERS);
  // Banners, categories and open/closed follow what the admin and the restaurants change.
  const live = useLive(45_000);

  const home = useQuery({
    queryKey: ["home", where?.lat?.toFixed(3), where?.lng?.toFixed(3)],
    queryFn: () => getHome(where.lat, where.lng),
    refetchInterval: live,
    placeholderData: keepPreviousData,
  });
  const notifications = useQuery({
    queryKey: ["notifications"],
    queryFn: getNotifications,
    refetchInterval: live,
  });
  const filtersOn = filters.openOnly || filters.vegOnly;
  const openFilters = () => setFilterOpen(true);

  return (
    <Screen padded={false}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={home.isRefetching}
            onRefresh={() => {
              home.refetch();
              notifications.refetch();
            }}
            tintColor={BRAND}
          />
        }
      >
        <Hero
          categories={home.data?.categories ?? []}
          city={city}
          pincode={pincode}
          areaLabel={areaLabel}
          cartCount={cartCount}
          unread={notifications.data?.unreadCount ?? 0}
          filtersOn={filtersOn}
          onFilter={openFilters}
          onMenu={() => setMenuOpen(true)}
        />

        {/* one warm paper colour under all the sections; flow-root keeps the search over the stage */}
        <div className="flow-root bg-[#FFF8EC]">
          {/* ---- search on a phone (a big screen has it on the stage) ---- */}
          <div className="relative z-20 mx-4 -mt-[30px] flex items-center rounded-full bg-white p-1.5 shadow-xl shadow-black/20 md:hidden">
            <Link
              href="/search"
              className="flex min-h-12 min-w-0 flex-1 items-center gap-3 pl-3.5 text-[14px] font-semibold leading-[18px] text-ink-500"
            >
              <Ionicons name="search" size={23} color="#D8201C" />
              <span className="line-clamp-2">{t("customer.searchFoodShort")}</span>
            </Link>
            <button
              type="button"
              onClick={openFilters}
              aria-label={t(filtersOn ? "customer.filtersOn" : "customer.filters")}
              className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink-900 text-white active:scale-90"
            >
              <Ionicons name="options" size={22} />
              {filtersOn ? (
                <span className="absolute right-2 top-2 h-3 w-3 rounded-full border-2 border-ink-900 bg-[#FFC21A]" />
              ) : null}
            </button>
          </div>

          <Craving categories={home.data?.categories ?? []} city={city} />

          {home.isError && !home.data ? (
            <div className="py-10">
              <ErrorState error={home.error} onRetry={home.refetch} />
            </div>
          ) : home.data ? (
            <Nearby
              data={home.data}
              city={city}
              filters={filters}
              onClearFilters={() => setFilters(NO_FILTERS)}
            />
          ) : (
            <div className="py-20">
              <Loading />
            </div>
          )}

          <HowItWorks />
          <Tracking />
          <Everyday />
          <AppSoon />
          <Partners />
          <Questions />
        </div>
        <HungryBand />
      </ScrollView>

      <HomeBar onMenu={() => setMenuOpen(true)} />
      <MenuSheet visible={menuOpen} onClose={() => setMenuOpen(false)} />
      <FilterSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        filters={filters}
        onChange={setFilters}
      />
    </Screen>
  );
}
