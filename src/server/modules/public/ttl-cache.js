/**
 * A small in-memory cache. People asking for the same thing at the same moment share one load, a
 * failed load is not kept, and the oldest entries go first when it is full.
 */
export function createTtlCache({ ttlMs, max, now = Date.now }) {
  const entries = new Map();
  return {
    get(key, load) {
      const hit = entries.get(key);
      if (hit && hit.until > now()) return hit.value;
      const value = Promise.resolve().then(load);
      entries.delete(key);
      entries.set(key, { value, until: now() + ttlMs });
      value.catch(() => {
        if (entries.get(key)?.value === value) entries.delete(key);
      });
      if (entries.size > max) entries.delete(entries.keys().next().value);
      return value;
    },
    get size() {
      return entries.size;
    },
  };
}
