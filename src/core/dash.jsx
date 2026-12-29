import { useState } from "react";
import { axisTop } from "@/core/days";
import { dateLocale, formatMoney } from "@/core/format";
import { useT } from "@/core/i18n";
import { BRAND, Panel } from "@/core/partner-ui";
import { Pressable, Text, View } from "@/native";
import { Ionicons } from "@/native/icons";

/** The cards of the restaurant and the rider panel. */

/** The big slanted title of a page without a back button, with buttons on the right. */
export function PageTitle({ title, children }) {
  return (
    <div className="mb-3 mt-1 flex min-h-[44px] items-center justify-between gap-3 lg:mb-5">
      <h1 className="lean min-w-0 text-[26px] font-extrabold leading-tight text-[#2A0F0A] lg:text-[38px]">
        {title}
      </h1>
      {children}
    </div>
  );
}

/** A white card with a slanted heading, and something small on the right of it. */
export function Card({ title, right, className = "", children }) {
  return (
    <Panel className={`mb-3 lg:mb-0 lg:!p-6 ${className}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 lg:mb-4">
        <h2 className="lean text-[18px] font-extrabold text-[#2A0F0A] lg:text-[21px]">{title}</h2>
        {right}
      </div>
      {children}
    </Panel>
  );
}

/** A small link with an arrow, for the corner of a card. */
export function CornerLink({ href, label }) {
  return (
    <Pressable href={href} hitSlop={8} className="flex-row items-center">
      <Text className="mr-1 text-[14px] font-extrabold text-brand-600">{label}</Text>
      <Ionicons name="arrow-forward" size={15} color="#D8201C" />
    </Pressable>
  );
}

/** "↑ 12%" in green or "↓ 4%" in red. Nothing when there is nothing to compare with. */
export function Delta({ percent }) {
  const t = useT();
  if (percent === null || percent === undefined) return null;
  const up = percent >= 0;
  return (
    <span
      title={t("partner.comparedWithBefore")}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-extrabold ${up ? "bg-green-100 text-green-800" : "bg-red-50 text-red-700"}`}
    >
      <Ionicons name={up ? "trending-up" : "trending-down"} size={13} />
      {Math.abs(percent)}%
    </span>
  );
}

/** One figure with its icon. On a phone the icon goes above it, so that a long amount stays whole. */
export function Kpi({ icon, value, label, sub, delta }) {
  return (
    <Panel className="!p-3.5 lg:!p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3 lg:flex-col lg:items-start xl:flex-row xl:items-center xl:gap-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 xl:h-14 xl:w-14 xl:rounded-2xl">
          <Ionicons name={icon} size={24} color={BRAND} />
        </span>
        <div className="min-w-0">
          <p className="text-[20px] font-extrabold leading-tight text-ink-900 lg:text-[25px]">
            {value}
          </p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <p className="text-[13px] leading-snug text-ink-500">{label}</p>
            <Delta percent={delta} />
          </div>
          {sub ? <p className="text-[12px] leading-snug text-ink-500">{sub}</p> : null}
        </div>
      </div>
    </Panel>
  );
}

