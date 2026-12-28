import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useI18n } from "@/core/i18n";
import { Vibration } from "@/native";
import { chime, notice } from "@/native/chime";
import { getOffer } from "@/driver/api/endpoints";

/** The delivery offered to this driver right now, or null. Asked for every 4 s while free. */
export function useOffer(enabled) {
  const offer = useQuery({
    queryKey: ["offer"],
    queryFn: getOffer,
    enabled,
    refetchInterval: 4_000,
    refetchIntervalInBackground: true,
  });
  return enabled ? (offer.data?.offer ?? null) : null;
}

/** Rings and buzzes once for each new offer, whichever page is open; `onNew` brings up the card. */
export function useOfferAlert(enabled, onNew) {
  const offer = useOffer(enabled);
  const last = useRef(null);
  const show = useRef(onNew);
  useEffect(() => {
    show.current = onNew;
  });
  useEffect(() => {
    if (offer && offer.id !== last.current) {
      Vibration.vibrate([0, 500, 250, 500]);
      chime();
      notice("DEat", useI18n.getState().t("web.newDeliveryOffer"));
      show.current?.();
    }
    last.current = offer?.id ?? null;
  }, [offer]);
}
