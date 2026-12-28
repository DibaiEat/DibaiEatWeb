import { formatMoney } from "@/customer/lib/format";

/** The big label on a coupon's left side: "FLAT ₹100 OFF" or "UP TO 15% OFF". `top` and `bottom` are string keys. */
export function couponBadge(c) {
  return c.discountType === "percent"
    ? { top: "customer.upTo", big: `${c.value}%`, bottom: "customer.off" }
    : { top: "customer.flat", big: formatMoney(c.value), bottom: "customer.off" };
}

/** One honest sentence built from the coupon's own fields, e.g. "Get 15% OFF up to ₹150 on orders above ₹299". */
export function couponText(c, t) {
  const amount = formatMoney(c.value);
  const max = c.maxDiscountPaise ? formatMoney(c.maxDiscountPaise) : null;
  const min = c.minOrderPaise > 0 ? formatMoney(c.minOrderPaise) : null;
  const percent = c.value;
  if (c.discountType === "percent") {
    if (max && min) return t("customer.getPercentPercentOffUpTo", { percent, max, min });
    if (max) return t("customer.getPercentPercentOffUpTo2", { percent, max });
    if (min) return t("customer.getPercentPercentOffOnOrders", { percent, min });
    return t("customer.getPercentPercentOff", { percent });
  }
  return min
    ? t("customer.getAmountOffOnOrdersAbove", { amount, min })
    : t("customer.getAmountOff", { amount });
}

/** The headline number for the banner: the best percent among the coupons, else the best flat amount. */
export function bestOffer(coupons) {
  const pct = Math.max(
    0,
    ...coupons.filter((c) => c.discountType === "percent").map((c) => c.value),
  );
  if (pct > 0) return { big: `${pct}%` };
  const flat = Math.max(0, ...coupons.filter((c) => c.discountType === "flat").map((c) => c.value));
  return flat > 0 ? { big: formatMoney(flat) } : null;
}
