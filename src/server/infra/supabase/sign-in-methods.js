const FRESH_MS = 5 * 60_000;
const RETRY_MS = 30_000;

/**
 * Whether Supabase has sign-in by mobile number switched on (Authentication, Providers, Phone).
 * Asked from Supabase itself, so the website offers it as soon as it works and never before.
 */
export function createPhoneSignInCheck({ url, key, fetchImpl = fetch, now = Date.now }) {
  let phone = false;
  let until = 0;
  let asking = null;

  return async function phoneSignIn() {
    if (now() < until) return phone;
    asking ??= (async () => {
      try {
        const res = await fetchImpl(`${url}/auth/v1/settings`, {
          headers: { apikey: key },
          signal: AbortSignal.timeout(4000),
        });
        if (!res.ok) throw new Error("no answer");
        phone = (await res.json())?.external?.phone === true;
        until = now() + FRESH_MS;
      } catch {
        until = now() + RETRY_MS; // keep the last known answer
      } finally {
        asking = null;
      }
      return phone;
    })();
    return asking;
  };
}
