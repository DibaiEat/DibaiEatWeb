"use client";

import { useT } from "@/core/i18n";
import { PageTitle } from "@/core/dash";
import { dateLocale } from "@/core/format";
import { Panel } from "@/core/partner-ui";
import { Ionicons } from "@/native/icons";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ScrollView } from "@/native";
import { getHistory } from "@/driver/api/endpoints";
import { Button, EmptyState, ErrorState, Loading, Screen } from "@/driver/components/ui";
import { formatMoney } from "@/driver/lib/format";

const PAGE = 20;
const clock = (iso) =>
  new Date(iso).toLocaleTimeString(dateLocale(), { hour: "numeric", minute: "2-digit" });
const dayOf = (iso) => new Date(iso).toDateString();

/** The list as it came (newest first), cut into days. */
function byDay(orders) {
  const days = [];
  for (const o of orders) {
    const day = dayOf(o.deliveredAt);
    if (days.at(-1)?.day !== day) days.push({ day, at: o.deliveredAt, orders: [] });
    days.at(-1).orders.push(o);
  }
  return days;
}

function Past({ order: o }) {
  const t = useT();
  return (
    <Panel className="h-full !flex-row items-center !p-3.5 lg:!p-4">
      <span className="mr-3.5 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-green-50">
        <Ionicons name="bag-check-outline" size={24} color="#15803D" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="break-words text-[15px] font-extrabold leading-snug text-ink-900 lg:text-[16px]">
          {o.restaurant?.name}
        </p>
        <p className="text-[13px] leading-snug text-ink-500">
          #{o.orderNumber} · {clock(o.deliveredAt)}{" "}
          <span className="whitespace-nowrap">
            · {t("partner.kilometres", { km: (o.distanceM / 1000).toFixed(1) })}
          </span>
        </p>
        <p
          className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-[12px] font-bold ${o.collectPaise > 0 ? "bg-[#FFF3DC] text-[#7A4B00]" : "bg-green-100 text-green-800"}`}
        >
          {o.collectPaise > 0
            ? t("partner.cashAmount", { amount: formatMoney(o.collectPaise) })
            : t("partner.paidOnline")}
        </p>
      </div>
      <p className="ml-3 shrink-0 text-[18px] font-extrabold text-ink-900">
        {formatMoney(o.deliveryFeePaise)}
      </p>
    </Panel>
  );
}

export default function History() {
  const t = useT();
  const history = useInfiniteQuery({
    queryKey: ["history"],
    initialPageParam: undefined,
    queryFn: ({ pageParam }) => getHistory({ limit: PAGE, before: pageParam }),
    getNextPageParam: (last) =>
      last.orders.length === PAGE ? last.orders[last.orders.length - 1].deliveredAt : undefined,
  });

  if (history.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (history.isError)
    return (
      <Screen>
        <ErrorState error={history.error} onRetry={history.refetch} />
      </Screen>
    );

  const orders = history.data.pages.flatMap((p) => p.orders);
  return (
    <Screen wide>
      <PageTitle title={t("customer.myOrders")} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        {orders.length === 0 ? (
          <Panel className="mb-6 flex-1 justify-center">
            <EmptyState
              art="bag"
              title={t("partner.noDeliveriesYet")}
              message={t("partner.completedDeliveriesShowUpHere")}
            />
          </Panel>
        ) : (
          byDay(orders).map((d) => (
            <section key={d.day} className="mb-5">
              <h2 className="lean mb-2.5 text-[18px] font-extrabold text-[#2A0F0A] lg:text-[21px]">
                {d.day === new Date().toDateString()
                  ? t("partner.today")
                  : new Date(d.at).toLocaleDateString(dateLocale(), {
                      weekday: "short",
                      day: "numeric",
                      month: "long",
                    })}
              </h2>
              <div className="grid gap-2.5 lg:grid-cols-2 lg:gap-4 2xl:grid-cols-3">
                {d.orders.map((o) => (
                  <Past key={o.id} order={o} />
                ))}
              </div>
            </section>
          ))
        )}
        {history.hasNextPage ? (
          <div className="mx-auto flex w-full max-w-[320px] flex-col">
            <Button
              title={t("partner.loadMore")}
              variant="secondary"
              loading={history.isFetchingNextPage}
              onPress={() => history.fetchNextPage()}
            />
          </div>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
