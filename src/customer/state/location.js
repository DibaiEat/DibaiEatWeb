import { create } from "zustand";
import { HOME_TOWN } from "@/customer/lib/town";
import { distanceKm } from "@/shared/delivery";
import { getCoords, locationPermission } from "@/native/location";
import { localStore } from "@/native/local-store";

/** Whether a point is in (or next to) that town. */
export const inHomeTown = (at) =>
  distanceKm(
    { latitude: at.lat, longitude: at.lng },
    { latitude: HOME_TOWN.lat, longitude: HOME_TOWN.lng },
  ) <= 8;

export { HOME_TOWN };

const KEY = "deat.place";

function saved() {
  try {
    const { lat, lng } = JSON.parse(localStore.getItem(KEY)) ?? {};
    return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
  } catch {
    return null;
  }
}

export const useLocation = create((set, get) => ({
  coords: null, // { lat, lng }: the visitor's own position, once they shared it
  status: "idle", // idle | ready | loading | granted | denied | error

  /** On opening the site: use what is known, never ask out of the blue. */
  async init() {
    if (get().status !== "idle") return;
    const coords = saved();
    set({ status: "ready", coords });
    if (coords && (await locationPermission()) === "granted") get().locate();
  },

  /** After a tap on "Use my location": the browser asks for permission. */
  async locate() {
    set({ status: "loading" });
    try {
      const at = await getCoords({ accurate: true });
      if (!at) {
        set({ status: "denied" });
        return null;
      }
      const coords = { lat: at.latitude, lng: at.longitude };
      get().setCoords(coords);
      return coords;
    } catch {
      set({ status: "error" });
      return null;
    }
  },

  setCoords(coords) {
    localStore.setItem(KEY, JSON.stringify(coords));
    set({ coords, status: "granted" });
  },
  forget() {
    localStore.removeItem(KEY);
    set({ coords: null, status: "ready" });
  },
}));
