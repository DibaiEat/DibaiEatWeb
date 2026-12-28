import { useT } from "@/core/i18n";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert } from "@/native";
import { setOrderStatus } from "@/vendor/api/endpoints";
import { errorText } from "@/vendor/components/ui";

/** What the order keeps (the customer and the DEat team read it) and the text shown for it. */
export const REJECT_REASONS = {
  "Item out of stock": "partner.itemOutOfStock",
  "Too busy right now": "partner.tooBusyRightNow",
  "Closing soon": "partner.closingSoon",
  "Cannot deliver there": "partner.cannotDeliverThere",
};

/** The status changes a restaurant can make. The server enforces the same rules (state machine). */
export const NEXT = {
  placed: { to: "accepted", label: "partner.accept" },
  accepted: { to: "preparing", label: "partner.startPreparing" },
  preparing: { to: "ready", label: "partner.markAsReady" },
};

export function useOrderStatus(restaurantId, { onDone } = {}) {
  const t = useT();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, ...body }) => setOrderStatus(restaurantId, orderId, body),
    onSuccess: () => {
      onDone?.();
      queryClient.invalidateQueries({ queryKey: ["orders", restaurantId] });
    },
    onError: (e) => {
      Alert.alert(t("partner.couldNotUpdateTheOrder"), errorText(e));
      queryClient.invalidateQueries({ queryKey: ["orders", restaurantId] });
    },
  });
}
