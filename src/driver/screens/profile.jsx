"use client";

import { useT } from "@/core/i18n";
import { CloseAccountRow } from "@/core/partner-screens";
import { api } from "@/driver/lib/api";
import { MenuRow, Panel } from "@/core/partner-ui";
import { vehicleText } from "@/core/format";
import { Ionicons } from "@/native/icons";
import { useQuery } from "@tanstack/react-query";
import { router } from "@/native/router";
import { Alert, ScrollView, Text, View } from "@/native";
import { getMe, getProfile } from "@/driver/api/endpoints";
import { ErrorState, Loading, Screen } from "@/driver/components/ui";
import { useAuth } from "@/driver/state/auth";

export default function Profile() {
  const t = useT();
  const logout = useAuth((s) => s.logout);
  const user = useAuth((s) => s.user);
  const me = useQuery({ queryKey: ["me"], queryFn: getMe });
  const profile = useQuery({ queryKey: ["profile"], queryFn: getProfile });

  if (me.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (me.isError)
    return (
      <Screen>
        <ErrorState error={me.error} onRetry={me.refetch} />
      </Screen>
    );

  const name = profile.data?.profile?.fullName ?? user?.email?.split("@")[0];
  const approved = me.data.status === "approved";
  const initials = (name ?? "?")
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <Screen>
      <Text className="lean mb-3 mt-1 text-[25px] font-extrabold text-[#2A0F0A] lg:text-[34px] lg:leading-[42px]">
        {t("partner.myProfile")}
      </Text>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <Panel className="mb-3">
          <View className="flex-row items-center">
            <View className="h-16 w-16 items-center justify-center rounded-full bg-brand-50">
              <Text className="text-[22px] font-extrabold text-brand-600">{initials}</Text>
            </View>
            <View className="ml-3 flex-1">
              <Text className="text-[18px] font-extrabold text-ink-900" numberOfLines={2}>
                {name}
              </Text>
              <Text className="text-[13px] text-ink-500">{t("partner.deliveryPartner")}</Text>
              <View className="mt-1.5 flex-row">
                <View
                  className={`flex-row items-center rounded-full px-2.5 py-1 ${approved ? "bg-green-100" : "bg-amber-100"}`}
                >
                  {approved ? <Ionicons name="checkmark-circle" size={14} color="#15803D" /> : null}
                  <Text
                    className={`text-[12px] font-extrabold ${approved ? "ml-1 text-green-800" : "text-amber-800"}`}
                  >
                    {t(`accountStatus.${me.data.status}`)}
                  </Text>
                </View>
                {me.data.ratingCount > 0 ? (
                  <View className="ml-2 flex-row items-center rounded-full bg-brand-50 px-2.5 py-1">
                    <Ionicons name="star" size={13} color="#F5A623" />
                    <Text className="ml-1 text-[12px] font-extrabold text-brand-700">
                      {Number(me.data.rating).toFixed(1)} ({me.data.ratingCount})
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          </View>
        </Panel>

        <Panel className="mb-3 !py-1">
          <MenuRow
            icon="person-outline"
            label={t("partner.personalDetails")}
            hint={t("partner.nameAndPhoneNumber")}
            onPress={() => router.push("/personal-details")}
          />
          <MenuRow
            icon="bicycle-outline"
            label={t("partner.vehicleDetails")}
            hint={`${vehicleText(me.data.vehicleType, t)}${me.data.vehicleNumber ? ` · ${me.data.vehicleNumber}` : ""}`}
          />
          <MenuRow icon="mail-outline" label={t("partner.signedInAs")} hint={user?.email} />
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
            label={t("customer.logout")}
            last
            onPress={() =>
              Alert.alert(t("profile.logout"), t("partner.youWillStopReceivingDeliveries"), [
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
