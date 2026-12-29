"use client";

import { useT } from "@/core/i18n";
import { PartnerShell } from "@/core/partner-shell";
import { Providers } from "@/core/providers";
import { RestaurantPhoto } from "@/customer/components/restaurant-photo";
import { Link } from "@/native/router";
import { HELP, MANAGE } from "@/vendor/lib/links";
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

const MORE = [
  { label: "partner.manageRestaurant", links: MANAGE },
  { label: "partner.helpAndSettings", links: HELP },
];

/** Which restaurant this is and whether customers can order from it, at the foot of the menu on the left. */
function ThisRestaurant({ restaurant }) {
  const t = useT();
  const open = restaurant.status === "active" && restaurant.isOpen;
  return (
    <Link
      href="/profile"
      className="flex items-center gap-3 rounded-2xl border border-ink-100 bg-[#FFF8EE] p-2.5 hover:border-brand-300"
    >
      <span className="h-10 w-10 shrink-0 overflow-hidden rounded-xl bg-white">
        <RestaurantPhoto restaurant={restaurant} className="h-full w-full" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[13px] font-extrabold text-ink-900">
          {restaurant.name}
        </span>
        <span
          className={`flex items-center gap-1.5 text-[12px] font-bold leading-tight ${open ? "text-green-700" : "text-ink-500"}`}
        >
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${open ? "bg-green-600" : "bg-ink-300"}`}
          />
          {t(open ? "partner.takingOrders" : "partner.notTakingOrders")}
        </span>
      </span>
    </Link>
  );
}

/** Watches for new orders on every page of the panel. */
function SignedIn({ frame, children }) {
  const { restaurant } = useRestaurant();
  const waiting = useOrderAlert(restaurant?.id);
  return (
    <PartnerShell
      {...frame}
      badges={{ "/orders": waiting }}
      foot={restaurant ? <ThisRestaurant restaurant={restaurant} /> : null}
    >
      {children}
    </PartnerShell>
  );
}

function Frame({ children }) {
  const t = useT();
  const status = useAuth((s) => s.status);
  const frame = {
    tabs: TABS,
    more: MORE,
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
