"use client";

import { VerifyScreen } from "@/core/auth-screens";
import { AuthSplit } from "@/core/auth-split";
import { useT } from "@/core/i18n";
import { useAuth } from "@/vendor/state/auth";

export default function Verify() {
  const t = useT();
  return (
    <AuthSplit
      image="/art/mail-key.webp"
      ownPlate
      title={t("partner.accessYourRestaurantPartnerAccount")}
    >
      <VerifyScreen useAuth={useAuth} />
    </AuthSplit>
  );
}
