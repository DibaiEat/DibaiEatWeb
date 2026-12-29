import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { BRAND, BigButton } from "@/core/partner-ui";
import { Collect, Route } from "@/driver/components/parts";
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

/** How long the server keeps an offer open; only used to draw how much of that is left. */
const OFFER_SECONDS = 45;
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

/** The seconds that are left, in a ring that empties. */
function Countdown({ left }) {
  const t = useT();
  const urgent = left <= 10;
  const round = 2 * Math.PI * 26;
  return (
    <div
      role="timer"
      aria-label={t("partner.secondsLeft", { seconds: left })}
      className="relative h-[68px] w-[68px] shrink-0"
    >
      <svg viewBox="0 0 60 60" aria-hidden="true" className="h-full w-full -rotate-90">
        <circle cx="30" cy="30" r="26" fill="none" stroke="#F4E3D2" strokeWidth="6" />
        <circle
          cx="30"
          cy="30"
          r="26"
          fill="none"
          stroke={urgent ? "#DC2626" : BRAND}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={round}
          strokeDashoffset={round * (1 - Math.min(1, left / OFFER_SECONDS))}
          className="transition-[stroke-dashoffset] duration-500 ease-linear"
        />
      </svg>
      <span
        className={`absolute inset-0 flex items-center justify-center text-[21px] font-extrabold ${urgent ? "text-red-600" : "text-ink-900"}`}
      >
        {left}
      </span>
    </div>
  );
}

/**
 * The "New Order Request" popup. It has no customer details: those appear only after you accept.
 * The countdown is the time the offer stays open on the server.
 */
export function OfferCard({ offer, busy, onAccept, onReject }) {
  const t = useT();
  const left = useSecondsLeft(offer.expiresAt);
  const [choosing, setChoosing] = useState(false);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => {}}>
      <View className="flex-1 justify-end px-3 pb-4 md:justify-center md:px-4">
        <View className="rounded-[28px] bg-white p-5 md:p-7">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="lean text-[24px] font-extrabold leading-tight text-[#2A0F0A] md:text-[29px]">
                {t("partner.newOrderRequest")}
              </h2>
              <p className="text-[14px] text-ink-500">
                {offer.order.orderNumber ? `#${offer.order.orderNumber}` : t("partner.newOrder")}
              </p>
            </div>
            <Countdown left={left} />
          </div>
          <div className="my-4 flex items-center justify-between gap-3 rounded-2xl bg-green-50 px-4 py-3">
            <p className="text-[16px] font-bold text-ink-900">{t("partner.youEarn")}</p>
            <p className="text-[32px] font-extrabold leading-tight text-green-700">
              {formatMoney(offer.order.deliveryFeePaise)}
            </p>
          </div>
          <Route
            stops={[
              {
                icon: "storefront-outline",
                title: offer.restaurant.name,
                text: `${offer.restaurant.addressLine} · ${t("partner.kmToPickup", { km: km(offer.distanceToRestaurantM) })}`,
              },
              {
                icon: "home-outline",
                title: t("partner.deliverToCustomer"),
                text: t("partner.kmToDrop", { km: km(offer.order.deliveryDistanceM) }),
              },
            ]}
          />
          <div className="mt-4">
            <Collect paise={offer.order.collectPaise} />
          </div>

          <View className="mt-5" style={{ gap: 10 }}>
            <Pressable
              accessibilityRole="button"
              disabled={busy || left === 0}
              onPress={onAccept}
              className={`flex-row items-center justify-center rounded-full bg-green-700 py-4 active:opacity-80 ${busy || left === 0 ? "opacity-50" : ""}`}
            >
              <Ionicons name="checkmark" size={20} color="#fff" />
              <Text className="ml-2 text-[18px] font-extrabold text-white">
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
          <Text className="lean mb-3 text-[21px] font-extrabold text-[#2A0F0A]">
            {t("partner.whyAreYouRejecting")}
          </Text>
          {Object.entries(REJECT_REASONS).map(([reason, label]) => (
            <Pressable
              key={reason}
              onPress={() => {
                setChoosing(false);
                onReject(reason);
              }}
              className="mb-2.5 min-h-[52px] justify-center rounded-2xl border border-ink-100 px-4 hover:border-brand-300 active:bg-red-50"
            >
              <Text className="text-[16px] font-bold text-ink-900">{t(label)}</Text>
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
