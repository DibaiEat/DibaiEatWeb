"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useT } from "@/core/i18n";
import { Link } from "@/native/router";
import { RefreshControl, ScrollView, Text, View } from "@/native";
import { getMenu, getSettlement, getSettlementOrders } from "@/vendor/api/endpoints";
import { BestSellers, Card, Kpi, PageTitle, Pills, SalesChart } from "@/vendor/components/dash";
import { restaurantGate } from "@/vendor/components/gate";
import { Button, EmptyState, ErrorState, Loading, Screen } from "@/vendor/components/ui";
import { BRAND, OwedPanel } from "@/vendor/components/vendor-ui";
import { formatDateTime, formatMoney } from "@/vendor/lib/format";
import { growthPercent, lastDays, seesMoney, sumDays, useSales } from "@/vendor/lib/sales";
import { useRestaurant } from "@/vendor/state/restaurant";

const PERIODS = {
  today: { label: "partner.today", days: 1, title: "partner.today" },
  week: { label: "partner.week", days: 7, title: "partner.last7Days" },
  month: { label: "partner.month", days: 30, title: "partner.last30Days" },
};
const METHOD = {
  cod: "subs.cod",
  razorpay: "customer.online",
  wallet: "customer.wallet",
  pos_cash: "partner.inStoreCash",
  pos_upi: "partner.inStoreUpi",
};

function Line({ label, value, bold }) {
  return (
    <View className="flex-row items-center justify-between py-1.5">
      <Text
        className={`flex-1 pr-3 text-[15px] ${bold ? "font-extrabold text-ink-900" : "text-ink-700"}`}
      >
        {label}
      </Text>
      <Text
        className={`text-[15px] ${bold ? "font-extrabold text-ink-900" : "font-semibold text-ink-900"}`}
      >
        {value}
      </Text>
    </View>
  );
}

