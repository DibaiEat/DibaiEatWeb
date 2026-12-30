"use client";

import { useT } from "@/core/i18n";
import { LoginScreen } from "@/core/auth-screens";
import { PasswordLogin } from "@/core/password-login";
import { useSiteConfig } from "@/core/site-config";
import { AuthSplit } from "@/core/auth-split";
import { Text } from "@/native";
import { useAuth } from "@/driver/state/auth";

export default function Login() {
  const t = useT();
  const { passwordSignIn = true } = useSiteConfig();
  return (
    <AuthSplit image="/art/scooter.webp" title={t("partner.loginToYourDeliveryAccount")}>
      {passwordSignIn ? (
        <PasswordLogin
          useAuth={useAuth}
          title={t("partner.welcomePartner")}
          subtitle={t("partner.loginToYourDeliveryAccount")}
          note={t("partner.riderPasswordFromDeat")}
        />
      ) : (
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
      )}
    </AuthSplit>
  );
}
