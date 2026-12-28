export const API_URL = "/api"; // the same website
const APP_ID = "admin";

export class ApiError extends Error {
  constructor(status, code, message, issues) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.issues = issues;
  }
}

/**
 * Session handling for a browser app.
 *  - The access token (short-lived) lives in MEMORY only.
 *  - The refresh token is NEVER visible to this code: the API keeps it in an httpOnly,
 *    SameSite=Strict cookie, so even a script-injection bug cannot steal a long-lived credential.
 *  - Storage holds only non-secret hints: who is signed in (for the screen to show at once) and a
 *    flag saying "a refresh cookie probably exists, try it".
 *  - Nothing here is ever rendered as HTML, and the production build ships a strict CSP.
 */
const USER_KEY = "deat.admin.user"; // sessionStorage: id, email, role
const HINT_KEY = "deat.admin.signedin"; // localStorage: "1" when a refresh cookie probably exists
let accessToken = null;
let onExpired = () => {};

function guarded(storage, op, key, value) {
  try {
    const area = storage === "local" ? localStorage : sessionStorage;
    if (op === "get") return area.getItem(key);
    if (op === "set") area.setItem(key, value);
    else area.removeItem(key);
  } catch {
    /* storage blocked: the session just won't survive a reload */
  }
  return null;
}

export const session = {
  /** @param {{ accessToken: string, user?: object }} s  (the refresh token arrives as a cookie) */
  save(s) {
    accessToken = s.accessToken;
    guarded("local", "set", HINT_KEY, "1");
    if (s.user) guarded("session", "set", USER_KEY, JSON.stringify(s.user));
  },
  clear() {
    accessToken = null;
    guarded("local", "del", HINT_KEY);
    guarded("session", "del", USER_KEY);
  },
  /** Worth trying a silent sign-in with the cookie? (A hint only: the server decides.) */
  mayRestore: () => guarded("local", "get", HINT_KEY) === "1",
  user() {
    try {
      return JSON.parse(guarded("session", "get", USER_KEY) ?? "null");
    } catch {
      return null;
    }
  },
  onExpired(fn) {
    onExpired = fn;
  },
};

const toQuery = (params) => {
  const entries = Object.entries(params ?? {}).filter(
    ([, v]) => v !== undefined && v !== null && v !== "",
  );
  return entries.length ? `?${new URLSearchParams(entries.map(([k, v]) => [k, String(v)]))}` : "";
};

async function send(path, { method = "GET", body, query, headers, token } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(`${API_URL}${path}${toQuery(query)}`, {
      method,
      signal: controller.signal,
      // Only the auth endpoints get the refresh cookie. Every other call uses the bearer token and
      // sends no cookie at all.
      credentials: path.startsWith("/v1/auth/") ? "same-origin" : "omit",
      headers: {
        Accept: "application/json",
        "X-Client": "web",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (res.status === 204) return null;
    let payload = null;
    try {
      payload = await res.json();
    } catch {
      /* non-JSON */
    }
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
    throw new ApiError(0, "network", "Cannot reach the server.");
  } finally {
    clearTimeout(timer);
  }
}

let refreshing = null;
function refresh() {
  refreshing ??= (async () => {
    // No token in the request: the browser attaches the httpOnly cookie by itself.
    const s = await send("/v1/auth/refresh", { method: "POST", body: { app: APP_ID } });
    session.save(s);
    return s.accessToken;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export async function request(path, options = {}) {
  if (!accessToken && session.mayRestore()) {
    try {
      await refresh();
    } catch (err) {
      if (err.status !== 0) onExpired();
      throw err;
    }
  }
  try {
    return await send(path, { ...options, token: accessToken });
  } catch (err) {
    if (err.status !== 401 || !accessToken) throw err;
    let fresh;
    try {
      fresh = await refresh();
    } catch (refreshError) {
      if (refreshError.status !== 0) onExpired();
      throw refreshError;
    }
    return send(path, { ...options, token: fresh });
  }
}

export const api = {
  get: (path, query) => request(path, { query }),
  post: (path, body, headers) => request(path, { method: "POST", body, headers }),
  put: (path, body) => request(path, { method: "PUT", body }),
  patch: (path, body) => request(path, { method: "PATCH", body }),
  delete: (path, body) => request(path, { method: "DELETE", body }),
};

export const auth = {
  /**
   * Silent sign-in after a reload or in a new tab: the cookie (if any) gets a fresh access token.
   * @returns {Promise<object | null>} the signed-in user, or null
   */
  async restore() {
    if (!session.mayRestore()) return null;
    try {
      await refresh();
      return session.user();
    } catch (err) {
      // 401/403: the cookie is gone or revoked. Network trouble: keep the hint and try later.
      if (err.status === 401 || err.status === 403) session.clear();
      return null;
    }
  },
  requestOtp: (email) =>
    send("/v1/auth/otp/request", { method: "POST", body: { email, app: APP_ID } }),
  async signInWithPassword(email, password) {
    const s = await send("/v1/auth/password", {
      method: "POST",
      body: { email, app: APP_ID, password },
    });
    session.save(s);
    return s.user;
  },
  async verifyOtp(email, token) {
    const s = await send("/v1/auth/otp/verify", {
      method: "POST",
      body: { email, app: APP_ID, token },
    });
    session.save(s);
    return s.user;
  },
  async logout() {
    try {
      await request("/v1/auth/logout", { method: "POST", body: { app: APP_ID } });
    } catch {
      /* already signed out */
    }
    session.clear();
  },
};
