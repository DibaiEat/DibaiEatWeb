"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "@/native/router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View, toast } from "@/native";
import { applyForRestaurant } from "@/vendor/api/endpoints";
import { Screen, TextField, errorText } from "@/vendor/components/ui";
import { BigButton, PageHeader, Panel } from "@/vendor/components/vendor-ui";

const STEPS = ["partner.basicInfo", "partner.documents", "auth.verify"];
/** What is saved (English, the same for everyone) and the text shown for it. */
const CUISINES = {
  "Fast Food": "partner.fastFood",
  Pizza: "partner.pizza",
  Burger: "partner.burger",
  Sandwich: "partner.sandwich",
  "North Indian": "partner.northIndian",
  "South Indian": "partner.southIndian",
  Chinese: "partner.chinese",
  Sweets: "partner.sweets",
  Beverages: "partner.beverages",
};

/** "9876543210" -> "+919876543210"; anything already in +international form is kept. */
const toE164 = (raw) => {
  const v = raw.replace(/[\s()-]/g, "");
  if (/^\d{10}$/.test(v)) return `+91${v}`;
  return v;
};

function Stepper({ step }) {
  const t = useT();
  return (
    <View className="mb-4 flex-row items-start">
      {STEPS.map((title, i) => {
        const label = t(title);
        const on = i <= step;
        return (
          <View key={label} className="flex-1 items-center">
            <View className="w-full flex-row items-center">
              <View
                className={`h-0.5 flex-1 ${i === 0 ? "bg-transparent" : on ? "bg-brand-600" : "bg-ink-100"}`}
              />
              <View
                className={`h-8 w-8 items-center justify-center rounded-full ${on ? "bg-brand-600" : "border border-ink-300 bg-white"}`}
              >
                {i < step ? (
                  <Ionicons name="checkmark" size={18} color="#fff" />
                ) : (
                  <Text className={`font-extrabold ${on ? "text-white" : "text-ink-500"}`}>
                    {i + 1}
                  </Text>
                )}
              </View>
              <View
                className={`h-0.5 flex-1 ${i === STEPS.length - 1 ? "bg-transparent" : i < step ? "bg-brand-600" : "bg-ink-100"}`}
              />
            </View>
            <Text className={`mt-1 text-[12px] ${on ? "font-bold text-ink-900" : "text-ink-500"}`}>
              {label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export default function Register() {
  const t = useT();
  const queryClient = useQueryClient();
  const [step, setStep] = useState(0);
  const [error, setError] = useState(null);
  const [f, setF] = useState({
    name: "",
    cuisines: [],
    addressLine: "",
    city: "",
    pincode: "",
    phone: "",
    fssaiNumber: "",
    gstNumber: "",
  });
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  const toggleCuisine = (c) =>
    setF((s) => ({
      ...s,
      cuisines: s.cuisines.includes(c)
        ? s.cuisines.filter((x) => x !== c)
        : [...s.cuisines, c].slice(0, 10),
    }));

  const submit = useMutation({
    mutationFn: (body) => applyForRestaurant(body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-application"] });
      router.back();
    },
    onError: (e) => toast.error(errorText(e)),
  });

  const phone = toE164(f.phone);

  function next() {
    setError(null);
    if (step === 0) {
      if (f.name.trim().length < 2) return setError(t("partner.enterTheRestaurantName"));
      if (f.cuisines.length === 0) return setError(t("partner.chooseAtLeastOneCuisine"));
      if (f.addressLine.trim().length < 5) return setError(t("partner.enterTheFullAddress"));
      if (f.city.trim().length < 2) return setError(t("partner.enterTheCity"));
      if (f.pincode.trim() && !/^\d{6}$/.test(f.pincode.trim()))
        return setError(t("partner.pincodeHas6Digits"));
      if (!/^\+[1-9]\d{6,14}$/.test(phone)) return setError(t("partner.enterAValidPhoneNumber"));
    }
    if (step === 1) {
      if (f.fssaiNumber.trim() && !/^\d{14}$/.test(f.fssaiNumber.trim()))
        return setError(t("partner.theFssaiNumberHas14Digits"));
      if (f.gstNumber.trim() && !/^[0-9A-Za-z]{15}$/.test(f.gstNumber.trim()))
        return setError(t("partner.theGstNumberHas15Characters"));
    }
    if (step < 2) return setStep(step + 1);
    submit.mutate({
      name: f.name.trim(),
      cuisines: f.cuisines,
      addressLine: f.addressLine.trim(),
      city: f.city.trim(),
      ...(f.pincode.trim() ? { pincode: f.pincode.trim() } : {}),
      phone,
      ...(f.fssaiNumber.trim() ? { fssaiNumber: f.fssaiNumber.trim() } : {}),
      ...(f.gstNumber.trim() ? { gstNumber: f.gstNumber.trim().toUpperCase() } : {}),
    });
  }

  const line = (label, value) => (
    <View className="flex-row justify-between py-1.5">
      <Text className="text-[14px] text-ink-500">{label}</Text>
      <Text className="ml-4 flex-1 text-right text-[14px] font-semibold text-ink-900">
        {value || "—"}
      </Text>
    </View>
  );

  return (
    <Screen>
      <PageHeader title={t("partner.registerYourRestaurant")} right={undefined} />
      <Stepper step={step} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        {step === 0 ? (
          <>
            <TextField
              label={t("partner.restaurantName")}
              value={f.name}
              onChangeText={set("name")}
              maxLength={100}
            />
            <Text className="mb-1.5 text-sm font-medium text-ink-700">
              {t("partner.cuisineType")}
            </Text>
            <View className="mb-4 flex-row flex-wrap">
              {Object.keys(CUISINES).map((c) => {
                const on = f.cuisines.includes(c);
                return (
                  <Pressable
                    key={c}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => toggleCuisine(c)}
                    className={`mb-2 mr-2 rounded-full border px-4 py-2 ${on ? "border-brand-600 bg-brand-600" : "border-ink-100 bg-white"}`}
                  >
                    <Text className={`text-[13px] font-bold ${on ? "text-white" : "text-ink-900"}`}>
                      {t(CUISINES[c])}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextField
              label={t("partner.address")}
              value={f.addressLine}
              onChangeText={set("addressLine")}
              maxLength={250}
            />
            <View className="flex-row" style={{ gap: 12 }}>
              <View className="flex-1">
                <TextField
                  label={t("partner.city")}
                  value={f.city}
                  onChangeText={set("city")}
                  maxLength={100}
                />
              </View>
              <View className="flex-1">
                <TextField
                  label={t("customer.pincode2")}
                  value={f.pincode}
                  onChangeText={set("pincode")}
                  keyboardType="number-pad"
                  maxLength={6}
                />
              </View>
            </View>
            <TextField
              label={t("partner.restaurantPhone")}
              value={f.phone}
              onChangeText={set("phone")}
              keyboardType="phone-pad"
              placeholder="98765 43210"
              maxLength={16}
            />
          </>
        ) : step === 1 ? (
          <>
            <Text className="mb-3 text-[14px] text-ink-500">
              {t("partner.theseHelpTheDeatTeamVerify")}
            </Text>
            <TextField
              label={t("partner.fssaiLicenceNumber")}
              value={f.fssaiNumber}
              onChangeText={set("fssaiNumber")}
              keyboardType="number-pad"
              maxLength={14}
              placeholder={t("partner.14Digits")}
            />
            <TextField
              label={t("partner.gstNumber")}
              value={f.gstNumber}
              onChangeText={set("gstNumber")}
              autoCapitalize="characters"
              maxLength={15}
              placeholder={t("partner.15Characters")}
            />
          </>
        ) : (
          <>
            <Panel className="mb-3">
              {line(t("partner.restaurant"), f.name)}
              {line(t("partner.cuisines"), f.cuisines.map((c) => t(CUISINES[c])).join(", "))}
              {line(
                t("partner.address2"),
                `${f.addressLine}, ${f.city}${f.pincode ? ` - ${f.pincode}` : ""}`,
              )}
              {line(t("profile.phone"), phone)}
              {line("FSSAI", f.fssaiNumber)}
              {line("GST", f.gstNumber)}
            </Panel>
            <Text className="mb-3 text-[13px] text-ink-500">
              {t("partner.afterYouSubmitTheDeatTeam")}
            </Text>
          </>
        )}

        {error ? <Text className="mb-3 text-center text-red-700">{error}</Text> : null}
        <View className="flex-row" style={{ gap: 10 }}>
          {step > 0 ? (
            <View className="flex-1">
              <BigButton
                title={t("customer.back")}
                variant="outline"
                onPress={() => setStep(step - 1)}
              />
            </View>
          ) : null}
          <View className="flex-1">
            <BigButton
              title={step === 2 ? t("partner.submit") : t("partner.next")}
              loading={submit.isPending}
              onPress={next}
            />
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}
