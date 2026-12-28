"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "@/native/router";
import { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  Switch,
  Text,
  View,
  toast,
} from "@/native";
import { createOption, deleteOption, getMenu, updateOption } from "@/vendor/api/endpoints";
import {
  EmptyState,
  ErrorState,
  Loading,
  Screen,
  Stepper,
  TextField,
  errorText,
} from "@/vendor/components/ui";
import { BRAND, BigButton, PageHeader, Panel } from "@/vendor/components/vendor-ui";
import { formatMoney } from "@/vendor/lib/format";
import { toPaise, toRupees } from "@/vendor/lib/money-input";
import { useRestaurant } from "@/vendor/state/restaurant";

const KINDS = {
  size: {
    title: "partner.sizes",
    hint: "partner.theCustomerPicksOneItsPrice",
    add: "partner.addASize",
    placeholder: "partner.eGHalfFullLarge",
  },
  extra: {
    title: "partner.extras",
    hint: "partner.optionalAddOnsTheirPriceIs",
    add: "partner.addAnExtra",
    placeholder: "partner.eGExtraCheese",
  },
};

/** Sizes and extras of one dish. */
export default function ItemOptions() {
  const t = useT();
  const { id } = useLocalSearchParams();
  const queryClient = useQueryClient();
  const { restaurant } = useRestaurant();
  const restaurantId = restaurant?.id;
  const [editing, setEditing] = useState(null); // { kind, option? }

  const menu = useQuery({
    queryKey: ["menu", restaurantId],
    queryFn: () => getMenu(restaurantId),
    enabled: Boolean(restaurantId),
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["menu", restaurantId] });

  const toggle = useMutation({
    mutationFn: ({ kind, optionId, isAvailable }) =>
      updateOption(restaurantId, id, kind, optionId, { isAvailable }),
    onSuccess: refresh,
    onError: (e) => Alert.alert(t("partner.couldNotUpdate"), errorText(e)),
  });

  if (!restaurantId || menu.isLoading)
    return (
      <Screen>
        <PageHeader title={t("partner.sizesExtras")} />
        <Loading />
      </Screen>
    );
  if (menu.isError)
    return (
      <Screen>
        <PageHeader title={t("partner.sizesExtras")} />
        <ErrorState error={menu.error} onRetry={menu.refetch} />
      </Screen>
    );

  const item = menu.data.items.find((i) => i.id === id);
  if (!item)
    return (
      <Screen>
        <PageHeader title={t("partner.sizesExtras")} />
        <EmptyState title={t("partner.dishNotFound")} />
      </Screen>
    );

  const lists = { size: item.variants, extra: item.addons };
  return (
    <Screen>
      <PageHeader title={t("partner.sizesExtras")} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <Text className="mb-3 text-[15px] font-bold text-ink-700">{item.name}</Text>
        {Object.entries(KINDS).map(([kind, k]) => (
          <Panel key={kind} className="mb-4">
            <Text className="text-[17px] font-extrabold text-ink-900">{t(k.title)}</Text>
            <Text className="mb-1 mt-0.5 text-[13px] text-ink-500">{t(k.hint)}</Text>
            {lists[kind].map((o) => (
              <View key={o.id} className="flex-row items-center border-b border-ink-100 py-2.5">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("partner.edit", { name: o.name })}
                  onPress={() => setEditing({ kind, option: o })}
                  className="flex-1 pr-3 active:opacity-60"
                >
                  <Text className="text-[15px] font-bold text-ink-900">{o.name}</Text>
                  <Text className="text-[13px] text-ink-500">
                    {kind === "extra" ? "+ " : ""}
                    {formatMoney(o.pricePaise)}
                    {o.isDefault ? t("partner.selectedFirst") : ""}
                    {kind === "extra" && o.maxQty > 1
                      ? t("partner.upTo", { maxQty: o.maxQty })
                      : ""}
                  </Text>
                </Pressable>
                <Switch
                  value={o.isAvailable}
                  disabled={toggle.isPending}
                  onValueChange={(isAvailable) =>
                    toggle.mutate({ kind, optionId: o.id, isAvailable })
                  }
                  trackColor={{ true: "#16A34A" }}
                  accessibilityLabel={t("partner.available2", { name: o.name })}
                />
              </View>
            ))}
            <Pressable
              accessibilityRole="button"
              onPress={() => setEditing({ kind })}
              className="mt-2 flex-row items-center py-2 active:opacity-60"
            >
              <Ionicons name="add-circle-outline" size={22} color={BRAND} />
              <Text className="ml-2 text-[15px] font-extrabold text-brand-600">{t(k.add)}</Text>
            </Pressable>
          </Panel>
        ))}
      </ScrollView>

      {editing ? (
        <OptionSheet
          kind={editing.kind}
          option={editing.option}
          restaurantId={restaurantId}
          itemId={id}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      ) : null}
    </Screen>
  );
}

