"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { createQueryClient } from "@/core/query-client";
import { configureI18n, useI18n, useT } from "@/core/i18n";
import { DialogHost } from "@/native/dialogs";
import { ToastHost } from "@/native/toast";
import { NavProvider } from "@/native/router";

/** What every part of the website needs around its pages: data, language, navigation, dialogs. */
export function Providers({ base = "", client, queryClient, useAuth, children }) {
  const bootstrap = useAuth((s) => s.bootstrap);
  useEffect(() => {
    configureI18n({ publicRequest: client.publicRequest });
    useI18n.getState().init();
    bootstrap();
  }, [client, bootstrap]);
  // While the server draws a page: a store for this one visitor, never one shared between visitors.
  const [store] = useState(() =>
    typeof window === "undefined" ? createQueryClient(0) : queryClient,
  );
  return (
    <QueryClientProvider client={store}>
      <NavProvider base={base}>
        {children}
        <Dialogs />
      </NavProvider>
    </QueryClientProvider>
  );
}

function Dialogs() {
  const t = useT();
  return (
    <>
      <DialogHost />
      <ToastHost oops={t("web.oops")} closeLabel={t("common.close")} />
    </>
  );
}
