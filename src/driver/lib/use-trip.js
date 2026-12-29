import { useEffect, useMemo, useState } from "react";
import { kmText, metresText } from "@/core/format";
import { useT } from "@/core/i18n";
import { straightKm } from "@/driver/lib/links";
import { watchCoords } from "@/driver/lib/tracking";

/** Where the rider has to go now: the place, its address, the marks for a map, and how far it is. */
export function useTrip(order, toCustomer) {
  const t = useT();
  const [here, setHere] = useState(null);
  useEffect(() => watchCoords(setHere), []);

  const place = order ? (toCustomer ? order.customer : order.restaurant) : null;
  const markers = useMemo(() => {
    const list = [];
    if (place && Number.isFinite(place.latitude) && Number.isFinite(place.longitude))
      list.push({
        id: "target",
        kind: toCustomer ? "home" : "restaurant",
        latitude: place.latitude,
        longitude: place.longitude,
        label: place.name,
      });
    if (here) list.push({ id: "me", kind: "rider", ...here, label: t("support.you") });
    return list;
  }, [place, here, toCustomer, t]);

  const km = place && here ? straightKm(here, place) : null;
  const address = !place
    ? ""
    : toCustomer
      ? [place.line1, place.line2, [place.city, place.pincode].filter(Boolean).join(" ")]
          .filter(Boolean)
          .join(", ")
      : place.addressLine;
  const away =
    km === null
      ? null
      : t("partner.awayStraightLine", {
          value: km < 1 ? metresText(Math.round(km * 1000)) : kmText(km.toFixed(1)),
        });
  return { place, address, markers, away };
}
