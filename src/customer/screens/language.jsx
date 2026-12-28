"use client";

import { useT } from "@/core/i18n";
import { LanguageScreen } from "@/core/language-screen";
import { AreaHeader } from "@/customer/components/home-ui";

export default function Language() {
  const t = useT();
  return (
    <LanguageScreen
      header={<AreaHeader back showArea={false} title={t("language.title")} art="languages" />}
    />
  );
}
