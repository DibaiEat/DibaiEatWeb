import { distanceKm } from "@/shared/delivery";
import { tidyPlace } from "@/customer/lib/town";

/** How each stored address label is shown. "Office" is the stored value `work`. */
export const LABEL_INFO = {
  home: { title: "tabs.home", icon: "home-outline" },
  college: { title: "customer.college", icon: "school-outline" },
  work: { title: "customer.office", icon: "briefcase-outline" },
  other: { title: "customer.other", icon: "location-outline" },
};

export const labelInfo = (label) => LABEL_INFO[label] ?? LABEL_INFO.other;

/** "H.No. 12, Near Bus Stand, Dibai – 203393" */
export function formatAddress(a) {
  const text = [a.line2, a.line1, tidyPlace(a.city)].filter(Boolean).join(", ");
  return a.pincode ? `${text} \u2013 ${a.pincode}` : text;
}

/** A phone this close to a saved address is taken to be at that address. */
const AT_ADDRESS_KM = 0.2;

/**
 * The saved address in use, the same on Home and in the cart: the one the person picked, else the one
 * the phone is at right now. Null when neither applies (then the live location or the default counts).
 * @param {object[]} list saved addresses
 * @param {string | null} pickedId
 * @param {{ lat: number, lng: number } | null} coords the phone's location, when known
 */
export function activeAddress(list, pickedId, coords) {
  const picked = list.find((a) => a.id === pickedId);
  if (picked) return picked;
  if (!coords) return null;
  const here = { latitude: coords.lat, longitude: coords.lng };
  return (
    list
      .filter((a) => Number.isFinite(a.latitude) && Number.isFinite(a.longitude))
      .map((a) => ({ a, km: distanceKm(here, a) }))
      .filter(({ km }) => km <= AT_ADDRESS_KM)
      .sort((x, y) => x.km - y.km)[0]?.a ?? null
  );
}

export const defaultAddress = (list) => list.find((a) => a.isDefault) ?? list[0] ?? null;
