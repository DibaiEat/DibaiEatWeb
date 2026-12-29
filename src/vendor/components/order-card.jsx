import { useState } from "react";
import { useT } from "@/core/i18n";
import { Pressable, Text, View } from "@/native";
import { Ionicons } from "@/native/icons";
import { Link, router } from "@/native/router";
import { DishPhoto } from "@/vendor/components/dash";
import { RejectSheet } from "@/vendor/components/reject-sheet";
import { formatMoney } from "@/vendor/lib/format";
import { useOrderStatus } from "@/vendor/lib/order-actions";
import { groupOf, isLate } from "@/vendor/lib/queue";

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

const RED = { bar: "bg-brand-600", pill: "bg-red-100 text-red-800" };
const TONE = {
  placed: RED,
  accepted: { bar: "bg-[#F5A524]", pill: "bg-amber-100 text-amber-900" },
  preparing: { bar: "bg-[#F5A524]", pill: "bg-amber-100 text-amber-900" },
  ready: { bar: "bg-green-600", pill: "bg-green-100 text-green-800" },
  driver_assigned: { bar: "bg-green-600", pill: "bg-green-100 text-green-800" },
  picked_up: { bar: "bg-green-600", pill: "bg-green-100 text-green-800" },
  delivered: { bar: "bg-ink-300", pill: "bg-green-100 text-green-800" },
  cancelled: { bar: "bg-ink-300", pill: "bg-red-100 text-red-800" },
  rejected: { bar: "bg-ink-300", pill: "bg-red-100 text-red-800" },
};

/** Shorter than the words a customer reads. A ready order stays "ready" until the rider has it. */
const PILL = {
  placed: "partner.newOne",
  accepted: "partner.acceptedShort",
  ready: "partner.stepReady",
  driver_assigned: "partner.stepReady",
  rejected: "customer.rejected",
};

