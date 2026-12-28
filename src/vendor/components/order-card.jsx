import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { router } from "@/native/router";
import { Pressable, Text, View } from "@/native";
import { formatMoney } from "@/vendor/lib/format";
import { BRAND, Panel } from "@/vendor/components/vendor-ui";

export const minutesAgo = (iso, t) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return t("partner.justNow");
  return m < 60
    ? t("partner.minutesAgo", { count: m })
    : t("partner.hoursAgo", { count: Math.floor(m / 60) });
};

const count = (order) => (order.items ?? []).reduce((n, i) => n + i.quantity, 0);
/** "1 item", "3 items" */
export const itemsLabel = (order, t) =>
  count(order) === 1 ? t("partner.oneItem") : t("partner.itemCount", { count: count(order) });

/**
 * One order in a list. `actions` (optional) are the buttons under the items, e.g. Reject / Accept.
 */
export function OrderCard({ order, restaurantId, actions, showLines = true }) {
  const t = useT();
  const open = () =>
    router.push({ pathname: "/order/[id]", params: { id: order.id, restaurantId } });
  return (
    <Panel className={`mb-3 ${order.status === "placed" ? "border-brand-300" : ""}`}>
      <Pressable accessibilityRole="button" onPress={open} className="active:opacity-80">
        <View className="flex-row items-center">
          <View className="mr-3 h-11 w-11 items-center justify-center rounded-xl bg-brand-50">
            <Ionicons name="receipt-outline" size={22} color={BRAND} />
          </View>
          <View className="flex-1">
            <Text className="text-[15px] font-extrabold text-ink-900">#{order.orderNumber}</Text>
            <Text className="text-[13px] text-ink-500">
              {itemsLabel(order, t)} · {formatMoney(order.totalPaise)}
            </Text>
          </View>
          <Text className="text-[12px] text-ink-500">{minutesAgo(order.placedAt, t)}</Text>
        </View>
        {showLines && (order.items ?? []).length > 0 ? (
          <View className="mt-3">
            {order.items.slice(0, 4).map((i) => (
              <Text key={i.id} className="text-[14px] text-ink-700" numberOfLines={2}>
                {i.quantity} × {i.name}
                {i.variantName ? ` (${i.variantName})` : ""}
              </Text>
            ))}
            {order.items.length > 4 ? (
              <Text className="text-[13px] text-ink-500">
                {t("partner.more", { value: order.items.length - 4 })}
              </Text>
            ) : null}
          </View>
        ) : null}
        {!actions ? (
          <Text className="mt-2 text-[12px] font-bold text-brand-600">
            {t(`status.${order.status}`)}
          </Text>
        ) : null}
      </Pressable>
      {actions ? (
        <View className="mt-3 flex-row" style={{ gap: 10 }}>
          {actions}
        </View>
      ) : null}
    </Panel>
  );
}
