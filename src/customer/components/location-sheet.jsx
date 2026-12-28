"use client";

import { useQuery } from "@tanstack/react-query";
import { create } from "zustand";
import { useT } from "@/core/i18n";
import { ActivityIndicator, Pressable, Text, View } from "@/native";
import { Ionicons } from "@/native/icons";
import { router } from "@/native/router";
import { getAddresses } from "@/customer/api/endpoints";
import { AddressOption } from "@/customer/components/checkout-ui";
import { BottomSheet, RED } from "@/customer/components/home-parts";
import { loginHref } from "@/customer/lib/api";
import { useDeliveryArea, useTown } from "@/customer/lib/use-delivery-area";
import { useSignedIn } from "@/customer/state/auth";
import { useCart } from "@/customer/state/cart";
import { HOME_TOWN, useLocation } from "@/customer/state/location";

const useSheet = create(() => ({ open: false }));
export const openLocationSheet = () => useSheet.setState({ open: true });
const close = () => useSheet.setState({ open: false });

function Option({ icon, title, hint, onPress, busy, selected }) {
  return (
    <Pressable
      accessibilityState={{ selected }}
      onPress={onPress}
      disabled={busy}
      className={`mb-2 flex-row items-center rounded-2xl border px-3 py-3.5 active:opacity-90 ${
        selected ? "border-brand-600 bg-brand-50" : "border-ink-100 bg-white"
      }`}
    >
      <View className="h-10 w-10 items-center justify-center rounded-full bg-brand-50">
        {busy ? <ActivityIndicator /> : <Ionicons name={icon} size={22} color={RED} />}
      </View>
      <View className="ml-3 flex-1">
        <Text className="text-[16px] font-extrabold text-ink-900">{title}</Text>
        {hint ? <Text className="text-[13px] text-ink-700">{hint}</Text> : null}
      </View>
      <Ionicons name={selected ? "checkmark-circle" : "chevron-forward"} size={20} color={RED} />
    </Pressable>
  );
}

/** "Where should we deliver?": one place to choose, for visitors and for people who are signed in. */
export function LocationSheet() {
  const t = useT();
  const open = useSheet((s) => s.open);
  const signedIn = useSignedIn();
  const { address, coords, status, locate } = useDeliveryArea();
  const town = useTown();
  const forget = useLocation((s) => s.forget);
  const setAddress = useCart((s) => s.setAddress);
  const { data } = useQuery({ queryKey: ["addresses"], queryFn: getAddresses });
  const list = data?.addresses ?? [];

  async function here() {
    if (!(await locate())) return; // the reason is shown below the button
    setAddress(null);
    close();
  }

  return (
    <BottomSheet visible={open} onClose={close} title={t("customer.whereShouldWeDeliver")}>
      <Option
        icon="locate"
        title={t("customer.useMyLocation")}
        hint={t("web.useMyLocationHint")}
        busy={status === "loading"}
        selected={Boolean(coords) && !address}
        onPress={here}
      />
      {status === "denied" || status === "error" ? (
        <Text
          accessibilityRole="alert"
          className="mb-2 rounded-xl bg-amber-50 p-3 text-[13px] text-amber-800"
        >
          {t(status === "denied" ? "web.locationBlocked" : "web.locationFailed")}
        </Text>
      ) : null}
      {list.map((a) => (
        <AddressOption
          key={a.id}
          address={a}
          selected={a.id === address?.id}
          onPress={() => {
            setAddress(a.id);
            close();
          }}
        />
      ))}
      {list.length === 0 ? (
        <Option
          icon="business-outline"
          title={town}
          hint={HOME_TOWN.pincode}
          selected={!coords}
          onPress={() => {
            forget();
            close();
          }}
        />
      ) : null}
      <Option
        icon={signedIn ? "add" : "person-outline"}
        title={t(signedIn ? "customer.addNewAddress" : "web.signInForAddresses")}
        onPress={() => {
          close();
          router.push(signedIn ? "/addresses/new" : loginHref("/addresses/new"));
        }}
      />
    </BottomSheet>
  );
}
