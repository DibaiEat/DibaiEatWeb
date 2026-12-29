"use client";

import { normalizePhone } from "@/core/phone";
import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "@/native/router";
import { useState } from "react";
import { Image, Pressable, ScrollView, Text, View, toast } from "@/native";
import { updateRestaurant } from "@/vendor/api/endpoints";
import { Screen, TextField, errorText } from "@/vendor/components/ui";
import { BRAND, BigButton, PageHeader, Panel } from "@/vendor/components/vendor-ui";
import { pickPhoto, uploadPhoto } from "@/vendor/lib/upload";
import { restaurantGate } from "@/vendor/components/gate";
import { useRestaurant } from "@/vendor/state/restaurant";

const E164 = /^\+[1-9]\d{6,14}$/;
const rupees = (paise) => (Number.isInteger(paise) ? String(paise / 100) : "");

function PhotoPick({ label, value, onPick, busy, wide }) {
  const t = useT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPick}
      disabled={busy}
      className={`items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-brand-300 bg-brand-50 active:opacity-80 ${wide ? "h-[120px] w-full lg:h-[210px]" : "h-[88px] w-[88px]"}`}
    >
      {value ? (
        <Image
          source={{ uri: value }}
          style={{ width: "100%", height: "100%" }}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View className="items-center">
          <Ionicons name="camera-outline" size={24} color={BRAND} />
          <Text className="text-[12px] font-bold text-brand-600">
            {busy ? t("partner.uploading") : label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

export default function RestaurantDetails() {
  const t = useT();
  const mine = useRestaurant();
  const gate = restaurantGate(mine, t("partner.restaurantDetails"));
  if (gate) return gate;
  // The form starts from the saved values, so it is mounted only once they are known.
  return <Form restaurant={mine.restaurant} />;
}

function Form({ restaurant: r }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [description, setDescription] = useState(r.description ?? "");
  const [phone, setPhone] = useState(r.phone ?? "");
  const [addressLine, setAddressLine] = useState(r.addressLine ?? "");
  const [city, setCity] = useState(r.city ?? "");
  const [minOrder, setMinOrder] = useState(rupees(r.minOrderPaise));
  const [prep, setPrep] = useState(String(r.avgPrepMinutes ?? ""));
  const [cuisines, setCuisines] = useState((r.cuisines ?? []).join(", "));
  const [logo, setLogo] = useState({ fileId: null, url: r.logoUrl });
  const [cover, setCover] = useState({ fileId: null, url: r.coverUrl });
  const [busyPhoto, setBusyPhoto] = useState(null);
  const [error, setError] = useState(null);

  const save = useMutation({
    mutationFn: (body) => updateRestaurant(r.id, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-restaurants"] });
      toast.success(t("web.savedToast"));
      router.back();
    },
    onError: (e) => toast.error(errorText(e)),
  });

  async function choose(kind) {
    setError(null);
    try {
      const picked = await pickPhoto();
      if (!picked) return;
      setBusyPhoto(kind);
      const up = await uploadPhoto(picked, {
        purpose: kind === "logo" ? "restaurant_logo" : "restaurant_cover",
        restaurantId: r.id,
      });
      (kind === "logo" ? setLogo : setCover)(up);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusyPhoto(null);
    }
  }

  function submit() {
    setError(null);
    const number = normalizePhone(phone);
    if (number && !E164.test(number)) return setError(t("partner.phoneMustLookLike919876543210"));
    if (addressLine.trim().length < 5) return setError(t("partner.enterTheFullAddress"));
    if (city.trim().length < 2) return setError(t("partner.enterTheCity"));
    const min = Number(minOrder || 0);
    const mins = Number(prep);
    if (!Number.isFinite(min) || min < 0) return setError(t("partner.enterAValidMinimumOrder"));
    if (!Number.isInteger(mins) || mins < 1 || mins > 240)
      return setError(t("partner.prepTimeMustBe1To"));
    const list = cuisines
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);
    if (list.some((c) => c.length < 2 || c.length > 30) || list.length > 10)
      return setError(t("partner.upTo10Cuisines2To"));
    const body = {
      description: description.trim() || null,
      phone: number || null,
      addressLine: addressLine.trim(),
      city: city.trim(),
      minOrderPaise: Math.round(min * 100),
      avgPrepMinutes: mins,
      cuisines: list,
    };
    if (logo.fileId) body.logoFileId = logo.fileId;
    if (cover.fileId) body.coverFileId = cover.fileId;
    save.mutate(body);
  }

  return (
    <Screen wide>
      <PageHeader title={t("partner.restaurantDetails")} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <div className="lg:grid lg:grid-cols-[1fr_1.5fr] lg:items-start lg:gap-5">
          <Panel className="mb-3 lg:mb-0 lg:!p-6">
            <Text className="mb-1.5 text-[14px] font-semibold text-ink-700">
              {t("partner.coverPhoto")}
            </Text>
            <View className="mb-3">
              <PhotoPick
                label={t("partner.addCover")}
                value={cover.url}
                wide
                busy={busyPhoto === "cover"}
                onPick={() => choose("cover")}
              />
            </View>
            <Text className="mb-1.5 text-[14px] font-semibold text-ink-700">
              {t("partner.logo")}
            </Text>
            <View className="flex-row">
              <PhotoPick
                label={t("partner.addLogo")}
                value={logo.url}
                busy={busyPhoto === "logo"}
                onPick={() => choose("logo")}
              />
            </View>
          </Panel>
          <Panel className="lg:!p-6">
            <Text className="mb-3 text-[13px] text-ink-500">
              {t("partner.restaurantNameToChangeItContact", { name: r.name })}
            </Text>
            <TextField
              label={t("customer.about")}
              value={description}
              onChangeText={setDescription}
              maxLength={1000}
              multiline
            />
            <TextField
              label={t("partner.cuisinesCommaSeparated")}
              value={cuisines}
              onChangeText={setCuisines}
              maxLength={200}
            />
            <TextField
              label={t("profile.phone")}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              placeholder="+919876543210"
              maxLength={16}
            />
            <TextField
              label={t("partner.address2")}
              value={addressLine}
              onChangeText={setAddressLine}
              maxLength={250}
            />
            <TextField
              label={t("customer.city")}
              value={city}
              onChangeText={setCity}
              maxLength={100}
            />
            <View className="flex-row" style={{ gap: 12 }}>
              <View className="flex-1">
                <TextField
                  label={t("partner.minOrder")}
                  value={minOrder}
                  onChangeText={setMinOrder}
                  keyboardType="decimal-pad"
                  maxLength={8}
                />
              </View>
              <View className="flex-1">
                <TextField
                  label={t("partner.prepTimeMin")}
                  value={prep}
                  onChangeText={setPrep}
                  keyboardType="number-pad"
                  maxLength={3}
                />
              </View>
            </View>

            {error ? <Text className="mb-3 text-center text-red-700">{error}</Text> : null}
            <BigButton
              title={t("common.save")}
              loading={save.isPending}
              disabled={busyPhoto !== null}
              onPress={submit}
            />
          </Panel>
        </div>
      </ScrollView>
    </Screen>
  );
}
