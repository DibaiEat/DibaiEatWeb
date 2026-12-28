import { forbidden } from "../errors/app-error.js";

/**
 * On the web the refresh token lives ONLY in a cookie, one per app (so the same browser can be
 * signed in to the shop and to a panel at the same time).
 *
 *  - HttpOnly: JavaScript (so also an XSS bug) can never read it.
 *  - SameSite=Strict + a strict Origin check on the one endpoint that uses it: another website cannot
 *    make the browser use it (CSRF).
 *  - Path: it is sent to the auth endpoints only, not on every API call.
 *  - Secure in production.
 *  - The admin cookie ends with the browser session; customers, restaurants and riders stay signed in
 *    (REMEMBER), as they do in the phone apps.
 *
 * Phone apps are unaffected: they keep the refresh token in the OS keystore and send it in the body.
 */
export const REFRESH_COOKIE = "deat_admin_rt";
export const refreshCookieName = (app) => `deat_${app}_rt`;

const REMEMBER_MS = 60 * 24 * 60 * 60 * 1000;

const options = ({ secure, path = "/v1/auth" }) => ({
  httpOnly: true,
  secure,
  sameSite: "strict",
  path,
});

/** @param {{ secure: boolean, path?: string }} settings */
export function setRefreshCookie(res, app, refreshToken, settings) {
  res.cookie(refreshCookieName(app), refreshToken, {
    ...options(settings),
    ...(app === "admin" ? {} : { maxAge: REMEMBER_MS }),
  });
}

export function clearRefreshCookie(res, app, settings) {
  res.clearCookie(refreshCookieName(app), options(settings));
}

/** Reads one cookie from the request (no cookie-parser dependency). */
export function readCookie(req, name) {
  const header = req.headers.cookie;
  if (typeof header !== "string") return undefined;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/**
 * Browsers always send `Origin` on a POST. Anything that carries the refresh cookie must come from
 * this website itself (same host) or from one of the allowed web origins; a missing or foreign
 * Origin is refused. A page on another site cannot forge either header.
 */
export function assertAllowedOrigin(req, allowedOrigins) {
  const origin = req.get("origin");
  if (!origin) throw forbidden("Origin not allowed");
  if (allowedOrigins.includes(origin)) return;
  let host = null;
  try {
    host = new URL(origin).host;
  } catch {
    // "null" or garbage: refused below
  }
  if (!host || host !== req.get("host")) throw forbidden("Origin not allowed");
}
