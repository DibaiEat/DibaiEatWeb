"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useT } from "@/core/i18n";
import { Alert, Modal, Pressable, ScrollView, Text, View } from "@/native";
import { Ionicons } from "@/native/icons";
import { createCounterSale, getConfig, getMenu } from "@/vendor/api/endpoints";
import { DishPhoto } from "@/vendor/components/dash";
import { restaurantGate } from "@/vendor/components/gate";
import { Receipt } from "@/vendor/components/receipt";
import {
  Button,
  EmptyState,
  ErrorState,
  Loading,
  Screen,
  Stepper,
  TextField,
  errorText,
} from "@/vendor/components/ui";
import { BRAND, BigButton, PageHeader, Panel, Segmented } from "@/vendor/components/vendor-ui";
import { MAX_QTY, addLine, billTotals, isSellable, saleBody, setQuantity } from "@/vendor/lib/bill";
import { formatMoney } from "@/vendor/lib/format";
import { useRestaurant } from "@/vendor/state/restaurant";

/** Orders taken at the counter or on the phone: tap the dishes, take the money, print the receipt. */
export default function CounterSale() {
  const t = useT();
  const mine = useRestaurant();
  const gate = restaurantGate(mine, t("partner.counterSale"));
  // Another restaurant starts with an empty bill: dishes of two restaurants cannot be one sale.
  return gate ?? <Bill key={mine.restaurant.id} restaurant={mine.restaurant} />;
}

function Line({ label, paise, bold }) {
  const cls = bold ? "text-[17px] font-extrabold text-ink-900" : "text-[14px] text-ink-700";
  return (
    <View className="flex-row justify-between py-0.5">
      <Text className={`flex-1 pr-3 ${cls}`}>{label}</Text>
      <Text className={cls}>{formatMoney(paise)}</Text>
    </View>
  );
}

function Bill({ restaurant }) {
  const t = useT();
  const queryClient = useQueryClient();
  const restaurantId = restaurant.id;
  const [lines, setLines] = useState([]);
  const [search, setSearch] = useState("");
  const [method, setMethod] = useState("cash");
  const [customer, setCustomer] = useState("");
  const [choosing, setChoosing] = useState(null);
  const [sold, setSold] = useState(null);
  // One key per bill: a double tap or a second try can never make two sales of it.
  const [key, setKey] = useState(() => crypto.randomUUID());

  const menu = useQuery({
    queryKey: ["menu", restaurantId],
    queryFn: () => getMenu(restaurantId),
  });
  const config = useQuery({ queryKey: ["config"], queryFn: getConfig });

  const charge = useMutation({
    mutationFn: () => createCounterSale(restaurantId, saleBody(lines, method, customer), key),
    onSuccess: ({ order }) => {
      setSold(order);
      setLines([]);
      setCustomer("");
      setKey(crypto.randomUUID());
      for (const name of ["menu", "sales", "orders", "stock"])
        queryClient.invalidateQueries({ queryKey: [name, restaurantId] });
    },
    onError: (e) => Alert.alert(t("partner.couldNotSaveSale"), errorText(e)),
  });

  if (sold)
    return (
      <Screen>
        <PageHeader title={t("partner.counterSale")} />
        <Panel className="items-center !p-6">
          <Ionicons name="checkmark-circle" size={64} color="#15803D" />
          <Text className="mt-2 text-[20px] font-extrabold text-ink-900">
            {t("partner.saleSaved")}
          </Text>
          <Text className="mt-1 text-[14px] text-ink-500">#{sold.orderNumber}</Text>
          <Text className="my-3 text-[26px] font-extrabold text-ink-900">
            {formatMoney(sold.totalPaise)}
          </Text>
          <View className="w-full" style={{ gap: 10 }}>
            <BigButton
              title={t("partner.printReceipt")}
              icon="print-outline"
              onPress={() => window.print()}
            />
            <BigButton
              title={t("partner.newSale")}
              variant="outline"
              onPress={() => setSold(null)}
            />
          </View>
        </Panel>
        <Receipt order={sold} restaurant={restaurant} />
      </Screen>
    );

  const sellable = (menu.data?.items ?? []).filter(isSellable);
  const shown = sellable.filter((i) => i.name.toLowerCase().includes(search.trim().toLowerCase()));
  const totals = billTotals(lines, config.data?.taxRateBps);
  const pick = (item) =>
    item.variants?.length || item.addons?.some((a) => a.isAvailable)
      ? setChoosing(item)
      : setLines((ls) => addLine(ls, item));

  return (
    <Screen wide>
      <PageHeader title={t("partner.counterSale")} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <Text className="mb-3 text-[14px] text-ink-500">{t("partner.counterSaleHint")}</Text>
        <div className="lg:grid lg:grid-cols-[1.5fr_1fr] lg:items-start lg:gap-5">
          <View className="mb-3">
            <TextField
              icon="search-outline"
              placeholder={t("customer.searchInThisMenu")}
              accessibilityLabel={t("customer.searchInThisMenu")}
              value={search}
              onChangeText={setSearch}
            />
            {menu.isLoading ? (
              <Loading />
            ) : menu.isError ? (
              <ErrorState error={menu.error} onRetry={menu.refetch} />
            ) : shown.length === 0 ? (
              <EmptyState
                title={sellable.length ? t("customer.nothingHere") : t("customer.noDishesYet")}
              />
            ) : (
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                {shown.map((item) => (
                  <Panel key={item.id} className="!p-3" onPress={() => pick(item)}>
                    <DishPhoto
                      dish={item}
                      width={200}
                      className="h-[84px] w-full rounded-xl lg:h-[104px]"
                    />
                    <Text className="mt-2 text-[14px] font-extrabold text-ink-900">
                      {item.name}
                    </Text>
                    <Text className="text-[13px] font-bold text-ink-700">
                      {formatMoney(cheapest(item))}
                    </Text>
                  </Panel>
                ))}
              </div>
            )}
          </View>

          <Panel>
            <Text className="mb-1 text-[17px] font-extrabold text-ink-900">
              {t("partner.bill")}
            </Text>
            {lines.length === 0 ? (
              <Text className="py-6 text-center text-ink-500">{t("partner.tapADish")}</Text>
            ) : null}
            {lines.map((l, i) => (
              <View
                key={`${l.itemId}-${l.variantId}-${l.addons.map((a) => a.id).join()}`}
                className="flex-row items-center border-b border-ink-100 py-2.5"
              >
                <View className="flex-1 pr-2">
                  <Text className="text-[14px] font-bold text-ink-900">
                    {l.name}
                    {l.variantName ? ` (${l.variantName})` : ""}
                  </Text>
                  {l.addons.length ? (
                    <Text className="text-[12px] text-ink-500">
                      + {l.addons.map((a) => a.name).join(", ")}
                    </Text>
                  ) : null}
                  <Text className="text-[13px] text-ink-500">
                    {formatMoney(l.unitPaise * l.quantity)}
                  </Text>
                </View>
                <Stepper
                  value={l.quantity}
                  max={MAX_QTY}
                  onChange={(q) => setLines((ls) => setQuantity(ls, i, q))}
                />
              </View>
            ))}
            <View className="my-3">
              <Line label={t("customer.items")} paise={totals.subtotal} />
              {totals.tax > 0 ? <Line label={t("partner.tax")} paise={totals.tax} /> : null}
              <Line label={t("partner.totalAmount")} paise={totals.total} bold />
            </View>
            <TextField
              label={t("partner.customerNameOptional")}
              value={customer}
              onChangeText={setCustomer}
              maxLength={100}
            />
            <Segmented
              value={method}
              onChange={setMethod}
              tabs={[
                { key: "cash", label: t("partner.cash") },
                { key: "upi", label: "UPI" },
              ]}
            />
            <BigButton
              title={t("partner.moneyReceived")}
              disabled={lines.length === 0}
              loading={charge.isPending}
              onPress={() => charge.mutate()}
            />
          </Panel>
        </div>
      </ScrollView>
      {choosing ? (
        <Chooser
          item={choosing}
          onClose={() => setChoosing(null)}
          onAdd={(variant, addons) => {
            setLines((ls) => addLine(ls, choosing, variant, addons));
            setChoosing(null);
          }}
        />
      ) : null}
    </Screen>
  );
}

