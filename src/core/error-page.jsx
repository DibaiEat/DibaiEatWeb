"use client";

import { useEffect } from "react";
import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";

/** Shown when a page breaks while it is drawn. Says nothing about the cause; the console has it. */
export function ErrorPage({ error, reset, home = "/" }) {
  const t = useT();
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <div className="flex h-32 w-32 items-center justify-center rounded-full bg-brand-50 text-brand-500">
        <Ionicons name="construct-outline" size={60} />
      </div>
      <h1 className="mt-6 text-[24px] font-black text-ink-900">{t("common.somethingWrong")}</h1>
      <p className="mt-2 max-w-sm text-[15px] text-ink-700">{t("common.pleaseTryAgain")}</p>
      <button
        type="button"
        onClick={reset}
        className="mt-7 w-full max-w-xs rounded-full bg-cta py-4 text-[17px] font-extrabold text-white active:opacity-80"
      >
        {t("common.retry")}
      </button>
      <a
        href={home}
        className="mt-3 w-full max-w-xs rounded-full bg-brand-50 py-4 text-[17px] font-extrabold text-brand-600"
      >
        {t("customer.goHome")}
      </a>
    </div>
  );
}