function OptionSheet({ kind, option, restaurantId, itemId, onClose, onSaved }) {
  const t = useT();
  const k = KINDS[kind];
  const [name, setName] = useState(option?.name ?? "");
  const [price, setPrice] = useState(toRupees(option?.pricePaise));
  const [isDefault, setIsDefault] = useState(option?.isDefault ?? false);
  const [maxQty, setMaxQty] = useState(option?.maxQty ?? 1);
  const [error, setError] = useState(null);

  const save = useMutation({
    mutationFn: (body) =>
      option
        ? updateOption(restaurantId, itemId, kind, option.id, body)
        : createOption(restaurantId, itemId, kind, body),
    onSuccess: onSaved,
    onError: (e) => toast.error(errorText(e)),
  });
  const remove = useMutation({
    mutationFn: () => deleteOption(restaurantId, itemId, kind, option.id),
    onSuccess: onSaved,
    onError: (e) => toast.error(errorText(e)),
  });
  const busy = save.isPending || remove.isPending;

  function submit() {
    const pricePaise = toPaise(price);
    if (!name.trim()) return setError(t("partner.enterAName"));
    if (!Number.isFinite(pricePaise)) return setError(t("partner.enterAValidPrice"));
    if (kind === "size" && pricePaise === 0) return setError(t("partner.aSizeNeedsAPrice"));
    setError(null);
    save.mutate({
      name: name.trim(),
      pricePaise,
      ...(kind === "size" ? { isDefault } : { maxQty }),
    });
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView className="flex-1" behavior="padding">
        <Pressable className="flex-1" onPress={onClose} accessibilityLabel={t("common.close")} />
        <View className="rounded-t-3xl bg-white p-5 pb-8">
          <Text className="mb-3 text-[18px] font-extrabold text-ink-900">
            {option ? t("partner.edit", { name: option.name }) : t(k.add)}
          </Text>
          <TextField
            label={t("profile.name")}
            value={name}
            onChangeText={setName}
            placeholder={t(k.placeholder)}
            maxLength={60}
          />
          <TextField
            label={t("partner.price")}
            value={price}
            onChangeText={setPrice}
            keyboardType="decimal-pad"
            maxLength={9}
          />
          {kind === "size" ? (
            <View className="mb-4 flex-row items-center justify-between">
              <Text className="flex-1 pr-3 text-[15px] text-ink-900">
                {t("partner.selectThisSizeFirst")}
              </Text>
              <Switch
                value={isDefault}
                onValueChange={setIsDefault}
                trackColor={{ true: "#16A34A" }}
                accessibilityLabel={t("partner.selectThisSizeFirst")}
              />
            </View>
          ) : (
            <View className="mb-4 flex-row items-center justify-between">
              <Text className="flex-1 pr-3 text-[15px] text-ink-900">
                {t("partner.mostACustomerCanAdd")}
              </Text>
              <Stepper value={maxQty} onChange={setMaxQty} min={1} max={10} />
            </View>
          )}
          {error ? <Text className="mb-3 text-center text-red-700">{error}</Text> : null}
          <View style={{ gap: 10 }}>
            <BigButton
              title={t("common.save")}
              loading={save.isPending}
              disabled={busy}
              onPress={submit}
            />
            {option ? (
              <BigButton
                title={t("common.delete")}
                variant="outline"
                loading={remove.isPending}
                disabled={busy}
                onPress={() =>
                  Alert.alert(
                    t("partner.delete", { name: option.name }),
                    t("partner.customersCanNoLongerPickIt"),
                    [
                      { text: t("common.cancel"), style: "cancel" },
                      {
                        text: t("common.delete"),
                        style: "destructive",
                        onPress: () => remove.mutate(),
                      },
                    ],
                  )
                }
              />
            ) : null}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
