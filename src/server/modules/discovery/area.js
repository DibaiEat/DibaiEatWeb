import { computeDeliveryFee, distanceKm } from "#shared";

const KM_PER_DEGREE = 111.32;

/** The square around a point that contains the whole delivery radius (the cheap first cut, in SQL). */
export function boundingBox(delivery, { lat, lng }) {
  const dLat = delivery.maxKm / KM_PER_DEGREE;
  const dLng = delivery.maxKm / (KM_PER_DEGREE * Math.max(0.01, Math.cos((lat * Math.PI) / 180)));
  return { south: lat - dLat, north: lat + dLat, west: lng - dLng, east: lng + dLng };
}

/** Limits a query to that square. `prefix` is for an embedded table, e.g. "restaurants.". */
export function insideBox(request, box, prefix = "") {
  return request
    .gte(`${prefix}latitude`, box.south)
    .lte(`${prefix}latitude`, box.north)
    .gte(`${prefix}longitude`, box.west)
    .lte(`${prefix}longitude`, box.east);
}

/** Exact distance and delivery fee from the point to a restaurant; `fee` is null when it is too far. */
export function reach(delivery, { lat, lng }, restaurant) {
  const km = distanceKm({ latitude: lat, longitude: lng }, restaurant);
  return { km, fee: computeDeliveryFee(delivery, km) };
}
