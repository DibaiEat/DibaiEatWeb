"use client";

import { useT } from "@/core/i18n";
import { CloseAccountRow } from "@/core/partner-screens";
import { api } from "@/vendor/lib/api";
import { Ionicons } from "@/native/icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "@/native/router";
import { Alert, Image, Pressable, ScrollView, Switch, Text, View } from "@/native";
import { updateRestaurant } from "@/vendor/api/endpoints";
import { ErrorState, Loading, Screen, errorText } from "@/vendor/components/ui";
import { BRAND, MenuRow, Panel } from "@/vendor/components/vendor-ui";
import { useAuth } from "@/vendor/state/auth";
import { useRestaurant } from "@/vendor/state/restaurant";

export default function Profile() {
  const queryClient = useQueryClient();
  const t = useT();
  const logout = useAuth((s) => s.logout);
  const user = useAuth((s) => s.user);
  const { restaurants, restaurant, select, isLoading, isError, error, refetch } = useRestaurant();

  const setOpen = useMutation({
    mutationFn: (isOpen) => updateRestaurant(restaurant.id, { isOpen }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["my-restaurants"] }),
    onError: (e) => Alert.alert(t("partner.couldNotUpdate"), errorText(e)),
  });

  if (isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (isError)
    return (
      <Screen>
        <ErrorState error={error} onRetry={refetch} />
      </Screen>
    );

  return (
    <Screen>
      <Text className="lean mb-3 mt-1 text-[25px] font-extrabold text-[#2A0F0A] lg:text-[34px] lg:leading-[42px]">
        {t("partner.restaurantProfile")}
      </Text>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        {restaurants.length > 1 ? (
          <View className="mb-3 flex-row flex-wrap">
            {restaurants.map((r) => (
              <Pressable
                key={r.id}
                onPress={() => select(r.id)}
                className={`mb-2 mr-2 rounded-full border px-4 py-2 ${restaurant?.id === r.id ? "border-brand-600 bg-brand-50" : "border-ink-100 bg-white"}`}
              >
                <Text
                  className={`font-semibold ${restaurant?.id === r.id ? "text-brand-700" : "text-ink-700"}`}
                >
                  {r.name}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {restaurant ? (
          <Panel className="mb-3">
            <View className="flex-row items-center">
              {restaurant.logoUrl || restaurant.coverUrl ? (
                <Image
                  source={{ uri: restaurant.logoUrl ?? restaurant.coverUrl }}
                  style={{ width: 72, height: 72 }}
                  className="rounded-2xl bg-ink-100"
                  accessibilityIgnoresInvertColors
                />
              ) : (
                <View className="h-[72px] w-[72px] items-center justify-center rounded-2xl bg-brand-50">
                  <Ionicons name="storefront" size={32} color={BRAND} />
                </View>
              )}
              <View className="ml-3 flex-1">
                <Text className="text-[18px] font-extrabold text-ink-900" numberOfLines={2}>
                  {restaurant.name}
                </Text>
                {restaurant.cuisines?.length ? (
                  <Text className="text-[13px] text-ink-500" numberOfLines={3}>
                    {restaurant.cuisines.join(" · ")}
                  </Text>
                ) : null}
                <View className="mt-1.5 flex-row">
                  <View
                    className={`flex-row items-center rounded-full px-2.5 py-1 ${restaurant.status === "active" ? "bg-green-100" : "bg-amber-100"}`}
                  >
                    {restaurant.status === "active" ? (
                      <Ionicons name="checkmark-circle" size={14} color="#15803D" />
                    ) : null}
                    <Text
                      className={`text-[12px] font-extrabold ${restaurant.status === "active" ? "ml-1 text-green-800" : "text-amber-800"}`}
                    >
                      {t(`accountStatus.${restaurant.status}`)}
                    </Text>
                  </View>
                  <View className="ml-2 rounded-full bg-brand-50 px-2.5 py-1">
                    <Text className="text-[12px] font-extrabold text-brand-700">
                      {restaurant.staffRole === "vendor_owner"
                        ? t("partner.owner")
                        : t("partner.manager")}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
            <View className="mt-4 flex-row items-center justify-between border-t border-ink-100 pt-3">
              <View className="flex-1 pr-3">
                <Text className="text-[15px] font-bold text-ink-900">
                  {t("partner.acceptingOrders")}
                </Text>
                <Text className="text-[12px] text-ink-500">
                  {restaurant.status === "active"
                    ? t("partner.turnOffWhenYouAreClosed")
                    : t("partner.restaurantStatus", {
                        value: t(`accountStatus.${restaurant.status}`),
                      })}
                </Text>
              </View>
              <Switch
                value={restaurant.isOpen}
                disabled={setOpen.isPending || restaurant.status !== "active"}
                onValueChange={(v) => setOpen.mutate(v)}
                trackColor={{ true: "#16A34A" }}
                accessibilityLabel={t("partner.acceptingOrders")}
              />
            </View>
          </Panel>
        ) : null}

        <Panel className="mb-3 !py-1">
          <MenuRow
            icon="storefront-outline"
            label={t("partner.restaurantDetails")}
            hint={t("partner.photosAddressPhonePrepTime")}
            onPress={() => router.push("/restaurant-details")}
          />
          <MenuRow
            icon="alarm-outline"
            label={t("partner.openingHours")}
            hint={
              restaurant?.openingHours
                ? t("partner.opensAndClosesByItself")
                : t("partner.openAndCloseByItselfAt")
            }
            onPress={() => router.push("/opening-hours")}
          />
          <MenuRow
            icon="star-outline"
            label={t("customer.reviews")}
            hint={t("partner.whatCustomersSayAboutYourDishes")}
            onPress={() => router.push("/reviews")}
          />
          <MenuRow
            icon="people-outline"
            label={t("partner.staff")}
            hint={t("partner.whoCanManageOrdersAndThe")}
            onPress={() => router.push("/staff")}
          />
          <MenuRow
            icon="time-outline"
            label={t("partner.orderHistory2")}
            onPress={() => router.push("/history")}
          />
          <MenuRow
            icon="person-outline"
            label={t("partner.personalDetails")}
            hint={t("partner.yourNameAndPhoneNumber")}
            onPress={() => router.push("/personal-details")}
          />
          <MenuRow
            icon="notifications-outline"
            label={t("profile.notifications")}
            onPress={() => router.push("/notifications")}
          />
          <MenuRow
            icon="chatbubbles-outline"
            label={t("profile.support")}
            onPress={() => router.push("/support")}
          />
          <MenuRow
            icon="language-outline"
            label={t("profile.language")}
            onPress={() => router.push("/language")}
          />
          <CloseAccountRow api={api} />
          <MenuRow
            icon="log-out-outline"
            label={t("profile.logout")}
            hint={user?.email}
            last
            onPress={() =>
              Alert.alert(t("profile.logout"), t("partner.doYouWantToLogOut"), [
                { text: t("common.cancel"), style: "cancel" },
                { text: t("profile.logout"), style: "destructive", onPress: logout },
              ])
            }
          />
        </Panel>
      </ScrollView>
    </Screen>
  );
}
