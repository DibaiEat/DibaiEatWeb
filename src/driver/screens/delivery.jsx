"use client";

import { Card } from "@/core/dash";
import { useT } from "@/core/i18n";
import { MapView } from "@/core/map";
import { BRAND, BigButton, PageHeader, Panel } from "@/core/partner-ui";
import { Stand } from "@/core/stand";
import { Ionicons } from "@/native/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "@/native/router";
import { useRef, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "@/native";
import { deliver, getActiveOrder, pickUp, releaseOrder } from "@/driver/api/endpoints";
import { Collect, Steps } from "@/driver/components/parts";
import { EmptyState, ErrorState, Loading, Screen, errorText } from "@/driver/components/ui";
import { formatMoney } from "@/driver/lib/format";
import { callNumber } from "@/driver/lib/links";
import { useTrip } from "@/driver/lib/use-trip";

/** What is saved for the DEat team, and the text shown for it. */
const RELEASE_REASONS = {
  "Vehicle problem": "partner.vehicleProblem",
  Emergency: "partner.emergency",
  "Restaurant is taking too long": "partner.restaurantIsTakingTooLong",
  Other: "partner.other",
};

/** Where to go now: a small map, the address, and two big buttons, for the way and for a call. */
function PlaceCard({ order, toCustomer }) {
  const t = useT();
  const { width } = useWindowDimensions();
  const { place, address, markers, away } = useTrip(order, toCustomer);
  if (!place) return null;
  return (
    <Panel className="mb-3 overflow-hidden !p-0 lg:mb-0">
      {markers.length > 0 ? <MapView markers={markers} height={width >= 1024 ? 340 : 170} /> : null}
      <div className="p-4 lg:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-50">
            <Ionicons
              name={toCustomer ? "home-outline" : "storefront-outline"}
              size={24}
              color={BRAND}
            />
          </span>
          <div className="min-w-0">
            <p className="break-words text-[19px] font-extrabold leading-snug text-ink-900 lg:text-[21px]">
              {place.name}
            </p>
            <p className="break-words text-[15px] leading-snug text-ink-700">{address}</p>
            {toCustomer && place.landmark ? (
              <p className="break-words text-[14px] font-bold leading-snug text-ink-900">
                {t("partner.landmark", { landmark: place.landmark })}
              </p>
            ) : null}
            {away ? <p className="mt-0.5 text-[13px] text-ink-500">{away}</p> : null}
          </div>
        </div>
        {toCustomer && order.customerNote ? (
          <p className="mt-3 break-words rounded-2xl bg-[#FFF3DC] p-3 text-[15px] font-bold leading-snug text-[#5C3A00]">
            “{order.customerNote}”
          </p>
        ) : null}
        <div className={`mt-4 grid gap-2.5 ${place.phone ? "grid-cols-2" : ""}`}>
          <BigButton
            title={t("partner.navigateShort")}
            icon="navigate"
            variant="outline"
            onPress={() =>
              router.push({
                pathname: "/delivery/navigate",
                params: { target: toCustomer ? "customer" : "restaurant" },
              })
            }
          />
          {place.phone ? (
            <BigButton
              title={t("partner.callShort")}
              icon="call"
              variant="outline"
              onPress={() => callNumber(place.phone)}
            />
          ) : null}
        </div>
      </div>
    </Panel>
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
            className={`h-16 w-14 items-center justify-center rounded-2xl border-2 ${error ? "border-red-500 bg-red-50" : value.length === i ? "border-brand-600 bg-white" : value[i] ? "border-[#F1B79F] bg-[#FFF8EE]" : "border-ink-100 bg-white"}`}
          >
            <Text className="text-[28px] font-extrabold text-ink-900">{value[i] ?? ""}</Text>
          </View>
        ))}
      </Pressable>
      <TextInput
        ref={input}
        value={value}
        onChangeText={(v) => onChange(v.replace(/\D/g, "").slice(0, 4))}
        keyboardType="number-pad"
        maxLength={4}
        caretHidden
        accessibilityLabel={t("partner.customerCode")}
        style={{ position: "absolute", opacity: 0, height: 1, width: 1 }}
      />
      {error ? (
        <Text accessibilityRole="alert" className="mt-2.5 text-center font-bold text-red-700">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export default function Delivery() {
  const t = useT();
  const queryClient = useQueryClient();
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState(null);
  const [releasing, setReleasing] = useState(false);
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
        <View className="mx-auto w-full max-w-[560px] flex-1 justify-center py-6">
          <Panel className="items-center !p-6 lg:!p-9">
            <Stand art="deliver" className="mb-5 w-[220px] lg:w-[260px]" />
            <p className="flex items-center gap-1.5 text-[15px] font-extrabold text-green-700">
              <Ionicons name="checkmark-circle" size={20} />
              {t("customer.orderDelivered")}
            </p>
            <h1 className="lean mt-1 text-center text-[32px] font-extrabold leading-tight text-[#2A0F0A] lg:text-[40px]">
              {t("partner.greatWork")}
            </h1>
            <p className="text-[14px] text-ink-500">#{completed.orderNumber}</p>
            <div className="mt-5 flex w-full items-center justify-between gap-3 rounded-2xl bg-green-50 p-4">
              <div>
                <p className="text-[15px] font-bold text-ink-900">
                  {t("partner.deliveryEarnings")}
                </p>
                <p className="text-[13px] text-ink-700">
                  {t("partner.km2", { value: (completed.distanceM / 1000).toFixed(1) })}
                </p>
              </div>
              <p className="shrink-0 text-[28px] font-extrabold text-green-700">
                {formatMoney(completed.feePaise)}
              </p>
            </div>
            {completed.collectPaise > 0 ? (
              <p className="mt-3 w-full rounded-2xl bg-[#FFF3DC] p-4 text-[14px] leading-snug text-[#5C3A00]">
                {t("partner.youCollectedInCashHandIt", {
                  collectPaise: formatMoney(completed.collectPaise),
                })}
              </p>
            ) : null}
            <div className="mt-6 flex w-full flex-col">
              <BigButton title={t("customer.done")} onPress={goHome} />
            </div>
          </Panel>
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
        <View className="mx-auto w-full max-w-[560px] flex-1 justify-center">
          <Panel className="!p-6">
            <EmptyState art="scooter" title={t("partner.noActiveDelivery")} />
            <BigButton title={t("partner.backToHome")} onPress={goHome} />
          </Panel>
        </View>
      </Screen>
    );
  }

  const toRestaurant = o.status === "driver_assigned";
  const itemCount = (o.items ?? []).reduce((n, i) => n + i.quantity, 0);

  return (
    <Screen wide>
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
            className="min-h-[44px] flex-row items-center justify-center rounded-full border border-red-200 bg-white px-4 hover:bg-red-50 active:opacity-70"
          >
            <Text className="!whitespace-nowrap text-[13px] font-extrabold text-red-700">
              {toRestaurant ? t("partner.handBack") : t("partner.getHelp")}
            </Text>
          </Pressable>
        }
      />
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <div className="lg:mx-auto lg:w-full lg:max-w-[760px]">
          <Steps at={toRestaurant ? 0 : 1} />
        </div>
        <div
          className={`lg:grid lg:grid-cols-[1.3fr_1fr] lg:items-start lg:gap-5 ${toRestaurant ? "pb-28 md:pb-6" : "pb-6"}`}
        >
          <PlaceCard key={o.status} order={o} toCustomer={!toRestaurant} />

          <div className="flex flex-col lg:gap-5">
            {toRestaurant ? (
              <>
                <Card title={t("partner.orderItems", { itemCount })} className="!mb-3 lg:!mb-0">
                  <p className="-mt-2 mb-3 text-[13px] leading-snug text-ink-500">
                    {t("partner.checkItems")}
                  </p>
                  <ul className="flex flex-col gap-2.5">
                    {o.items?.map((i, n) => (
                      <li key={n} className="flex items-start gap-3">
                        <span className="flex h-8 min-w-[32px] shrink-0 items-center justify-center rounded-lg bg-[#FFF3DC] px-1.5 text-[15px] font-extrabold text-[#2A0F0A]">
                          {i.quantity}×
                        </span>
                        <p className="min-w-0 self-center break-words text-[15px] font-bold leading-snug text-ink-900">
                          {i.name}
                          {i.variantName ? ` (${i.variantName})` : ""}
                          {i.addons?.length ? (
                            <span className="block text-[13px] font-normal text-ink-500">
                              + {i.addons.map((a) => a.name).join(", ")}
                            </span>
                          ) : null}
                        </p>
                      </li>
                    ))}
                  </ul>
                </Card>
                <Panel className="mb-3 lg:mb-0 lg:!p-6">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <p className="text-[14px] font-bold text-ink-500">#{o.orderNumber}</p>
                    <p className="text-[15px] text-ink-700">
                      {t("partner.youEarn")}{" "}
                      <span className="text-[20px] font-extrabold text-ink-900">
                        {formatMoney(o.deliveryFeePaise)}
                      </span>
                    </p>
                  </div>
                  <Collect paise={o.collectPaise} />
                </Panel>
                {/* what to do next stays in reach at the bottom of a phone */}
                <div className="fixed inset-x-0 bottom-0 z-30 flex flex-col border-t border-ink-100 bg-white px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 md:static md:border-0 md:bg-transparent md:p-0">
                  <BigButton
                    title={t("partner.pickedUpOrder")}
                    icon="bag-check"
                    loading={pickedUp.isPending}
                    onPress={() =>
                      Alert.alert(t("partner.pickedUp"), t("partner.confirmOnlyAfterYouHaveThe"), [
                        { text: t("partner.notYet"), style: "cancel" },
                        { text: t("partner.yesPickedUp"), onPress: () => pickedUp.mutate(o.id) },
                      ])
                    }
                  />
                </div>
              </>
            ) : (
              <>
                <div className="mb-3 lg:mb-0">
                  <Collect paise={o.collectPaise} big />
                </div>
                <Panel className="!p-5 lg:!p-7">
                  <h2 className="lean text-center text-[21px] font-extrabold leading-tight text-[#2A0F0A] lg:text-[25px]">
                    {t("partner.enterCustomerOtp")}
                  </h2>
                  <p className="mb-4 mt-1 text-center text-[14px] leading-snug text-ink-700">
                    {t("partner.codeHint")}
                  </p>
                  <OtpBoxes
                    value={code}
                    onChange={(v) => {
                      setCode(v);
                      setCodeError(null);
                    }}
                    error={codeError}
                  />
                  <div className="mt-5 flex flex-col">
                    <BigButton
                      title={t("partner.confirmDelivery")}
                      loading={delivered.isPending}
                      disabled={code.length !== 4}
                      onPress={() => delivered.mutate({ order: o, value: code })}
                    />
                  </div>
                  {o.customer.phone ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => callNumber(o.customer.phone)}
                      className="mt-3 min-h-[44px] flex-row flex-wrap items-center justify-center gap-x-2 active:opacity-70"
                    >
                      <Text className="text-[14px] text-ink-500">{t("partner.cantGetOtp")}</Text>
                      <Text className="text-[15px] font-extrabold text-brand-600">
                        {t("partner.callCustomer")}
                      </Text>
                    </Pressable>
                  ) : null}
                </Panel>
                <p className="mt-3 text-center text-[14px] text-ink-500 lg:mt-0">
                  #{o.orderNumber} · {t("partner.youEarn")}{" "}
                  <span className="font-extrabold text-ink-900">
                    {formatMoney(o.deliveryFeePaise)}
                  </span>
                </p>
              </>
            )}
          </div>
        </div>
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
          <Text className="lean mb-1 text-[21px] font-extrabold text-[#2A0F0A]">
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
              className="mb-2.5 min-h-[52px] justify-center rounded-2xl border border-ink-100 px-4 hover:border-brand-300 active:bg-red-50"
            >
              <Text className="text-[16px] font-bold text-ink-900">{t(label)}</Text>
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
