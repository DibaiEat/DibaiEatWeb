"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { Link } from "@/native/router";
import { Stage, STAGE_RED, STAGE_YELLOW } from "@/customer/components/stage";

/** Shown for an address that leads nowhere (an old or mistyped one). */
export default function NotFound() {
  const t = useT();
  return (
    <>
      <title>404 | DEat</title>
      <Stage
        art="scooter"
        beside={["burger", "fries"]}
        title={t("customer.pageNotFound")}
        text={t("customer.pageNotFoundHint")}
        above={
          <p className="mb-3 text-[72px] font-black italic leading-none text-[#FF9A2E] md:text-[clamp(90px,8vw,140px)]">
            404
          </p>
        }
      >
        <Link href="/" replace className={STAGE_RED}>
          <Ionicons name="home" size={20} /> {t("customer.goHome")}
        </Link>
        <Link href="/restaurants" className={STAGE_YELLOW}>
          {t("customer.browseRestaurants")}
        </Link>
        <Link
          href="/support"
          className="p-2 text-center text-[15px] font-bold text-ink-700 underline underline-offset-4"
        >
          {t("customer.helpSupport")}
        </Link>
      </Stage>
    </>
  );
}
