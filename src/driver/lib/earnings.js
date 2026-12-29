/** The rider's days in the shape that the chart and `sumDays` understand; [] while there are none. */
export const chartDays = (daily = []) =>
  daily.map((d) => ({ date: d.date, orders: d.deliveries, totalPaise: d.feePaise }));

/** "1 delivery", "5 deliveries". */
export const countDeliveries = (t, n) =>
  n === 1 ? t("partner.oneDelivery") : t("partner.deliveriesCount", { count: n });
