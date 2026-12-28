export class ApiError extends Error {
  constructor(status, code, message, issues) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.issues = issues;
  }
}

const API = "/api"; // the same website: no other address ever receives a token

function toQuery(params) {
  if (!params) return "";
  const entries = Object.entries(params).filter(
    ([, v]) => v !== undefined && v !== null && v !== "",
  );
  return entries.length ? `?${new URLSearchParams(entries.map(([k, v]) => [k, String(v)]))}` : "";
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The API client of one part of the website.
 *
 * The access token lives in this page's memory only; the refresh token is an httpOnly cookie that no
 * script can read. A small mark in localStorage ("somebody signed in here") only saves visitors a
 * pointless refresh call.
 * @param {{ appId: "customer"|"vendor"|"driver", timeoutMs?: number }} cfg
 */
export function createApiClient({ appId, timeoutMs = 20_000 }) {
  const MARK = `deat.${appId}.signedIn`;
  let token = null;
  let onSessionExpired = () => {};
  let onSignedOut = () => {};
  let refreshing = null;

  const mark = {
    get: () => {
      try {
        return localStorage.getItem(MARK) === "1";
      } catch {
        return false;
      }
    },
    set: (on) => {
      try {
        if (on) localStorage.setItem(MARK, "1");
        else localStorage.removeItem(MARK);
      } catch {
        // private mode: the person signs in again next time
      }
    },
  };

  async function send(path, { method = "GET", body, query, headers, bearer } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${API}${path}${toQuery(query)}`, {
        method,
        signal: controller.signal,
        credentials: "same-origin",
        headers: {
          Accept: "application/json",
          "X-Client": "web",
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
          ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
          ...headers,
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      if (res.status === 204) return null;
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        const e = payload?.error;
        throw new ApiError(
          res.status,
          e?.code ?? "error",
          e?.message ?? "Something went wrong",
          e?.issues,
        );
      }
      return payload;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError(0, "network", "Cannot reach the server. Check your connection.");
    } finally {
      clearTimeout(timer);
    }
  }

  const accept = (session) => {
    token = session.accessToken;
    mark.set(true);
    return session;
  };

  const callRefresh = () => send("/v1/auth/refresh", { method: "POST", body: { app: appId } });

  /** One refresh at a time: in this page, and (with a lock) across the tabs that share the cookie. */
  function refresh() {
    refreshing ??= (
      navigator.locks
        ? navigator.locks.request(`deat.${appId}.refresh`, callRefresh)
        : callRefresh()
    )
      .then(accept)
      .finally(() => {
        refreshing = null;
      });
    return refreshing;
  }

  // Only a definite "your session is over" signs the person out: not a network blip, not an outage.
  const isOver = (err) => err instanceof ApiError && [400, 401, 403].includes(err.status);

  let restored = null;
  /** The session of an earlier visit, or null. Waits for the network rather than signing out. */
  function restore() {
    restored ??= (async () => {
      if (!mark.get()) return null;
      for (let wait = 1000; ; wait = Math.min(wait * 2, 8000)) {
        try {
          return await refresh();
        } catch (err) {
          if (isOver(err)) {
            mark.set(false);
            return null;
          }
          await pause(wait);
        }
      }
    })();
    return restored;
  }

  /** Authenticated request with a single transparent token refresh. */
  async function request(path, options = {}) {
    if (!token) await restore();
    if (!token) {
      onSignedOut(options.method ?? "GET");
      throw new ApiError(401, "signed_out", "Please sign in to continue.");
    }
    const used = token;
    try {
      return await send(path, { ...options, bearer: used });
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 401) throw err;
      try {
        if (token === used) await refresh();
      } catch (refreshError) {
        if (isOver(refreshError)) await onSessionExpired();
        throw refreshError;
      }
      return send(path, { ...options, bearer: token });
    }
  }

  return {
    request,
    publicRequest: (path, options) => send(path, options),
    restore,
    accept,
    forget() {
      token = null;
      mark.set(false);
      restored = Promise.resolve(null);
    },
    /** Whether somebody is signed in (waits for the first check to finish). */
    async signedIn() {
      if (!token) await restore();
      return Boolean(token);
    },
    /** Another tab signed out: this one follows. */
    onOtherTab(handler) {
      const listen = (e) => e.key === MARK && handler(e.newValue === "1");
      window.addEventListener("storage", listen);
      return () => window.removeEventListener("storage", listen);
    },
    setSessionExpiredHandler(handler) {
      onSessionExpired = handler;
    },
    setSignedOutHandler(handler) {
      onSignedOut = handler;
    },
    /** Swaps the session for a new one at once, e.g. after the person's role changed. */
    async renewSession() {
      try {
        await refresh();
      } catch (err) {
        if (isOver(err)) await onSessionExpired();
      }
    },
    api: {
      get: (path, query) => request(path, { query }),
      post: (path, body, headers) => request(path, { method: "POST", body, headers }),
      patch: (path, body) => request(path, { method: "PATCH", body }),
      put: (path, body) => request(path, { method: "PUT", body }),
      delete: (path) => request(path, { method: "DELETE" }),
    },
  };
}
