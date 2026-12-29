"use client";

import { useT } from "@/core/i18n";
import { LanguageScreen } from "@/core/language-screen";
import { PageHeader } from "@/core/partner-ui";

export default function Language() {
  const t = useT();
  return (
    <LanguageScreen
      wide
      header={
        <div className="px-4">
          <PageHeader title={t("language.title")} />
        </div>
      }
    />
  );
}
