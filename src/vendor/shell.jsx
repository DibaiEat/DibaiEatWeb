"use client";

import { useT } from "@/core/i18n";
import { PartnerShell } from "@/core/partner-shell";
import { Providers } from "@/core/providers";
import { client, queryClient } from "@/vendor/lib/api";
import { useOrderAlert } from "@/vendor/lib/use-order-alert";
import { useAuth } from "@/vendor/state/auth";
import { useRestaurant } from "@/vendor/state/restaurant";

const TABS = [
  { path: "/", label: "tabs.home", icon: "home" },
  { path: "/orders", label: "tabs.orders", icon: "receipt" },
  { path: "/menu", label: "customer.menu", icon: "restaurant" },
  { path: "/earnings", label: "partner.earnings", icon: "wallet" },
  { path: "/profile", label: "tabs.profile", icon: "person" },
];

/** Watches for new orders on every page of the panel. */
function SignedIn({ frame, children }) {
  const { restaurant } = useRestaurant();
  const waiting = useOrderAlert(restaurant?.id);
  return (
    <PartnerShell {...frame} badges={{ "/orders": waiting }}>
      {children}
    </PartnerShell>
  );
}

function Frame({ children }) {
  const t = useT();
  const status = useAuth((s) => s.status);
  const frame = {
    tabs: TABS,
    status,
    title: t("partner.restaurantPartner"),
    splash: {
      icon: "storefront",
      title: t("partner.restaurantPartner"),
      tagline: t("partner.manageYourOrdersAndMenuWith"),
    },
  };
  return status === "signedIn" ? (
    <SignedIn frame={frame}>{children}</SignedIn>
  ) : (
    <PartnerShell {...frame}>{children}</PartnerShell>
  );
}

export function VendorShell({ children }) {
  return (
    <Providers base="/vendor" client={client} queryClient={queryClient} useAuth={useAuth}>
      <Frame>{children}</Frame>
    </Providers>
  );
}
