"use client";

import { NotificationsScreen } from "@/core/partner-screens";
import { router } from "@/native/router";
import { api } from "@/driver/lib/api";

export default function Notifications() {
  // The home tab shows the offer or the active delivery; past orders are not opened from here.
  return (
    <NotificationsScreen
      api={api}
      hint="partner.keepPageOpen"
      onOpenOrder={() => router.navigate("/")}
    />
  );
}
