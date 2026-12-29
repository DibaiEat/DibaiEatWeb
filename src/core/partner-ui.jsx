import { Corner, Stand } from "@/core/stand";
import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { router } from "@/native/router";
import { ActivityIndicator, Pressable, Text, View, useWindowDimensions } from "@/native";
import { useSafeAreaInsets } from "@/native/safe-area";
import { formatDateTime, formatMoney } from "@/core/format";

export const BRAND = "#D9430F";
const PAID_BY = {
  bank: "partner.paidToYourBank",
  upi: "partner.paidByUpi",
  cash: "partner.paidInCash",
};
export const INK = "#1B1B1F";

/** The look of the bottom tab bar, tall enough for the labels above the phone's own home bar. */
export function useTabBarOptions() {
  const { bottom } = useSafeAreaInsets();
  return {
    headerShown: false,
    tabBarActiveTintColor: BRAND,
    tabBarInactiveTintColor: "#6B6B76",
    tabBarLabelStyle: { fontWeight: "700", fontSize: 11, lineHeight: 15 },
    // 28 icon + 15 label + 10 item padding = 53, plus the bar's own padding
    tabBarStyle: { height: 64 + bottom, paddingTop: 4, paddingBottom: 4 + bottom },
  };
}

/** The "DEAT / DibaiEat" wordmark with a small cloche mark. */
export function Wordmark({ size = 26 }) {
  return (
    <View className="flex-row items-center" accessibilityRole="image" accessibilityLabel="DEat">
      <View
        className="items-center justify-center rounded-xl bg-brand-500"
        style={{ width: size + 8, height: size + 8 }}
      >
        <Ionicons name="restaurant" size={size - 4} color="#fff" />
      </View>
      <View className="ml-2">
        <Text
          className="font-black italic tracking-tight text-ink-900"
          style={{ fontSize: size, lineHeight: size + 2 }}
        >
          DEAT
        </Text>
        <Text
          className="-mt-0.5 font-extrabold italic text-brand-500"
          style={{ fontSize: size / 2.2 }}
        >
          DibaiEat
        </Text>
      </View>
    </View>
  );
}

/** Back arrow + title row used by the inner screens. */
export function PageHeader({ title, back = true, right }) {
  const t = useT();
  return (
    <View className="flex-row items-center py-2 lg:pb-5">
      {back ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("customer.back")}
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
          hitSlop={8}
          className="mr-2 h-10 w-10 items-center justify-center active:opacity-60"
        >
          <Ionicons name="chevron-back" size={28} color={INK} />
        </Pressable>
      ) : null}
      <Text
        className="lean flex-1 text-[24px] font-extrabold leading-[30px] text-[#2A0F0A] lg:text-[34px] lg:leading-[42px]"
        numberOfLines={2}
      >
        {title}
      </Text>
      {right}
    </View>
  );
}

