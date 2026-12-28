"use client";

import { useT } from "@/core/i18n";
import { BRAND, BigButton, PageHeader, Panel } from "@/core/partner-ui";
import { Ionicons } from "@/native/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "@/native/router";
import { useRef, useState } from "react";
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from "@/native";
import { deliver, getActiveOrder, pickUp, releaseOrder } from "@/driver/api/endpoints";
import { ErrorState, Loading, Screen, errorText } from "@/driver/components/ui";
import { formatMoney } from "@/driver/lib/format";
import { callNumber } from "@/driver/lib/links";

/** What is saved for the DEat team, and the text shown for it. */
const RELEASE_REASONS = {
  "Vehicle problem": "partner.vehicleProblem",
  Emergency: "partner.emergency",
  "Restaurant is taking too long": "partner.restaurantIsTakingTooLong",
  Other: "partner.other",
};

/** Pickup -> Deliver -> Complete. */
function Steps({ at }) {
  const t = useT();
  const steps = [t("partner.pickup"), t("partner.deliver"), t("partner.complete")];
  return (
    <View className="mb-4 flex-row">
      {steps.map((label, i) => {
        const on = i <= at;
        return (
          <View key={label} className="flex-1 items-center">
            <View className="w-full flex-row items-center">
              <View
                className={`h-0.5 flex-1 ${i === 0 ? "bg-transparent" : on ? "bg-brand-600" : "bg-ink-100"}`}
              />
              <View
                className={`h-7 w-7 items-center justify-center rounded-full ${on ? "bg-brand-600" : "border border-ink-300 bg-white"}`}
              >
                {i < at ? <Ionicons name="checkmark" size={16} color="#fff" /> : null}
              </View>
              <View
                className={`h-0.5 flex-1 ${i === steps.length - 1 ? "bg-transparent" : i < at ? "bg-brand-600" : "bg-ink-100"}`}
              />
            </View>
            <Text className={`mt-1 text-[12px] ${on ? "font-bold text-ink-900" : "text-ink-500"}`}>
              {label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** Four boxes that show the digits typed into one hidden field. */
function OtpBoxes({ value, onChange, error }) {
  const t = useT();
  const input = useRef(null);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("partner.enterTheCustomersCode")}
        onPress={() => input.current?.focus()}
        className="flex-row justify-center"
        style={{ gap: 12 }}
      >
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            className={`h-14 w-14 items-center justify-center rounded-xl border-2 bg-white ${error ? "border-red-400" : value.length === i ? "border-brand-600" : "border-ink-100"}`}
          >
            <Text className="text-[24px] font-extrabold text-ink-900">{value[i] ?? ""}</Text>
          </View>
        ))}
      </Pressable>
      <TextInput
        ref={input}
        value={value}
        onChangeText={(v) => onChange(v.replace(/\D/g, "").slice(0, 4))}
        keyboardType="number-pad"
        maxLength={4}
        autoFocus
        caretHidden
        accessibilityLabel={t("partner.customerCode")}
        style={{ position: "absolute", opacity: 0, height: 1, width: 1 }}
      />
      {error ? <Text className="mt-2 text-center text-red-600">{error}</Text> : null}
    </View>
  );
}

export default function Delivery() {
  const t = useT();
  const queryClient = useQueryClient();
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState(null);
  const [releasing, setReleasing] = useState(false);
  const [showItems, setShowItems] = useState(false);
  const [completed, setCompleted] = useState(null);

  const active = useQuery({
    queryKey: ["active-order"],
    queryFn: getActiveOrder,
    refetchInterval: 10_000,
  });

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ["me"] });
    queryClient.invalidateQueries({ queryKey: ["active-order"] });
    queryClient.invalidateQueries({ queryKey: ["history"] });
    queryClient.invalidateQueries({ queryKey: ["earnings"] });
  };
  const goHome = () => {
    refreshAll();
    router.replace("/");
  };

  const pickedUp = useMutation({
    mutationFn: (id) => pickUp(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["active-order"] }),
    onError: (e) => Alert.alert(t("partner.couldNotUpdate"), errorText(e)),
  });

  const delivered = useMutation({
    mutationFn: ({ order, value }) => deliver(order.id, value).then(() => order),
    onSuccess: (order) => {
      setCompleted({
        orderNumber: order.orderNumber,
        feePaise: order.deliveryFeePaise,
        distanceM: order.distanceM,
        collectPaise: order.collectPaise,
      });
      refreshAll();
    },
    onError: (e) => setCodeError(errorText(e)),
  });

  const release = useMutation({
    mutationFn: ({ id, reason }) => releaseOrder(id, reason),
    onSuccess: goHome,
    onError: (e) => Alert.alert(t("partner.couldNotHandBack"), errorText(e)),
  });

  if (completed) {
    return (
      <Screen>
        <View className="flex-1 justify-center">
          <View className="items-center">
            <View className="h-24 w-24 items-center justify-center rounded-full bg-green-100">
              <Ionicons name="checkmark-circle" size={72} color="#16A34A" />
            </View>
            <Text className="mt-4 text-[26px] font-extrabold text-ink-900">
              {t("customer.orderDelivered")}
            </Text>
            <Text className="text-[15px] text-ink-500">#{completed.orderNumber}</Text>
          </View>
          <Panel className="my-6 bg-green-50">
            <View className="flex-row items-center justify-between">
              <Text className="text-[16px] font-bold text-ink-900">
                {t("partner.deliveryEarnings")}
              </Text>
              <Text className="text-[22px] font-extrabold text-green-700">
                {formatMoney(completed.feePaise)}
              </Text>
            </View>
            <View className="mt-2 flex-row items-center justify-between border-t border-green-200 pt-2">
              <Text className="text-[14px] text-ink-700">{t("customer.distance")}</Text>
              <Text className="text-[14px] font-bold text-ink-900">
                {t("partner.km2", { value: (completed.distanceM / 1000).toFixed(1) })}
              </Text>
            </View>
          </Panel>
          {completed.collectPaise > 0 ? (
            <Text className="mb-4 text-center text-[13px] text-amber-800">
              {t("partner.youCollectedInCashHandIt", {
                collectPaise: formatMoney(completed.collectPaise),
              })}
            </Text>
          ) : null}
          <BigButton title={t("customer.done")} onPress={goHome} />
        </View>
      </Screen>
    );
  }

  if (active.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (active.isError)
    return (
      <Screen>
        <PageHeader title={t("customer.orderDetails")} />
        <ErrorState error={active.error} onRetry={active.refetch} />
      </Screen>
    );

  const o = active.data.order;
  if (!o) {
    // Delivered, handed back or taken away by support.
    return (
      <Screen>
        <View className="flex-1 items-center justify-center">
          <Text className="mb-4 text-lg font-semibold text-ink-900">
            {t("partner.noActiveDelivery")}
          </Text>
          <View className="w-full">
            <BigButton title={t("partner.backToHome")} onPress={goHome} />
          </View>
        </View>
      </Screen>
    );
  }

  const toRestaurant = o.status === "driver_assigned";
  const itemCount = (o.items ?? []).reduce((n, i) => n + i.quantity, 0);
  const goNavigate = (target) =>
    router.push({ pathname: "/delivery/navigate", params: { target } });

  return (
    <Screen>
      <PageHeader
        title={toRestaurant ? t("customer.orderDetails") : t("partner.confirmDelivery")}
        right={
          // Once the food is picked up it cannot go back in the queue: the team helps instead.
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              toRestaurant ? t("partner.handTheOrderBack") : t("partner.getHelpFromDeat")
            }
            onPress={() => (toRestaurant ? setReleasing(true) : router.push("/support"))}
            hitSlop={8}
          >
            <Text className="text-[13px] font-extrabold text-red-700">
              {toRestaurant ? t("partner.handBack") : t("partner.getHelp")}
            </Text>
          </Pressable>
        }
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 32 }}
      >
        <Steps at={toRestaurant ? 0 : 1} />

        {toRestaurant ? (
          <>
            <Text className="mb-2 text-[17px] font-extrabold text-ink-900">#{o.orderNumber}</Text>
            <Panel className="mb-3">
              <View className="flex-row items-center">
                <View className="mr-3 h-11 w-11 items-center justify-center rounded-xl bg-brand-50">
                  <Ionicons name="storefront-outline" size={22} color={BRAND} />
                </View>
                <View className="flex-1">
                  <Text className="text-[16px] font-extrabold text-ink-900">
                    {o.restaurant.name}
                  </Text>
                  <Text className="text-[13px] text-ink-500">{o.restaurant.addressLine}</Text>
                </View>
                {o.restaurant.phone ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("partner.callRestaurant")}
                    onPress={() => callNumber(o.restaurant.phone)}
                    className="h-10 w-10 items-center justify-center rounded-full bg-brand-50 active:opacity-70"
                  >
                    <Ionicons name="call" size={20} color={BRAND} />
                  </Pressable>
                ) : null}
              </View>
            </Panel>

            <Panel className="mb-3">
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowItems((v) => !v)}
                className="flex-row items-center justify-between"
              >
                <Text className="text-[15px] font-extrabold text-ink-900">
                  {t("partner.orderItems", { itemCount })}
                </Text>
                <Ionicons
                  name={showItems ? "chevron-up" : "chevron-down"}
                  size={20}
                  color="#6B6B76"
                />
              </Pressable>
              {showItems
                ? o.items?.map((i, idx) => (
                    <Text key={idx} className="mt-2 text-[14px] text-ink-700">
                      {i.quantity} × {i.name}
                      {i.variantName ? ` (${i.variantName})` : ""}
                      {i.addons?.length ? ` + ${i.addons.map((a) => a.name).join(", ")}` : ""}
                    </Text>
                  ))
                : null}
            </Panel>

            <View className="mb-4 flex-row items-start rounded-xl bg-green-50 p-3">
              <Ionicons name="checkmark-circle-outline" size={20} color="#16A34A" />
              <Text className="ml-2 flex-1 text-[13px] text-ink-700">
                {t("partner.pickUpTheOrderFromThe")}
              </Text>
            </View>

            <View style={{ gap: 10 }}>
              <BigButton
                title={t("partner.navigateToRestaurant")}
                variant="outline"
                icon="navigate"
                onPress={() => goNavigate("restaurant")}
              />
              <BigButton
                title={t("partner.pickedUpOrder")}
                loading={pickedUp.isPending}
                onPress={() =>
                  Alert.alert(t("partner.pickedUp"), t("partner.confirmOnlyAfterYouHaveThe"), [
                    { text: t("partner.notYet"), style: "cancel" },
                    { text: t("partner.yesPickedUp"), onPress: () => pickedUp.mutate(o.id) },
                  ])
                }
              />
            </View>
          </>
        ) : (
          <>
            {o.collectPaise > 0 ? (
              <Text className="mb-3 rounded-xl bg-amber-100 p-3 text-center text-[17px] font-extrabold text-amber-900">
                {t("partner.collectCash", { collectPaise: formatMoney(o.collectPaise) })}
              </Text>
            ) : (
              <Text className="mb-3 rounded-xl bg-green-100 p-3 text-center font-bold text-green-800">
                {t("partner.alreadyPaidOnlineDoNotCollect")}
              </Text>
            )}

            <Panel className="mb-4">
              <View className="flex-row items-center">
                <View className="mr-3 h-11 w-11 items-center justify-center rounded-xl bg-brand-50">
                  <Ionicons name="home-outline" size={22} color={BRAND} />
                </View>
                <View className="flex-1">
                  <Text className="text-[16px] font-extrabold text-ink-900">{o.customer.name}</Text>
                  <Text className="text-[13px] text-ink-500">
                    {o.customer.line1}
                    {o.customer.line2 ? `, ${o.customer.line2}` : ""}, {o.customer.city}{" "}
                    {o.customer.pincode}
                  </Text>
                  {o.customer.landmark ? (
                    <Text className="text-[12px] text-ink-500">
                      {t("partner.landmark", { landmark: o.customer.landmark })}
                    </Text>
                  ) : null}
                </View>
              </View>
              {o.customerNote ? (
                <Text className="mt-2 italic text-amber-700">“{o.customerNote}”</Text>
              ) : null}
              <View className="mt-3">
                <BigButton
                  title={t("partner.navigateToCustomer")}
                  variant="outline"
                  icon="navigate"
                  onPress={() => goNavigate("customer")}
                />
              </View>
            </Panel>

            <Text className="mb-3 text-center text-[16px] font-extrabold text-ink-900">
              {t("partner.enterCustomerOtp")}
            </Text>
            <OtpBoxes
              value={code}
              onChange={(v) => {
                setCode(v);
                setCodeError(null);
              }}
              error={codeError}
            />
            <View className="mt-5">
              <BigButton
                title={t("partner.confirmDelivery")}
                loading={delivered.isPending}
                disabled={code.length !== 4}
                onPress={() => delivered.mutate({ order: o, value: code })}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => callNumber(o.customer.phone)}
              className="mt-4 items-center py-2 active:opacity-70"
            >
              <Text className="text-[13px] text-ink-500">{t("partner.cantGetOtp")}</Text>
              <Text className="text-[15px] font-extrabold text-brand-600">
                {t("partner.callCustomer")}
              </Text>
            </Pressable>
          </>
        )}
      </ScrollView>

      <Modal
        visible={releasing}
        transparent
        animationType="slide"
        onRequestClose={() => setReleasing(false)}
      >
        <Pressable
          className="flex-1"
          onPress={() => setReleasing(false)}
          accessibilityLabel={t("common.close")}
        />
        <View className="rounded-t-3xl bg-white p-5 pb-8">
          <Text className="mb-1 text-lg font-extrabold text-ink-900">
            {t("partner.handThisOrderBack")}
          </Text>
          <Text className="mb-3 text-ink-500">{t("partner.itWillBeOfferedToAnother")}</Text>
          {Object.entries(RELEASE_REASONS).map(([reason, label]) => (
            <Pressable
              key={reason}
              disabled={release.isPending}
              onPress={() => {
                setReleasing(false);
                release.mutate({ id: o.id, reason });
              }}
              className="mb-2 rounded-xl border border-ink-100 p-3 active:bg-red-50"
            >
              <Text className="text-ink-900">{t(label)}</Text>
            </Pressable>
          ))}
          <BigButton
            title={t("partner.keepTheOrder")}
            variant="outline"
            onPress={() => setReleasing(false)}
          />
        </View>
      </Modal>
    </Screen>
  );
}
