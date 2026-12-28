"use client";

import { useT } from "@/core/i18n";
import { MapView } from "@/core/map";
import { Ionicons } from "@/native/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "@/native/router";
import { useEffect, useMemo, useState } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, Text, View } from "@/native";
import {
  createAddress,
  getAddresses,
  getNearby,
  getProfile,
  updateAddress,
} from "@/customer/api/endpoints";
import { Section } from "@/customer/components/checkout-ui";
import { AreaHeader } from "@/customer/components/home-ui";
import { Loading, Screen, TextField, errorText } from "@/customer/components/ui";
import { LABEL_INFO } from "@/customer/lib/addresses";
import { HOME_TOWN, inHomeTown, useLocation } from "@/customer/state/location";
import { normalizePhone } from "@/core/phone";
import { goBack } from "@/customer/lib/nav";

const PHONE = /^\+[1-9]\d{6,14}$/;
const LABELS = ["home", "college", "work", "other"];

/** Close enough to point at one building. Further out a pin would be a guess. */
const PRECISE_ZOOM = 15;
/** What the map shows before we know where the person is: our town. */
const TOWN = { center: { latitude: HOME_TOWN.lat, longitude: HOME_TOWN.lng }, zoom: PRECISE_ZOOM };

const Field = ({ icon, label, optional, children }) => {
  const t = useT();
  return (
    <View className="mb-3">
      <View className="mb-1.5 flex-row items-center">
        <Ionicons name={icon} size={20} color="#D92D20" />
        <Text className="ml-2 text-[15px] font-extrabold text-ink-900">
          {label}
          {optional ? (
            <Text className="font-medium"> {t("customer.optional")}</Text>
          ) : (
            <Text className="text-brand-600"> *</Text>
          )}
        </Text>
      </View>
      {children}
    </View>
  );
};

