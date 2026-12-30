"use client";

import { useT } from "@/core/i18n";
import { LoginScreen } from "@/core/auth-screens";
import { AuthSplit } from "@/core/auth-split";
import { useSiteConfig } from "@/core/site-config";
import { GoogleButton } from "@/customer/components/google-button";
import { GOOGLE_ENABLED } from "@/customer/lib/config";
import { PasswordLogin } from "@/customer/components/password-login";
import { useTown } from "@/customer/lib/use-delivery-area";
import { useAuth } from "@/customer/state/auth";

export default function Login() {
  const t = useT();
  const city = useTown();
  const { phoneSignIn, passwordSignIn = true } = useSiteConfig();
  const extra = GOOGLE_ENABLED ? <GoogleButton /> : null;
  return (
    <AuthSplit
      image="/food/big/burger.webp"
      title={t("web.heroLine", { city })}
      gold={t("web.heroGold", { city })}
      line={t("web.heroUnder")}
      points={[
        ["flame", t("web.freshlyCooked")],
        ["bicycle", t("customer.fastDelivery")],
        ["ribbon", t("web.trustedIn", { city })],
      ]}
    >
      {passwordSignIn ? (
        <PasswordLogin
          useAuth={useAuth}
          title={t("web.welcome")}
          subtitle={t("web.loginText", { city })}
          extra={extra}
        />
      ) : (
        <LoginScreen
          useAuth={useAuth}
          phoneSignIn={phoneSignIn === true}
          title={t("web.welcome")}
          subtitle={t("web.loginText", { city })}
          extra={extra}
        />
      )}
    </AuthSplit>
  );
}
