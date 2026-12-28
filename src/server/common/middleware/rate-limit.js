import { createHash } from "node:crypto";
import rateLimit from "express-rate-limit";

const message = { error: { code: "rate_limited", message: "Too many requests, slow down" } };
const common = { standardHeaders: "draft-7", legacyHeaders: false, message };

/**
 * The client address as a limiter key. One IPv6 customer owns a whole /64 network (2^64 addresses), so
 * those are counted per network; otherwise a script could simply use a new address every time.
 */
export function clientKey(ip = "") {
  if (!ip.includes(":")) return ip;
  if (ip.includes(".")) return ip.slice(ip.lastIndexOf(":") + 1); // IPv4 written as ::ffff:1.2.3.4
  const [head, tail] = ip.split("%")[0].split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const gap = tail === undefined ? 0 : 8 - left.length - right.length;
  const groups = [...left, ...Array(Math.max(0, gap)).fill("0"), ...right];
  const network = groups.slice(0, 4).map((g) => Number.parseInt(g, 16).toString(16));
  return `${network.join(":")}::/64`;
}
const byIp = (req) => clientKey(req.ip);

/**
 * Baseline limits applied to every route.
 *
 * Mobile operators put thousands of customers behind ONE address, so a plain per-IP limit would block
 * real people at dinner time. Therefore:
 * - a signed-in device is counted by its own token (`perDevice` a minute: the apps poll constantly);
 * - requests without a token are counted by address (`anonymous`);
 * - an address as a whole has a high ceiling (`perIp`), which stops a flood from one machine.
 * Made-up tokens do not help an attacker: each is refused, and `failureLimiter` counts refusals by
 * address. Sensitive routes have their own, much tighter limits on top of this. The language files are
 * left to their own limit (every app start reads them, signed in or not).
 */
export const globalLimiter = ({ anonymous = 300, perDevice = 300, perIp = 3000 } = {}) => [
  rateLimit({ windowMs: 60_000, limit: perIp, keyGenerator: byIp, ...common }),
  rateLimit({
    windowMs: 60_000,
    limit: (req) => (req.headers.authorization ? perDevice : anonymous),
    keyGenerator: (req) =>
      req.headers.authorization
        ? `token:${createHash("sha256").update(req.headers.authorization).digest("base64url")}`
        : `ip:${byIp(req)}`,
    // both have their own limits (every visitor reads them, signed in or not)
    skip: (req) => /^\/v1\/(i18n|public)\//.test(req.path),
    ...common,
  }),
];

/**
 * Counts only FAILED requests (status 400 and up) per IP: scanners probing for routes, password
 * or token guessing and malformed floods stop after `max` failures a minute, while normal use
 * (which mostly succeeds) never notices. Each bad bearer token also costs us a call to Supabase
 * Auth, so this is what bounds that.
 */
export const failureLimiter = (max = 300) =>
  rateLimit({
    windowMs: 60_000,
    limit: max,
    skipSuccessfulRequests: true,
    keyGenerator: byIp,
    ...common,
  });

/** Per-IP limiter for sensitive endpoints (login/OTP, bulk import). */
export const strictLimiter = (max = 10, windowMs = 15 * 60_000) =>
  rateLimit({ windowMs, limit: max, keyGenerator: byIp, ...common });

/**
 * Limiter keyed by something other than IP (e.g. the target email), so an attacker cannot
 * bypass it by rotating IPs. Run it AFTER `validate` so the key is normalized.
 * NOTE: in-memory store = per process. Use a shared store (Redis) when running >1 instance.
 * @param {{ max: number, windowMs?: number, key: (req: import("express").Request) => string,
 *           skipSuccessfulRequests?: boolean }} opts
 */
export const keyedLimiter = ({
  max,
  windowMs = 15 * 60_000,
  key,
  skipSuccessfulRequests = false,
}) =>
  rateLimit({
    windowMs,
    limit: max,
    keyGenerator: key,
    skipSuccessfulRequests,
    // 503 = our auth provider was down, nothing was checked: it must not count towards a lockout
    requestWasSuccessful: (_req, res) => res.statusCode < 400 || res.statusCode === 503,
    ...common,
  });
