"use client";

import { useT } from "@/core/i18n";
import { isHttpsUrl } from "@/shared/links";
import { normalizePhone } from "@/core/phone";
import { saveFile } from "@/native/save-file";
import { Ionicons } from "@/native/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "@/native/router";
import { useEffect, useState } from "react";
import {
  Alert,
  Image,
  Linking,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
  toast,
} from "@/native";
import {
  exportMyData,
  getCoupons,
  getNotifications,
  getProfile,
  getWallet,
  updateProfile,
} from "@/customer/api/endpoints";
import { BottomSheet } from "@/customer/components/home-parts";
import { AreaHeader, Promotions } from "@/customer/components/home-ui";
import {
  Button,
  ErrorState,
  Loading,
  Screen,
  TextField,
  errorText,
} from "@/customer/components/ui";
import { STORE_URL } from "@/customer/lib/config";
import { formatMoney } from "@/customer/lib/format";
import { useAuth } from "@/customer/state/auth";

const PHONE = /^\+[1-9]\d{6,14}$/;
const CARD = {
  shadowColor: "#1B1B1F",
  shadowOpacity: 0.07,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 3,
};

function Row({ icon, title, hint, onPress, badge }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="mx-4 mb-2 flex-row items-center rounded-2xl bg-white px-4 py-3.5 active:opacity-80"
      style={CARD}
    >
      <Ionicons name={icon} size={28} color="#E03A1E" />
      <View className="ml-4 flex-1">
        <Text className="text-[17px] font-extrabold text-ink-900">{title}</Text>
        <Text className="text-[13px] text-ink-700" numberOfLines={2}>
          {hint}
        </Text>
      </View>
      {badge ? (
        <View className="mr-2 min-w-[22px] items-center rounded-full bg-brand-600 px-1.5 py-0.5">
          <Text className="text-[12px] font-extrabold text-white">{badge}</Text>
        </View>
      ) : null}
      <Ionicons name="chevron-forward" size={22} color="#1B1B1F" />
    </Pressable>
  );
}