/** A row of pill tabs (the active one filled red). */
export function Segmented({ tabs, value, onChange }) {
  return (
    <View
      className="mb-3 flex-row rounded-full bg-ink-100/60 p-1 lg:mb-5 lg:max-w-[620px]"
      style={{ backgroundColor: "#F4F4F6" }}
    >
      {tabs.map((t) => {
        const on = t.key === value;
        return (
          <Pressable
            key={t.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(t.key)}
            className={`flex-1 items-center rounded-full py-2.5 ${on ? "bg-brand-600" : ""}`}
          >
            <Text
              className={`text-[13px] font-extrabold ${on ? "text-white" : "text-ink-700"}`}
              numberOfLines={1}
            >
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A soft white card with a light shadow. */
export function Panel({ children, className = "", onPress }) {
  const style = {
    shadowColor: INK,
    shadowOpacity: 0.07,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  };
  const cls = `rounded-[20px] border border-ink-100 bg-white p-4 ${className}`;
  return onPress ? (
    <Pressable onPress={onPress} className={`${cls} active:opacity-90`} style={style}>
      {children}
    </Pressable>
  ) : (
    <View className={cls} style={style}>
      {children}
    </View>
  );
}

/** The head of a panel's home page: a line and a switch on a phone, a banner with a picture on a big screen. */
export function WelcomeBanner({ small, title, text, art, children }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3 lg:mb-5 lg:relative lg:isolate lg:min-h-[210px] lg:overflow-hidden lg:rounded-[32px] lg:bg-[#FFF3DC] lg:px-10 lg:py-4">
      <Corner className="right-0 top-0 h-[78%] w-[24%] lg:block" />
      <div className="min-w-0 flex-1">
        {small ? <p className="text-[16px] text-ink-700 lg:text-[18px]">{small}</p> : null}
        <p className="lean line-clamp-4 text-[24px] font-extrabold leading-[1.25] text-[#2A0F0A] lg:text-[34px] xl:text-[44px]">
          {title}
        </p>
        <p className="mt-1.5 hidden max-w-[460px] text-[15px] leading-6 text-ink-700 lg:block">
          {text}
        </p>
      </div>
      <Stand art={art} className="hidden w-[250px] shrink-0 lg:mr-[2%] lg:block xl:mr-[13%]" />
      {children}
    </div>
  );
}

export function StatTile({ icon, value, label, sub }) {
  // A small phone, or enlarged system text: the icon goes above the number, so the number stays whole.
  const { width, fontScale } = useWindowDimensions();
  const stacked = width / fontScale < 380;
  return (
    <Panel className={`flex-1 !p-3.5 lg:!p-5 ${stacked ? "" : "flex-row items-center"}`}>
      <View
        className={`h-10 w-10 items-center justify-center rounded-xl bg-brand-50 lg:h-14 lg:w-14 lg:rounded-2xl ${stacked ? "mb-2" : "mr-2.5 lg:mr-4"}`}
      >
        <Ionicons name={icon} size={21} color={BRAND} />
      </View>
      <View className={stacked ? "" : "flex-1"}>
        <Text
          className="text-[21px] font-extrabold text-ink-900 lg:text-[26px]"
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {value}
        </Text>
        <Text className="text-[13px] leading-4 text-ink-500" numberOfLines={2}>
          {label}
        </Text>
        {sub ? <Text className="text-[11px] text-ink-500">{sub}</Text> : null}
      </View>
    </Panel>
  );
}

/** What DEat owes this partner, and the payments already made. `children`: how the sum comes about. */
export function OwedPanel({ duePaise, payouts, children }) {
  const t = useT();
  return (
    <Panel className={`mb-3 ${duePaise > 0 ? "bg-green-50" : ""}`}>
      <View className="flex-row items-center justify-between">
        <Text className="flex-1 pr-3 text-[15px] font-bold text-ink-900">
          {t("partner.deatOwesYou")}
        </Text>
        <Text className="text-[20px] font-extrabold text-ink-900">{formatMoney(duePaise)}</Text>
      </View>
      {children}
      {payouts.map((p) => (
        <View key={p.id} className="mt-2 flex-row justify-between border-t border-ink-100 pt-2">
          <View className="flex-1 pr-3">
            <Text className="text-[13px] text-ink-700">
              {PAID_BY[p.method] ? t(PAID_BY[p.method]) : p.method} · {formatDateTime(p.at)}
            </Text>
            {p.reference ? (
              <Text className="text-[12px] text-ink-500">
                {t("partner.ref", { reference: p.reference })}
              </Text>
            ) : null}
          </View>
          <Text className="text-[13px] font-bold text-ink-900">{formatMoney(p.amountPaise)}</Text>
        </View>
      ))}
    </Panel>
  );
}

/** The full-width red action button used on the order screens. */
export function BigButton({ title, onPress, loading, disabled, variant = "solid", icon }) {
  const t = useT();
  const solid = variant === "solid";
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      className={`flex-row items-center justify-center rounded-full border-2 border-brand-600 py-3 active:opacity-80 ${
        solid ? "bg-brand-600" : "bg-white"
      } ${disabled || loading ? "opacity-50" : ""}`}
    >
      {icon ? (
        <Ionicons name={icon} size={20} color={solid ? "#fff" : BRAND} style={{ marginRight: 8 }} />
      ) : null}
      <Text className={`text-[16px] font-extrabold ${solid ? "text-white" : "text-brand-600"}`}>
        {loading ? t("customer.pleaseWait") : title}
      </Text>
    </Pressable>
  );
}

/** A settings-style row: icon, label, and a chevron when it can be tapped (no onPress = information only). */
export function MenuRow({ icon, label, hint, onPress, last }) {
  const body = (
    <>
      <Ionicons name={icon} size={22} color={BRAND} />
      <View className="ml-4 flex-1">
        <Text className="text-[16px] font-semibold text-ink-900">{label}</Text>
        {hint ? <Text className="text-[12px] text-ink-500">{hint}</Text> : null}
      </View>
      {onPress ? <Ionicons name="chevron-forward" size={20} color="#B8B8C0" /> : null}
    </>
  );
  const cls = `flex-row items-center py-3.5 ${last ? "" : "border-b border-ink-100"}`;
  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress} className={`${cls} active:opacity-70`}>
      {body}
    </Pressable>
  ) : (
    <View className={cls}>{body}</View>
  );
}

/** Shown while the app checks whether you are signed in. */
export function Splash({ icon = "storefront", title, tagline }) {
  return (
    <View className="flex-1 items-center justify-center bg-white px-8">
      <Wordmark size={40} />
      <View className="my-10 h-40 w-40 items-center justify-center rounded-[48px] bg-brand-50">
        <Ionicons name={icon} size={84} color={BRAND} />
      </View>
      <Text className="text-[18px] font-extrabold text-ink-900">{title}</Text>
      {tagline ? (
        <Text className="mt-1 text-center text-[14px] text-ink-500">{tagline}</Text>
      ) : null}
      <ActivityIndicator color={BRAND} style={{ marginTop: 28 }} />
    </View>
  );
}
