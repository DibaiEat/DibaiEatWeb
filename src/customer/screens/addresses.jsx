"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "@/native/router";
import { Alert, Pressable, ScrollView, Text, View } from "@/native";
import { deleteAddress, getAddresses } from "@/customer/api/endpoints";
import { Radio, Section } from "@/customer/components/checkout-ui";
import { AreaHeader } from "@/customer/components/home-ui";
import { EmptyState, ErrorState, Loading, Screen, errorText } from "@/customer/components/ui";
import { formatAddress, labelInfo } from "@/customer/lib/addresses";
import { goBack } from "@/customer/lib/nav";
import { useDeliveryArea } from "@/customer/lib/use-delivery-area";
import { useCart } from "@/customer/state/cart";

/** Saved addresses. Tapping one delivers there: Home, search and the cart all follow it. */
export default function Addresses() {
  const t = useT();
  const queryClient = useQueryClient();
  const addresses = useQuery({ queryKey: ["addresses"], queryFn: getAddresses });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["addresses"] });
  const onError = (e) => Alert.alert(t("customer.error"), errorText(e));
  const { address: active, status, locate } = useDeliveryArea();
  const setAddress = useCart((s) => s.setAddress);
  const locating = status === "loading";

  function deliverTo(id) {
    setAddress(id);
    goBack();
  }
  async function deliverHere() {
    const found = await locate();
    if (!found) return Alert.alert(t("customer.error"), t("customer.couldNotGetYourLocationAllow"));
    deliverTo(null);
  }

  const remove = useMutation({ mutationFn: deleteAddress, onSuccess: refresh, onError });

  if (addresses.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (addresses.isError)
    return (
      <Screen>
        <ErrorState error={addresses.error} onRetry={addresses.refetch} />
      </Screen>
    );

  const list = addresses.data.addresses;
  return (
    <Screen padded={false}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <AreaHeader
          back
          showArea={false}
          title={t("customer.savedAddresses")}
          art="scooter"
          subtitle={t("customer.tapAnAddressToDeliverThere")}
        />

        <Pressable
          accessibilityRole="button"
          onPress={deliverHere}
          disabled={locating}
          className="mx-4 mb-3 flex-row items-center rounded-2xl border border-brand-600 bg-white px-4 py-3.5 active:opacity-80"
        >
          <Ionicons name="locate" size={24} color="#B3191E" />
          <Text className="ml-3 flex-1 text-[16px] font-extrabold text-brand-600">
            {locating ? t("customer.findingYou") : t("customer.useCurrentLocation2")}
          </Text>
          <Ionicons name="chevron-forward" size={18} color="#B3191E" />
        </Pressable>

        {list.length === 0 ? (
          <EmptyState
            art="place"
            title={t("customer.noSavedAddresses")}
            message={t("customer.addOneToOrderFaster")}
          />
        ) : null}

        {list.map((a) => {
          const info = labelInfo(a.label);
          const title = t(info.title);
          const on = a.id === active?.id;
          return (
            <Section
              key={a.id}
              className={`border ${on ? "border-brand-600 bg-brand-50" : "border-transparent"}`}
            >
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={t("customer.deliverToTitle", { title })}
                onPress={() => deliverTo(a.id)}
                className="flex-row items-center"
              >
                <View className="h-12 w-12 items-center justify-center self-start rounded-2xl bg-brand-50 min-[400px]:h-14 min-[400px]:w-14 min-[400px]:self-center">
                  <Ionicons name={info.icon} size={27} color="#B3191E" />
                </View>
                <View className="ml-3 flex-1">
                  <View className="flex-row flex-wrap items-center">
                    <Text className="lean text-[20px] font-extrabold text-[#2A0F0A] md:text-[23px]">
                      {title}
                    </Text>
                    {a.isDefault ? (
                      <View className="ml-2 rounded-full bg-brand-100 px-2.5 py-0.5">
                        <Text className="text-[12px] font-extrabold text-brand-600">
                          {t("customer.default")}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text className="mt-0.5 text-[14.5px] leading-5 text-ink-900" numberOfLines={7}>
                    {formatAddress(a)}
                  </Text>
                </View>
                <Radio on={on} />
              </Pressable>
              <View className="mt-3 flex-row border-t border-ink-100 pt-1">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("customer.editTitle", { title })}
                  href={{ pathname: "/addresses/new", params: { id: a.id } }}
                  className="flex-1 flex-row items-center justify-center border-r border-ink-100 py-3 active:opacity-70"
                >
                  <Ionicons name="pencil-outline" size={20} color="#B3191E" />
                  <Text className="ml-2 text-[15px] font-extrabold text-brand-700">
                    {t("customer.edit")}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("customer.deleteTitle", { title })}
                  onPress={() =>
                    Alert.alert(t("customer.deleteAddress"), formatAddress(a), [
                      { text: t("common.cancel"), style: "cancel" },
                      {
                        text: t("common.delete"),
                        style: "destructive",
                        onPress: () => remove.mutate(a.id),
                      },
                    ])
                  }
                  className="flex-1 flex-row items-center justify-center py-3 active:opacity-70"
                >
                  <Ionicons name="trash-outline" size={20} color="#B3191E" />
                  <Text className="ml-2 text-[15px] font-extrabold text-brand-700">
                    {t("common.delete")}
                  </Text>
                </Pressable>
              </View>
            </Section>
          );
        })}

        <Pressable
          accessibilityRole="button"
          href="/addresses/new"
          className="mx-4 mt-2 flex-row items-center justify-center rounded-full bg-brand-600 py-4 active:opacity-90"
        >
          <Ionicons name="add" size={26} color="#fff" />
          <Text className="ml-2 text-[19px] font-extrabold text-white">
            {t("customer.addNewAddress")}
          </Text>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}
