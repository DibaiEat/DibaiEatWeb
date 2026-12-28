import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { Text, View } from "@/native";
import { dateLocale } from "@/customer/lib/format";
import { TRACK_STEP, STEP_NOTE, timeOf } from "@/customer/lib/orders";

const STEPS = [
  { label: "customer.orderPlaced", icon: "checkmark" },
  { label: "customer.preparing", icon: "restaurant" },
  { label: "customer.outForDelivery", icon: "bicycle" },
  { label: "customer.delivered", icon: "home" },
];

const clock = (iso) =>
  iso
    ? new Date(iso).toLocaleTimeString(dateLocale("en-IN"), { hour: "numeric", minute: "2-digit" })
    : null;

function Node({ state, icon }) {
  if (state === "done")
    return (
      <View className="h-[46px] w-[46px] items-center justify-center rounded-full bg-green-600">
        <Ionicons name="checkmark" size={26} color="#fff" />
      </View>
    );
  if (state === "current")
    return (
      <View className="h-[46px] w-[46px] items-center justify-center rounded-full bg-brand-700">
        <Ionicons name={icon} size={24} color="#fff" />
      </View>
    );
  return (
    <View className="h-[46px] w-[46px] items-center justify-center rounded-full border border-ink-100 bg-surface">
      <Ionicons name={icon} size={24} color="#9A9AA3" />
    </View>
  );
}

/** The four-step tracker: green done steps, the red current step, grey steps still to come. */
export function OrderTracker({ status, history, placedAt }) {
  const t = useT();
  const idx = TRACK_STEP[status] ?? 0;
  const state = (i) =>
    i === 0 ? "done" : i < idx ? "done" : i === idx ? (idx === 3 ? "done" : "current") : "todo";
  const note = (i) => {
    if (i === 0) return clock(timeOf(history, "placed") ?? placedAt);
    if (i === 3) return state(i) === "done" ? clock(timeOf(history, "delivered")) : null;
    return state(i) === "current" ? t(STEP_NOTE[status] ?? "customer.inProgress") : null;
  };
  return (
    <View className="flex-row">
      {STEPS.map((st, i) => (
        <View key={st.label} className="flex-1 items-center">
          <View className="w-full flex-row items-center justify-center">
            <View
              className={`h-[3px] flex-1 ${
                i === 0 ? "bg-transparent" : state(i - 1) === "done" ? "bg-green-600" : "bg-ink-100"
              }`}
            />
            <Node state={state(i)} icon={st.icon} />
            <View
              className={`h-[3px] flex-1 ${
                i === STEPS.length - 1
                  ? "bg-transparent"
                  : state(i) === "done"
                    ? "bg-green-600"
                    : "bg-ink-100"
              }`}
            />
          </View>
          <Text
            className={`mt-1.5 text-center text-[12.5px] font-extrabold ${
              state(i) === "current"
                ? "text-brand-600"
                : state(i) === "done"
                  ? "text-ink-900"
                  : "text-ink-500"
            }`}
            numberOfLines={2}
          >
            {t(st.label)}
          </Text>
          {note(i) ? (
            <Text
              className={`text-center text-[11.5px] ${state(i) === "current" ? "text-brand-600" : "text-ink-700"}`}
              numberOfLines={2}
            >
              {note(i)}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}
