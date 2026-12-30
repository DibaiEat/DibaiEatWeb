import { Serving } from "@/core/serving";
import { Stand } from "@/core/stand";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "@/native";
import { Ionicons } from "@/native/icons";
import { useSafeAreaInsets } from "@/native/safe-area";
import { useI18n, useT } from "@/core/i18n";

/** `wide`: in the partner panels, this page uses the whole width of a big screen. */
export function Screen({ children, className = "", padded = true, wide = false }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      className={`screen flex-1 bg-surface ${padded ? "px-4" : ""} ${wide ? "wide-page" : ""} ${className}`}
      style={{ paddingTop: insets.top }}
    >
      {children}
    </View>
  );
}

/** `big`: the one main button of a page, taller and with a glow. */
export function Button({
  title,
  onPress,
  variant = "primary",
  loading = false,
  disabled = false,
  icon,
  big = false,
}) {
  const inactive = disabled || loading;
  const styles = {
    primary: "bg-cta",
    secondary: "bg-brand-50 border border-brand-100",
    danger: "bg-white border border-red-300",
    ghost: "bg-transparent",
  };
  const text = {
    primary: "text-white",
    secondary: "text-brand-600",
    danger: "text-red-600",
    ghost: "text-brand-600",
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive }}
      onPress={inactive ? undefined : onPress}
      className={`${big ? "big-cta min-h-[58px]" : "min-h-[48px]"} flex-row items-center justify-center gap-3 rounded-full px-6 py-2 ${styles[variant]} ${big && loading ? "opacity-90" : inactive ? "opacity-50" : "active:opacity-80"}`}
    >
      {loading ? (
        <ActivityIndicator color={variant === "primary" ? "#fff" : "#D9430F"} />
      ) : icon ? (
        <Ionicons name={icon} size={21} color={variant === "primary" ? "#fff" : "#D8201C"} />
      ) : null}
      {/* the big button keeps its words while it works, so it never looks empty */}
      {loading && !big ? null : (
        <Text
          className={`text-center ${big ? "text-lg font-extrabold" : "text-base font-semibold"} ${text[variant]}`}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
}

/** `icon`: a picture in front of the text; such a field is also taller. */
/** `end`: a small control at the right end of the field (only together with `icon`). */
export function TextField({ label, error, icon, end, className = "", ...props }) {
  const shape = icon
    ? `h-[58px] w-full rounded-[20px] border-[1.5px] pl-[54px] text-[17px] font-semibold placeholder:font-normal ${end ? "pr-14" : "pr-4"}`
    : `${props.multiline ? "min-h-[96px] py-3" : "h-12"} rounded-xl border px-4 text-base`;
  const line = icon ? "border-[#F6CDBF] focus:border-brand-500" : "border-ink-100";
  const input = (
    <TextInput
      placeholderTextColor={icon ? "#8A8A94" : "#B8B8C0"}
      textAlignVertical={props.multiline ? "top" : undefined}
      className={`${shape} bg-white text-ink-900 ${error ? "border-red-400" : line}`}
      {...props}
    />
  );
  return (
    <View className={`mb-4 ${className}`}>
      {label ? (
        <Text
          className={
            icon
              ? "mb-2 text-base font-bold text-[#2A0F0A]"
              : "mb-1 text-sm font-medium text-ink-700"
          }
        >
          {label}
        </Text>
      ) : null}
      {icon ? (
        <View className="relative justify-center">
          {input}
          <Ionicons
            name={icon}
            size={24}
            color="#2A0F0A"
            className="pointer-events-none absolute left-[18px]"
          />
          {end ? <View className="absolute right-1.5">{end}</View> : null}
        </View>
      ) : (
        input
      )}
      {error ? <Text className="mt-1 text-sm text-red-600">{error}</Text> : null}
    </View>
  );
}

export function Card({ children, className = "" }) {
  return (
    <View className={`rounded-2xl border border-ink-100 bg-white p-4 ${className}`}>
      {children}
    </View>
  );
}

export function Pill({ label, tone = "neutral" }) {
  const tones = {
    neutral: "bg-ink-100 text-ink-700",
    brand: "bg-brand-50 text-brand-700",
    green: "bg-green-100 text-green-800",
    red: "bg-red-100 text-red-700",
  };
  const [bg, fg] = tones[tone].split(" ");
  return (
    <View className={`self-start rounded-full px-2.5 py-1 ${bg}`}>
      <Text className={`text-xs font-semibold ${fg}`}>{label}</Text>
    </View>
  );
}

export function SectionTitle({ children, action }) {
  return (
    <View className="mb-2 mt-4 flex-row items-center justify-between">
      <Text className="text-lg font-bold text-ink-900">{children}</Text>
      {action}
    </View>
  );
}

export function Loading() {
  return (
    <View className="flex-1 items-center justify-center py-10">
      <Serving />
    </View>
  );
}

/** `art` is the name of a drawing in public/art: it stands above the words. */
export function EmptyState({ title, message, action, art }) {
  return (
    <View className={`items-center px-6 ${art ? "py-8 md:py-14" : "py-12"}`}>
      {art ? <Stand art={art} className="mb-6 w-[220px] md:w-[280px]" /> : null}
      <Text
        className={`text-center text-ink-900 ${art ? "lean text-[24px] font-extrabold leading-8 md:text-[32px] md:leading-10" : "text-lg font-semibold"}`}
      >
        {title}
      </Text>
      {message ? <Text className="mt-1.5 max-w-md text-center text-ink-700">{message}</Text> : null}
      {action ? <View className="mt-4">{action}</View> : null}
    </View>
  );
}

export function ErrorState({ error, onRetry }) {
  const t = useT();
  return (
    <EmptyState
      title={t("common.somethingWrong")}
      message={error?.message ?? t("common.pleaseTryAgain")}
      action={
        onRetry ? <Button title={t("common.retry")} variant="secondary" onPress={onRetry} /> : null
      }
    />
  );
}

export function Row({ label, value, bold = false }) {
  return (
    <View className="flex-row justify-between py-1">
      <Text className={bold ? "font-bold text-ink-900" : "text-ink-500"}>{label}</Text>
      <Text className={bold ? "font-bold text-ink-900" : "text-ink-700"}>{value}</Text>
    </View>
  );
}

export function Stepper({ value, onChange, min = 0, max = 50 }) {
  const t = useT();
  const btn = "h-8 w-8 items-center justify-center rounded-full bg-brand-50";
  return (
    <View className="flex-row items-center">
      <Pressable
        accessibilityLabel={t("common.decrease")}
        className={btn}
        onPress={() => onChange(Math.max(min, value - 1))}
      >
        <Text className="text-lg font-bold text-brand-600">−</Text>
      </Pressable>
      <Text className="w-8 text-center text-base font-semibold text-ink-900">{value}</Text>
      <Pressable
        accessibilityLabel={t("common.increase")}
        className={btn}
        onPress={() => onChange(Math.min(max, value + 1))}
      >
        <Text className="text-lg font-bold text-brand-600">+</Text>
      </Pressable>
    </View>
  );
}

/**
 * Five stars. Pass `onChange` to make them tappable (rating input), or leave it out to just show a
 * rating. `value` is 0-5.
 */
export function Stars({ value = 0, onChange, size = 28 }) {
  return (
    <View
      className="flex-row"
      accessibilityRole={onChange ? "adjustable" : "image"}
      accessibilityLabel={`${value} / 5`}
    >
      {[1, 2, 3, 4, 5].map((n) => {
        const star = (
          <Text style={{ fontSize: size, color: n <= value ? "#F5A623" : "#D4D4DA" }}>★</Text>
        );
        return onChange ? (
          <Pressable
            key={n}
            accessibilityRole="button"
            accessibilityLabel={`${n} / 5`}
            hitSlop={6}
            onPress={() => onChange(n)}
          >
            {star}
          </Pressable>
        ) : (
          <View key={n}>{star}</View>
        );
      })}
    </View>
  );
}

/** "★ 4.3 (12)" for a restaurant or dish; nothing at all until it has a rating. */
export function RatingBadge({ rating, count }) {
  if (rating === null || rating === undefined || !count) return null;
  return (
    <Text className="text-xs font-semibold text-ink-700">
      <Text style={{ color: "#F5A623" }}>★</Text> {Number(rating).toFixed(1)}{" "}
      <Text className="font-normal text-ink-500">({count})</Text>
    </Text>
  );
}

/** Safe display of an API error (never shows raw server internals). */
export const errorText = (e) =>
  e?.message ? String(e.message) : useI18n.getState().t("common.somethingWrong");
