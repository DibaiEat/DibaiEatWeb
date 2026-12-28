"use client";

import { useQuery } from "@tanstack/react-query";
import { useT } from "@/core/i18n";
import { PartnerShell } from "@/core/partner-shell";
import { Providers } from "@/core/providers";
import { router, usePath } from "@/native/router";
import { getMe } from "@/driver/api/endpoints";
import { client, queryClient } from "@/driver/lib/api";
import { useScreenAwake } from "@/driver/lib/screen-awake";
import { useDriverTracking } from "@/driver/lib/tracking";
import { useOfferAlert } from "@/driver/lib/use-offer-alert";
import { useAuth } from "@/driver/state/auth";

const TABS = [
  { path: "/", label: "tabs.home", icon: "home" },
  { path: "/history", label: "tabs.orders", icon: "receipt" },
  { path: "/earnings", label: "partner.earnings", icon: "wallet" },
  { path: "/profile", label: "tabs.profile", icon: "person" },
];

/** While online: shares the position, keeps the screen on and rings for offers, on every page. */
function OnDuty() {
  const path = usePath();
  const me = useQuery({ queryKey: ["me"], queryFn: getMe, refetchInterval: 15_000 });
  const online = Boolean(me.data?.isOnline);
  useDriverTracking(online);
  useScreenAwake(online);
  // The card with the offer is on the home page; an offer lasts 45 seconds, so go there at once.
  useOfferAlert(online && !me.data?.activeOrderId, () => path !== "/" && router.push("/"));
  return null;
}

function Frame({ children }) {
  const t = useT();
  const status = useAuth((s) => s.status);
  return (
    <>
      {status === "signedIn" ? <OnDuty /> : null}
      <PartnerShell
        tabs={TABS}
        status={status}
        title={t("partner.deliveryPartner")}
        splash={{
          icon: "bicycle",
          title: t("partner.deliveryPartner"),
          tagline: t("partner.deliverWithDibaieatAndEarnOn"),
        }}
      >
        {children}
      </PartnerShell>
    </>
  );
}

export function DriverShell({ children }) {
  return (
    <Providers base="/driver" client={client} queryClient={queryClient} useAuth={useAuth}>
      <Frame>{children}</Frame>
    </Providers>
  );
}
