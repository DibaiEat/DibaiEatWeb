"use client";

import { useT } from "@/core/i18n";
import { DAYS, clock12 } from "@/shared/hours";
import { Ionicons } from "@/native/icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "@/native/router";
import { useState } from "react";
import { FlatList, Modal, Pressable, ScrollView, Switch, Text, View, toast } from "@/native";
import { updateRestaurant } from "@/vendor/api/endpoints";
import { restaurantGate } from "@/vendor/components/gate";
import { Button, Screen, errorText } from "@/vendor/components/ui";
import { BRAND, BigButton, PageHeader, Panel } from "@/vendor/components/vendor-ui";
import { useRestaurant } from "@/vendor/state/restaurant";

const WEEK = [1, 2, 3, 4, 5, 6, 0]; // shown Monday first; stored Sunday first
const USUAL = ["10:00", "22:00"];
const ROW = 48;
/** Every half hour of the day. */
const TIMES = Array.from(
  { length: 48 },
  (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`,
);

export default function OpeningHours() {
  const t = useT();
  const mine = useRestaurant();
  const gate = restaurantGate(mine, t("partner.openingHours"));
  if (gate) return gate;
  // The form starts from the saved hours, so it is mounted only once they are known.
  return <Form restaurant={mine.restaurant} />;
}

function TimeButton({ label, time, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="min-w-[88px] items-center rounded-xl border border-ink-100 bg-white px-2 py-2.5 active:opacity-70"
    >
      <Text className="text-[14px] font-bold text-ink-900">{clock12(time)}</Text>
    </Pressable>
  );
}

function TimeSheet({ title, value, onPick, onClose }) {
  const t = useT();
  const at = TIMES.filter((x) => x <= value).length - 1;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1" onPress={onClose} accessibilityLabel={t("common.close")} />
      <View className="rounded-t-3xl bg-white px-5 pb-8 pt-5">
        <Text className="mb-3 text-lg font-extrabold text-ink-900">{title}</Text>
        <FlatList
          data={TIMES}
          keyExtractor={(x) => x}
          style={{ height: ROW * 6 }}
          getItemLayout={(_, index) => ({ length: ROW, offset: ROW * index, index })}
          initialScrollIndex={Math.max(0, at - 2)}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => onPick(item)}
              style={{ height: ROW }}
              className={`items-center justify-center rounded-xl active:bg-ink-100 ${item === value ? "bg-brand-50" : ""}`}
            >
              <Text
                className={`text-[16px] ${item === value ? "font-extrabold text-brand-600" : "text-ink-900"}`}
              >
                {clock12(item)}
              </Text>
            </Pressable>
          )}
        />
        <Button title={t("common.cancel")} variant="ghost" onPress={onClose} />
      </View>
    </Modal>
  );
}

function Form({ restaurant: r }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [hours, setHours] = useState(r.openingHours ?? null);
  const [picking, setPicking] = useState(null); // { day, end: 0 | 1 }

  const save = useMutation({
    mutationFn: () => updateRestaurant(r.id, { openingHours: hours }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-restaurants"] });
      toast.success(t("web.savedToast"));
      router.back();
    },
    onError: (e) => toast.error(errorText(e)),
  });
  const setDay = (day, slot) => setHours((week) => week.map((v, i) => (i === day ? slot : v)));
  const first = hours ? WEEK.find((d) => hours[d]) : undefined;

  return (
    <Screen wide>
      <PageHeader title={t("partner.openingHours")} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <div
          className={
            hours
              ? "lg:grid lg:grid-cols-[1.4fr_1fr] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-5"
              : "lg:max-w-[640px]"
          }
        >
          <Panel className="mb-3 lg:order-2 lg:!p-6">
            <View className="flex-row items-center justify-between">
              <View className="flex-1 pr-3">
                <Text className="text-[15px] font-bold text-ink-900">
                  {t("partner.openAndCloseByItself")}
                </Text>
                <Text className="text-[12px] text-ink-500">
                  {hours
                    ? t("partner.theRestaurantOpensAndClosesAt")
                    : t("partner.offYouOpenAndCloseThe")}
                </Text>
              </View>
              <Switch
                value={hours !== null}
                onValueChange={(on) => setHours(on ? DAYS.map(() => USUAL) : null)}
                trackColor={{ true: "#16A34A" }}
                accessibilityLabel={t("partner.openAndCloseByItself")}
              />
            </View>
          </Panel>

          {hours ? (
            <Panel className="mb-3 !py-1 lg:order-1 lg:row-span-2 lg:!px-6 lg:!py-3">
              {WEEK.map((day, i) => {
                const slot = hours[day];
                const name = t(`day.${day}`);
                return (
                  <View
                    key={day}
                    className={`flex-row flex-wrap items-center justify-between py-3 ${i < 6 ? "border-b border-ink-100" : ""}`}
                    style={{ gap: 8 }}
                  >
                    <View className="flex-row items-center">
                      <Switch
                        value={slot !== null}
                        onValueChange={(on) => setDay(day, on ? USUAL : null)}
                        trackColor={{ true: "#16A34A" }}
                        accessibilityLabel={name}
                      />
                      <Text className="ml-2 text-[15px] font-semibold text-ink-900">{name}</Text>
                    </View>
                    {slot ? (
                      <View className="flex-row items-center" style={{ gap: 6 }}>
                        <TimeButton
                          label={t("partner.opensAt", { name })}
                          time={slot[0]}
                          onPress={() => setPicking({ day, end: 0 })}
                        />
                        <Text className="text-ink-500">–</Text>
                        <TimeButton
                          label={t("partner.closesAt", { name })}
                          time={slot[1]}
                          onPress={() => setPicking({ day, end: 1 })}
                        />
                      </View>
                    ) : (
                      <Text className="text-[14px] font-semibold text-ink-500">
                        {t("customer.closed")}
                      </Text>
                    )}
                  </View>
                );
              })}
            </Panel>
          ) : null}

          <div className="flex flex-col lg:order-3">
            {first !== undefined ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setHours((week) => week.map((v) => (v ? week[first] : v)))}
                className="mb-3 flex-row items-center justify-center active:opacity-60"
              >
                <Ionicons name="copy-outline" size={16} color={BRAND} />
                <Text className="ml-1.5 text-[14px] font-extrabold text-brand-600">
                  {t("partner.sameTimesOnEveryOpenDay")}
                </Text>
              </Pressable>
            ) : null}
            {hours ? (
              <Text className="mb-4 px-1 text-[12px] text-ink-500">
                {t("partner.closingAfterMidnightIsFineFor")}
              </Text>
            ) : null}
            <BigButton
              title={t("common.save")}
              loading={save.isPending}
              onPress={() => save.mutate()}
            />
          </div>
        </div>
      </ScrollView>
      {picking ? (
        <TimeSheet
          title={picking.end ? t("partner.closesAt2") : t("partner.opensAt2")}
          value={hours[picking.day][picking.end]}
          onClose={() => setPicking(null)}
          onPick={(time) => {
            setDay(
              picking.day,
              hours[picking.day].map((v, i) => (i === picking.end ? time : v)),
            );
            setPicking(null);
          }}
        />
      ) : null}
    </Screen>
  );
}
