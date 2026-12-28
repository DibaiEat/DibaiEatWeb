/** The browser's own location. It asks the person first, and only works on https (or localhost). */
const toCoords = ({ coords }) => ({ latitude: coords.latitude, longitude: coords.longitude });

export const locationSupported = () =>
  typeof navigator !== "undefined" && "geolocation" in navigator && window.isSecureContext;

/** "granted" | "denied" | "prompt" | "unknown", without asking anything. */
export async function locationPermission() {
  try {
    return (await navigator.permissions.query({ name: "geolocation" })).state;
  } catch {
    return "unknown";
  }
}

/** The current position, or null when the person said no. Throws when there is no fix. */
export function getCoords({ accurate = false, maxAgeMs = 30_000, timeoutMs = 15_000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!locationSupported()) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(toCoords(pos)),
      (err) =>
        err.code === err.PERMISSION_DENIED ? resolve(null) : reject(new Error("No location")),
      { enableHighAccuracy: accurate, maximumAge: maxAgeMs, timeout: timeoutMs },
    );
  });
}

/** Follows the position. Returns the function that stops it. */
export function watchCoords(onChange, { accurate = true } = {}) {
  if (!locationSupported()) return () => {};
  const id = navigator.geolocation.watchPosition(
    (pos) => onChange(toCoords(pos)),
    () => {},
    {
      enableHighAccuracy: accurate,
      maximumAge: 5000,
    },
  );
  return () => navigator.geolocation.clearWatch(id);
}
