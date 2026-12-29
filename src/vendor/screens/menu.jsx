"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useT } from "@/core/i18n";
import { Alert, Pressable, ScrollView, Switch, Text, View } from "@/native";
import { Ionicons } from "@/native/icons";
import { router } from "@/native/router";
import { getCategories, getMenu, updateItem } from "@/vendor/api/endpoints";
import { DishPhoto, PageTitle, SearchBox } from "@/vendor/components/dash";
import { restaurantGate } from "@/vendor/components/gate";
import { EmptyState, ErrorState, Loading, Screen, errorText } from "@/vendor/components/ui";
import { BRAND, BigButton, Segmented } from "@/vendor/components/vendor-ui";
import { formatMoney } from "@/vendor/lib/format";
import { useRestaurant } from "@/vendor/state/restaurant";

/** What customers see: a dish sold in sizes starts at its cheapest size, not at the base price. */
function priceLabel(item, t) {
  const sizes = item.variants ?? [];
  if (sizes.length === 0) return formatMoney(item.pricePaise);
  const on = sizes.filter((v) => v.isAvailable);
  const from = Math.min(...(on.length > 0 ? on : sizes).map((v) => v.pricePaise));
  return t("partner.fromPrice", { price: formatMoney(from) });
}

/** The green or red square of Indian menus. */
function VegMark({ veg }) {
  const t = useT();
  return (
    <span
      role="img"
      aria-label={t(veg ? "customer.veg" : "customer.nonVeg")}
      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border-2 bg-white ${veg ? "border-green-700" : "border-red-700"}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${veg ? "bg-green-700" : "bg-red-700"}`} />
    </span>
  );
}

function Stock({ item }) {
  const t = useT();
  if (!Number.isInteger(item.stockQty)) return null;
  const none = item.stockQty === 0;
  const low = none || item.stockQty <= (item.lowStockThreshold ?? 0);
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[12px] font-bold ${low ? "bg-red-50 text-red-700" : "bg-[#F4F4F6] text-ink-700"}`}
    >
      {none ? t("partner.soldOutShort") : t("partner.stockLeft", { count: item.stockQty })}
    </span>
  );
}

/** One dish: a row on a phone, a card with a large picture on a big screen. */
function DishCard({ item, onToggle, busy }) {
  const t = useT();
  return (
    <div className="flex items-center rounded-[20px] border border-ink-100 bg-white p-3 shadow-[0_3px_10px_rgba(27,27,31,.06)] sm:flex-col sm:items-stretch sm:p-3.5">
      {/* The switch sits NEXT TO the part that opens the dish, so tapping it never opens it. */}
      <Pressable
        accessibilityLabel={t("partner.edit", { name: item.name })}
        href={{ pathname: "/menu-item", params: { id: item.id } }}
        className="flex-1 flex-row items-center active:opacity-70 sm:!flex-col sm:!items-stretch"
      >
        <DishPhoto
          dish={item}
          width={280}
          className={`h-[72px] w-[72px] rounded-2xl sm:h-[150px] sm:w-full ${item.isAvailable ? "" : "opacity-50 grayscale"}`}
        />
        <div className="ml-3 min-w-0 flex-1 pr-2 sm:ml-0 sm:mt-3 sm:pr-0">
          <div className="flex items-start gap-2">
            <VegMark veg={item.isVeg} />
            <p className="min-w-0 flex-1 text-[15px] font-extrabold leading-snug text-ink-900">
              {item.name}
            </p>
            <Ionicons
              name="create-outline"
              size={19}
              color={BRAND}
              style={{ flexShrink: 0 }}
              className="hidden sm:block"
            />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <p className="text-[15px] font-extrabold text-ink-900">{priceLabel(item, t)}</p>
            {item.rating && item.ratingCount > 0 ? (
              <span className="flex items-center gap-1 text-[13px] font-bold text-ink-700">
                <Ionicons name="star" size={13} color="#E99B06" />
                {item.rating.toFixed(1)}
              </span>
            ) : null}
            <Stock item={item} />
          </div>
        </div>
      </Pressable>
      <div className="flex shrink-0 items-center justify-between sm:mt-3 sm:border-t sm:border-ink-100 sm:pt-3">
        <span
          className={`hidden text-[13px] font-extrabold sm:block ${item.isAvailable ? "text-green-700" : "text-ink-500"}`}
        >
          {item.isAvailable ? t("partner.available") : t("customer.unavailable")}
        </span>
        <Switch
          value={item.isAvailable}
          disabled={busy}
          onValueChange={onToggle}
          trackColor={{ true: "#16A34A" }}
          accessibilityLabel={t("partner.available2", { name: item.name })}
        />
      </div>
    </div>
  );
}

