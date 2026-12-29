"use client";

import { NotificationsScreen } from "@/core/partner-screens";
import { router } from "@/native/router";
import { api } from "@/vendor/lib/api";

export default function Notifications() {
  return (
    <NotificationsScreen
      api={api}
      hint="partner.alertsHint"
      onOpenOrder={(id) => router.push(`/order/${id}`)}
    />
  );
}
