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
import { Card, DishPhoto } from "@/vendor/components/dash";
import { BRAND, BigButton, PageHeader, Panel } from "@/vendor/components/vendor-ui";
import { formatMoney } from "@/vendor/lib/format";
import { toPaise, toRupees } from "@/vendor/lib/money-input";
import { useRestaurant } from "@/vendor/state/restaurant";

const KINDS = {
  size: {
    title: "partner.sizes",
    icon: "resize-outline",
    none: "partner.noSizesYet",
    hint: "partner.theCustomerPicksOneItsPrice",
    add: "partner.addASize",
    placeholder: "partner.eGHalfFullLarge",
  },
  extra: {
    title: "partner.extras",
    icon: "add-circle-outline",
    none: "partner.noExtrasYet",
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
    <Screen wide>
      <PageHeader title={t("partner.sizesExtras")} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <Panel className="mb-3 !flex-row items-center lg:mb-5 lg:!p-5">
          <DishPhoto dish={item} className="h-16 w-16 rounded-2xl lg:h-20 lg:w-20" width={80} />
          <div className="ml-4 min-w-0">
            <p className="text-[18px] font-extrabold leading-snug text-ink-900 lg:text-[21px]">
              {item.name}
            </p>
            <p className="text-[14px] text-ink-500">
              {t("partner.dishPrice", { price: formatMoney(item.pricePaise) })}
            </p>
          </div>
        </Panel>
        <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-5">
          {Object.entries(KINDS).map(([kind, k]) => (
            <Card key={kind} title={`${t(k.title)} (${lists[kind].length})`}>
              <p className="-mt-2 mb-3 text-[13px] leading-snug text-ink-500">{t(k.hint)}</p>
              {lists[kind].length === 0 ? (
                <div className="mb-3 flex items-center gap-3 rounded-2xl bg-[#FFF8EE] p-4">
                  <Ionicons name={k.icon} size={26} color={BRAND} />
                  <p className="min-w-0 text-[14px] leading-snug text-ink-700">{t(k.none)}</p>
                </div>
              ) : (
                <ul className="mb-3 flex flex-col gap-2.5">
                  {lists[kind].map((o) => (
                    <li
                      key={o.id}
                      className={`flex items-center gap-3 rounded-2xl border border-ink-100 py-1.5 pl-4 pr-3 ${o.isAvailable ? "bg-white" : "bg-[#F7F7F8]"}`}
                    >
                      <button
                        type="button"
                        aria-label={t("partner.edit", { name: o.name })}
                        onClick={() => setEditing({ kind, option: o })}
                        className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 text-left hover:opacity-75"
                      >
                        <span className="min-w-0 flex-1">
                          <span
                            className={`block break-words text-[15px] font-extrabold leading-snug ${o.isAvailable ? "text-ink-900" : "text-ink-500"}`}
                          >
                            {o.name}
                          </span>
                          <span className="block text-[13px] leading-snug text-ink-500">
                            {kind === "extra" ? "+ " : ""}
                            {formatMoney(o.pricePaise)}
                            {o.isDefault ? t("partner.selectedFirst") : ""}
                            {kind === "extra" && o.maxQty > 1
                              ? t("partner.upTo", { maxQty: o.maxQty })
                              : ""}
                          </span>
                        </span>
                        <Ionicons name="create-outline" size={20} color={BRAND} />
                      </button>
                      <Switch
                        value={o.isAvailable}
                        disabled={toggle.isPending}
                        onValueChange={(isAvailable) =>
                          toggle.mutate({ kind, optionId: o.id, isAvailable })
                        }
                        trackColor={{ true: "#16A34A" }}
                        accessibilityLabel={t("partner.available2", { name: o.name })}
                      />
                    </li>
                  ))}
                </ul>
              )}
              <Pressable
                accessibilityRole="button"
                onPress={() => setEditing({ kind })}
                className="min-h-[48px] flex-row items-center justify-center rounded-2xl border-2 border-dashed border-brand-300 hover:bg-brand-50 active:opacity-60"
              >
                <Ionicons name="add" size={22} color={BRAND} />
                <Text className="ml-1.5 text-[15px] font-extrabold text-brand-600">{t(k.add)}</Text>
              </Pressable>
            </Card>
          ))}
        </div>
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
          <Text className="lean mb-3 text-[21px] font-extrabold text-[#2A0F0A]">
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
