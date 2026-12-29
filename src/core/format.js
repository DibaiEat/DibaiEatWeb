/** How dates and units are written. English follows the phone's own region. */
const ENGLISH_FORMAT = { locale: undefined, km: "km", m: "m", min: "min" };
let current = ENGLISH_FORMAT;
const formats = new WeakMap(); // translator -> its format

/** Called by the language store whenever the language changes. `t` gives the names of the units. */
export function setFormatLanguage(code, t) {
  current =
    code === "en"
      ? ENGLISH_FORMAT
      : { locale: code, km: t("unit.km"), m: t("unit.m"), min: t("unit.min") };
  formats.set(t, current);
}

/**
 * Write dates and units in the language of this translator. Every component asks for it while it
 * renders: parts of a page that React takes over a moment later still start in the English the server
 * wrote, even when the visitor's own language is already active elsewhere.
 */
export function formatLike(t) {
  current = formats.get(t) ?? current;
}

/** The locale for a date in the app's language. English dates are written as in India: 30 Dec, 2:51 pm. */
export const dateLocale = (fallback = "en-IN") => current.locale ?? fallback;

/** "1.4 km" */
export const kmText = (km) => `${km} ${current.km}`;
/** "350 m" */
export const metresText = (m) => `${m} ${current.m}`;
/** "25 min" */
export const minutesText = (min) => `${min} ${current.min}`;

/** Money arrives from the API as integer paise. Display only: never used to compute prices. */
export function formatMoney(paise, currency) {
  const symbol = currency?.symbol ?? "₹";
  if (!Number.isFinite(paise)) return `${symbol}0`;
  const [whole, decimals] = (Math.abs(paise) / 100).toFixed(2).split(".");
  // Indian grouping: 1,000 / 10,000 / 1,00,000
  const grouped = whole.replace(/(\d)(?=(\d\d)+\d$)/g, "$1,");
  return `${paise < 0 ? "-" : ""}${symbol}${grouped}${decimals === "00" ? "" : `.${decimals}`}`;
}

export const STATUS_LABELS = {
  placed: "Order placed",
  accepted: "Accepted by restaurant",
  rejected: "Rejected by restaurant",
  preparing: "Being prepared",
  ready: "Ready for pickup",
  driver_assigned: "Delivery partner assigned",
  picked_up: "On the way",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

/** The rider's vehicle, as a translated word (an unknown type is shown as it is). */
const VEHICLES = {
  bike: "partner.bike",
  scooter: "partner.scooter",
  bicycle: "partner.bicycle",
  car: "partner.car",
};
export const vehicleText = (type, t) => (VEHICLES[type] ? t(VEHICLES[type]) : type);

export const ACTIVE_STATUSES = [
  "placed",
  "accepted",
  "preparing",
  "ready",
  "driver_assigned",
  "picked_up",
];
export const CANCELLABLE_STATUSES = ["placed", "accepted"];

export function formatDateTime(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleString(dateLocale(), {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      });
}

/**
 * A review count as it is shown on a card: exact while small, then rounded DOWN so the "+" is true:
 * 7 -> "7", 123 -> "120+", 1260 -> "1.2k+". Nothing is invented.
 */
export function ratingCountLabel(count) {
  const n = Math.floor(Number(count));
  if (!Number.isFinite(n) || n < 1) return "";
  if (n < 10) return String(n);
  if (n < 1000) return `${Math.floor(n / 10) * 10}+`;
  return `${Math.floor(n / 100) / 10}k+`;
}

/** Rough minutes per km on a delivery ride; used only for the "25-35 min" estimate on cards. */
const MINUTES_PER_KM = 3;

/**
 * An estimated delivery window, "25-35 min": the restaurant's own average prep time plus riding time
 * for the distance, rounded to 5 minutes, shown as a 10 minute window. Null when the restaurant has no
 * prep time set (then the card shows no time at all).
 */
export function etaRange(avgPrepMinutes, distanceKm) {
  if (!Number.isFinite(avgPrepMinutes) || avgPrepMinutes < 1) return null;
  const ride = Number.isFinite(distanceKm) ? Math.ceil(distanceKm * MINUTES_PER_KM) : 0;
  const low = Math.round((avgPrepMinutes + ride) / 5) * 5;
  return minutesText(`${low}\u2013${low + 10}`);
}

/** What is left of the ride once the rider has the food: "5\u201310 min" for a short way. */
export function rideRange(distanceKm) {
  if (!Number.isFinite(distanceKm)) return null;
  const low = Math.max(5, Math.round((distanceKm * MINUTES_PER_KM) / 5) * 5);
  return minutesText(`${low}\u2013${low + 5}`);
}

/**
 * What is left of the "25-35 min" estimate once `minutesGone` have passed. It never drops below the
 * ride itself: the food still has to be brought. Null when the restaurant has no prep time set.
 */
export function etaLeft(avgPrepMinutes, distanceKm, minutesGone) {
  if (!Number.isFinite(avgPrepMinutes) || avgPrepMinutes < 1) return null;
  const ride = Number.isFinite(distanceKm) ? Math.ceil(distanceKm * MINUTES_PER_KM) : 0;
  const left = Math.max(ride + 5, avgPrepMinutes + ride - Math.max(0, minutesGone || 0));
  const low = Math.max(5, Math.round(left / 5) * 5);
  return minutesText(`${low}\u2013${low + 10}`);
}

/** The low end of the estimated delivery window in minutes (the "25" of "25-35 min"); null if unknown. */
export function etaMinutes(avgPrepMinutes, distanceKm) {
  if (!Number.isFinite(avgPrepMinutes) || avgPrepMinutes < 1) return null;
  const ride = Number.isFinite(distanceKm) ? Math.ceil(distanceKm * MINUTES_PER_KM) : 0;
  return Math.round((avgPrepMinutes + ride) / 5) * 5;
}

/**
 * "About what two people spend": twice the average dish price on the restaurant's menu, rounded to the
 * nearest 10 rupees, in paise. It is an estimate from real menu prices; null when there are no prices.
 */
export function costForTwoPaise(avgPricePaise) {
  if (!Number.isFinite(avgPricePaise) || avgPricePaise <= 0) return null;
  return Math.max(1000, Math.round((avgPricePaise * 2) / 1000) * 1000);
}
