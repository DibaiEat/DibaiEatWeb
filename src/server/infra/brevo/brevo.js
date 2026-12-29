const API = "https://api.brevo.com/v3";
const PLENTY = 100;
const REMEMBER_MS = 60_000;

/**
 * Sends mail through Brevo's API. `send` never throws: it answers whether the mail was handed over.
 * Nothing it reports or logs contains the key, an address or the text of a mail.
 *
 * When the daily limit is used up Brevo still accepts a mail and then silently drops it, so the credits
 * are looked at first. `keep` mails are left for more important ones (sign-in codes).
 * @param {{ apiKey: string, senderEmail: string, senderName: string, fetchImpl?: typeof fetch,
 *           now?: () => number }} cfg
 */
export function createBrevo({
  apiKey,
  senderEmail,
  senderName,
  fetchImpl = fetch,
  now = Date.now,
}) {
  const headers = { "api-key": apiKey, accept: "application/json" };
  let plentyUntil = 0;

  /** Mails left today, or null when Brevo does not say. */
  async function creditsLeft() {
    if (now() < plentyUntil) return PLENTY;
    try {
      const res = await fetchImpl(`${API}/account`, { headers, signal: AbortSignal.timeout(5000) });
      if (!res.ok) return null;
      const plans = (await res.json())?.plan;
      const limits = (Array.isArray(plans) ? plans : []).filter(
        (p) => p?.creditsType === "sendLimit" && p.type !== "sms" && Number.isFinite(p.credits),
      );
      if (limits.length === 0) return null;
      const left = Math.max(...limits.map((p) => p.credits));
      if (left >= PLENTY) plentyUntil = now() + REMEMBER_MS;
      return left;
    } catch {
      return null;
    }
  }

  /**
   * Why Brevo said no. Its "Authorised IPs" setting refuses servers whose address it does not know, and a
   * new account may send nothing until Brevo has activated it.
   */
  async function refusal(res) {
    try {
      const { message } = await res.json();
      if (res.status === 401 && /\bIP\b/.test(message)) return "ip_not_authorised";
      if (res.status === 403 && /not yet activated/i.test(message)) return "account_not_activated";
    } catch {
      // no readable answer: the status has to do
    }
    return `http_${res.status}`;
  }

  return {
    /**
     * @param {{ to: string, subject: string, html: string, text: string, keep?: number }} mail
     * @returns {Promise<{ ok: true } | { ok: false, reason: string }>}
     */
    async send({ to, subject, html, text, keep = 0 }) {
      const left = await creditsLeft();
      if (left !== null && left <= keep) return { ok: false, reason: "no_credits" };
      try {
        const res = await fetchImpl(`${API}/smtp/email`, {
          method: "POST",
          headers: { ...headers, "content-type": "application/json" },
          body: JSON.stringify({
            sender: { email: senderEmail, name: senderName },
            to: [{ email: to }],
            subject,
            htmlContent: html,
            textContent: text,
          }),
          signal: AbortSignal.timeout(8000),
        });
        return res.ok ? { ok: true } : { ok: false, reason: await refusal(res) };
      } catch {
        return { ok: false, reason: "unreachable" };
      }
    },
  };
}
