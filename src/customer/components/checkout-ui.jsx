import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { Pressable, Text, View } from "@/native";
import { formatAddress, labelInfo } from "@/customer/lib/addresses";
import { formatMoney } from "@/customer/lib/format";
import { RED } from "@/customer/components/home-parts";

// Pieces shared by the Cart and Checkout screens.

const SHADOW = {
  shadowColor: "#1B1B1F",
  shadowOpacity: 0.07,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 4 },
  elevation: 3,
};

/** A white rounded card with a soft shadow. */
export function Section({ children, className = "", style }) {
  return (
    <View
      className={`mx-4 mb-3 rounded-3xl bg-white p-3.5 md:mb-4 md:p-5 ${className}`}
      style={[SHADOW, style]}
    >
      {children}
    </View>
  );
}

/** A card title: a red icon and a heavy heading, with an optional action on the right. */
export function SectionTitle({ icon, title, action }) {
  return (
    <View className="mb-2.5 flex-row items-center">
      <Ionicons name={icon} size={22} color={RED} />
      <Text className="ml-2 flex-1 lean text-[clamp(16px,5vw,19px)] font-extrabold text-[#2A0F0A] md:text-[23px]">
        {title}
      </Text>
      {action}
    </View>
  );
}

/** The green "You are saving" strip. Shown only when there is a real saving. */
export function SavingBanner({ paise }) {
  const t = useT();
  if (!(paise > 0)) return null;
  return (
    <View className="mt-3 flex-row items-center rounded-xl bg-green-100 px-3 py-2.5">
      <Ionicons name="checkmark-circle" size={22} color="#2E9E4F" />
      <Text className="ml-2 flex-1 text-[14px] font-bold text-green-700">
        {t("customer.youAreSavingAmountOnThis", { amount: formatMoney(paise) })}
      </Text>
    </View>
  );
}

function BillRow({ label, value, green, strong }) {
  return (
    <View className="flex-row items-center justify-between py-1.5">
      <Text className={`shrink pr-1.5 text-[15px] ${green ? "text-green-700" : "text-ink-900"}`}>
        {label}
      </Text>
      <Text
        className={`shrink-0 !whitespace-nowrap text-[15px] ${strong ? "font-black" : "font-semibold"} ${
          green ? "text-green-700" : "text-ink-900"
        }`}
      >
        {value}
      </Text>
    </View>
  );
}

/**
 * The bill, straight from the server's quote: items, discount, delivery, taxes, total. Nothing here is
 * worked out on the device.
 */
export function Bill({ q, count, currency, totalLabel, couponCode }) {
  const t = useT();
  const b = q.breakdown;
  const money = (v) => formatMoney(v, currency);
  return (
    <View>
      <BillRow
        label={
          count === 1 ? t("customer.itemTotal1Item") : t("customer.itemTotalCountItems", { count })
        }
        value={money(b.subtotal)}
      />
      {b.discount > 0 ? (
        <BillRow
          label={
            couponCode
              ? t("customer.couponDiscountCode", { code: couponCode })
              : t("customer.couponDiscount")
          }
          value={`- ${money(b.discount)}`}
          green
        />
      ) : null}
      <BillRow
        label={t("customer.deliveryFee2")}
        value={b.deliveryFee === 0 ? t("customer.free") : money(b.deliveryFee)}
        green={b.deliveryFee === 0}
      />
      <BillRow label={t("customer.taxes")} value={money(b.tax)} />
      <View className="my-1.5 h-px bg-ink-100" />
      <View className="flex-row items-center justify-between py-1">
        <Text className="shrink text-balance pr-2 text-[clamp(16px,4.9vw,18px)] font-black text-ink-900">
          {totalLabel ?? t("customer.totalPayable")}
        </Text>
        <Text className="shrink-0 whitespace-nowrap text-[22px] font-black text-ink-900">
          {money(b.total)}
        </Text>
      </View>
    </View>
  );
}

/** One saved address as a radio row. */
export function AddressOption({ address, selected, onPress }) {
  const t = useT();
  const info = labelInfo(address.label);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      className={`mb-2 flex-row items-center rounded-2xl border px-3 py-3 active:opacity-90 ${
        selected ? "border-brand-600 bg-brand-50" : "border-ink-100 bg-white"
      }`}
    >
      <Ionicons name={info.icon} size={28} color={selected ? RED : "#3B3B42"} />
      <View className="ml-2.5 flex-1">
        <View className="flex-row items-center">
          <Text className="text-[16px] font-extrabold text-ink-900">{t(info.title)}</Text>
          {address.isDefault ? (
            <View className="ml-2 rounded-full bg-brand-100 px-2 py-0.5">
              <Text className="text-[11px] font-extrabold text-brand-600">
                {t("customer.default")}
              </Text>
            </View>
          ) : null}
        </View>
        <Text className="mt-0.5 text-[13px] leading-[18px] text-ink-700" numberOfLines={6}>
          {formatAddress(address)}
        </Text>
      </View>
      <Radio on={selected} />
    </Pressable>
  );
}

/** The round radio mark. */
export function Radio({ on }) {
  return (
    <View
      className={`ml-1 h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
        on ? "border-brand-600" : "border-ink-300"
      }`}
    >
      {on ? <View className="h-3 w-3 rounded-full bg-brand-600" /> : null}
    </View>
  );
}

/** Two columns on a computer (the bill stays in sight on the right), one under the other on a phone. */
export function TwoColumns({ children, side }) {
  return (
    <View className="lg:grid lg:grid-cols-[minmax(0,1fr)_420px] lg:items-start">
      <View>{children}</View>
      <View className="lg:sticky lg:top-[104px]">{side}</View>
    </View>
  );
}

/** The big red button at the bottom: label, a divider and the amount. */
export function BottomCta({ label, amount, onPress, disabled, loading }) {
  const t = useT();
  const off = disabled || loading;
  // It grows with the screen, so that the words and the amount stay on one line on every phone.
  const size = "text-[clamp(14px,4.4vw,19px)] lg:text-[17px]";
  return (
    <View className="!fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-3xl bg-white/95 px-3 pt-3 pb-safe md:rounded-t-3xl lg:!static lg:max-w-none lg:bg-transparent lg:px-4 lg:pt-1">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: off }}
        disabled={off}
        onPress={onPress}
        className={`flex-row items-center justify-center rounded-full bg-brand-600 px-5 py-4 active:opacity-90 ${
          off ? "opacity-50" : ""
        }`}
        style={{
          shadowColor: "#7A0F12",
          shadowOpacity: 0.3,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 6 },
          elevation: 8,
        }}
      >
        <Text className={`shrink text-balance text-center font-extrabold text-white ${size}`}>
          {loading ? t("customer.pleaseWait") : label}
        </Text>
        {amount ? (
          <>
            <View className="mx-2.5 h-6 w-px shrink-0 bg-white/70 sm:mx-3" />
            <Text className={`shrink-0 !whitespace-nowrap font-extrabold text-white ${size}`}>
              {amount}
            </Text>
          </>
        ) : null}
      </Pressable>
    </View>
  );
}
