"use client";

import { NUTRIENTS, parseNutrient } from "#shared";
import { useT } from "@/core/i18n";
import { useSiteConfig } from "@/core/site-config";
import { Ionicons } from "@/native/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "@/native/router";
import { useEffect, useState } from "react";
import { VegMark } from "@/customer/components/home-parts";
import { Alert, Pressable, ScrollView, Switch, Text, View, toast } from "@/native";
import { createItem, deleteItem, getCategories, getMenu, updateItem } from "@/vendor/api/endpoints";
import {
  EmptyState,
  ErrorState,
  Loading,
  Screen,
  TextField,
  errorText,
} from "@/vendor/components/ui";
import { Card, DishPhoto, LinkTile } from "@/vendor/components/dash";
import { BRAND, BigButton, PageHeader } from "@/vendor/components/vendor-ui";
import { formatMoney } from "@/vendor/lib/format";
import { parseStock, toPaise, toRupees } from "@/vendor/lib/money-input";
import { pickPhoto, uploadPhoto } from "@/vendor/lib/upload";
import { restaurantGate } from "@/vendor/components/gate";
import { useRestaurant } from "@/vendor/state/restaurant";

/** The dish as customers will see it, from what is typed in the form right now. */
function Preview({ name, description, isVeg, available, pricePaise, mrpPaise }) {
  const t = useT();
  const off = mrpPaise ? Math.round((1 - pricePaise / mrpPaise) * 100) : 0;
  return (
    <div className="mt-4 hidden lg:block">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 break-words text-[18px] font-extrabold leading-snug text-ink-900">
          {name.trim() || <span className="text-ink-500">{t("partner.nameOfTheDish")}</span>}
        </p>
        <span className="mt-1.5 shrink-0">
          <VegMark veg={isVeg} />
        </span>
      </div>
      {description.trim() ? (
        <p className="mt-1 line-clamp-3 break-words text-[14px] leading-snug text-ink-500">
          {description}
        </p>
      ) : null}
      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <span className="text-[21px] font-extrabold text-ink-900">
          {Number.isFinite(pricePaise) ? formatMoney(pricePaise) : "₹ —"}
        </span>
        {mrpPaise ? (
          <span className="text-[15px] text-ink-500 line-through">{formatMoney(mrpPaise)}</span>
        ) : null}
        {off > 0 ? (
          <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-[12px] font-extrabold text-green-800">
            {t("customer.percentPercentOff", { percent: off })}
          </span>
        ) : null}
        {available ? null : (
          <span className="rounded-full bg-ink-100 px-2.5 py-0.5 text-[12px] font-extrabold text-ink-700">
            {t("partner.offTheMenu")}
          </span>
        )}
      </div>
    </div>
  );
}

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
  const full = toPaise(price);
  const less = toPaise(discount);
  const cheaper = less > 0 && less < full;

  return (
    <Screen wide>
      <PageHeader
        title={title}
        right={
          editing ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("partner.deleteThisDish2")}
              onPress={confirmDelete}
              disabled={remove.isPending}
              className="min-h-[44px] min-w-[44px] flex-row items-center justify-center rounded-full border border-red-200 bg-white hover:bg-red-50 active:opacity-70 lg:px-5"
            >
              <Ionicons name="trash-outline" size={20} color="#B91C1C" />
              <Text className="ml-2 !hidden text-[14px] font-extrabold text-red-700 lg:!block">
                {t("partner.deleteThisDish2")}
              </Text>
            </Pressable>
          ) : null
        }
      />
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* the message about a wrong value goes away as soon as something is typed */}
        <div
          onInput={() => error && setError(null)}
          className="flex flex-col lg:grid lg:grid-cols-[1fr_1.5fr] lg:items-start lg:gap-5"
        >
          {/* On a phone these cards mix with the ones of the form, in the order of filling them in. */}
          <div className="contents lg:flex lg:flex-col lg:gap-5">
            <Card title={t("partner.customersSeeIt")}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t(photo?.url ? "partner.changePhoto" : "partner.addAPhoto")}
                onPress={choosePhoto}
                disabled={uploading}
                className="overflow-hidden rounded-2xl active:opacity-90"
              >
                <DishPhoto
                  dish={{ name, isVeg, imageUrl: photo?.url }}
                  className="aspect-[2/1] w-full rounded-2xl sm:aspect-[5/2] lg:aspect-[4/3]"
                  width={640}
                />
                <div className="absolute bottom-3 right-3 flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-[14px] font-extrabold text-brand-600 shadow-[0_4px_14px_rgba(42,15,10,.2)]">
                  <Ionicons name="camera-outline" size={19} color={BRAND} />
                  {uploading
                    ? t("partner.uploading")
                    : t(photo?.url ? "partner.changePhoto" : "partner.addAPhoto")}
                </div>
              </Pressable>
              {photo?.url ? null : (
                <p className="mt-2.5 text-[13px] leading-snug text-ink-500">
                  {t("partner.photoSells")}
                </p>
              )}
              <Preview
                name={name}
                description={description}
                isVeg={isVeg}
                available={available}
                pricePaise={cheaper ? less : full}
                mrpPaise={cheaper ? full : null}
              />
            </Card>

            <Card title={t("partner.onTheMenu")} className="order-3 lg:order-none">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[15px] font-bold text-ink-900">{t("partner.available")}</p>
                  <p className="text-[13px] leading-snug text-ink-500">
                    {t("partner.availableHint")}
                  </p>
                </div>
                <Switch
                  value={available}
                  onValueChange={setAvailable}
                  trackColor={{ true: "#16A34A" }}
                  accessibilityLabel={t("partner.available")}
                />
              </div>
              {editing ? (
                <div className="mt-4 flex flex-col">
                  <LinkTile
                    icon="options-outline"
                    label={t("partner.sizesExtras")}
                    hint={t("partner.sizesExtras2", {
                      value: item?.variants.length ?? 0,
                      value2: item?.addons.length ?? 0,
                    })}
                    onPress={() => router.push({ pathname: "/item-options", params: { id } })}
                  />
                </div>
              ) : (
                <p className="mt-4 text-[13px] leading-snug text-ink-500">
                  {t("partner.sizesAfterSaving")}
                </p>
              )}
            </Card>
          </div>

          <div className="contents lg:flex lg:flex-col lg:gap-5">
            <Card title={t("partner.dishDetails")} className="order-1 lg:order-none">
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
              <Text className="mb-1.5 text-sm font-medium text-ink-700">
                {t("partner.vegOrNonVeg")}
              </Text>
              <div role="radiogroup" className="mb-4 grid grid-cols-2 gap-3 sm:max-w-[420px]">
                {[true, false].map((veg) => (
                  <Pressable
                    key={String(veg)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: isVeg === veg }}
                    onPress={() => setIsVeg(veg)}
                    className={`min-h-[48px] flex-row items-center justify-center rounded-xl border-2 px-3 ${
                      isVeg !== veg
                        ? "border-ink-100 bg-white"
                        : veg
                          ? "border-green-600 bg-green-50"
                          : "border-red-600 bg-red-50"
                    }`}
                  >
                    <VegMark veg={veg} />
                    <Text className="ml-0.5 text-[15px] font-bold text-ink-900">
                      {t(veg ? "customer.veg" : "customer.nonVeg")}
                    </Text>
                  </Pressable>
                ))}
              </div>
              <Text className="mb-1.5 text-sm font-medium text-ink-700">
                {t("partner.category")}
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {leafs.map((c) => {
                  const on = categoryId === c.id;
                  return (
                    <Pressable
                      key={c.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      onPress={() => setCategoryId(on ? null : c.id)}
                      className={`rounded-full border px-4 py-2.5 ${
                        on
                          ? "border-brand-600 bg-brand-600"
                          : "border-ink-100 bg-white hover:border-brand-300"
                      }`}
                    >
                      <Text
                        className={`text-[13px] font-bold ${on ? "text-white" : "text-ink-900"}`}
                      >
                        {c.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Card>

            <Card title={t("partner.priceAndStock")} className="order-2 lg:order-none">
              <div className="grid grid-cols-2 gap-x-3 xl:grid-cols-3">
                <TextField
                  label={t("partner.price2")}
                  value={price}
                  onChangeText={setPrice}
                  keyboardType="decimal-pad"
                  maxLength={9}
                />
                <TextField
                  label={t("partner.discountPrice")}
                  value={discount}
                  onChangeText={setDiscount}
                  keyboardType="decimal-pad"
                  maxLength={9}
                  placeholder={t("partner.optional")}
                />
                <TextField
                  className="col-span-2 xl:col-span-1"
                  label={t("partner.stock")}
                  value={stock}
                  onChangeText={setStock}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder={t("partner.unlimited")}
                />
              </div>
              {item?.variants?.length ? (
                <p className="mb-2 rounded-xl bg-[#FFF3DC] p-3 text-[13px] leading-snug text-ink-700">
                  {t("partner.thisDishIsSoldInSizes")}
                </p>
              ) : null}
              <p className="text-[13px] leading-snug text-ink-500">{t("partner.priceHint")}</p>
            </Card>

            {canStateNutrition ? (
              <Card title={t("web.nutritionTitle")} className="order-4 lg:order-none">
                <p className="-mt-2 mb-3 text-[13px] leading-snug text-ink-500">
                  {t("web.nutritionVendorHint")}
                </p>
                <div className="grid grid-cols-2 gap-x-3 xl:grid-cols-4">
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
                </div>
              </Card>
            ) : null}
          </div>
        </div>

        {/* saving stays in reach however long the page is */}
        <div className="sticky bottom-0 z-20 -mx-4 mt-auto border-t border-ink-100 bg-white px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 md:bottom-4 md:mx-0 md:mt-5 md:rounded-full md:border md:p-2.5 md:shadow-[0_8px_28px_rgba(120,40,10,.14)]">
          <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between md:gap-4">
            <p
              role={error ? "alert" : undefined}
              className={`min-w-0 text-[14px] leading-snug md:pl-4 ${error ? "text-center font-bold text-red-700 md:text-left" : "hidden text-ink-500 md:block"}`}
            >
              {error ?? (name.trim() || title)}
            </p>
            <div className="flex shrink-0 flex-col md:w-[240px]">
              <BigButton
                title={t("partner.saveItem")}
                loading={save.isPending}
                disabled={uploading || remove.isPending}
                onPress={submit}
              />
            </div>
          </div>
        </div>
      </ScrollView>
    </Screen>
  );
}
