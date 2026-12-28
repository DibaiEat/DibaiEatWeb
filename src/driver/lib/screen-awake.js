import { useEffect } from "react";

/**
 * Keeps the screen on while the driver is online. Offers and location only work with this page open,
 * so a phone that locks itself would silently stop getting deliveries. The browser lets go of the
 * lock whenever the page is hidden, so it is asked for again each time the page is back.
 */
export function useScreenAwake(isOnline) {
  useEffect(() => {
    if (!isOnline || !("wakeLock" in navigator)) return undefined;
    let lock = null;
    let off = false;
    const hold = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (off) next.release();
        else lock = next;
      } catch {
        // battery saver: the phone decides
      }
    };
    hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      off = true;
      document.removeEventListener("visibilitychange", hold);
      lock?.release().catch(() => {});
    };
  }, [isOnline]);
}
