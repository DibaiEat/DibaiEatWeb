import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { auth, session } from "../lib/api.js";
import { queryClient } from "../lib/query-client.js";

const AuthContext = createContext(null);

/** Roles allowed into the CMS. The server enforces this too (the "admin" app only signs in these). */
export const CMS_ROLES = ["super_admin", "vendor_owner", "store_manager"];

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // "ready" = we know whether someone is signed in (a silent cookie sign-in may still be running).
  const [ready, setReady] = useState(false);

  const signOutLocally = useCallback(() => {
    session.clear();
    queryClient.clear(); // the next person on this browser must never see cached data
    setUser(null);
  }, []);

  useEffect(() => {
    session.onExpired(signOutLocally);
  }, [signOutLocally]);

  useEffect(() => {
    if (ready) return undefined;
    let alive = true;
    auth.restore().then((restored) => {
      if (!alive) return;
      setUser(restored);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, [ready]);

  const value = useMemo(
    () => ({
      user,
      ready,
      isSuperAdmin: user?.role === "super_admin",
      isOwner: user?.role === "vendor_owner",
      requestOtp: (email) => auth.requestOtp(email),
      async signInWithPassword(email, password) {
        setUser(await auth.signInWithPassword(email, password));
      },
      async verifyOtp(email, code) {
        const u = await auth.verifyOtp(email, code);
        setUser(u);
      },
      async logout() {
        await auth.logout();
        signOutLocally();
      },
    }),
    [user, ready, signOutLocally],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
