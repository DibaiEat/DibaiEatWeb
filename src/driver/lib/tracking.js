import { useEffect } from "react";
import { getCoords, watchCoords as follow } from "@/native/location";
import { sendLocation } from "@/driver/api/endpoints";
import { HEARTBEAT_CHECK_MS, canSend, isHeartbeatDue } from "./heartbeat";

/** Asks for permission (only when needed) and returns the current position, or null. */
export const getCurrentCoords = () => getCoords({ accurate: true });

/** Follows the phone's position while a map is open. Returns the function that stops it. */
export const watchCoords = (onChange) => follow(onChange);

/**
 * While the driver is online, share the position every ~10 s while moving, and about every 45 s while
 * standing still: a driver waiting outside a restaurant must keep getting offers, and the server
 * drops anyone who has been silent for 2 minutes. Only while this page is open and in front.
 * The server rejects impossible jumps, so a faked location cannot win deliveries.
 */
export function useDriverTracking(isOnline) {
  useEffect(() => {
    if (!isOnline) return undefined;
    let cancelled = false;
    let lastSent = 0;
    let locating = false;

    const send = ({ latitude, longitude }) => {
      lastSent = Date.now();
      sendLocation(latitude, longitude).catch(() => {
        lastSent = 0; // the ping was lost: let the next check send it again
      });
    };
    const stop = follow((coords) => {
      if (!cancelled && canSend(lastSent, Date.now())) send(coords);
    });
    const check = async () => {
      if (locating || !isHeartbeatDue(lastSent, Date.now())) return;
      locating = true;
      try {
        const coords = await getCoords({ accurate: true });
        if (!cancelled && coords) send(coords);
      } catch {
        // no fix right now: tried again at the next check
      } finally {
        locating = false;
      }
    };
    const timer = setInterval(check, HEARTBEAT_CHECK_MS);
    const onShow = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
      stop();
    };
  }, [isOnline]);
}
