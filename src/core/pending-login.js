const KEY = "deat.sign-in";

/**
 * Where the code was sent: { email } or { phone }. Kept in this tab only, not in the address of the
 * page, so it does not end up in the browser history or in server logs.
 */
export const pendingLogin = {
  set(to) {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(to));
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
  clear() {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      // nothing was stored
    }
  },
};
