"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "@/native/router";
import { useState } from "react";
import { Alert, FlatList, Image, Pressable, Switch, Text, View } from "@/native";
import { getMenu, updateItem } from "@/vendor/api/endpoints";
import { restaurantGate } from "@/vendor/components/gate";
import { EmptyState, ErrorState, Loading, Screen, errorText } from "@/vendor/components/ui";
import { BigButton, Panel, Segmented } from "@/vendor/components/vendor-ui";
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

export function DishThumb({ item, size = 56 }) {
  return item.imageUrl ? (
    <Image
      source={{ uri: item.imageUrl }}
      style={{ width: size, height: size }}
      className="rounded-xl bg-ink-100"
      accessibilityIgnoresInvertColors
    />
  ) : (
    <View
      style={{ width: size, height: size }}
      className="items-center justify-center rounded-xl bg-brand-50"
    >
      <Ionicons name="fast-food-outline" size={size / 2} color="#D9430F" />
    </View>
  );
}

export default function Menu() {
  const t = useT();
  const queryClient = useQueryClient();
  const mine = useRestaurant();
  const { restaurant } = mine;
  const restaurantId = restaurant?.id;
  const [tab, setTab] = useState("all");

  const menu = useQuery({
    queryKey: ["menu", restaurantId],
    queryFn: () => getMenu(restaurantId),
    enabled: Boolean(restaurantId),
  });

  const toggle = useMutation({
    mutationFn: ({ id, isAvailable }) => updateItem(restaurantId, id, { isAvailable }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["menu", restaurantId] }),
    onError: (e) => Alert.alert(t("partner.couldNotUpdate"), errorText(e)),
  });

  const gate = restaurantGate(mine);
  if (gate) return gate;
  if (menu.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (menu.isError)
    return (
      <Screen>
        <ErrorState error={menu.error} onRetry={menu.refetch} />
      </Screen>
    );

  const all = menu.data.items.filter((i) => i.isActive);
  const items = all.filter((i) =>
    tab === "available" ? i.isAvailable : tab === "unavailable" ? !i.isAvailable : true,
  );

  const addDish = (
    <BigButton
      title={t("partner.addFoodItem")}
      icon="add"
      onPress={() => router.push("/menu-item")}
    />
  );

  return (
    <Screen wide>
      <View className="mb-2 mt-1 flex-row items-center justify-between lg:mb-4">
        <Text className="lean text-[25px] font-extrabold text-[#2A0F0A] lg:text-[34px] lg:leading-[42px]">
          {t("partner.menuManagement")}
        </Text>
        <View className="!hidden w-[230px] lg:!flex">{addDish}</View>
      </View>
      <Segmented
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "all", label: t("partner.allItems", { length: all.length }) },
          { key: "available", label: t("partner.available") },
          { key: "unavailable", label: t("customer.unavailable") },
        ]}
      />
      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        showsVerticalScrollIndicator={false}
        listClassName="lg:grid lg:grid-cols-2 lg:gap-x-5 lg:gap-y-1 2xl:grid-cols-3"
        ListEmptyComponent={
          <EmptyState
            title={all.length === 0 ? t("customer.noDishesYet") : t("customer.nothingHere")}
            message={all.length === 0 ? t("partner.addYourFirstDishWithThe") : undefined}
          />
        }
        contentContainerStyle={{ paddingBottom: 12 }}
        renderItem={({ item }) => (
          <Panel className="mb-2.5 flex-row items-center !p-3 lg:mb-3 lg:flex-1 lg:!p-4">
            {/* The switch sits NEXT TO the part that opens the dish, so tapping it never opens it. */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("partner.edit", { name: item.name })}
              href={{ pathname: "/menu-item", params: { id: item.id } }}
              className="flex-1 flex-row items-center active:opacity-70"
            >
              <DishThumb item={item} />
              <View className="ml-3 flex-1 pr-2">
                <Text className="text-[15px] font-extrabold text-ink-900" numberOfLines={4}>
                  {item.name}
                </Text>
                <Text className="text-[14px] font-bold text-ink-700">
                  {priceLabel(item, t)}
                  {item.stockQty === 0 ? (
                    <Text className="text-[12px] font-bold text-red-700">
                      {t("partner.soldOutAddStock")}
                    </Text>
                  ) : Number.isInteger(item.stockQty) ? (
                    <Text className="text-[12px] font-normal text-ink-500">
                      {t("partner.left", { stockQty: item.stockQty })}
                    </Text>
                  ) : null}
                </Text>
              </View>
            </Pressable>
            <Switch
              value={item.isAvailable}
              disabled={toggle.isPending}
              onValueChange={(isAvailable) => toggle.mutate({ id: item.id, isAvailable })}
              trackColor={{ true: "#16A34A" }}
              accessibilityLabel={t("partner.available2", { name: item.name })}
            />
          </Panel>
        )}
      />
      <View className="pb-3 pt-2 lg:!hidden">{addDish}</View>
    </Screen>
  );
}
