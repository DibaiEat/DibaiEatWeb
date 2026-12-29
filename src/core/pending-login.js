const KEY = "deat.sign-in";

/**
 * Where the code was sent: { email } or { phone }. Kept in this tab only, not in the address of the
 * page, so it does not end up in the browser history or in server logs. The time it was sent is kept too, so
 * reloading the page does not restart the wait for another code.
 */
export const pendingLogin = {
  set(to) {
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ ...to, sentAt: Date.now() }));
    } catch {
      // storage blocked: the next page sends the person back to the first step
    }
  },
  get() {
    try {
      const { email, phone } = JSON.parse(sessionStorage.getItem(KEY)) ?? {};
      if (typeof phone === "string") return { phone };
      return typeof email === "string" ? { email } : null;
    } catch {
      return null;
    }
  },
  /** When the last code was sent (0 when unknown). */
  sentAt() {
    try {
      const at = JSON.parse(sessionStorage.getItem(KEY))?.sentAt;
      return Number.isFinite(at) && at <= Date.now() ? at : 0;
    } catch {
      return 0;
    }
  },
  clear() {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      // nothing was stored
    }
  },
};
