import { distanceKm } from "@/shared/delivery";
import { Linking } from "@/native";

const PHONE = /^\+[1-9]\d{6,14}$/;

/** Opens the phone dialer, only for a well-formed international number. */
export function callNumber(phone) {
  if (typeof phone === "string" && PHONE.test(phone)) Linking.openURL(`tel:${phone}`);
}

/**
 * Opens turn-by-turn directions in the maps app. Coordinates are validated as numbers so nothing
 * user-supplied can end up in the URL.
 */
export function openDirections(latitude, longitude) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
  Linking.openURL(
    `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}&travelmode=driving`,
  );
}

/** Straight-line distance in km between two {latitude, longitude} points, or null if either is invalid. */
export function straightKm(a, b) {
  const nums = [a?.latitude, a?.longitude, b?.latitude, b?.longitude];
  return nums.every(Number.isFinite) ? distanceKm(a, b) : null;
}
