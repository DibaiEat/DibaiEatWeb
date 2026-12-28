import { createHash } from "node:crypto";

/** Seconds until a JWT expires, read WITHOUT verifying (only used to bound the cache lifetime). */
function expiresInMs(jwt, now) {
  try {
    const payload = JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString("utf8"));
    return typeof payload.exp === "number" ? payload.exp * 1000 - now : null;
  } catch {
    return null;
  }
}

/**
 * Wraps a token verifier with a short in-memory cache.
 *
 * Why: verifying a token is a network call to Supabase Auth, and EVERY request does it. Under load
 * that is the slowest and most rate-limited step, and a busy app (polling every few seconds) pays it
 * thousands of times for the same token.
 *
 * Safety:
 *  - only SUCCESSFUL checks are cached (a bad token is re-checked every time);
 *  - an entry never outlives the token's own `exp`;
 *  - the key is a hash, not the token;
 *  - the cost is that blocking a user or revoking a session takes up to `ttlMs` (10 s) to bite.
 *    `evict(token)` removes a token at once (used on logout).
 *
 * @param {import("./authenticate.js").TokenVerifier} verify
 * @param {{ ttlMs?: number, max?: number, now?: () => number }} [opts]
 * @returns {import("./authenticate.js").TokenVerifier & { evict: (token: string) => void, size: () => number }}
 */
export function withTokenCache(verify, { ttlMs = 10_000, max = 2_000, now = Date.now } = {}) {
  /** @type {Map<string, { user: object, until: number }>} */
  const cache = new Map();
  const keyOf = (token) => createHash("sha256").update(token).digest("hex");

  async function cached(token) {
    const key = keyOf(token);
    const hit = cache.get(key);
    const t = now();
    if (hit) {
      if (hit.until > t) return hit.user;
      cache.delete(key);
    }

    const user = await verify(token);
    if (!user) return null;

    const remaining = expiresInMs(token, t);
    // Unreadable or already-expired expiry: do not cache (let Supabase decide every time).
    if (remaining !== null && remaining > 0) {
      cache.set(key, { user, until: t + Math.min(ttlMs, remaining) });
      // Bounded memory: drop the oldest entries first (Map keeps insertion order).
      while (cache.size > max) cache.delete(cache.keys().next().value);
    }
    return user;
  }

  cached.evict = (token) => {
    cache.delete(keyOf(token));
  };
  cached.size = () => cache.size;
  return cached;
}
