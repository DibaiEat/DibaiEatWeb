"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "@/admin/router";
import { ColumnChart } from "../charts/ColumnChart.jsx";
import { DonutChart } from "../charts/DonutChart.jsx";
import { HBarChart } from "../charts/HBarChart.jsx";
import { Corner, Stand } from "@/core/stand";
import { Icon } from "../components/icons.jsx";
import {
  Avatar,
  Card,
  Empty,
  Kpis,
  Loading,
  Notice,
  Select,
  Tabs,
  errorMessage,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { useAttention } from "../lib/attention.js";
import { PAYMENT_LABELS, isoDay, money, moneyCompact, number } from "../lib/format.js";
import { useAuth } from "../state/auth.jsx";
import { useScope } from "../state/scope.jsx";

const RANGES = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
];

/** How an order ended up. Fixed colours (categorical slots + a neutral for "not finished yet"). */
const OUTCOMES = [
  { key: "delivered", label: "Delivered", color: "var(--cat-6)" },
  { key: "cancelled", label: "Cancelled", color: "var(--cat-7)" },
  { key: "rejected", label: "Rejected", color: "var(--cat-8)" },
  { key: "pending", label: "Pending", color: "var(--faint)", detail: "not finished yet" },
];

/** Fixed colour per payment method (categorical slots, always the same entity -> same colour). */
const PAYMENT_COLORS = {
  cod: "var(--cat-1)",
  razorpay: "var(--cat-2)",
  wallet: "var(--cat-3)",
  pos_cash: "var(--cat-4)",
  pos_upi: "var(--cat-5)",
};

const shortDate = (iso) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const longDate = (iso) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

function greeting(email) {
  const h = new Date().getHours();
  const part = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  const raw = String(email ?? "")
    .split("@")[0]
    .replace(/[^a-zA-Z]+/g, " ")
    .trim();
  return { part, name: raw ? `${raw.charAt(0).toUpperCase()}${raw.slice(1)}` : "" };
}

/** Whole rupees: at the top of the page nobody needs the paise. */
const rupees = (paise) => money(Math.round(paise / 100) * 100);

/** Percent change against the previous period; null when there is nothing to compare with. */
const change = (now, before) => (before > 0 ? ((now - before) / before) * 100 : null);