/** Add a new address, or edit one (`?id=`). The pin comes from the phone's location or from the map. */
export default function NewAddress() {
  const t = useT();
  const { id } = useLocalSearchParams();
  const queryClient = useQueryClient();
  const locate = useLocation((s) => s.locate);
  const me = useQuery({ queryKey: ["me"], queryFn: getProfile });
  const addresses = useQuery({ queryKey: ["addresses"], queryFn: getAddresses });
  const editing =
    typeof id === "string" ? addresses.data?.addresses?.find((a) => a.id === id) : null;

  const [form, setForm] = useState({
    label: "home",
    contactName: "",
    contactPhone: "",
    line1: "",
    line2: "",
    landmark: "",
    city: "",
    pincode: "",
    isDefault: false,
  });
  const [coords, setCoords] = useState(null);
  const [tooFar, setTooFar] = useState(false); // the map is not close enough for a pin
  const known = useLocation((s) => s.coords); // shared earlier with "Use my location"
  const [locating, setLocating] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [ready, setReady] = useState(false);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  // Fill the form once: from the address being edited, else from the profile (the person who orders).
  useEffect(() => {
    if (ready || me.isLoading || addresses.isLoading) return;
    if (editing) {
      setForm({
        label: editing.label,
        contactName: editing.contactName,
        contactPhone: editing.contactPhone,
        line1: editing.line1,
        line2: editing.line2 ?? "",
        landmark: editing.landmark ?? "",
        city: editing.city,
        pincode: editing.pincode,
        isDefault: editing.isDefault,
      });
      setCoords({ lat: editing.latitude, lng: editing.longitude });
    } else {
      const p = me.data?.profile;
      setForm((f) => ({
        ...f,
        contactName: p?.fullName ?? "",
        contactPhone: p?.phone ?? "",
        isDefault: (addresses.data?.addresses ?? []).length === 0,
      }));
      if (known) setPin(known);
    }
    setReady(true);
  }, [ready, me.isLoading, addresses.isLoading, editing, me.data, addresses.data, known]);

  const save = useMutation({
    mutationFn: (body) => (editing ? updateAddress(editing.id, body) : createAddress(body)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["addresses"] });
      goBack();
    },
    onError: (e) => setFormError(errorText(e)),
  });

  // Tell people now, not at the checkout, when nobody delivers to the pin.
  const spot = coords && { lat: Number(coords.lat.toFixed(4)), lng: Number(coords.lng.toFixed(4)) };
  const around = useQuery({
    queryKey: ["nearby-any", spot?.lat, spot?.lng],
    queryFn: () => getNearby({ ...spot, limit: 1 }),
    enabled: Boolean(spot),
  });
  const noDelivery = around.data?.restaurants?.length === 0;

  /** Puts the pin there. In our own town the city and pincode are known, so nobody has to type them. */
  function setPin(c) {
    setCoords(c);
    if (inHomeTown(c))
      setForm((f) => ({
        ...f,
        city: f.city || HOME_TOWN.city,
        pincode: f.pincode || HOME_TOWN.pincode,
      }));
  }

  const mapCenter = useMemo(
    () => (coords ? { latitude: coords.lat, longitude: coords.lng } : TOWN.center),
    [coords],
  );

  function movePin(point, zoom) {
    setFormError(null);
    const precise = zoom >= PRECISE_ZOOM;
    setTooFar(!precise);
    if (!precise) return setCoords(null);
    const c = { lat: point.latitude, lng: point.longitude };
    setPin(c);
  }

  async function useMyLocation() {
    setLocating(true);
    setFormError(null);
    const c = await locate();
    if (!c) {
      setLocating(false);
      return setFormError(t("customer.couldNotGetYourLocationAllow"));
    }
    setTooFar(false);
    setPin(c);
    setLocating(false);
  }

  // Contact details come from the profile; ask for them here only when the profile has none.
  const phone = normalizePhone(form.contactPhone);
  const needContact = !PHONE.test(phone) || !form.contactName.trim() || errors.contactName;

  function submit() {
    setFormError(null);
    const next = {};
    if (!form.contactName.trim()) next.contactName = t("customer.required");
    if (!PHONE.test(phone)) next.contactPhone = t("profile.phoneFormat");
    if (!form.line2.trim()) next.line2 = t("customer.required");
    if (form.line1.trim().length < 5) next.line1 = t("customer.enterYourAreaAtLeast5");
    if (form.city.trim().length < 2) next.city = t("customer.required");
    if (!/^[A-Za-z0-9 -]{3,10}$/.test(form.pincode.trim()))
      next.pincode = t("customer.invalidPincode");
    setErrors(next);
    if (Object.keys(next).length) return;
    if (!coords) return setFormError(t("customer.tapUseCurrentLocationSoWe"));

    save.mutate({
      label: form.label,
      contactName: form.contactName.trim(),
      contactPhone: phone,
      line1: form.line1.trim(),
      line2: form.line2.trim(),
      landmark: form.landmark.trim() || null,
      city: form.city.trim(),
      pincode: form.pincode.trim(),
      latitude: coords.lat,
      longitude: coords.lng,
      isDefault: form.isDefault,
    });
  }

  if (!ready)
    return (
      <Screen>
        <Loading />
      </Screen>
    );

  return (
    <Screen padded={false}>
      <KeyboardAvoidingView behavior="padding" className="flex-1">
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 40 }}
        >
          <AreaHeader
            back
            showArea={false}
            title={editing ? t("customer.editAddress") : t("customer.addNewAddress")}
            art="place"
            subtitle={editing ? undefined : t("customer.addADeliveryLocationToGet")}
          />

          <View className="mx-4 mb-3 overflow-hidden rounded-3xl bg-white p-2.5">
            <View className="overflow-hidden rounded-2xl">
              <MapView
                center={mapCenter}
                zoom={coords ? 17 : TOWN.zoom}
                height={240}
                onMove={movePin}
              />
            </View>
            <View className="mt-2 flex-row items-center px-1">
              <Ionicons
                name={coords ? "checkmark-circle" : "information-circle-outline"}
                size={18}
                color={coords ? "#2E9E4F" : "#B26A00"}
              />
              <Text className="ml-1.5 flex-1 text-[13px] font-semibold text-ink-700">
                {coords
                  ? t("customer.moveTheMapToYourDoor")
                  : tooFar
                    ? t("customer.zoomInToSetThePin")
                    : t("customer.pinNotSetHint")}
              </Text>
            </View>
            {noDelivery ? (
              <Text className="mt-2 rounded-xl bg-amber-50 p-2.5 text-[13px] text-amber-800">
                {t("customer.weDontDeliverToThisArea")}
              </Text>
            ) : null}
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={useMyLocation}
            disabled={locating}
            className="mx-4 mb-3 flex-row items-center justify-center rounded-full bg-brand-50 py-3.5 active:opacity-80"
          >
            <Ionicons name="locate" size={24} color="#B3191E" />
            <Text className="ml-2 text-[17px] font-extrabold text-brand-600">
              {locating
                ? t("customer.findingYou")
                : coords
                  ? t("customer.updateCurrentLocation")
                  : t("customer.useCurrentLocation2")}
            </Text>
          </Pressable>

          <Section>
            <View className="mb-2.5 flex-row items-center">
              <Ionicons name="home-outline" size={22} color="#D92D20" />
              <Text className="ml-2 text-[17px] font-black text-ink-900">
                {t("customer.addressType")}
              </Text>
            </View>
            <View className="mb-4 flex-row gap-2">
              {LABELS.map((l) => {
                const on = form.label === l;
                return (
                  <Pressable
                    key={l}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    onPress={() => set("label")(l)}
                    className={`flex-1 items-center rounded-2xl border py-3 ${
                      on ? "border-brand-600 bg-brand-50" : "border-ink-100 bg-white"
                    }`}
                  >
                    <Ionicons
                      name={LABEL_INFO[l].icon}
                      size={26}
                      color={on ? "#B3191E" : "#1B1B1F"}
                    />
                    <Text className="mt-1 text-[13.5px] font-bold text-ink-900">
                      {t(LABEL_INFO[l].title)}
                    </Text>
                    {on ? (
                      <View className="absolute right-1.5 top-1.5">
                        <Ionicons name="checkmark-circle" size={18} color="#D92D20" />
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>

            <Field icon="business-outline" label={t("customer.houseFlatBuildingNo")}>
              <TextField
                value={form.line2}
                onChangeText={set("line2")}
                error={errors.line2}
                placeholder={t("customer.eGHNo123Ward")}
                maxLength={200}
              />
            </Field>
            <Field icon="location-outline" label={t("customer.areaLocality")}>
              <TextField
                value={form.line1}
                onChangeText={set("line1")}
                error={errors.line1}
                placeholder={t("customer.eGNearBusStandMain")}
                maxLength={200}
              />
            </Field>
            <Field icon="flag-outline" label={t("customer.landmark")} optional>
              <TextField
                value={form.landmark}
                onChangeText={set("landmark")}
                placeholder={t("customer.eGOppPnbBank")}
                maxLength={100}
              />
            </Field>
            <View className="flex-row gap-3">
              <View className="flex-1">
                <Field icon="business-outline" label={t("customer.city")}>
                  <TextField
                    value={form.city}
                    onChangeText={set("city")}
                    error={errors.city}
                    maxLength={100}
                  />
                </Field>
              </View>
              <View className="flex-1">
                <Field icon="pricetag-outline" label={t("customer.pincode2")}>
                  <TextField
                    value={form.pincode}
                    onChangeText={set("pincode")}
                    error={errors.pincode}
                    maxLength={10}
                    autoCapitalize="characters"
                  />
                </Field>
              </View>
            </View>

            {needContact ? (
              <View className="mt-1 rounded-2xl bg-surface p-3">
                <Text className="mb-1 text-[13px] text-ink-700">
                  {t("customer.whoReceivesTheOrderYourProfile")}
                </Text>
                <TextField
                  label={t("customer.contactName")}
                  value={form.contactName}
                  onChangeText={set("contactName")}
                  error={errors.contactName}
                  maxLength={100}
                />
                <TextField
                  label={t("customer.contactPhone")}
                  value={form.contactPhone}
                  onChangeText={set("contactPhone")}
                  error={errors.contactPhone}
                  keyboardType="phone-pad"
                  placeholder="98765 43210"
                  autoComplete="tel"
                  maxLength={16}
                />
              </View>
            ) : null}

            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: form.isDefault }}
              onPress={() => set("isDefault")(!form.isDefault)}
              className="mt-2 flex-row items-center border-t border-ink-100 pt-3"
            >
              <View
                className={`h-7 w-7 items-center justify-center rounded-lg ${
                  form.isDefault ? "bg-brand-600" : "border-2 border-ink-300"
                }`}
              >
                {form.isDefault ? <Ionicons name="checkmark" size={20} color="#fff" /> : null}
              </View>
              <Text className="ml-3 text-[16px] text-ink-900">
                {t("customer.setAsDefaultAddress")}
              </Text>
            </Pressable>
          </Section>

          {formError ? (
            <Text className="mx-4 mb-3 rounded-xl bg-red-50 p-3 text-red-700">{formError}</Text>
          ) : null}

          <Pressable
            accessibilityRole="button"
            onPress={submit}
            disabled={save.isPending}
            className={`mx-4 items-center rounded-full bg-brand-600 py-4 active:opacity-90 ${
              save.isPending ? "opacity-60" : ""
            }`}
          >
            <Text className="text-[19px] font-extrabold text-white">
              {save.isPending ? t("customer.saving") : t("customer.saveAddress")}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
