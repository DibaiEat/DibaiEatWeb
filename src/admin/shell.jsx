"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { createQueryClient } from "@/core/query-client";
import { ToastHost } from "@/native/toast";
import Layout from "./components/Layout.jsx";
import { Loading } from "./components/ui.jsx";
import { PAGES } from "./lib/pages.js";
import { queryClient } from "./lib/query-client.js";
import Login from "./pages/Login.jsx";
import { useNavigate } from "./router.jsx";
import { AuthProvider, CMS_ROLES, useAuth } from "./state/auth.jsx";
import { ScopeProvider } from "./state/scope.jsx";

const mayEnter = (user) => Boolean(user) && CMS_ROLES.includes(user.role);

function Frame({ children }) {
  const { user } = useAuth();
  if (!mayEnter(user)) return <main className="min-h-dvh">{children}</main>;
  return (
    <ScopeProvider>
      <Layout>{children}</Layout>
    </ScopeProvider>
  );
}

export function AdminShell({ children }) {
  const [store] = useState(() =>
    typeof window === "undefined" ? createQueryClient(0) : queryClient,
  );
  return (
    <QueryClientProvider client={store}>
      <AuthProvider>
        <Frame>{children}</Frame>
        <ToastHost />
      </AuthProvider>
    </QueryClientProvider>
  );
}

/** Around every admin page: the sign-in form for visitors, and only the pages of one's own role. */
export function AdminPage({ path, children }) {
  const { user, ready } = useAuth();
  const navigate = useNavigate();
  const allowed = mayEnter(user) && PAGES[path].includes(user.role);
  const elsewhere = mayEnter(user) && !allowed;
  useEffect(() => {
    if (elsewhere) navigate("/orders", { replace: true });
  }, [elsewhere, navigate]);
  if (!ready || elsewhere) return <Loading />;
  return allowed ? children : <Login />;
}
