"use client";

import { LinkTile, PageTitle } from "@/core/dash";
import { useT } from "@/core/i18n";
import { CloseAccountRow } from "@/core/partner-screens";
import { api } from "@/driver/lib/api";
import { Panel } from "@/core/partner-ui";
import { Corner } from "@/core/stand";
import { vehicleText } from "@/core/format";
import { Ionicons } from "@/native/icons";
import { useQuery } from "@tanstack/react-query";
import { Alert, ScrollView, Switch } from "@/native";
import { getProfile } from "@/driver/api/endpoints";
import { ErrorState, Loading, Screen } from "@/driver/components/ui";
import { HELP } from "@/driver/lib/pages";
import { useOnline } from "@/driver/lib/use-online";
import { useAuth } from "@/driver/state/auth";

export default function Profile() {
  const t = useT();
  const logout = useAuth((s) => s.logout);
  const user = useAuth((s) => s.user);
  const { me, online, approved, busy, setOnline } = useOnline();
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
  const initials = (name ?? "?")
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <Screen wide>
      <PageTitle title={t("partner.myProfile")} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <div className="relative isolate mb-5 overflow-hidden rounded-[24px] border border-ink-100 bg-[#FFF3DC] p-4 lg:mb-7 lg:rounded-[32px] lg:p-7 xl:flex xl:items-center xl:gap-7">
          <Corner className="right-0 top-0 h-[70%] w-[22%]" />
          <div className="flex items-center gap-4 lg:gap-7 xl:min-w-0 xl:flex-1">
            <span className="flex h-[76px] w-[76px] shrink-0 items-center justify-center rounded-full bg-brand-600 text-[28px] font-extrabold text-white lg:h-[120px] lg:w-[120px] lg:text-[44px]">
              {initials}
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="lean break-words text-[22px] font-extrabold leading-tight text-[#2A0F0A] lg:text-[34px]">
                {name}
              </h2>
              <p className="text-[14px] text-ink-700 lg:text-[15px]">
                {t("partner.deliveryPartner")}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <span
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-extrabold ${approved ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-900"}`}
                >
                  {approved ? <Ionicons name="checkmark-circle" size={14} /> : null}
                  {t(`accountStatus.${me.data.status}`)}
                </span>
                {me.data.ratingCount > 0 ? (
                  <span className="flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[12px] font-extrabold text-ink-900">
                    <Ionicons name="star" size={13} color="#E99B06" />
                    {Number(me.data.rating).toFixed(1)} ({me.data.ratingCount})
                  </span>
                ) : null}
              </div>
              <p className="mt-2.5 flex items-center gap-2 text-[14px] font-bold text-ink-900">
                <Ionicons
                  name="bicycle-outline"
                  size={19}
                  color="#D9430F"
                  accessibilityLabel={t("partner.yourVehicle")}
                />
                <span className="flex min-w-0 flex-wrap gap-x-2">
                  <span>{vehicleText(me.data.vehicleType, t)}</span>
                  {me.data.vehicleNumber ? (
                    <span className="whitespace-nowrap">{me.data.vehicleNumber}</span>
                  ) : null}
                </span>
              </p>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl bg-white p-3.5 lg:p-5 xl:mt-auto xl:w-[340px]">
            <div className="min-w-0">
              <p className="text-[15px] font-extrabold text-ink-900">
                {t(online ? "partner.youAreOnline" : "partner.youAreOffline")}
              </p>
              <p className="text-[13px] leading-snug text-ink-500">
                {!approved
                  ? t("partner.youWillSeeDeliveriesHereOnce")
                  : online
                    ? t("partner.goOnlineHere")
                    : t("partner.goOnlineToStartReceivingDeliveries")}
              </p>
            </div>
            <Switch
              value={online}
              disabled={busy || !approved}
              onValueChange={setOnline}
              trackColor={{ true: "#16A34A" }}
              accessibilityLabel={t("customer.online")}
            />
          </div>
        </div>

        <h2 className="lean mb-2.5 text-[18px] font-extrabold text-[#2A0F0A] lg:mb-4 lg:text-[21px]">
          {t("partner.helpAndSettings")}
        </h2>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:gap-4 xl:grid-cols-3">
          <LinkTile
            href="/personal-details"
            icon="person-outline"
            label={t("partner.personalDetails")}
            hint={t("partner.nameAndPhoneNumber")}
          />
          {HELP.map((l) => (
            <LinkTile key={l.path} href={l.path} icon={`${l.icon}-outline`} label={t(l.label)} />
          ))}
          <LinkTile
            icon="log-out-outline"
            label={t("customer.logout")}
            hint={user?.email}
            onPress={() =>
              Alert.alert(t("profile.logout"), t("partner.youWillStopReceivingDeliveries"), [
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
