"use client";

import { useT } from "@/core/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, router, useLocalSearchParams } from "@/native/router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View, toast } from "@/native";
import { createSubscription, getAddresses } from "@/customer/api/endpoints";
import { AreaHeader } from "@/customer/components/home-ui";
import { Stage, STAGE_RED } from "@/customer/components/stage";
import {
  Button,
  Card,
  EmptyState,
  Loading,
  Screen,
  TextField,
  errorText,
} from "@/customer/components/ui";
import { toOrderItems, useCart } from "@/customer/state/cart";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAYS = [1, 2, 3, 4, 5, 6, 7];

/** Turns the current cart into a repeating order: pick days, a time and how to pay. */
export default function Schedule() {
  const t = useT();
  const queryClient = useQueryClient();
  const { addressId: pickedFromCart } = useLocalSearchParams();
  const restaurant = useCart((s) => s.restaurant);
  const lines = useCart((s) => s.lines);
  const addresses = useQuery({ queryKey: ["addresses"], queryFn: getAddresses });

  const [days, setDays] = useState([1, 2, 3, 4, 5]);
  const [time, setTime] = useState("13:00");
  const [method, setMethod] = useState("cod");
  const [error, setError] = useState(null);

  const list = addresses.data?.addresses ?? [];
  const addressId =
    (typeof pickedFromCart === "string" && list.some((a) => a.id === pickedFromCart)
      ? pickedFromCart
      : null) ??
    list.find((a) => a.isDefault)?.id ??
    list[0]?.id ??
    null;
  const items = useMemo(() => toOrderItems(lines), [lines]);

  const create = useMutation({
    mutationFn: () =>
      createSubscription({
        restaurantId: restaurant.id,
        addressId,
        items,
        paymentMethod: method,
        weekdays: [...days].sort((a, b) => a - b),
        orderTime: time,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subscriptions"] });
      toast.success(t("subs.created"));
      router.replace("/subscriptions");
    },
    onError: (e) => toast.error(errorText(e)),
  });

  function submit() {
    setError(null);
    if (days.length === 0) return setError(t("subs.pickDays"));
    if (!TIME.test(time)) return setError(t("subs.invalidTime"));
    create.mutate();
  }

  if (lines.length === 0 || !restaurant) {
    return (
      <Screen padded={false}>
        <AreaHeader back showArea={false} />
        <Stage
          art="bag"
          beside={["burger", "fries"]}
          title={t("customer.yourCartIsEmpty")}
          text={t("subs.empty")}
        >
          <Link href="/restaurants" replace className={STAGE_RED}>
            {t("customer.browseRestaurants")}
          </Link>
        </Stage>
      </Screen>
    );
  }
  if (addresses.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );

  return (
    <Screen padded={false}>
      <AreaHeader back showArea={false} title={t("subs.schedule")} art="calendar" />
      <View className="flex-1 px-4 pt-3">
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <Text className="mb-3 text-ink-500">
            {restaurant.name} • {t("subs.scheduleHint")}
          </Text>

          <Card className="mb-3">
            {lines.map((l) => (
              <Text key={l.key} className="py-0.5 text-ink-900">
                {l.quantity} × {l.name}
                {l.variantName ? ` (${l.variantName})` : ""}
              </Text>
            ))}
          </Card>

          <Text className="mb-2 text-lg font-bold text-ink-900">{t("subs.days")}</Text>
          <div className="mb-4 grid grid-cols-7 gap-1.5 md:flex md:gap-2">
            {DAYS.map((d) => {
              const on = days.includes(d);
              return (
                <Pressable
                  key={d}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  onPress={() => setDays((cur) => (on ? cur.filter((x) => x !== d) : [...cur, d]))}
                  className={`items-center rounded-full border py-2.5 md:px-5 ${on ? "border-brand-600 bg-brand-600" : "border-ink-100 bg-white"}`}
                >
                  <Text
                    className={`!whitespace-nowrap text-[clamp(12px,3.6vw,15px)] font-semibold ${on ? "text-white" : "text-ink-700"}`}
                  >
                    {t(`days.${d}`)}
                  </Text>
                </Pressable>
              );
            })}
          </div>

          <TextField
            label={t("subs.time")}
            value={time}
            onChangeText={(v) => setTime(v.replace(/[^0-9:]/g, "").slice(0, 5))}
            placeholder="13:00"
            keyboardType="numbers-and-punctuation"
            maxLength={5}
          />
          <Text className="-mt-3 mb-4 text-xs text-ink-500">{t("subs.timeHint")}</Text>

          <Text className="mb-2 text-lg font-bold text-ink-900">{t("subs.payment")}</Text>
          {[
            ["cod", t("subs.cod")],
            ["wallet", t("subs.wallet")],
          ].map(([value, label]) => (
            <Pressable
              key={value}
              onPress={() => setMethod(value)}
              className={`mb-2 rounded-xl border p-3 ${method === value ? "border-brand-600 bg-brand-50" : "border-ink-100 bg-white"}`}
            >
              <Text className="text-ink-900">{label}</Text>
            </Pressable>
          ))}

          {error ? (
            <Text className="mt-2 rounded-xl bg-red-50 p-3 text-red-700">{error}</Text>
          ) : null}
          <View className="pb-8 pt-3">
            <Button
              title={t("subs.create")}
              loading={create.isPending}
              disabled={!addressId}
              onPress={submit}
            />
          </View>
        </ScrollView>
      </View>
    </Screen>
  );
}
