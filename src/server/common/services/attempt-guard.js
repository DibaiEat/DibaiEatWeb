import { AppError } from "../errors/app-error.js";

/**
 * Limits FAILED attempts per key (e.g. wrong coupon codes per user), so something with a small
 * search space cannot be brute-forced: a correct guess does not reset the counter, only time does.
 * In-memory (per process): behind several API instances use a shared store.
 *
 * @param {{ max: number, windowMs: number, code: string, message: string, now?: () => number,
 *           limit?: number }} cfg
 */
export function createAttemptGuard({
  max,
  windowMs,
  code,
  message,
  now = Date.now,
  limit = 10_000,
}) {
  /** @type {Map<string, { count: number, resetAt: number }>} */
  const failures = new Map();

  function live(key) {
    const entry = failures.get(key);
    if (!entry) return null;
    if (entry.resetAt <= now()) {
      failures.delete(key);
      return null;
    }
    return entry;
  }

  return {
    /** Throws 429 when `key` has used up its failed attempts. */
    assertAllowed(key) {
      if ((live(key)?.count ?? 0) >= max) throw new AppError(429, code, message);
    },
    /** Records one failed attempt. */
    fail(key) {
      const entry = live(key);
      if (entry) entry.count += 1;
      else {
        failures.set(key, { count: 1, resetAt: now() + windowMs });
        // Bounded memory: forget the oldest keys if someone floods us with distinct keys.
        while (failures.size > limit) failures.delete(failures.keys().next().value);
      }
    },
  };
}
