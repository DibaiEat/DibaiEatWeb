"use client";

import { useT } from "@/core/i18n";
import { LoginScreen } from "@/core/auth-screens";
import { PasswordLogin } from "@/core/password-login";
import { useSiteConfig } from "@/core/site-config";
import { AuthSplit } from "@/core/auth-split";
import { Text } from "@/native";
import { useAuth } from "@/vendor/state/auth";

export default function Login() {
  const t = useT();
  const { passwordSignIn = true } = useSiteConfig();
  return (
    <AuthSplit image="/art/owner.webp" title={t("partner.accessYourRestaurantPartnerAccount")}>
      {passwordSignIn ? (
        <PasswordLogin
          useAuth={useAuth}
          title={t("partner.vendorLogin")}
          subtitle={t("partner.accessYourRestaurantPartnerAccount")}
          note={t("partner.passwordFromDeat")}
          mayJoin
        />
      ) : (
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
      )}
    </AuthSplit>
  );
}
