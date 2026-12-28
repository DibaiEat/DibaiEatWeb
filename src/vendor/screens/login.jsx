"use client";

import { useT } from "@/core/i18n";
import { LoginScreen } from "@/core/auth-screens";
import { AuthSplit } from "@/core/auth-split";
import { Text } from "@/native";
import { useAuth } from "@/vendor/state/auth";

export default function Login() {
  const t = useT();
  return (
    <AuthSplit image="/art/owner.webp" title={t("partner.accessYourRestaurantPartnerAccount")}>
      <LoginScreen
        useAuth={useAuth}
        title={t("partner.vendorLogin")}
        subtitle={t("partner.accessYourRestaurantPartnerAccount")}
        extra={
          <Text className="mt-4 text-center text-[13px] text-ink-500">
            {t("partner.newRestaurantSignInWithYour")}
          </Text>
        }
      />
    </AuthSplit>
  );
}
