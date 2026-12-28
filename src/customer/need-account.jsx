"use client";

import { useT } from "@/core/i18n";
import { Link, usePath } from "@/native/router";
import { Ionicons } from "@/native/icons";
import { Stage, STAGE_RED } from "@/customer/components/stage";
import { Loading } from "@/customer/components/ui";
import { loginHref } from "@/customer/lib/api";
import { useAuth } from "@/customer/state/auth";

/** Around every personal page. A visitor sees what it is for and one clear button instead. */
export function NeedAccount({ children }) {
  const t = useT();
  const path = usePath();
  const status = useAuth((s) => s.status);
  if (status === "signedIn") return children;
  if (status === "loading") return <Loading />;
  return (
    <Stage
      art="scooter"
      beside={["burger", "fries"]}
      title={t("web.signInToContinue")}
      text={t("web.signInHint")}
    >
      <Link href={loginHref(path)} className={STAGE_RED}>
        <Ionicons name="person-outline" size={22} />
        {t("web.signIn")}
      </Link>
      <Link
        href="/language"
        className="flex items-center justify-center gap-2 p-2 text-[15px] font-bold text-ink-700"
      >
        <Ionicons name="language" size={20} /> {t("profile.language")}
      </Link>
    </Stage>
  );
}
