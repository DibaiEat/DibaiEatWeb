const EARTH_RADIUS_KM = 6371.0088;
const toRad = (deg) => (deg * Math.PI) / 180;

/**
 * Great-circle distance between two points in kilometres (haversine).
 * @param {{ latitude: number, longitude: number }} a
 * @param {{ latitude: number, longitude: number }} b
 */
export function distanceKm(a, b) {
  for (const n of [a.latitude, a.longitude, b.latitude, b.longitude]) {
    if (!Number.isFinite(n)) throw new RangeError("Invalid coordinates");
  }
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * @typedef {{
 *   mode: "fixed" | "distance" | "flexible",
 *   fixedPaise: number, basePaise: number, perKmPaise: number, freeKm: number, maxKm: number,
 *   tiers: { uptoKm: number, feePaise: number }[]
 * }} DeliveryRule  (all money in paise; configured by the admin, read from app_settings)
 */

/**
 * Delivery fee in paise for a distance, or `null` when the address is out of range.
 *  - fixed:    one flat fee
 *  - distance: base fee + per-km fee for every started km beyond `freeKm`
 *  - flexible: tiered by distance band
 * @param {DeliveryRule} rule
 * @param {number} km
 * @returns {number | null}
 */
export function computeDeliveryFee(rule, km) {
  if (!Number.isFinite(km) || km < 0) throw new RangeError("Invalid distance");
  if (km > rule.maxKm) return null;

  switch (rule.mode) {
    case "fixed":
      return rule.fixedPaise;
    case "distance": {
      const billableKm = Math.ceil(Math.max(0, km - rule.freeKm));
      return rule.basePaise + billableKm * rule.perKmPaise;
    }
    case "flexible": {
      const tier = [...rule.tiers].sort((a, b) => a.uptoKm - b.uptoKm).find((t) => km <= t.uptoKm);
      return tier ? tier.feePaise : null;
    }
    default:
      throw new RangeError("Unknown delivery mode");
  }
}