export default function Menu() {
  const t = useT();
  const queryClient = useQueryClient();
  const mine = useRestaurant();
  const restaurantId = mine.restaurant?.id;
  const [tab, setTab] = useState("all");
  const [category, setCategory] = useState(null);
  const [search, setSearch] = useState("");

  const menu = useQuery({
    queryKey: ["menu", restaurantId],
    queryFn: () => getMenu(restaurantId),
    enabled: Boolean(restaurantId),
  });
  const categories = useQuery({ queryKey: ["categories"], queryFn: getCategories });

  const toggle = useMutation({
    mutationFn: ({ id, isAvailable }) => updateItem(restaurantId, id, { isAvailable }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["menu", restaurantId] }),
    onError: (e) => Alert.alert(t("partner.couldNotUpdate"), errorText(e)),
  });

  const gate = restaurantGate(mine);
  if (gate) return gate;
  if (menu.isLoading || menu.isError)
    return (
      <Screen>
        {menu.isLoading ? <Loading /> : <ErrorState error={menu.error} onRetry={menu.refetch} />}
      </Screen>
    );

  const all = menu.data.items.filter((i) => i.isActive);
  // Only the categories this restaurant uses.
  const used = (categories.data?.categories ?? []).filter((c) =>
    all.some((i) => i.categoryId === c.id),
  );
  const chosen = used.some((c) => c.id === category) ? category : null;
  const words = search.trim().toLowerCase();
  const items = all.filter(
    (i) =>
      (tab === "all" || i.isAvailable === (tab === "available")) &&
      (!chosen || i.categoryId === chosen) &&
      i.name.toLowerCase().includes(words),
  );

  const addDish = (
    <BigButton
      title={t("partner.addFoodItem")}
      icon="add"
      onPress={() => router.push("/menu-item")}
    />
  );
  const chip = (key, label) => (
    <button
      key={key ?? "all"}
      type="button"
      aria-pressed={chosen === key}
      onClick={() => setCategory(key)}
      className={`h-10 shrink-0 whitespace-nowrap rounded-full border px-4 text-[14px] font-bold ${chosen === key ? "border-brand-600 bg-brand-50 text-brand-700" : "border-ink-100 bg-white text-ink-700 hover:border-brand-300"}`}
    >
      {label}
    </button>
  );

  return (
    <Screen wide>
      <PageTitle title={t("partner.menuManagement")}>
        <View className="!hidden w-[230px] lg:!flex">{addDish}</View>
      </PageTitle>
      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-5">
        <Segmented
          value={tab}
          onChange={setTab}
          tabs={[
            { key: "all", label: t("partner.allItems", { length: all.length }) },
            { key: "available", label: t("partner.available") },
            { key: "unavailable", label: t("customer.unavailable") },
          ]}
        />
        <SearchBox value={search} onChange={setSearch} label={t("customer.searchInThisMenu")} />
      </div>
      {used.length > 1 ? (
        <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:mt-0 lg:flex-wrap lg:px-0">
          {chip(null, t("customer.all"))}
          {used.map((c) => chip(c.id, c.name))}
        </div>
      ) : null}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 12 }}
      >
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:mt-5 lg:grid-cols-3 lg:gap-5 xl:grid-cols-4">
          {items.map((item) => (
            <DishCard
              key={item.id}
              item={item}
              busy={toggle.isPending}
              onToggle={(isAvailable) => toggle.mutate({ id: item.id, isAvailable })}
            />
          ))}
        </div>
        {items.length === 0 ? (
          <EmptyState
            title={all.length === 0 ? t("customer.noDishesYet") : t("customer.nothingHere")}
            message={all.length === 0 ? t("partner.addYourFirstDishWithThe") : undefined}
          />
        ) : null}
      </ScrollView>
      {/* always in reach on a phone, just above the bar at the bottom */}
      <View className="!sticky bottom-[calc(72px+env(safe-area-inset-bottom))] z-10 pb-3 pt-2 md:!bottom-3 lg:!hidden">
        {addDish}
      </View>
    </Screen>
  );
}
