"use client";

import { NUTRIENTS, parseNutrient } from "#shared";
import { useT } from "@/core/i18n";
import { useSiteConfig } from "@/core/site-config";
import { Ionicons } from "@/native/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "@/native/router";
import { useEffect, useState } from "react";
import { Alert, Image, Pressable, ScrollView, Switch, Text, View, toast } from "@/native";
import { createItem, deleteItem, getCategories, getMenu, updateItem } from "@/vendor/api/endpoints";
import {
  EmptyState,
  ErrorState,
  Loading,
  Screen,
  TextField,
  errorText,
} from "@/vendor/components/ui";
import { BRAND, BigButton, MenuRow, PageHeader, Panel } from "@/vendor/components/vendor-ui";
import { parseStock, toPaise, toRupees } from "@/vendor/lib/money-input";
import { pickPhoto, uploadPhoto } from "@/vendor/lib/upload";
import { restaurantGate } from "@/vendor/components/gate";
import { useRestaurant } from "@/vendor/state/restaurant";

/** Add a dish, or edit one when opened with ?id=. Prices are typed in rupees. */
export default function MenuItemScreen() {
  const t = useT();
  const { id } = useLocalSearchParams();
  const editing = typeof id === "string" && id.length > 0;
  const queryClient = useQueryClient();
  const mine = useRestaurant();
  const { restaurant } = mine;
  const restaurantId = restaurant?.id;

  const menu = useQuery({
    queryKey: ["menu", restaurantId],
    queryFn: () => getMenu(restaurantId),
    enabled: Boolean(restaurantId),
  });
  const categories = useQuery({ queryKey: ["categories"], queryFn: getCategories });
  const item = editing ? menu.data?.items.find((i) => i.id === id) : null;

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState(null);
  const [price, setPrice] = useState(""); // what the customer pays (or the crossed-out price when a discount price is set)
  const [discount, setDiscount] = useState("");
  const [isVeg, setIsVeg] = useState(true);
  const [available, setAvailable] = useState(true);
  const [stock, setStock] = useState(""); // empty = unlimited
  const [stockAtStart, setStockAtStart] = useState(null);
  const { nutrition: canStateNutrition } = useSiteConfig();
  const [nutrition, setNutrition] = useState({}); // typed text per nutrient
  const [photo, setPhoto] = useState(null); // { fileId, url }
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const [filled, setFilled] = useState(!editing);

  // Fill the form once with the dish being edited. When it has an MRP, "Price" is the MRP and the discount price is what is charged.
  useEffect(() => {
    if (!item || filled) return;
    setName(item.name);
    setDescription(item.description ?? "");
    setCategoryId(item.categoryId ?? null);
    const hasMrp = Number.isInteger(item.mrpPaise) && item.mrpPaise > item.pricePaise;
    setPrice(toRupees(hasMrp ? item.mrpPaise : item.pricePaise));
    setDiscount(hasMrp ? toRupees(item.pricePaise) : "");
    setIsVeg(item.isVeg);
    setAvailable(item.isAvailable);
    setStock(Number.isInteger(item.stockQty) ? String(item.stockQty) : "");
    setStockAtStart(item.stockQty ?? null);
    setNutrition(
      Object.fromEntries(NUTRIENTS.map(({ key }) => [key, String(item.nutrition?.[key] ?? "")])),
    );
    setPhoto(item.imageUrl ? { fileId: null, url: item.imageUrl } : null);
    setFilled(true);
  }, [item, filled]);

  const done = () => {
    queryClient.invalidateQueries({ queryKey: ["menu", restaurantId] });
    router.back();
  };
  const save = useMutation({
    mutationFn: (body) =>
      editing ? updateItem(restaurantId, id, body) : createItem(restaurantId, body),
    onSuccess: () => {
      toast.success(t("web.savedToast"));
      done();
    },
    onError: (e) => toast.error(errorText(e)),
  });
  const remove = useMutation({
    mutationFn: () => deleteItem(restaurantId, id),
    onSuccess: done,
    onError: (e) => Alert.alert(t("partner.couldNotDelete"), errorText(e)),
  });

  async function choosePhoto() {
    setError(null);
    try {
      const picked = await pickPhoto();
      if (!picked) return;
      setUploading(true);
      setPhoto(await uploadPhoto(picked, { purpose: "menu_item", restaurantId }));
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setUploading(false);
    }
  }

  function submit() {
    setError(null);
    if (name.trim().length < 2) return setError(t("partner.enterTheDishName"));
    const priceP = toPaise(price);
    if (!Number.isFinite(priceP) || priceP <= 0) return setError(t("partner.enterAPrice"));
    let pricePaise = priceP;
    let mrpPaise = null;
    if (discount.trim() !== "") {
      const d = toPaise(discount);
      if (!Number.isFinite(d) || d <= 0) return setError(t("partner.enterAValidDiscountPrice"));
      if (d >= priceP) return setError(t("partner.theDiscountPriceMustBeLower"));
      pricePaise = d;
      mrpPaise = priceP;
    }
    const stockQty = parseStock(stock);
    if (stockQty === undefined) return setError(t("partner.stockMustBeAWholeNumber"));
    const stated = Object.fromEntries(
      NUTRIENTS.map((n) => [n.key, parseNutrient(n, nutrition[n.key])]),
    );
    if (canStateNutrition && Object.values(stated).includes(undefined))
      return setError(t("web.nutritionInvalid"));
    const body = {
      name: name.trim(),
      pricePaise,
      mrpPaise,
      description: description.trim() || null,
      categoryId,
      isVeg,
      isAvailable: available,
    };
    // Orders lower the stock while this form is open, so send it only when it was changed here.
    if (stockQty !== stockAtStart) body.stockQty = stockQty;
    if (canStateNutrition) body.nutrition = stated;
    if (photo?.fileId) body.imageFileId = photo.fileId;
    save.mutate(body);
  }

  function confirmDelete() {
    Alert.alert(t("partner.deleteThisDish"), t("partner.customersWillNoLongerSeeIt"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("common.delete"), style: "destructive", onPress: () => remove.mutate() },
    ]);
  }

  const title = editing ? t("partner.editFoodItem") : t("partner.addFoodItem");
  const gate = restaurantGate(mine, title);
  if (gate) return gate;
  if ((editing && menu.isLoading) || categories.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (menu.isError)
    return (
      <Screen>
        <PageHeader title={title} />
        <ErrorState error={menu.error} onRetry={menu.refetch} />
      </Screen>
    );
  if (editing && !item)
    return (
      <Screen>
        <PageHeader title={title} />
        <EmptyState title={t("partner.dishNotFound")} message={t("partner.itMayHaveBeenDeleted")} />
      </Screen>
    );

  const groups = categories.data?.categories ?? [];
  const leafs = groups.flatMap((c) => (c.children?.length ? c.children : [c]));

  return (
    <Screen>
      <PageHeader title={title} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("partner.addAPhoto")}
          onPress={choosePhoto}
          disabled={uploading}
          className="mb-4 h-[170px] items-center justify-center overflow-hidden rounded-3xl border-2 border-dashed border-brand-300 bg-brand-50 active:opacity-80"
        >
          {photo?.url ? (
            <Image
              source={{ uri: photo.url }}
              style={{ width: "100%", height: "100%" }}
              resizeMode="cover"
              accessibilityIgnoresInvertColors
            />
          ) : (
            <View className="items-center">
              <Ionicons name="add" size={36} color={BRAND} />
              <Text className="text-[15px] font-extrabold text-brand-600">
                {uploading ? t("partner.uploading") : t("partner.addImage")}
              </Text>
            </View>
          )}
          {photo?.url && uploading ? (
            <View className="absolute inset-0 items-center justify-center bg-white/60">
              <Text className="font-extrabold text-brand-600">{t("partner.uploading")}</Text>
            </View>
          ) : null}
        </Pressable>

        <TextField
          label={t("partner.itemName")}
          value={name}
          onChangeText={setName}
          maxLength={120}
        />
        <TextField
          label={t("partner.description")}
          value={description}
          onChangeText={setDescription}
          maxLength={1000}
          multiline
        />

        <Text className="mb-1.5 text-[14px] font-semibold text-ink-700">
          {t("partner.category")}
        </Text>
        <View className="mb-4 flex-row flex-wrap">
          {leafs.map((c) => {
            const on = categoryId === c.id;
            return (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setCategoryId(on ? null : c.id)}
                className={`mb-2 mr-2 rounded-full border px-4 py-2 ${
                  on ? "border-brand-600 bg-brand-600" : "border-ink-100 bg-white"
                }`}
              >
                <Text className={`text-[13px] font-bold ${on ? "text-white" : "text-ink-900"}`}>
                  {c.name}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View className="flex-row" style={{ gap: 12 }}>
          <View className="flex-1">
            <TextField
              label={t("partner.price2")}
              value={price}
              onChangeText={setPrice}
              keyboardType="decimal-pad"
              maxLength={9}
            />
          </View>
          <View className="flex-1">
            <TextField
              label={t("partner.discountPrice")}
              value={discount}
              onChangeText={setDiscount}
              keyboardType="decimal-pad"
              maxLength={9}
              placeholder={t("partner.optional")}
            />
          </View>
        </View>

        {item?.variants?.length ? (
          <Text className="-mt-2 mb-4 rounded-xl bg-brand-50 p-3 text-[13px] text-ink-700">
            {t("partner.thisDishIsSoldInSizes")}
          </Text>
        ) : null}

        <TextField
          label={t("partner.stockLeaveEmptyForUnlimited")}
          value={stock}
          onChangeText={setStock}
          keyboardType="number-pad"
          maxLength={6}
          placeholder={t("partner.unlimited")}
        />

        {canStateNutrition ? (
          <Panel className="mb-4">
            <Text className="text-[15px] font-extrabold text-ink-900">
              {t("web.nutritionTitle")}
            </Text>
            <Text className="mb-3 mt-0.5 text-[13px] text-ink-700">
              {t("web.nutritionVendorHint")}
            </Text>
            <View className="grid grid-cols-2 gap-x-3">
              {NUTRIENTS.map(({ key, unit, whole }) => (
                <TextField
                  key={key}
                  className="!mb-3"
                  label={`${t(`web.nutrient_${key}`)} (${unit})`}
                  value={nutrition[key] ?? ""}
                  onChangeText={(v) => setNutrition((n) => ({ ...n, [key]: v }))}
                  keyboardType={whole ? "number-pad" : "decimal-pad"}
                  maxLength={5}
                  placeholder={t("partner.optional")}
                />
              ))}
            </View>
          </Panel>
        ) : null}

        {editing ? (
          <Panel className="mb-3 !py-1">
            <MenuRow
              icon="options-outline"
              label={t("partner.sizesExtras")}
              hint={t("partner.sizesExtras2", {
                value: item?.variants.length ?? 0,
                value2: item?.addons.length ?? 0,
              })}
              last
              onPress={() => router.push({ pathname: "/item-options", params: { id } })}
            />
          </Panel>
        ) : null}

        <View className="mb-3 flex-row items-center justify-between rounded-2xl border border-ink-100 bg-white px-4 py-3">
          <Text className="text-[15px] font-semibold text-ink-900">{t("partner.vegetarian")}</Text>
          <Switch value={isVeg} onValueChange={setIsVeg} trackColor={{ true: "#16A34A" }} />
        </View>
        <View className="mb-4 flex-row items-center justify-between rounded-2xl border border-ink-100 bg-white px-4 py-3">
          <Text className="text-[15px] font-semibold text-ink-900">{t("partner.available")}</Text>
          <Switch value={available} onValueChange={setAvailable} trackColor={{ true: "#16A34A" }} />
        </View>

        {error ? <Text className="mb-3 text-center text-red-700">{error}</Text> : null}

        <BigButton
          title={t("partner.saveItem")}
          loading={save.isPending}
          disabled={uploading || remove.isPending}
          onPress={submit}
        />
        {editing ? (
          <Pressable
            accessibilityRole="button"
            onPress={confirmDelete}
            disabled={remove.isPending}
            className="mt-4 items-center py-2 active:opacity-70"
          >
            <Text className="text-[15px] font-extrabold text-red-700">
              {t("partner.deleteThisDish2")}
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
