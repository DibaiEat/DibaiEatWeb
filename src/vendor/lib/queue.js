/** The three piles of the kitchen: what must be answered, what is being cooked, what waits for the rider. */
export const GROUPS = {
  new: ["placed"],
  preparing: ["accepted", "preparing"],
  ready: ["ready", "driver_assigned", "picked_up"],
};
const ORDER = Object.keys(GROUPS);

/** "new" | "preparing" | "ready", or null once the order is over. */
export const groupOf = (order) => ORDER.find((g) => GROUPS[g].includes(order.status)) ?? null;

/** Open orders with the most urgent first: new, then in the kitchen, then ready; the oldest first in each. */
export function sortQueue(orders = []) {
  return orders
    .filter((o) => groupOf(o))
    .sort(
      (a, b) =>
        ORDER.indexOf(groupOf(a)) - ORDER.indexOf(groupOf(b)) ||
        new Date(a.placedAt) - new Date(b.placedAt),
    );
}

/** Does the order fit what was typed: its number, a dish on it or the customer's name? */
export function matchesOrder(order, search) {
  const words = search.trim().replace(/^#/, "").toLowerCase();
  if (!words) return true;
  return [
    order.orderNumber,
    order.deliveryAddress?.contactName,
    ...(order.items ?? []).map((i) => i.name),
  ].some((text) => text?.toLowerCase().includes(words));
}

/** A new order that has been waiting this long is shown in red. */
export const LATE_AFTER_MIN = 5;
export const isLate = (order, now = Date.now()) =>
  order.status === "placed" && now - new Date(order.placedAt).getTime() >= LATE_AFTER_MIN * 60_000;
