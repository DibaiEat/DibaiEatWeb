import { clock12, nextOpening } from "@/shared/hours";

/** "Opens at 9:00 AM", "Opens tomorrow at …", "Opens Monday at …", or null when it is not known. */
export function opensText(restaurant, t, now) {
  if (restaurant.isOpen !== false) return null;
  const next = nextOpening(restaurant.openingHours, now);
  if (!next) return null;
  const time = clock12(next.time);
  if (next.inDays === 0) return t("customer.opensAt", { time });
  if (next.inDays === 1) return t("customer.opensTomorrow", { time });
  return t("customer.opensOnDay", { day: t(`day.${next.day}`), time });
}
