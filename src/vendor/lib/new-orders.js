/** Ids of the orders that still wait for the restaurant to accept or reject them. */
export const pendingIds = (orders = []) =>
  orders.filter((o) => o.status === "placed").map((o) => o.id);

/**
 * Did an order arrive that was not there last time? `seen` is null until the first load, so the
 * orders that were already waiting when the app opened do not count as new.
 */
export const hasNewOrder = (seen, ids) => seen !== null && ids.some((id) => !seen.has(id));
