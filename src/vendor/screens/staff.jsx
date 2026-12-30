"use client";

import { useSiteConfig } from "@/core/site-config";
import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Pressable, ScrollView, Text, View, toast } from "@/native";
import { addStaff, getStaff, removeStaff } from "@/vendor/api/endpoints";
import { ErrorState, Loading, Screen, TextField, errorText } from "@/vendor/components/ui";
import { BRAND, BigButton, PageHeader, Panel } from "@/vendor/components/vendor-ui";
import { useAuth } from "@/vendor/state/auth";
import { restaurantGate } from "@/vendor/components/gate";
import { useRestaurant } from "@/vendor/state/restaurant";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Who works here. Only the owner can add or remove managers (the server enforces it too). */
export default function Staff() {
  const t = useT();
  const { passwordSignIn = true } = useSiteConfig();
  const queryClient = useQueryClient();
  const user = useAuth((s) => s.user);
  const mine = useRestaurant();
  const { restaurant } = mine;
  const restaurantId = restaurant?.id;
  const isOwner = restaurant?.staffRole === "vendor_owner";
  const [email, setEmail] = useState("");
  const [error, setError] = useState(null);

  const staff = useQuery({
    queryKey: ["staff", restaurantId],
    queryFn: () => getStaff(restaurantId),
    enabled: Boolean(restaurantId),
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["staff", restaurantId] });

  const add = useMutation({
    mutationFn: (address) => addStaff(restaurantId, address),
    onSuccess: () => {
      setEmail("");
      refresh();
    },
    onError: (e) => toast.error(errorText(e)),
  });
  const remove = useMutation({
    mutationFn: (userId) => removeStaff(restaurantId, userId),
    onSuccess: refresh,
    onError: (e) => Alert.alert(t("partner.couldNotRemove"), errorText(e)),
  });

  function submit() {
    const address = email.trim().toLowerCase();
    if (!EMAIL.test(address)) return setError(t("partner.enterAValidEmailAddress"));
    setError(null);
    add.mutate(address);
  }

  function confirmRemove(person) {
    Alert.alert(
      t("partner.removeThisManager"),
      t("partner.willNoLongerSeeYourOrders", {
        value: person.fullName ?? person.email ?? t("partner.thisPerson"),
      }),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("customer.remove"),
          style: "destructive",
          onPress: () => remove.mutate(person.userId),
        },
      ],
    );
  }

  const gate = restaurantGate(mine, t("partner.staff"));
  if (gate) return gate;

  return (
    <Screen wide>
      <PageHeader title={t("partner.staff")} />
      {staff.isLoading ? (
        <Loading />
      ) : staff.isError ? (
        <ErrorState error={staff.error} onRetry={staff.refetch} />
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 24 }}
        >
          <div className="lg:grid lg:grid-cols-[1.4fr_1fr] lg:items-start lg:gap-5">
            <div className="flex flex-col gap-3">
              {staff.data.staff.map((p) => {
                const owner = p.staffRole === "vendor_owner";
                return (
                  <Panel key={p.userId} className="!p-3 lg:!p-5">
                    <View className="flex-row items-center">
                      <View className="mr-3 h-11 w-11 items-center justify-center rounded-full bg-brand-50">
                        <Ionicons
                          name={owner ? "key-outline" : "person-outline"}
                          size={20}
                          color={BRAND}
                        />
                      </View>
                      <View className="flex-1">
                        <Text className="text-[15px] font-extrabold text-ink-900">
                          {p.fullName ?? p.email ?? t("partner.nameNotAddedYet")}
                          {p.userId === user?.id ? ` ${t("partner.youMark")}` : ""}
                        </Text>
                        <Text className="text-[13px] text-ink-500">
                          {owner ? t("partner.owner") : t("partner.manager")}
                          {p.fullName && p.email ? ` · ${p.email}` : ""}
                        </Text>
                      </View>
                      {isOwner && !owner ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={t("partner.remove", {
                            value: p.fullName ?? p.email ?? t("partner.thisPerson"),
                          })}
                          disabled={remove.isPending}
                          onPress={() => confirmRemove(p)}
                          className="h-11 w-11 items-center justify-center active:opacity-60"
                        >
                          <Ionicons name="trash-outline" size={20} color="#D92D20" />
                        </Pressable>
                      ) : null}
                    </View>
                  </Panel>
                );
              })}
            </div>
            {isOwner ? (
              <Panel className="mt-3 lg:mt-0 lg:!p-6">
                <Text className="text-[16px] font-extrabold text-ink-900">
                  {t("partner.addAManager")}
                </Text>
                <Text className="mb-3 mt-0.5 text-[13px] text-ink-500">
                  {t("partner.theySignInToDeatPartner")}
                  {passwordSignIn ? ` ${t("partner.managerPassword")}` : ""}
                </Text>
                <TextField
                  label={t("auth.email")}
                  value={email}
                  onChangeText={(v) => {
                    setEmail(v);
                    setError(null);
                  }}
                  error={error}
                  placeholder="manager@example.com"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={254}
                />
                <BigButton
                  title={t("partner.addManager")}
                  loading={add.isPending}
                  onPress={submit}
                />
              </Panel>
            ) : (
              <Text className="mt-2 px-1 text-[13px] text-ink-500">
                {t("partner.onlyTheOwnerCanAddOr")}
              </Text>
            )}
          </div>
        </ScrollView>
      )}
    </Screen>
  );
}
