import { etaMinutes } from "@/customer/lib/format";

/**
 * The ways Explore groups the restaurants near you. Everything is worked out from real fields of the
 * nearby list (rating, distance, created date, menu facts); nothing is made up. Each collection
 * keeps some restaurants (`keep`) and orders them (`sort`).
 */
const rated = (r) => r.rating !== null && r.rating !== undefined && r.ratingCount > 0;
const byDesc = (f) => (a, b) => f(b) - f(a);
const time = (r) => (r.createdAt ? Date.parse(r.createdAt) || 0 : 0);

export const COLLECTIONS = {
  all: { title: "customer.allRestaurants", keep: () => true, sort: () => 0 },
  top: {
    title: "customer.topRated",
    keep: rated,
    sort: (a, b) => b.rating - a.rating || b.ratingCount - a.ratingCount,
  },
  nearest: {
    title: "customer.nearest",
    keep: () => true,
    sort: (a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity),
  },
  fast: {
    title: "customer.fastDelivery",
    keep: (r) => etaMinutes(r.avgPrepMinutes, r.distanceKm) !== null,
    sort: (a, b) =>
      etaMinutes(a.avgPrepMinutes, a.distanceKm) - etaMinutes(b.avgPrepMinutes, b.distanceKm),
  },
  offers: { title: "customer.offers2", keep: (r) => r.hasOffers === true, sort: () => 0 },
  veg: { title: "customer.pureVeg", keep: (r) => r.isPureVeg === true, sort: () => 0 },
  loved: {
    title: "customer.mostLoved",
    keep: rated,
    sort: (a, b) => b.ratingCount - a.ratingCount || b.rating - a.rating,
  },
  new: { title: "customer.newlyAdded", keep: () => true, sort: byDesc(time) },
  budget: {
    title: "customer.budgetFriendly",
    keep: (r) => Number.isFinite(r.avgPricePaise),
    sort: (a, b) => a.avgPricePaise - b.avgPricePaise,
  },
};

/** The restaurants of one collection, in its order (a stable sort, so ties keep the nearby order). */
export function applyCollection(key, restaurants) {
  const c = COLLECTIONS[key] ?? COLLECTIONS.all;
  return restaurants
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => c.keep(r))
    .sort((a, b) => c.sort(a.r, b.r) || a.i - b.i)
    .map(({ r }) => r);
}

/** The orders of the "Sort by" menu. Ties keep the nearby order; restaurants without the fact go last. */
export const SORTS = {
  popular: {
    label: "customer.popular",
    // most ordered nearby first (from the server), then the most rated
    sort: (a, b) =>
      (a.popularRank ?? Infinity) - (b.popularRank ?? Infinity) ||
      (b.ratingCount ?? 0) - (a.ratingCount ?? 0),
  },
  rating: {
    label: "customer.rating",
    sort: (a, b) => (rated(b) ? b.rating : -1) - (rated(a) ? a.rating : -1),
  },
  distance: {
    label: "customer.distance",
    sort: (a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity),
  },
  time: {
    label: "customer.deliveryTime",
    sort: (a, b) =>
      (etaMinutes(a.avgPrepMinutes, a.distanceKm) ?? Infinity) -
      (etaMinutes(b.avgPrepMinutes, b.distanceKm) ?? Infinity),
  },
  price: {
    label: "customer.priceLowToHigh",
    sort: (a, b) => (a.avgPricePaise ?? Infinity) - (b.avgPricePaise ?? Infinity),
  },
};

export function sortRestaurants(key, restaurants) {
  const s = SORTS[key] ?? SORTS.popular;
  return restaurants
    .map((r, i) => ({ r, i }))
    .sort((a, b) => s.sort(a.r, b.r) || a.i - b.i)
    .map(({ r }) => r);
}

/** Restaurants whose name or cuisines contain what was typed (case and spaces ignored). */
export function matchesText(restaurant, text) {
  const t = text.trim().toLowerCase();
  if (!t) return true;
  return [restaurant.name, ...(restaurant.cuisines ?? [])].some((v) =>
    String(v ?? "")
      .toLowerCase()
      .includes(t),
  );
}
