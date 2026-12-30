import { create } from "zustand";

/**
 * Who is signed in to one part of the website (a code by email or SMS, or Google where they are configured).
 * @param {{ appId: string, client: ReturnType<typeof import("./api-client.js").createApiClient>,
 *           queryClient: import("@tanstack/react-query").QueryClient, onSignOut?: () => void }} deps
 */
export function createAuthStore({ appId, client, queryClient, onSignOut }) {
  const { publicRequest, request } = client;

  const store = create((set, get) => {
    async function start(session) {
      client.accept(session);
      set({ status: "signedIn", user: session.user });
      // What a visitor saw ("no addresses", "no favourites") is not true for this person.
      queryClient.invalidateQueries();
    }

    return {
      status: "loading", // loading | signedOut | signedIn
      user: null,

      async bootstrap() {
        const session = await client.restore();
        if (get().status !== "loading") return; // signed in meanwhile
        set(
          session
            ? { status: "signedIn", user: session.user }
            : { status: "signedOut", user: null },
        );
      },

      /**
       * `to` is { email } or { phone }.
       * Always succeeds for the user (the server never reveals whether an account exists).
       */
      requestOtp: (to) =>
        publicRequest("/v1/auth/otp/request", { method: "POST", body: { ...to, app: appId } }),

      async verifyOtp(to, token) {
        await start(
          await publicRequest("/v1/auth/otp/verify", {
            method: "POST",
            body: { ...to, app: appId, token },
          }),
        );
      },

      async signInWithPassword(email, password) {
        await start(
          await publicRequest("/v1/auth/password", {
            method: "POST",
            body: { email, password, app: appId },
          }),
        );
      },

      async signUp(email, password) {
        await start(
          await publicRequest("/v1/auth/sign-up", {
            method: "POST",
            body: { email, password, app: appId },
          }),
        );
      },

      async signInWithGoogle(idToken, nonce) {
        await start(
          await publicRequest("/v1/auth/google", {
            method: "POST",
            body: { app: appId, idToken, ...(nonce ? { nonce } : {}) },
          }),
        );
      },

      /** Ends the session on the server (which also removes the cookie), then forgets everything here. */
      async logout() {
        try {
          await request("/v1/auth/logout", { method: "POST", body: { app: appId } });
        } catch {
          // offline: still sign out here
        }
        await get().expire();
      },

      /** Local sign-out (also used when the server ended the session). */
      async expire() {
        client.forget();
        onSignOut?.();
        set({ status: "signedOut", user: null });
        queryClient.clear(); // the next person must never see this person's answers
      },
    };
  });

  client.setSessionExpiredHandler(() => store.getState().expire());
  if (typeof window !== "undefined") {
    client.onOtherTab((signedIn) => {
      const { status, expire } = store.getState();
      if (!signedIn && status === "signedIn") expire();
      else if (signedIn && status === "signedOut") window.location.reload();
    });
  }
  return store;
}
