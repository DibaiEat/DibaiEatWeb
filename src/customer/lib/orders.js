import { distanceKm } from "@/shared/delivery";
import { labelInfo } from "@/customer/lib/addresses";
import { tidyPlace } from "@/customer/lib/town";
import { ACTIVE_STATUSES, etaLeft, kmText, metresText, rideRange } from "@/customer/lib/format";

/**
 * How an order's status maps onto the four-step tracker (Order Placed, Preparing, Out for Delivery,
 * Delivered). Only the real status decides this; nothing is guessed.
 */
export const TRACK_STEP = {
  placed: 0,
  accepted: 1,
  preparing: 1,
  ready: 1,
  driver_assigned: 1, // the food is still at the restaurant until the rider picks it up
  picked_up: 2,
  delivered: 3,
};

export const isClosed = (status) => status === "cancelled" || status === "rejected";

/** An online order that is not paid yet: the restaurant has not seen it, so nothing is on its way. */
export const isAwaitingPayment = (o) =>
  o.paymentMethod === "razorpay" && o.paymentStatus === "pending" && o.status === "placed";

/** The big heading of the tracking screen for each status. */
export const HEADLINE = {
  placed: "customer.orderPlacedSuccessfully",
  accepted: "customer.orderAccepted",
  preparing: "customer.yourFoodIsBeingPrepared",
  ready: "customer.readyForPickup",
  driver_assigned: "customer.deliveryPartnerAssigned",
  picked_up: "customer.onTheWay",
  delivered: "customer.orderDelivered",
  cancelled: "customer.orderCancelled",
  rejected: "customer.orderRejected",
};

/** The little caption under the highlighted step. */
export const STEP_NOTE = {
  accepted: "customer.accepted",
  preparing: "customer.inProgress",
  ready: "customer.ready",
  driver_assigned: "customer.partnerAssigned",
  picked_up: "customer.onTheWay2",
};

/** "Home, Dibai - 203393": the delivery-address snapshot of an order, short. `t` is the translator. */
export function addressLine(a, t) {
  if (!a) return "";
  const head = a.label ? t(labelInfo(a.label).title) : a.line1;
  return [head, tidyPlace(a.city)].filter(Boolean).join(", ") + (a.pincode ? ` \u2013 ${a.pincode}` : "");
}

/** The time the order entered a status, from its history (or null). */
export function timeOf(history, status) {
  const h = (history ?? []).find((x) => x.to === status);
  return h?.at ?? null;
}

/** A position older than this is not called live any more. */
const FRESH_MS = 3 * 60_000;

/**
 * Where the delivery partner is, in words the customer can use: straight-line distance to the address
 * and how long that ride usually takes. Null without a position; `live` is false when it is an old one.
 */
export function riderInfo(order, now = Date.now()) {
  const at = order?.delivery?.location;
  if (!Number.isFinite(at?.latitude) || !Number.isFinite(at?.longitude)) return null;
  const age = now - new Date(at.updatedAt).getTime();
  const home = order.deliveryAddress;
  const km =
    Number.isFinite(home?.latitude) && Number.isFinite(home?.longitude)
      ? distanceKm(at, home)
      : null;
  const live = Number.isFinite(age) && age < FRESH_MS;
  return {
    live,
    minutesOld: Number.isFinite(age) ? Math.max(0, Math.round(age / 60_000)) : null,
    km,
    // Only once the food is with the rider is the ride to the customer what is left.
    eta: live && km !== null && order.status === "picked_up" ? rideRange(km) : null,
    mapUrl: `https://www.google.com/maps/search/?api=1&query=${at.latitude},${at.longitude}`,
  };
}

/** After this long without an answer from the restaurant, a delivery time would only be a guess. */
const ANSWER_MINUTES = 10;

const minutesSince = (iso, now) => (iso ? (now - Date.parse(iso)) / 60_000 : 0);

/** The restaurant has had the order for a while and has not accepted it yet. */
export const isUnanswered = (order, now = Date.now()) =>
  order.status === "placed" &&
  !isAwaitingPayment(order) &&
  minutesSince(order.placedAt, now) > ANSWER_MINUTES;

/**
 * The delivery estimate of an order, the same on every screen. Once the rider has the food only the ride
 * is left (from the live position when there is one); before that it is cooking time plus the ride,
 * minus the time that has already gone by.
 */
export function orderEta(order, now = Date.now()) {
  if (!ACTIVE_STATUSES.includes(order.status) || isAwaitingPayment(order)) return null;
  if (isUnanswered(order, now)) return null;
  const km = Number.isFinite(order.distanceM) ? order.distanceM / 1000 : undefined;
  if (order.status === "picked_up") return riderInfo(order, now)?.eta ?? rideRange(km);
  const cooked = order.status === "ready" || order.status === "driver_assigned";
  const minutesGone = minutesSince(order.placedAt, now);
  return etaLeft(order.restaurant?.avgPrepMinutes, km, cooked ? Infinity : minutesGone);
}

/** "350 m" / "1.4 km" */
export const distanceText = (km) =>
  km < 1 ? metresText(Math.max(50, Math.round((km * 1000) / 50) * 50)) : kmText(km.toFixed(1));

const hasPoint = (p) => Number.isFinite(p?.latitude) && Number.isFinite(p?.longitude);

/** What the tracking map shows: the restaurant, the delivery address and, once known, the rider. */
export function mapPoints(order, t) {
  const at = (id, p, label) =>
    hasPoint(p) ? [{ id, kind: id, latitude: p.latitude, longitude: p.longitude, label }] : [];
  return [
    ...at("restaurant", order.restaurant, order.restaurant?.name),
    ...at("home", order.deliveryAddress, t("customer.yourAddress")),
    ...at("rider", order.delivery?.location, t("customer.yourDeliveryPartner")),
  ];
}
