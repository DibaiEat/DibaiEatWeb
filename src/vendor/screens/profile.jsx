"use client";

import { useT } from "@/core/i18n";
import { CloseAccountRow } from "@/core/partner-screens";
import { api } from "@/vendor/lib/api";
import { Ionicons } from "@/native/icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, Pressable, ScrollView, Switch, Text, View } from "@/native";
import { updateRestaurant } from "@/vendor/api/endpoints";
import { ErrorState, Loading, Screen, errorText } from "@/vendor/components/ui";
import { BRAND, Panel } from "@/vendor/components/vendor-ui";
import { LinkTile, PageTitle } from "@/vendor/components/dash";
import { RestaurantPhoto } from "@/customer/components/restaurant-photo";
import { Corner } from "@/core/stand";
import { HELP, MANAGE } from "@/vendor/lib/links";
import { useAuth } from "@/vendor/state/auth";
import { useRestaurant } from "@/vendor/state/restaurant";

/** One line about a page, where its name does not say enough. */
const HINTS = {
  "/counter-sale": "partner.counterSaleHint",
  "/history": "partner.everyFinishedOrder",
  "/reviews": "partner.whatCustomersSayAboutYourDishes",
  "/staff": "partner.whoCanManageOrdersAndThe",
  "/restaurant-details": "partner.photosAddressPhonePrepTime",
  "/opening-hours": "partner.openAndCloseByItselfAt",
};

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
    <Screen wide>
      <PageTitle title={t("partner.restaurantProfile")} />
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
          <div className="relative isolate mb-3 overflow-hidden rounded-[24px] border border-ink-100 bg-[#FFF3DC] p-4 lg:mb-6 lg:flex lg:items-center lg:gap-7 lg:rounded-[32px] lg:p-7">
            <Corner className="right-0 top-0 h-[70%] w-[22%]" />
            <div className="flex items-center gap-4 lg:min-w-0 lg:flex-1 lg:gap-7">
              <div className="h-[84px] w-[84px] shrink-0 overflow-hidden rounded-2xl bg-white lg:h-[170px] lg:w-[190px] lg:rounded-3xl">
                <RestaurantPhoto restaurant={restaurant} className="h-full w-full" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="lean text-[21px] font-extrabold leading-tight text-[#2A0F0A] lg:text-[34px]">
                  {restaurant.name}
                </h2>
                {restaurant.cuisines?.length ? (
                  <p className="mt-1 text-[13px] text-ink-700 lg:text-[15px]">
                    {restaurant.cuisines.join(" · ")}
                  </p>
                ) : null}
                <div className="mt-2 flex flex-wrap gap-2">
                  <span
                    className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-extrabold ${restaurant.status === "active" ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-900"}`}
                  >
                    {restaurant.status === "active" ? (
                      <Ionicons name="checkmark-circle" size={14} />
                    ) : null}
                    {t(`accountStatus.${restaurant.status}`)}
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-1 text-[12px] font-extrabold text-brand-700">
                    {restaurant.staffRole === "vendor_owner"
                      ? t("partner.owner")
                      : t("partner.manager")}
                  </span>
                </div>
                <div className="mt-3 hidden flex-col gap-1.5 text-[14px] text-ink-700 lg:flex">
                  {restaurant.addressLine ? (
                    <p className="flex items-start gap-2">
                      <Ionicons name="location-outline" size={18} color={BRAND} />
                      {restaurant.addressLine}
                    </p>
                  ) : null}
                  {restaurant.phone ? (
                    <p className="flex items-center gap-2">
                      <Ionicons name="call-outline" size={18} color={BRAND} />
                      {restaurant.phone}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl bg-white p-3.5 lg:mt-auto lg:w-[340px] lg:p-5">
              <div className="min-w-0">
                <p className="text-[15px] font-extrabold text-ink-900">
                  {t("partner.acceptingOrders")}
                </p>
                <p className="text-[12.5px] leading-snug text-ink-500">
                  {restaurant.status === "active"
                    ? t("partner.turnOffWhenYouAreClosed")
                    : t("partner.restaurantStatus", {
                        value: t(`accountStatus.${restaurant.status}`),
                      })}
                </p>
              </div>
              <Switch
                value={restaurant.isOpen}
                disabled={setOpen.isPending || restaurant.status !== "active"}
                onValueChange={(v) => setOpen.mutate(v)}
                trackColor={{ true: "#16A34A" }}
                accessibilityLabel={t("partner.acceptingOrders")}
              />
            </div>
          </div>
        ) : null}

        <h2 className="lean mb-2.5 text-[18px] font-extrabold text-[#2A0F0A] lg:mb-4 lg:text-[21px]">
          {t("partner.manageRestaurant")}
        </h2>
        <div className="mb-5 grid gap-2.5 sm:grid-cols-2 lg:mb-7 lg:gap-4 xl:grid-cols-3">
          {MANAGE.map((l) => (
            <LinkTile
              key={l.path}
              href={l.path}
              icon={`${l.icon}-outline`}
              label={t(l.label)}
              hint={
                l.path === "/opening-hours" && restaurant?.openingHours
                  ? t("partner.opensAndClosesByItself")
                  : HINTS[l.path]
                    ? t(HINTS[l.path])
                    : undefined
              }
            />
          ))}
        </div>

        <h2 className="lean mb-2.5 text-[18px] font-extrabold text-[#2A0F0A] lg:mb-4 lg:text-[21px]">
          {t("partner.helpAndSettings")}
        </h2>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:gap-4 xl:grid-cols-3">
          <LinkTile
            href="/personal-details"
            icon="person-outline"
            label={t("partner.personalDetails")}
            hint={t("partner.yourNameAndPhoneNumber")}
          />
          {HELP.map((l) => (
            <LinkTile key={l.path} href={l.path} icon={`${l.icon}-outline`} label={t(l.label)} />
          ))}
          <LinkTile
            icon="log-out-outline"
            label={t("profile.logout")}
            hint={user?.email}
            onPress={() =>
              Alert.alert(t("profile.logout"), t("partner.doYouWantToLogOut"), [
                { text: t("common.cancel"), style: "cancel" },
                { text: t("profile.logout"), style: "destructive", onPress: logout },
              ])
            }
          />
        </div>
        <Panel className="mt-5 !py-1 [&_.border-b]:!border-0">
          <CloseAccountRow api={api} />
        </Panel>
      </ScrollView>
    </Screen>
  );
}