function cheapest(item) {
  const sizes = (item.variants ?? []).filter((v) => v.isAvailable);
  return sizes.length ? Math.min(...sizes.map((v) => v.pricePaise)) : item.pricePaise;
}

/** The size and the extras of a dish. */
function Chooser({ item, onAdd, onClose }) {
  const t = useT();
  const sizes = (item.variants ?? []).filter((v) => v.isAvailable);
  const extras = (item.addons ?? []).filter((a) => a.isAvailable);
  const [size, setSize] = useState(sizes.find((v) => v.isDefault) ?? sizes[0] ?? null);
  const [picked, setPicked] = useState([]);
  const row = (key, on, label, paise, onPress, role) => (
    <Pressable
      key={key}
      accessibilityRole={role}
      accessibilityState={{ checked: on }}
      onPress={onPress}
      className={`mb-2 flex-row items-center rounded-xl border p-3 ${on ? "border-brand-600 bg-brand-50" : "border-ink-100"}`}
    >
      <Ionicons name={on ? "checkmark-circle" : "ellipse-outline"} size={22} color={BRAND} />
      <Text className="ml-2 flex-1 font-semibold text-ink-900">{label}</Text>
      <Text className="font-bold text-ink-700">{formatMoney(paise)}</Text>
    </Pressable>
  );
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1" onPress={onClose} accessibilityLabel={t("common.close")} />
      <View className="rounded-t-3xl bg-white p-5 pb-8">
        <Text className="mb-3 text-lg font-extrabold text-ink-900">{item.name}</Text>
        {sizes.map((v) =>
          row(v.id, size?.id === v.id, v.name, v.pricePaise, () => setSize(v), "radio"),
        )}
        {extras.length ? (
          <Text className="mb-2 mt-1 font-bold text-ink-900">{t("partner.extras")}</Text>
        ) : null}
        {extras.map((a) => {
          const on = picked.some((p) => p.id === a.id);
          return row(
            a.id,
            on,
            a.name,
            a.pricePaise,
            () => setPicked((p) => (on ? p.filter((x) => x.id !== a.id) : [...p, a])),
            "checkbox",
          );
        })}
        <Button title={t("partner.addToBill")} onPress={() => onAdd(size, picked)} />
        <Button title={t("common.cancel")} variant="ghost" onPress={onClose} />
      </View>
    </Modal>
  );
}