export default function Profile() {
  const t = useT();
  const { width, fontScale } = useWindowDimensions();
  const narrow = width / fontScale < 350;
  const queryClient = useQueryClient();
  const logout = useAuth((s) => s.logout);
  const me = useQuery({ queryKey: ["me"], queryFn: getProfile });
  const inbox = useQuery({ queryKey: ["notifications"], queryFn: getNotifications });
  const wallet = useQuery({ queryKey: ["wallet"], queryFn: getWallet });
  const coupons = useQuery({ queryKey: ["coupons", "all"], queryFn: () => getCoupons() });
  const unread = inbox.data?.unreadCount ?? 0;
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(false);
  const [about, setAbout] = useState(false);

  useEffect(() => {
    if (me.data?.profile) {
      setName(me.data.profile.fullName ?? "");
      setPhone(me.data.profile.phone ?? "");
    }
  }, [me.data]);

  const save = useMutation({
    mutationFn: updateProfile,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["me"] });
      setEditing(false);
      toast.success(t("web.savedToast"));
    },
    onError: (e) => toast.error(errorText(e)),
  });

  function submit() {
    setError(null);
    const body = {};
    if (name.trim()) body.fullName = name.trim();
    if (phone.trim()) {
      const number = normalizePhone(phone);
      if (!PHONE.test(number)) return setError(t("profile.phoneFormat"));
      body.phone = number;
    }
    if (!Object.keys(body).length) return;
    save.mutate(body);
  }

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

  const p = me.data.profile ?? {};
  const shownName = p.fullName || t("profile.namePlaceholder");

  return (
    <Screen padded={false}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <AreaHeader
          back
          showArea={false}
          title={t("customer.myAccount")}
          art="heart"
          right={
            <View className="flex-row items-center">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("profile.language")}
                href="/language"
                hitSlop={8}
                className="mr-4 active:opacity-60"
              >
                <Ionicons name="settings-outline" size={28} color="#1B1B1F" />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("profile.notifications")}
                href="/notifications"
                hitSlop={8}
                className="active:opacity-60"
              >
                <Ionicons name="notifications-outline" size={28} color="#1B1B1F" />
                {unread > 0 ? (
                  <View className="absolute right-0 top-0 h-3 w-3 rounded-full bg-brand-600" />
                ) : null}
              </Pressable>
            </View>
          }
        />

        {/* ---- who you are ---- */}
        <View className="-mt-1 flex-row flex-wrap items-center gap-2 px-4 pb-3">
          <View
            className="flex-row items-center"
            style={{ flexGrow: 1, flexShrink: 1, flexBasis: 200 }}
          >
            {p.avatarUrl ? (
              <Image
                source={{ uri: p.avatarUrl }}
                style={{ width: 68, height: 68 }}
                className="rounded-full border-4 border-white bg-ink-100"
                accessibilityIgnoresInvertColors
              />
            ) : (
              <View
                className="items-center justify-center rounded-full border-4 border-white bg-brand-500"
                style={{ width: 68, height: 68 }}
              >
                <Text className="text-[32px] font-black text-white">
                  {(p.fullName || me.data.email || "D")[0].toUpperCase()}
                </Text>
              </View>
            )}
            <View className="ml-3 flex-1">
              <Text className="text-[22px] font-black text-ink-900" numberOfLines={2}>
                {shownName}
              </Text>
              {p.phone ? <Text className="text-[15px] text-ink-900">{p.phone}</Text> : null}
              <Text className="text-[14px] text-ink-700" numberOfLines={2}>
                {me.data.email ?? (p.phone ? "" : me.data.phone)}
              </Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => setEditing(true)}
            className="flex-row items-center rounded-full border border-brand-300 bg-white px-3 py-2 active:opacity-70"
          >
            <Ionicons name="pencil-outline" size={16} color="#B3191E" />
            <Text className="ml-1.5 text-[13.5px] font-extrabold text-brand-600">
              {t("customer.editProfile")}
            </Text>
          </Pressable>
        </View>

        {/* ---- wallet + coupons ---- */}
        <View className="mx-4 mb-4 flex-row items-stretch rounded-3xl bg-white p-3.5" style={CARD}>
          <View className="flex-1">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("customer.deatWallet")}
              href="/wallet"
              className="flex-row items-center active:opacity-70"
            >
              <Ionicons name="wallet-outline" size={28} color="#B3191E" />
              <View className="ml-2 flex-1">
                <Text className="text-[13px] text-ink-900">{t("customer.deatWallet")}</Text>
                <Text
                  className="text-[22px] font-black text-ink-900"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {wallet.data ? formatMoney(wallet.data.balancePaise) : "\u2014"}
                </Text>
              </View>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              href="/wallet-add"
              className="mt-2 flex-row items-center self-start rounded-full bg-brand-50 px-3.5 py-2 active:opacity-70"
            >
              <Ionicons name="add" size={16} color="#B3191E" />
              <Text className="ml-0.5 text-[13px] font-extrabold text-brand-600">
                {t("customer.addMoney")}
              </Text>
            </Pressable>
          </View>
          <View className="mx-3 w-px bg-ink-100" />
          <Pressable
            accessibilityRole="button"
            href="/coupons"
            className="flex-1 flex-row items-center active:opacity-70"
          >
            <Ionicons name="ticket-outline" size={narrow ? 24 : 30} color="#B3191E" />
            <View className="ml-1.5 flex-1">
              <Text className="text-[13px] text-ink-900">{t("customer.myCoupons")}</Text>
              <Text className="text-[16px] font-black text-brand-600" numberOfLines={3}>
                {coupons.data
                  ? t("customer.countAvailable", { count: coupons.data.coupons.length })
                  : "\u2014"}
              </Text>
            </View>
            {narrow ? null : <Ionicons name="chevron-forward" size={20} color="#B3191E" />}
          </Pressable>
        </View>

        {/* a computer has these in the menu on the left */}
        <View className="lg:hidden">
          <Row
            icon="cart-outline"
            title={t("customer.myOrders")}
            hint={t("customer.trackReorderOrViewPastOrders")}
            onPress={() => router.push("/orders")}
          />
          <Row
            icon="location-outline"
            title={t("customer.savedAddresses")}
            hint={t("customer.manageYourDeliveryAddresses")}
            onPress={() => router.push("/addresses")}
          />
          <Row
            icon="heart-outline"
            title={t("customer.favouriteRestaurants")}
            hint={t("customer.quicklyOrderFromYourLovedPlaces")}
            onPress={() => router.push("/favorites")}
          />
          <Row
            icon="bookmark-outline"
            title={t("customer.savedItems")}
            hint={t("customer.yourLikedFoodItems")}
            onPress={() => router.push({ pathname: "/favorites", params: { tab: "dishes" } })}
          />
          <Row
            icon="card-outline"
            title={t("customer.paymentMethods")}
            hint={t("customer.upiCardsAndWallet")}
            onPress={() => router.push("/payment-methods")}
          />
          <Row
            icon="wallet-outline"
            title={t("customer.deatWallet")}
            hint={t("customer.viewBalanceAndTransactions")}
            onPress={() => router.push("/wallet")}
          />
          <Row
            icon="repeat-outline"
            title={t("customer.scheduledOrders")}
            hint={t("customer.yourRepeatingOrders")}
            onPress={() => router.push("/subscriptions")}
          />
          <Row
            icon="headset-outline"
            title={t("customer.helpSupport")}
            hint={t("customer.getHelpChatWithUsOr")}
            onPress={() => router.push("/support")}
          />
        </View>
        <Row
          icon="information-circle-outline"
          title={t("customer.aboutDibaieat")}
          hint={t("customer.termsPrivacyYourDataAndMore")}
          onPress={() => setAbout(true)}
        />

        <Pressable
          accessibilityRole="button"
          onPress={() =>
            Alert.alert(t("profile.logout"), t("profile.logoutConfirm"), [
              { text: t("common.cancel"), style: "cancel" },
              { text: t("profile.logout"), style: "destructive", onPress: logout },
            ])
          }
          className="mx-4 mb-4 mt-3 flex-row items-center justify-center rounded-full bg-brand-50 py-4 active:opacity-70"
        >
          <Ionicons name="log-out-outline" size={26} color="#B3191E" />
          <Text className="ml-2 text-[19px] font-black text-brand-700">{t("customer.logout")}</Text>
        </Pressable>

        {isHttpsUrl(STORE_URL) ? (
          <Promotions
            onPress={() => Linking.openURL(STORE_URL).catch(() => {})}
            banners={[]}
            fallback={{
              badge: t("customer.loveDibaieat"),
              headline: t("customer.rateUs"),
              subtitle: t("customer.helpUsServeYouBetter"),
              ctaLabel: t("customer.rateNow"),
            }}
          />
        ) : null}
      </ScrollView>

      <BottomSheet
        visible={editing}
        onClose={() => setEditing(false)}
        title={t("customer.editProfile")}
      >
        <TextField
          label={t("profile.name")}
          value={name}
          onChangeText={setName}
          placeholder={t("profile.namePlaceholder")}
          maxLength={100}
        />
        <TextField
          label={t("profile.phone")}
          value={phone}
          onChangeText={setPhone}
          placeholder="98765 43210"
          autoComplete="tel"
          keyboardType="phone-pad"
          maxLength={16}
          error={error}
        />
        <Button title={t("common.save")} onPress={submit} loading={save.isPending} />
      </BottomSheet>

      <BottomSheet
        visible={about}
        onClose={() => setAbout(false)}
        title={t("customer.aboutDibaieat")}
      >
        <View className="gap-2">
          {[
            ["legal.terms", "/terms"],
            ["legal.privacy", "/privacy"],
          ].map(([title, path]) => (
            <Button
              key={path}
              title={t(title)}
              variant="secondary"
              onPress={() => {
                setAbout(false);
                router.push(path);
              }}
            />
          ))}
          <Button
            title={t("account.export")}
            variant="secondary"
            onPress={async () => {
              try {
                const data = await exportMyData();
                saveFile(
                  "dibaieat-my-data.json",
                  JSON.stringify(data, null, 2),
                  "application/json",
                );
              } catch (e) {
                Alert.alert(errorText(e));
              }
            }}
          />
          <Button
            title={t("account.title")}
            variant="danger"
            onPress={() => {
              setAbout(false);
              router.push("/delete-account");
            }}
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}