/** How the money came in: one bar per way of paying, as a share of all sales. */
function Payments({ byPayment, totalPaise }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-4">
      {byPayment.map((m) => {
        const share = totalPaise > 0 ? Math.round((m.totalPaise * 100) / totalPaise) : 0;
        return (
          <div key={m.method}>
            <div className="flex items-baseline justify-between gap-3 text-[14px]">
              <p className="font-bold text-ink-900">
                {METHOD[m.method] ? t(METHOD[m.method]) : m.method}{" "}
                <span className="font-normal text-ink-500">({m.orders})</span>
              </p>
              <p className="shrink-0 font-bold text-ink-900">
                {formatMoney(m.totalPaise)}{" "}
                <span className="font-normal text-ink-500">· {share}%</span>
              </p>
            </div>
            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-ink-100">
              <div
                className="h-full rounded-full bg-[#F28C28]"
                style={{ width: `${Math.max(2, share)}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

const PAGE = 10;

/** Order by order: what the food cost, what DEat kept, and what the restaurant earned. */
function CommissionPerOrder({ restaurantId }) {
  const t = useT();
  const list = useInfiniteQuery({
    queryKey: ["settlement", restaurantId, "orders"],
    initialPageParam: undefined,
    queryFn: ({ pageParam }) =>
      getSettlementOrders(restaurantId, { limit: PAGE, before: pageParam }),
    getNextPageParam: (last) => (last.orders.length === PAGE ? last.orders.at(-1).at : undefined),
  });
  const orders = list.data?.pages.flatMap((p) => p.orders) ?? [];
  const cell = "sm:w-[130px] sm:shrink-0 sm:text-right";
  return (
    <Card title={t("partner.commissionPerOrder")}>
      {list.isLoading ? (
        <Loading />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={list.refetch} />
      ) : orders.length === 0 ? (
        <Text className="py-6 text-center text-ink-500">{t("partner.noSalesYet")}</Text>
      ) : (
        <ul>
          {orders.map((o) => (
            <li key={o.id} className="border-b border-ink-100 last:border-0">
              <Link
                href={{ pathname: "/order/[id]", params: { id: o.id, restaurantId } }}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-4"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-extrabold text-ink-900">#{o.orderNumber}</p>
                  <p className="text-[13px] text-ink-500">{formatDateTime(o.at)}</p>
                </div>
                <dl className="grid grid-cols-3 gap-2 text-[14px] sm:flex sm:gap-4">
                  <div className={cell}>
                    <dt className="text-[12px] text-ink-500">{t("partner.foodSold")}</dt>
                    <dd className="font-semibold text-ink-900">{formatMoney(o.salesPaise)}</dd>
                  </div>
                  <div className={cell}>
                    <dt className="text-[12px] text-ink-500">
                      {t("partner.commissionShort", { value: o.commissionBps / 100 })}
                    </dt>
                    <dd className="font-semibold text-brand-700">
                      − {formatMoney(o.commissionPaise)}
                    </dd>
                  </div>
                  <div className={`text-right ${cell}`}>
                    <dt className="text-[12px] text-ink-500">{t("partner.youGet")}</dt>
                    <dd className="font-extrabold text-green-800">{formatMoney(o.earnedPaise)}</dd>
                  </div>
                </dl>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {list.hasNextPage ? (
        <div className="mx-auto mt-3 flex w-full max-w-[320px] flex-col">
          <Button
            title={t("partner.loadMore")}
            variant="secondary"
            loading={list.isFetchingNextPage}
            onPress={() => list.fetchNextPage()}
          />
        </div>
      ) : null}
    </Card>
  );
}

export default function Earnings() {
  const t = useT();
  const mine = useRestaurant();
  const { restaurant } = mine;
  const restaurantId = restaurant?.id;
  const owner = seesMoney(restaurant);
  const [period, setPeriod] = useState("week");
  const { days, title } = PERIODS[period];

  const sales = useSales(restaurant);
  const daily = sales.data?.report?.daily ?? [];
  const full = period === "month";
  // The breakdown of a shorter period is a report of its own: the month's one cannot be split by day.
  const range = full ? null : lastDays(daily, days);
  const part = useSales(range ? restaurant : null, range);
  const owed = useQuery({
    queryKey: ["settlement", restaurantId],
    queryFn: () => getSettlement(restaurantId),
    enabled: owner,
    refetchInterval: 60_000,
  });
  const menu = useQuery({
    queryKey: ["menu", restaurantId],
    queryFn: () => getMenu(restaurantId),
    enabled: owner,
  });

  const gate = restaurantGate(mine);
  if (gate) return gate;
  if (!owner)
    return (
      <Screen>
        <PageTitle title={t("partner.earnings")} />
        <EmptyState title={t("partner.onlyOwnerSeesSales")} />
      </Screen>
    );
  if (sales.isLoading || sales.isError)
    return (
      <Screen>
        {sales.isLoading ? <Loading /> : <ErrorState error={sales.error} onRetry={sales.refetch} />}
      </Screen>
    );

  const now = sumDays(daily, days);
  const before = sumDays(daily, days, days);
  // Compare with the period just before, only when we have that many days of data. Today is not over yet,
  // so it is not compared with a whole day.
  const compare = before.days === days && days > 1;
  const each = (s) => (s.orders ? Math.round(s.totalPaise / s.orders) : 0);
  const details = full ? sales : part;
  const report = details.data?.report;
  const sum = report?.totals;

  return (
    <Screen wide>
      <PageTitle title={t("partner.earnings")}>
        <Pills
          value={period}
          onChange={setPeriod}
          options={Object.entries(PERIODS).map(([key, p]) => ({ key, label: t(p.label) }))}
        />
      </PageTitle>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={sales.isRefetching}
            onRefresh={() => {
              sales.refetch();
              owed.refetch();
              if (range) part.refetch();
            }}
            tintColor={BRAND}
          />
        }
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <div className="mb-3 grid grid-cols-2 gap-3 lg:mb-5 lg:grid-cols-4 lg:gap-5">
          <Kpi
            icon="cash-outline"
            value={formatMoney(now.totalPaise)}
            label={t("partner.customersPaid")}
            sub={t(title)}
            delta={compare ? growthPercent(now.totalPaise, before.totalPaise) : null}
          />
          <Kpi
            icon="bag-check-outline"
            value={String(now.orders)}
            label={t("partner.ordersDelivered")}
            delta={compare ? growthPercent(now.orders, before.orders) : null}
          />
          <Kpi
            icon="receipt-outline"
            value={now.orders ? formatMoney(each(now)) : "—"}
            label={t("partner.averageOrder")}
            delta={compare && now.orders ? growthPercent(each(now), each(before)) : null}
          />
          <Kpi
            icon="wallet-outline"
            value={owed.data ? formatMoney(owed.data.duePaise) : "—"}
            label={t("partner.deatOwesYou")}
          />
        </div>

        <div className="lg:mb-5 lg:grid lg:grid-cols-[1.7fr_1fr] lg:items-stretch lg:gap-5">
          <Card
            title={t("partner.paidPerDay")}
            right={
              <Text className="text-[13px] text-ink-500">
                {t(full ? "partner.last30Days" : "partner.last7Days")}
              </Text>
            }
          >
            <SalesChart
              key={full}
              days={daily.slice(full ? -30 : -7)}
              className="h-[210px] lg:h-[290px]"
            />
          </Card>
          <div>
            {owed.isError ? (
              <Text className="mb-3 rounded-xl bg-red-50 p-3 text-[13px] text-red-700">
                {t("partner.couldNotLoadWhatDeatOwes")}
              </Text>
            ) : null}
            {owed.data ? (
              <OwedPanel duePaise={owed.data.duePaise} payouts={owed.data.payouts}>
                <View className="mt-2">
                  <Line
                    label={t("partner.foodSoldThroughDeat")}
                    value={formatMoney(owed.data.salesPaise)}
                  />
                  <Line
                    label={t("partner.deatCommissionNow", {
                      value: owed.data.commissionBps / 100,
                    })}
                    value={`− ${formatMoney(owed.data.commissionPaise)}`}
                  />
                  <Line
                    label={t("partner.alreadyPaidToYou")}
                    value={`− ${formatMoney(owed.data.paidPaise)}`}
                  />
                </View>
              </OwedPanel>
            ) : null}
            <Text className="mb-3 px-1 text-[12px] text-ink-500 lg:mb-0">
              {t("partner.salesCountDeliveredOrdersOnlyTax")}
            </Text>
          </div>
        </div>

        <div className="lg:mb-5">
          <CommissionPerOrder restaurantId={restaurantId} />
        </div>

        {details.isLoading ? (
          <Loading />
        ) : details.isError ? (
          <ErrorState error={details.error} onRetry={details.refetch} />
        ) : report ? (
          <div className="lg:grid lg:grid-cols-3 lg:items-stretch lg:gap-5">
            <Card title={t("partner.bestSellingDishes")}>
              <BestSellers items={report.topItems} menuItems={menu.data?.items} />
            </Card>
            <Card title={t("partner.howCustomersPaid")}>
              {report.byPayment?.length ? (
                <Payments byPayment={report.byPayment} totalPaise={sum.totalPaise} />
              ) : (
                <Text className="py-6 text-center text-ink-500">{t("partner.noSalesYet")}</Text>
              )}
            </Card>
            <Card title={t("partner.breakdown")}>
              <Line label={t("customer.items")} value={formatMoney(sum.subtotalPaise)} />
              {sum.discountPaise > 0 ? (
                <Line
                  label={t("partner.discountsGiven")}
                  value={`− ${formatMoney(sum.discountPaise)}`}
                />
              ) : null}
              <Line label={t("partner.tax")} value={formatMoney(sum.taxPaise)} />
              <Line label={t("partner.deliveryFees")} value={formatMoney(sum.deliveryFeePaise)} />
              <View className="my-1 h-px bg-ink-100" />
              <Line label={t("partner.totalCollected")} value={formatMoney(sum.totalPaise)} bold />
              {report.cancelled > 0 ? (
                <Text className="mt-1 text-[12px] text-ink-500">
                  {t("partner.cancelledOrRejectedInThisPeriod", { cancelled: report.cancelled })}
                </Text>
              ) : null}
            </Card>
          </div>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
