"use client";

import { useT } from "@/core/i18n";
import { LoginScreen } from "@/core/auth-screens";
import { AuthSplit } from "@/core/auth-split";
import { Text } from "@/native";
import { useAuth } from "@/driver/state/auth";

export default function Login() {
  const t = useT();
  return (
    <AuthSplit image="/art/scooter.webp" title={t("partner.loginToYourDeliveryAccount")}>
      <LoginScreen
        useAuth={useAuth}
        title={t("partner.welcomePartner")}
        subtitle={t("partner.loginToYourDeliveryAccount")}
        extra={
          <Text className="mt-4 text-center text-[13px] text-ink-500">
            {t("partner.deliveryPartnersAreAddedByThe")}
          </Text>
        }
      />
    </AuthSplit>
  );
}
