"use client";

import { useQuery } from "@tanstack/react-query";
import { useT } from "@/core/i18n";
import { PartnerShell } from "@/core/partner-shell";
import { Providers } from "@/core/providers";
import { Link, router, usePath } from "@/native/router";
import { Ionicons } from "@/native/icons";
import { getMe } from "@/driver/api/endpoints";
import { client, queryClient } from "@/driver/lib/api";
import { HELP } from "@/driver/lib/pages";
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

const MORE = [{ label: "partner.helpAndSettings", links: HELP }];

/** Whether deliveries come in, at the foot of the menu on the left. */
function RiderStatus() {
  const t = useT();
  const me = useQuery({ queryKey: ["me"], queryFn: getMe, refetchInterval: 15_000 });
  if (!me.data) return null;
  const online = me.data.isOnline;
  return (
    <Link
      href="/"
      className="flex items-center gap-3 rounded-2xl border border-ink-100 bg-[#FFF8EE] p-2.5 hover:border-brand-300"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#D9430F]">
        <Ionicons name="bicycle" size={24} />
      </span>
      <span
        className={`flex min-w-0 items-center gap-1.5 text-[12.5px] font-bold leading-tight ${online ? "text-green-700" : "text-ink-500"}`}
      >
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${online ? "bg-green-600" : "bg-ink-300"}`}
        />
        {t(online ? "partner.gettingDeliveries" : "partner.notGettingDeliveries")}
      </span>
    </Link>
  );
}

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
        more={MORE}
        foot={status === "signedIn" ? <RiderStatus /> : null}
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