/** The state of an order in a word or two, on its colour. */
export function StatusPill({ status }) {
  const t = useT();
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-1 text-[12px] font-extrabold leading-tight ${(TONE[status] ?? RED).pill}`}
    >
      {t(PILL[status] ?? `status.${status}`)}
    </span>
  );
}

/** A button inside a list of orders. */
function Act({ label, onPress, busy, look }) {
  const t = useT();
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onPress}
      className={`min-h-[44px] flex-1 rounded-full border-2 px-3 py-1.5 text-[14px] font-extrabold leading-tight transition hover:brightness-95 active:opacity-80 disabled:opacity-50 ${look}`}
    >
      {busy ? t("customer.pleaseWait") : label}
    </button>
  );
}

/**
 * The first three dishes of an order as pictures. The order keeps only names, so the photos come from the
 * menu (`menuItems`).
 */
function DishStack({ order, menuItems }) {
  const byId = new Map(menuItems.map((m) => [m.id, m]));
  return (
    <div className="flex shrink-0 -space-x-3">
      {(order.items ?? []).slice(0, 3).map((i) => (
        <DishPhoto
          key={i.id}
          dish={byId.get(i.itemId) ?? { name: i.name }}
          className="h-12 w-12 rounded-full border-2 border-white max-sm:[&:nth-child(3)]:hidden"
        />
      ))}
    </div>
  );
}

/** One order as a row on a big screen and as a card on a phone. `children`: its buttons. */
export function OrderRow({ order: o, restaurantId, menuItems = [], time, children }) {
  const t = useT();
  const late = isLate(o);
  const items = o.items ?? [];
  return (
    <div
      className="relative cursor-pointer overflow-hidden rounded-[20px] border border-ink-100 bg-white p-4 pl-5 shadow-[0_3px_10px_rgba(27,27,31,.06)] hover:border-brand-300 xl:flex xl:items-center xl:gap-5 xl:py-3.5"
      onClick={() => router.push({ pathname: "/order/[id]", params: { id: o.id, restaurantId } })}
    >
      <span className={`absolute inset-y-0 left-0 w-1.5 ${(TONE[o.status] ?? RED).bar}`} />
      <div className="flex items-start justify-between gap-3 xl:w-[230px] xl:shrink-0">
        <div className="min-w-0">
          <Link
            href={{ pathname: "/order/[id]", params: { id: o.id, restaurantId } }}
            prefetch={false}
            onClick={(e) => e.stopPropagation()}
            className="whitespace-nowrap text-[15px] font-extrabold text-ink-900"
          >
            #{o.orderNumber}
          </Link>
          <p className={`text-[13px] ${late ? "font-extrabold text-red-700" : "text-ink-500"}`}>
            {time ?? minutesAgo(o.placedAt, t)}
          </p>
        </div>
        <div className="max-w-[52%] text-right">
          <StatusPill status={o.status} />
          <p className="mt-1 text-[16px] font-extrabold leading-tight text-ink-900 xl:hidden">
            {formatMoney(o.totalPaise)}
          </p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-3 xl:mt-0 xl:min-w-0 xl:flex-1">
        <DishStack order={o} menuItems={menuItems} />
        <div className="min-w-0 flex-1 text-[14px] leading-snug text-ink-700">
          {items.slice(0, 3).map((i) => (
            <p key={i.id}>
              <b className="text-ink-900">{i.quantity} ×</b> {i.name}
              {i.variantName ? ` (${i.variantName})` : ""}
            </p>
          ))}
          {items.length > 3 ? (
            <p className="text-ink-500">{t("partner.more", { value: items.length - 3 })}</p>
          ) : null}
          {o.customerNote && groupOf(o) ? (
            <p className="line-clamp-2 italic text-amber-800">“{o.customerNote}”</p>
          ) : null}
        </div>
        <p className="hidden w-[90px] shrink-0 text-right text-[16px] font-extrabold text-ink-900 xl:block">
          {formatMoney(o.totalPaise)}
        </p>
      </div>
      {children ? (
        <div
          className="mt-3 flex cursor-default gap-2.5 xl:mt-0 xl:w-[250px] xl:shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}

const SOLID = "border-brand-600 bg-brand-600 text-white";
const OUTLINE = "border-brand-600 bg-white text-brand-600";
const AMBER = "border-[#FFC64A] bg-[#FFC64A] text-[#2A0F0A]";
const GREEN = "border-green-700 bg-green-700 text-white";

/** Open orders with their next step as a button: accept or reject, start preparing, ready. */
export function OrderQueue({ orders, restaurantId, menuItems }) {
  const t = useT();
  const [rejecting, setRejecting] = useState(null); // order id
  const change = useOrderStatus(restaurantId, { onDone: () => setRejecting(null) });
  const busyId = change.isPending ? change.variables?.orderId : null;
  const to = (orderId, status) => change.mutate({ orderId, status });
  return (
    <div className="flex flex-col gap-3">
      {orders.map((o) => (
        <OrderRow key={o.id} order={o} restaurantId={restaurantId} menuItems={menuItems}>
          {o.status === "placed" ? (
            <>
              <Act label={t("partner.reject")} look={OUTLINE} onPress={() => setRejecting(o.id)} />
              <Act
                label={t("partner.accept")}
                look={SOLID}
                busy={busyId === o.id}
                onPress={() => to(o.id, "accepted")}
              />
            </>
          ) : o.status === "accepted" ? (
            <Act
              label={t("partner.startPreparing")}
              look={AMBER}
              busy={busyId === o.id}
              onPress={() => to(o.id, "preparing")}
            />
          ) : o.status === "preparing" ? (
            <Act
              label={t("partner.markAsReady")}
              look={GREEN}
              busy={busyId === o.id}
              onPress={() => to(o.id, "ready")}
            />
          ) : (
            <p className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-green-50 px-3 text-center text-[13px] font-bold leading-tight text-green-800">
              <Ionicons name="bicycle" size={17} />
              {t(o.status === "ready" ? "partner.waitingForRider" : `status.${o.status}`)}
            </p>
          )}
        </OrderRow>
      ))}
      <RejectSheet
        visible={rejecting !== null}
        busy={change.isPending}
        onClose={() => setRejecting(null)}
        onPick={(reason) => change.mutate({ orderId: rejecting, status: "rejected", reason })}
      />
    </div>
  );
}

const COLUMNS = [
  { key: "new", label: "partner.newCount", head: "bg-red-100 text-red-900", icon: "notifications" },
  {
    key: "preparing",
    label: "partner.preparing",
    head: "bg-amber-100 text-amber-900",
    icon: "flame",
  },
  { key: "ready", label: "partner.ready", head: "bg-green-100 text-green-900", icon: "bag-check" },
];
const PER_COLUMN = 4;

/** The kitchen at a glance on the home page of a big screen: three columns of open orders. */
export function OrderBoard({ orders, restaurantId }) {
  const t = useT();
  const change = useOrderStatus(restaurantId);
  const busyId = change.isPending ? change.variables?.orderId : null;
  return (
    <div className="grid grid-cols-3 gap-4">
      {COLUMNS.map((c) => {
        const mine = orders.filter((o) => groupOf(o) === c.key);
        return (
          <section
            key={c.key}
            className="overflow-hidden rounded-2xl border border-ink-100 bg-[#FFFCF7]"
          >
            <h3
              className={`flex items-center gap-2 px-3.5 py-2.5 text-[14px] font-extrabold ${c.head}`}
            >
              <Ionicons name={c.icon} size={17} />
              {t(c.label, { count: mine.length, length: mine.length })}
            </h3>
            {mine.length === 0 ? (
              <p className="px-3 py-7 text-center text-[13px] text-ink-500">
                {t("customer.nothingHere")}
              </p>
            ) : null}
            {mine.slice(0, PER_COLUMN).map((o) => (
              <div key={o.id} className="border-b border-ink-100 p-3 last:border-0">
                <Pressable
                  href={{ pathname: "/order/[id]", params: { id: o.id, restaurantId } }}
                  className="active:opacity-70"
                >
                  <View className="flex-row items-start justify-between">
                    <Text className="!whitespace-nowrap text-[14px] font-extrabold text-ink-900">
                      #{o.orderNumber}
                    </Text>
                    <Text
                      className={`ml-2 text-right text-[12px] ${isLate(o) ? "font-extrabold text-red-700" : "text-ink-500"}`}
                    >
                      {minutesAgo(o.placedAt, t)}
                    </Text>
                  </View>
                  <Text className="text-[13px] text-ink-700" numberOfLines={2}>
                    {(o.items ?? []).map((i) => `${i.quantity} × ${i.name}`).join(", ")}
                  </Text>
                  <Text className="text-[13px] font-bold text-ink-900">
                    {formatMoney(o.totalPaise)}
                  </Text>
                </Pressable>
                {o.status === "placed" ? (
                  <div className="mt-2 flex">
                    <Act
                      label={t("partner.accept")}
                      look={SOLID}
                      busy={busyId === o.id}
                      onPress={() => change.mutate({ orderId: o.id, status: "accepted" })}
                    />
                  </div>
                ) : null}
              </div>
            ))}
            {mine.length > PER_COLUMN ? (
              <p className="px-3 pb-3 text-center text-[13px] font-bold text-ink-500">
                {t("partner.more", { value: mine.length - PER_COLUMN })}
              </p>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
