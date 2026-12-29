"use client";

import { VerifyScreen } from "@/core/auth-screens";
import { AuthSplit } from "@/core/auth-split";
import { useT } from "@/core/i18n";
import { useTown } from "@/customer/lib/use-delivery-area";
import { useAuth } from "@/customer/state/auth";

export default function Verify() {
  const t = useT();
  const city = useTown();
  return (
    <AuthSplit
      image="/art/mail-key.webp"
      ownPlate
      title={t("web.heroLine", { city })}
      gold={t("web.heroGold", { city })}
      line={t("web.heroUnder")}
    >
      <VerifyScreen useAuth={useAuth} />
    </AuthSplit>
  );
}
