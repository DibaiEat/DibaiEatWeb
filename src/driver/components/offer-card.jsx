import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { BRAND, BigButton } from "@/core/partner-ui";
import { useEffect, useState } from "react";
import { Modal, Pressable, Text, View } from "@/native";
import { formatMoney } from "@/driver/lib/format";

/** What is saved for the DEat team, and the text shown for it. */
const REJECT_REASONS = {
  "Too far": "partner.tooFar",
  "Vehicle problem": "partner.vehicleProblem",
  "Taking a break": "partner.takingABreak",
  Other: "partner.other",
};

const secondsUntil = (iso) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 1000));
const km = (m) => (m / 1000).toFixed(1);

function useSecondsLeft(expiresAt) {
  const [left, setLeft] = useState(() => secondsUntil(expiresAt));
  useEffect(() => {
    setLeft(secondsUntil(expiresAt));
    const timer = setInterval(() => setLeft(secondsUntil(expiresAt)), 500);
    return () => clearInterval(timer);
  }, [expiresAt]);
  return left;
}

/**
 * The "New Order Request" popup. It has no customer details: those appear only after you accept.
 * The countdown is the time the offer stays open on the server.
 */
export function OfferCard({ offer, busy, onAccept, onReject }) {
  const t = useT();
  const left = useSecondsLeft(offer.expiresAt);
  const [choosing, setChoosing] = useState(false);
  const urgent = left <= 10;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => {}}>
      <View className="flex-1 justify-center px-4">
        <Text className="mb-3 text-center text-[18px] font-extrabold text-white">
          {t("partner.newOrderRequest")}
        </Text>
        <View className="rounded-[28px] bg-white p-5">
          <View className="flex-row items-center">
            <View className="mr-3 h-14 w-14 items-center justify-center rounded-2xl bg-brand-50">
              <Ionicons name="restaurant" size={28} color={BRAND} />
            </View>
            <View className="flex-1">
              <Text className="text-[13px] font-bold text-ink-500">
                #{offer.order.orderNumber ?? t("partner.newOrder")}
              </Text>
              <Text className="text-[17px] font-extrabold text-ink-900" numberOfLines={3}>
                {offer.restaurant.name}
              </Text>
            </View>
            <View
              className={`h-14 w-14 items-center justify-center rounded-full border-4 ${urgent ? "border-red-500" : "border-brand-600"}`}
            >
              <Text
                className={`text-[15px] font-extrabold ${urgent ? "text-red-600" : "text-brand-600"}`}
              >
                {left}s
              </Text>
            </View>
          </View>

          <View className="mt-4 flex-row items-start">
            <Ionicons name="location" size={20} color={BRAND} />
            <Text className="ml-2 flex-1 text-[14px] text-ink-700">
              {offer.restaurant.addressLine}
            </Text>
          </View>
          <View className="mt-3 flex-row items-center">
            <Ionicons name="navigate" size={20} color={BRAND} />
            <Text className="ml-2 flex-1 text-[14px] font-bold text-ink-900">
              {t("partner.kmToPickup", { km: km(offer.distanceToRestaurantM) })} ·{" "}
              {t("partner.kmToDrop", { km: km(offer.order.deliveryDistanceM) })}
            </Text>
          </View>
          <View className="mt-3 flex-row items-center">
            <Ionicons name="cash" size={20} color={BRAND} />
            <Text className="ml-2 text-[20px] font-extrabold text-ink-900">
              {formatMoney(offer.order.deliveryFeePaise)}
            </Text>
            <Text className="ml-2 text-[13px] text-ink-500">{t("customer.deliveryFee")}</Text>
          </View>
          {offer.order.collectPaise > 0 ? (
            <Text className="mt-2 rounded-xl bg-amber-100 px-3 py-2 text-[13px] font-bold text-amber-900">
              {t("partner.collectCashFromTheCustomer", {
                collectPaise: formatMoney(offer.order.collectPaise),
              })}
            </Text>
          ) : (
            <Text className="mt-2 rounded-xl bg-green-100 px-3 py-2 text-[13px] font-bold text-green-800">
              {t("partner.paidOnlineNoCashToCollect")}
            </Text>
          )}

          <View className="mt-5" style={{ gap: 10 }}>
            <Pressable
              accessibilityRole="button"
              disabled={busy || left === 0}
              onPress={onAccept}
              className={`flex-row items-center justify-center rounded-full bg-green-600 py-3.5 active:opacity-80 ${busy || left === 0 ? "opacity-50" : ""}`}
            >
              <Ionicons name="checkmark" size={20} color="#fff" />
              <Text className="ml-2 text-[16px] font-extrabold text-white">
                {busy ? t("customer.pleaseWait") : t("partner.acceptOrder")}
              </Text>
            </Pressable>
            <BigButton
              title={t("partner.reject")}
              variant="outline"
              disabled={busy || left === 0}
              onPress={() => setChoosing(true)}
            />
          </View>
        </View>
      </View>

      <Modal
        visible={choosing}
        transparent
        animationType="slide"
        onRequestClose={() => setChoosing(false)}
      >
        <Pressable
          className="flex-1"
          onPress={() => setChoosing(false)}
          accessibilityLabel={t("common.close")}
        />
        <View className="rounded-t-3xl bg-white p-5 pb-8">
          <Text className="mb-3 text-lg font-extrabold text-ink-900">
            {t("partner.whyAreYouRejecting")}
          </Text>
          {Object.entries(REJECT_REASONS).map(([reason, label]) => (
            <Pressable
              key={reason}
              onPress={() => {
                setChoosing(false);
                onReject(reason);
              }}
              className="mb-2 rounded-xl border border-ink-100 p-3 active:bg-red-50"
            >
              <Text className="text-ink-900">{t(label)}</Text>
            </Pressable>
          ))}
          <BigButton
            title={t("common.cancel")}
            variant="outline"
            onPress={() => setChoosing(false)}
          />
        </View>
      </Modal>
    </Modal>
  );
}