/** What a person has to do now, from the same counts as the bell. Nothing to do: a calm green line. */
function Waiting() {
  const a = useAttention();
  if (!a) return null;
  const jobs = [
    { n: a.newOrders, label: "New orders to accept", to: "/orders", icon: "orders", red: true },
    {
      n: a.awaitingDriver,
      label: "Orders need a rider",
      to: "/orders",
      icon: "scooter",
      red: true,
    },
    { n: a.openSupport, label: "Chats need a reply", to: "/support", icon: "chat" },
    { n: a.lowStock, label: "Dishes almost sold out", to: "/menu", icon: "menu" },
  ].filter((j) => j.n > 0);
  if (jobs.length === 0)
    return (
      <p className="mb-4 flex items-center gap-2.5 rounded-[20px] bg-green-100 px-4 py-3 text-sm font-bold text-green-800 md:mb-6 dark:bg-green-950 dark:text-green-300">
        <Icon name="check" className="h-5 w-5 shrink-0" /> Nothing is waiting for you right now.
      </p>
    );
  return (
    <ul className="mb-4 grid grid-cols-2 gap-2.5 md:mb-6 md:gap-4 xl:grid-cols-4">
      {jobs.map((j) => (
        <li key={j.label}>
          <Link
            to={j.to}
            className={`group flex h-full items-center gap-2.5 rounded-[20px] border p-2.5 transition md:gap-3 md:p-3 md:pr-4 hover:border-brand-500 ${
              j.red
                ? "border-[#F9C4B4] bg-[#FFECE5] dark:border-brand-700 dark:bg-brand-700/25"
                : "border-[#F6DC9A] bg-[#FFF3DC] dark:border-line dark:bg-card"
            }`}
          >
            <span
              className={`lean flex h-10 min-w-10 items-center justify-center rounded-xl px-2 text-lg md:h-12 md:min-w-12 md:rounded-2xl md:text-xl font-extrabold ${
                j.red ? "bg-brand-600 text-white" : "bg-[#FFC21A] text-[#5C1207]"
              }`}
            >
              {j.n}
            </span>
            <span className="min-w-0 flex-1 text-[13px] font-bold leading-snug text-ink md:text-[15px]">
              {j.label}
            </span>
            <Icon
              name="arrow"
              className="h-5 w-5 shrink-0 text-muted transition-transform max-md:hidden group-hover:translate-x-1"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** A new admin sees an empty dashboard: say what to do first, in order, and how far along they are. */
function GettingStarted({ hasRestaurant, currentId }) {
  const [open, setOpen] = useState(true);
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: () => api.get("/v1/categories"),
  });
  const menu = useQuery({
    queryKey: ["menu", currentId],
    queryFn: () => api.get(`/v1/restaurants/${currentId}/menu`),
    enabled: Boolean(currentId),
  });

  const steps = [
    {
      to: "/catalog",
      icon: "layers",
      title: "Add categories",
      text: "Pizza, Burgers, Desserts... customers browse by these.",
      done: (categories.data?.categories?.length ?? 0) > 0,
    },
    {
      to: "/restaurants",
      icon: "store",
      title: "Add a restaurant",
      text: "Name, address and map position (needed for delivery distance), then set it Active.",
      done: hasRestaurant,
    },
    {
      to: "/menu",
      icon: "menu",
      title: "Add dishes",
      text: "Names, prices and photos. Mark what is in stock.",
      done: (menu.data?.items?.length ?? 0) > 0,
    },
    {
      to: "/pos",
      icon: "pos",
      title: "Try a test sale",
      text: "Place an in-store order and watch it show up here.",
      done: false,
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <section className="mb-6 rounded-[24px] border border-line bg-card p-5 shadow-soft dark:shadow-none">
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#FFC21A] text-[#7C0909]">
          <Icon name="rocket" className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1 basis-48">
          <h2 className="lean text-xl font-extrabold leading-tight text-title">
            Get your first restaurant live
          </h2>
          <p className="text-sm text-muted">
            Follow these steps. Customers see the app as soon as there is an active restaurant with
            dishes.
          </p>
        </div>
        <div className="flex items-center gap-3 max-md:w-full">
          <div className="flex-1 md:w-44">
            <div className="mb-1 md:text-right text-xs font-medium text-muted">
              {doneCount} of {steps.length} completed
            </div>
            <div
              role="progressbar"
              aria-label="Setup progress"
              aria-valuemin={0}
              aria-valuemax={steps.length}
              aria-valuenow={doneCount}
              className="h-2 overflow-hidden rounded-full bg-brand-100"
            >
              <div
                className="h-full rounded-full bg-brand-600 transition-all"
                style={{ width: `${(doneCount / steps.length) * 100}%` }}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={open ? "Hide the steps" : "Show the steps"}
            className="rounded-full p-2 text-muted hover:bg-bg hover:text-ink"
          >
            <Icon name={open ? "chevronUp" : "chevronDown"} className="h-5 w-5" />
          </button>
        </div>
      </div>

      {open ? (
        <ol className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {steps.map((st, i) => (
            <li key={st.to}>
              <Link
                to={st.to}
                className={`group flex h-full flex-col rounded-2xl border p-4 transition ${
                  st.done
                    ? "border-green-300 bg-green-50 hover:border-green-500 dark:border-green-900 dark:bg-green-950"
                    : "border-line bg-card hover:border-brand-500"
                }`}
              >
                <div className="mb-2 flex items-center justify-between">
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${
                      st.done ? "bg-green-600 text-white" : "bg-brand-100 text-brand-700"
                    }`}
                  >
                    {st.done ? <Icon name="check" className="h-4 w-4" /> : i + 1}
                  </span>
                  <Icon name={st.icon} className="h-5 w-5 text-faint group-hover:text-brand-600" />
                </div>
                <div className="font-semibold text-ink">{st.title}</div>
                <div className="mt-0.5 flex-1 text-xs text-muted">{st.text}</div>
                <div className="mt-3 flex items-center gap-1 text-xs font-semibold text-brand-600">
                  {st.done ? "Done, review" : "Start"} <Icon name="arrow" className="h-3.5 w-3.5" />
                </div>
              </Link>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}

export default function Dashboard() {
  const { isSuperAdmin, user } = useAuth();
  const scope = useScope();
  const [days, setDays] = useState(30);
  const [restaurantId, setRestaurantId] = useState("");
  const [orderType, setOrderType] = useState(""); // "" = all, or delivery / pos

  const target = isSuperAdmin ? restaurantId || null : (scope.current?.id ?? null);
  const range = { from: isoDay(days - 1), to: isoDay(0) };
  // the stretch of the same length right before it, to show whether things are going up or down
  const previous = { from: isoDay(days * 2 - 1), to: isoDay(days) };

  const fetchReport = (r) =>
    isSuperAdmin
      ? api.get("/v1/admin/reports/sales", { ...r, restaurantId: target })
      : api.get(`/v1/restaurants/${target}/reports/sales`, r);

  const report = useQuery({
    queryKey: ["sales-report", isSuperAdmin, target, days],
    queryFn: () => fetchReport(range),
    enabled: isSuperAdmin || Boolean(target),
    placeholderData: keepPreviousData, // refetch keeps the previous render in place
  });

  const before = useQuery({
    queryKey: ["sales-report", isSuperAdmin, target, days, "previous"],
    queryFn: () => fetchReport(previous),
    enabled: isSuperAdmin || Boolean(target),
    placeholderData: keepPreviousData,
  });

  // how the orders placed in the same range ended up (delivered, cancelled, rejected, pending)
  const overview = useQuery({
    queryKey: ["orders-overview", isSuperAdmin, target, days, orderType],
    queryFn: () => {
      const q = { ...range, type: orderType };
      return isSuperAdmin
        ? api.get("/v1/admin/reports/orders-overview", { ...q, restaurantId: target })
        : api.get(`/v1/restaurants/${target}/reports/orders-overview`, q);
    },
    enabled: isSuperAdmin || Boolean(target),
    placeholderData: keepPreviousData,
  });

  const stock = useQuery({
    queryKey: ["stock-alerts", isSuperAdmin, target],
    queryFn: () =>
      isSuperAdmin
        ? api.get("/v1/admin/stock-alerts")
        : api.get(`/v1/restaurants/${target}/stock-alerts`),
    enabled: isSuperAdmin || Boolean(target),
  });

  const r = report.data?.report;
  const p = before.data?.report;
  const stale = report.isFetching && !report.isLoading;
  const net = r ? r.totals.subtotalPaise - r.totals.discountPaise : 0;
  const prevNet = p ? p.totals.subtotalPaise - p.totals.discountPaise : 0;
  const trend = {
    total: r && p ? change(r.totals.totalPaise, p.totals.totalPaise) : null,
    orders: r && p ? change(r.totals.orders, p.totals.orders) : null,
    net: r && p ? change(net, prevNet) : null,
    average: r && p ? change(r.totals.averageOrderPaise, p.totals.averageOrderPaise) : null,
  };
  const hasTrend = Object.values(trend).some((v) => v !== null);
  const greet = greeting(user?.email);

  return (
    <>
      <section className="relative isolate mb-4 flex items-center justify-between gap-3 overflow-hidden md:mb-6 md:min-h-[190px] md:rounded-[32px] md:bg-[#FFF3DC] md:px-9 md:py-4 md:dark:bg-card">
        <Corner className="right-0 top-0 h-[80%] w-[24%]" />
        <div className="min-w-0 flex-1">
          <p className="text-[16px] text-muted md:text-[18px]">{greet.part},</p>
          <h1 className="lean break-words text-[27px] font-extrabold leading-tight text-title md:text-[36px] xl:text-[44px]">
            {greet.name || "Admin"} <span aria-hidden="true">👋</span>
          </h1>
          <p className="mt-1 hidden text-[15px] text-muted md:block">
            Orders, restaurants, riders and money, all in one place.
          </p>
        </div>
        <Stand art="combo" className="hidden w-[230px] shrink-0 lg:block xl:mr-[18%]" />
      </section>

      <Waiting />

      {/* one filter row above all the charts; it scopes everything below */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs value={days} onChange={setDays} options={RANGES} />
        {isSuperAdmin ? (
          <div className="w-full sm:w-64">
            <Select
              aria-label="Restaurant"
              value={restaurantId}
              onChange={(e) => setRestaurantId(e.target.value)}
            >
              <option value="">All restaurants</option>
              {scope.restaurants.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </Select>
          </div>
        ) : null}
        <span className="flex items-center gap-2 text-[13px] font-bold text-muted">
          <Icon name="calendar" className="h-4 w-4 text-brand-600" />
          {shortDate(range.from)} – {shortDate(range.to)}
        </span>
      </div>

      {report.isError ? <Notice>{errorMessage(report.error)}</Notice> : null}
      {report.isLoading ? <p className="py-10 text-center text-sm text-muted">Loading…</p> : null}

      {r ? (
        <div style={{ opacity: stale ? 0.6 : 1, transition: "opacity 150ms" }}>
          {isSuperAdmin && r.totals.orders === 0 ? (
            <GettingStarted
              hasRestaurant={scope.restaurants.length > 0}
              currentId={scope.current?.id ?? null}
            />
          ) : null}

          <Kpis
            className="!mb-3"
            items={[
              {
                icon: "wallet",
                label: "Total collected",
                value: rupees(r.totals.totalPaise),
                delta: trend.total,
              },
              {
                icon: "bag",
                label: "Orders delivered",
                value: number(r.totals.orders),
                delta: trend.orders,
              },
              {
                icon: "trend",
                label: "Food sales",
                value: rupees(net),
                delta: trend.net,
              },
              {
                icon: "chart",
                label: "Average order",
                value: money(r.totals.averageOrderPaise),
                delta: trend.average,
              },
            ]}
          />
          <p className="mb-4 flex flex-wrap gap-x-5 gap-y-1 px-1 text-[13px] text-muted md:mb-6">
            {[
              ["Tax", money(r.totals.taxPaise)],
              ["Delivery fees", money(r.totals.deliveryFeePaise)],
              ["Discounts given", money(r.totals.discountPaise)],
              ["Cancelled or rejected", number(r.cancelled)],
            ].map(([label, value]) => (
              <span key={label}>
                {label} <b className="text-ink">{value}</b>
              </span>
            ))}
            {hasTrend ? (
              <span className="text-faint">
                % is against {shortDate(previous.from)} – {shortDate(previous.to)}
              </span>
            ) : null}
          </p>

          <div className="mb-5 grid grid-cols-[minmax(0,1fr)] gap-3 md:gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
            <Card title="Sales per day">
              {r.totals.orders === 0 ? (
                <div className="flex flex-col items-center gap-2 py-12 text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FFC21A] text-[#7C0909]">
                    <Icon name="chart" className="h-6 w-6" />
                  </span>
                  <div className="font-semibold text-ink">No sales in this period yet</div>
                  <p className="max-w-sm text-sm text-muted">
                    Delivered orders and in-store sales show up here as a daily graph. Try another
                    date range or place a test sale from POS.
                  </p>
                </div>
              ) : (
                <ColumnChart
                  height={300}
                  ariaLabel={`Daily total collected from ${shortDate(range.from)} to ${shortDate(range.to)}`}
                  data={r.daily.map((d) => ({
                    label: longDate(d.date),
                    short: shortDate(d.date),
                    value: d.totalPaise,
                  }))}
                  formatValue={(v) => money(v)}
                  formatAxis={(v) => moneyCompact(v)}
                />
              )}
            </Card>

            <Card
              title="Orders overview"
              actions={
                <div className="w-40">
                  <Select
                    aria-label="Order type"
                    value={orderType}
                    onChange={(e) => setOrderType(e.target.value)}
                  >
                    <option value="">All orders</option>
                    <option value="delivery">Delivery</option>
                    <option value="pos">In-store (POS)</option>
                  </Select>
                </div>
              }
            >
              {overview.isError ? (
                <Notice>{errorMessage(overview.error)}</Notice>
              ) : !overview.data ? (
                <Loading />
              ) : overview.data.overview.total === 0 ? (
                <Empty icon="orders">No orders were placed in this period.</Empty>
              ) : (
                <DonutChart
                  ariaLabel="Orders placed in this period, by how they ended up"
                  centerLabel="total orders"
                  formatValue={number}
                  rows={OUTCOMES.map((o) => ({
                    key: o.key,
                    label: o.label,
                    value: overview.data.overview.counts[o.key],
                    color: o.color,
                    detail: o.detail,
                  }))}
                />
              )}
            </Card>
          </div>

          {r.totals.orders > 0 ? (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:gap-5 lg:grid-cols-2">
              <Card title="Payment methods">
                <DonutChart
                  ariaLabel="Delivered orders by payment method"
                  centerLabel="delivered orders"
                  formatValue={number}
                  rows={r.byPayment.map((m) => ({
                    key: m.method,
                    label: PAYMENT_LABELS[m.method] ?? m.method,
                    value: m.orders,
                    color: PAYMENT_COLORS[m.method] ?? "var(--faint)",
                    detail: `${moneyCompact(m.totalPaise)} collected`,
                  }))}
                />
              </Card>
              <Card title="Top dishes">
                <HBarChart
                  ariaLabel="Top dishes by sales"
                  formatValue={moneyCompact}
                  rows={r.topItems.map((i) => ({
                    label: i.name,
                    value: i.totalPaise,
                    detail: `${number(i.quantity)} sold`,
                  }))}
                />
              </Card>
              {isSuperAdmin && !target ? (
                <Card title="Top restaurants" className="lg:col-span-2">
                  <HBarChart
                    ariaLabel="Top restaurants by sales"
                    formatValue={moneyCompact}
                    rows={r.topRestaurants.map((x) => ({
                      label: x.name,
                      image: scope.restaurants.find((y) => y.name === x.name)?.logoUrl ?? null,
                      value: x.totalPaise,
                      detail: `${number(x.orders)} orders`,
                    }))}
                  />
                </Card>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {stock.data?.items?.length ? (
        <Card title="Almost sold out" className="mt-5">
          <ul className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
            {stock.data.items.map((i) => (
              <li
                key={i.itemId}
                className="flex items-center gap-3 rounded-2xl border border-line bg-bg p-3"
              >
                <Avatar name={i.name} square />
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-bold leading-snug text-ink">{i.name}</p>
                  <p className="text-xs text-muted">{i.restaurantName}</p>
                </div>
                <span className="shrink-0 rounded-full bg-red-100 px-2.5 py-1 text-xs font-extrabold text-red-700 dark:bg-red-950 dark:text-red-300">
                  {i.stockQty === 0 ? "Sold out" : `${i.stockQty} left`}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}
