import { isRole } from "#shared";
import { forbidden, unauthorized } from "../errors/app-error.js";

/**
 * @typedef {{ id: string, email?: string, role: string }} AuthUser
 * @typedef {(token: string) => Promise<AuthUser | null>} TokenVerifier
 *   Resolves a bearer token to a user, or null when invalid/expired/revoked.
 */

const BEARER = /^Bearer ([A-Za-z0-9\-._~+/]+=*)$/;

/**
 * Authenticates the request and sets `req.auth` (identity) and `req.token` (raw JWT).
 * @param {TokenVerifier} verify
 */
export function requireAuth(verify) {
  return async (req, _res, next) => {
    try {
      if (req.auth) return next(); // already authenticated earlier in this request
      const match = BEARER.exec(req.headers.authorization ?? "");
      if (!match) throw unauthorized();
      const user = await verify(match[1]);
      if (!user) throw unauthorized("Invalid or expired token");
      req.auth = user;
      req.token = match[1];
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Authorization guard. Must run AFTER requireAuth.
 * @param {...string} allowed roles permitted on the route
 */
export function requireRole(...allowed) {
  return (req, _res, next) => {
    if (!req.auth) return next(unauthorized());
    if (!allowed.includes(req.auth.role)) return next(forbidden());
    next();
  };
}

/**
 * Role is read from `app_metadata` (writable only with the service key), NEVER from
 * `user_metadata` (writable by the user). Missing role = plain customer;
 * a present-but-unknown role is rejected (returns null).
 * @param {Record<string, unknown> | undefined} appMetadata
 * @returns {string | null}
 */
export function roleFromAppMetadata(appMetadata) {
  const raw = appMetadata?.role;
  if (raw === undefined) return "customer";
  return isRole(raw) ? raw : null;
}
