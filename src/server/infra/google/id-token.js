import { createHash, createPublicKey, timingSafeEqual, verify } from "node:crypto";

const KEYS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const ISSUERS = ["accounts.google.com", "https://accounts.google.com"];
const LEEWAY_S = 60;
const REFETCH_MS = 60_000;

const json = (part) => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
const sameText = (a, b) => {
  const [x, y] = [Buffer.from(String(a ?? "")), Buffer.from(String(b ?? ""))];
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Google could not be asked for its keys: this says nothing about the person's token. */
export class GoogleUnavailable extends Error {}

/**
 * Checks the ID token behind "Continue with Google": signed by Google, made for THIS website, not
 * expired, and answering the question (nonce) this very page asked.
 * @param {{ clientId: string, fetchImpl?: typeof fetch, now?: () => number }} cfg
 */
export function createGoogleVerifier({ clientId, fetchImpl = fetch, now = Date.now }) {
  let keys = new Map();
  let freshUntil = 0;
  let askedAt = -Infinity;
  let asking = null;

  async function fetchKeys() {
    try {
      const res = await fetchImpl(KEYS_URL, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) throw new Error(`keys ${res.status}`);
      const body = await res.json();
      const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get("cache-control") ?? "")?.[1]);
      keys = new Map(
        body.keys
          .filter((k) => k.kty === "RSA" && k.kid)
          .map((k) => [k.kid, createPublicKey({ key: k, format: "jwk" })]),
      );
      askedAt = now();
      freshUntil = askedAt + Math.min(maxAge || 3600, 86_400) * 1000;
    } catch (err) {
      throw new GoogleUnavailable(err.message);
    }
  }
  const refresh = () => (asking ??= fetchKeys().finally(() => (asking = null)));

  async function keyFor(kid) {
    if (now() >= freshUntil) await refresh();
    // A key we have not seen: Google may just have changed them. Made-up ids must not make us ask often.
    else if (!keys.has(kid) && now() - askedAt > REFETCH_MS) await refresh();
    return keys.get(kid);
  }

  /** @returns {Promise<{ email: string, name: string | null, vouched: boolean } | null>} null = do not let this one in */
  return async function verifyIdToken(idToken, nonce) {
    let head, claims, signed, signature;
    try {
      const parts = idToken.split(".");
      if (parts.length !== 3) return null;
      head = json(parts[0]);
      claims = json(parts[1]);
      signed = Buffer.from(`${parts[0]}.${parts[1]}`);
      signature = Buffer.from(parts[2], "base64url");
    } catch {
      return null;
    }
    if (head?.alg !== "RS256" || typeof head.kid !== "string" || !claims) return null;
    const key = await keyFor(head.kid);
    if (!key || !verify("RSA-SHA256", signed, key, signature)) return null;

    const seconds = now() / 1000;
    if (!ISSUERS.includes(claims.iss) || claims.aud !== clientId) return null;
    if (!(claims.exp > seconds - LEEWAY_S) || !(claims.iat < seconds + LEEWAY_S)) return null;
    if (!sameText(claims.nonce, createHash("sha256").update(nonce).digest("hex"))) return null;

    if (typeof claims.email !== "string" || claims.email_verified !== true) return null;
    const email = claims.email.trim().toLowerCase();
    // Google only vouches for who owns an address today when it runs the mailbox: Gmail, or a company's
    // own Google Workspace (hd). Any other address may have changed hands since: those use the email code.
    if (!email.endsWith("@gmail.com") && !claims.hd) return { email, name: null, vouched: false };
    const name = typeof claims.name === "string" ? claims.name.trim().slice(0, 100) : "";
    return { email, name: name || null, vouched: true };
  };
}