/** Small pills to choose one of a few periods. */
export function Pills({ value, onChange, options }) {
  return (
    <div role="tablist" className="flex rounded-full bg-[#F4F4F6] p-1">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          role="tab"
          aria-selected={o.key === value}
          onClick={() => onChange(o.key)}
          className={`whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] max-[359px]:px-2 font-extrabold ${o.key === value ? "bg-brand-600 text-white" : "text-ink-700"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const shortMoney = (paise) =>
  `₹${new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(paise / 100)}`;
const dayText = (date, options) =>
  new Intl.DateTimeFormat(dateLocale("en-IN"), { timeZone: "UTC", ...options }).format(
    new Date(`${date}T00:00:00Z`),
  );

/**
 * Money per day as columns; today is the red one. Point at, or tap, a day to read its figures.
 * `days`: [{ date, totalPaise, orders }]. `caption` and `count(n)` say what is counted.
 */
export function SalesChart({ days, className = "h-[190px] lg:h-[250px]", caption, count }) {
  const t = useT();
  const [picked, setPicked] = useState(null);
  const top = axisTop(Math.max(...days.map((d) => d.totalPaise)));
  const few = days.length <= 10;
  const on = picked !== null ? days[picked] : null;
  // Many days: a label on today and on every fifth day before it.
  const named = (i) => few || (days.length - 1 - i) % 5 === 0;
  const orders =
    count ?? ((n) => (n === 1 ? t("partner.oneOrder") : t("partner.ordersCount", { count: n })));
  return (
    <div className={`flex gap-2 ${className}`} onPointerLeave={() => setPicked(null)}>
      <div
        aria-hidden="true"
        className="flex w-9 shrink-0 flex-col justify-between pb-6 text-right text-[11px] leading-none text-ink-500"
      >
        {[1, 0.5, 0].map((part) => (
          <span key={part}>{shortMoney(top * part)}</span>
        ))}
      </div>
      <div className="relative min-w-0 flex-1">
        <div aria-hidden="true" className="absolute inset-x-0 bottom-6 top-0">
          {["top-0", "top-1/2", "bottom-0"].map((at) => (
            <div key={at} className={`absolute inset-x-0 border-t border-ink-100 ${at}`} />
          ))}
        </div>
        <div className="absolute inset-0 flex">
          {days.map((d, i) => (
            <div
              key={d.date}
              className="relative flex min-w-0 flex-1 cursor-default flex-col"
              onPointerEnter={() => setPicked(i)}
              onPointerDown={() => setPicked(i)}
            >
              <div className="flex min-h-0 flex-1 items-end justify-center">
                <div
                  className={`w-[62%] max-w-[44px] rounded-t-[5px] transition-colors ${i === days.length - 1 ? "bg-brand-600" : picked === i ? "bg-[#EE7746]" : "bg-[#F7A987]"}`}
                  style={{ height: d.totalPaise ? `max(3px, ${(d.totalPaise / top) * 100}%)` : 0 }}
                />
              </div>
              <span
                aria-hidden="true"
                className="flex h-6 items-end justify-center whitespace-nowrap text-[11px] leading-none text-ink-500 lg:text-[12px]"
              >
                {named(i)
                  ? few
                    ? dayText(d.date, { weekday: "short" })
                    : dayText(d.date, { day: "numeric", month: "numeric" })
                  : ""}
              </span>
            </div>
          ))}
        </div>
        {on ? (
          <div
            className="pointer-events-none absolute top-0 z-10 whitespace-nowrap rounded-xl bg-[#2A0F0A] px-3 py-2 text-[12px] leading-snug text-white shadow-lg"
            style={
              picked < days.length / 2
                ? { left: `${((picked + 1) / days.length) * 100}%` }
                : { right: `${((days.length - picked) / days.length) * 100}%` }
            }
          >
            <p className="opacity-80">
              {dayText(on.date, { weekday: "short", day: "numeric", month: "short" })}
            </p>
            <p className="text-[15px] font-extrabold">{formatMoney(on.totalPaise)}</p>
            <p className="opacity-80">{orders(on.orders)}</p>
          </div>
        ) : null}
      </div>
      {/* the same figures for a screen reader */}
      <table className="sr-only">
        <caption>{caption ?? t("partner.salesPerDay")}</caption>
        <tbody>
          {days.map((d) => (
            <tr key={d.date}>
              <th scope="row">{dayText(d.date, { day: "numeric", month: "long" })}</th>
              <td>{formatMoney(d.totalPaise)}</td>
              <td>{orders(d.orders)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Icon, name, one line about it, and an arrow: a page to go to. */
export function LinkTile({ href, icon, label, hint, onPress }) {
  return (
    <Pressable
      href={href}
      onPress={onPress}
      accessibilityRole="button"
      className="flex-row items-center rounded-2xl border border-ink-100 bg-white p-3 hover:border-brand-300 active:opacity-80 lg:p-4"
    >
      <View className="mr-3 h-11 w-11 items-center justify-center rounded-xl bg-brand-50">
        <Ionicons name={icon} size={22} color={BRAND} />
      </View>
      <View className="flex-1 pr-2">
        <Text className="text-[15px] font-extrabold text-ink-900">{label}</Text>
        {hint ? <Text className="text-[12.5px] text-ink-500">{hint}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color="#B8B8C0" />
    </Pressable>
  );
}
