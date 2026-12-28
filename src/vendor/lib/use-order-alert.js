import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useI18n } from "@/core/i18n";
import { Vibration, toast } from "@/native";
import { chime, notice } from "@/native/chime";
import { router, usePath } from "@/native/router";
import { getOrders } from "@/vendor/api/endpoints";
import { hasNewOrder, pendingIds } from "@/vendor/lib/new-orders";

const POLL_MS = 10_000;

/**
 * Rings and buzzes when a new order arrives, whichever page is open (it runs in the shell), and returns how
 * many orders wait for an answer. It shares its data with the Home and Orders screens.
 */
export function useOrderAlert(restaurantId) {
  const orders = useQuery({
    queryKey: ["orders", restaurantId, "active"],
    queryFn: () => getOrders(restaurantId, { scope: "active" }),
    enabled: Boolean(restaurantId),
    refetchInterval: POLL_MS,
    refetchIntervalInBackground: true, // the kitchen's computer may show another tab
  });

  const path = usePath();
  const here = useRef(path);
  useEffect(() => {
    here.current = path;
  }, [path]);
  const seen = useRef({ restaurantId: null, ids: null });
  useEffect(() => {
    if (!orders.data) return;
    const ids = pendingIds(orders.data.orders);
    // Another restaurant was selected: its waiting orders are not "new".
    const before = seen.current.restaurantId === restaurantId ? seen.current.ids : null;
    if (hasNewOrder(before, ids)) {
      Vibration.vibrate([0, 600, 300, 600, 300, 600]);
      chime();
      const { t } = useI18n.getState();
      notice("DEat", t("web.newOrderWaiting"));
      if (!["/", "/orders"].includes(here.current))
        toast.info(t("partner.newOrder"), t("web.tapToOpen"), () => router.push("/orders"));
    }
    seen.current = { restaurantId, ids: new Set(ids) };
  }, [orders.data, restaurantId]);

  return pendingIds(orders.data?.orders).length;
}
