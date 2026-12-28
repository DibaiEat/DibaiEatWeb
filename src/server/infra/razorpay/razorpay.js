import { createHmac, timingSafeEqual } from "node:crypto";
import { AppError } from "../../common/errors/app-error.js";

const API_BASE = "https://api.razorpay.com/v1";

/**
 * Minimal Razorpay client (Payment Links + webhook verification).
 *
 * Why payment links: the customer pays on Razorpay's own hosted page (cards, UPI, wallets), so no
 * card data touches our app or API, and no native SDK is needed. The order is only marked paid when
 * Razorpay's SERVER calls our webhook; nothing the app sends can mark an order paid.
 *
 * @param {{ keyId: string, keySecret: string, webhookSecret: string, siteUrl?: string, fetchImpl?: typeof fetch }} cfg
 *   siteUrl: this website's address. With it, Razorpay sends the customer back here after paying.
 */
export function createRazorpay({ keyId, keySecret, webhookSecret, siteUrl, fetchImpl = fetch }) {
  const authorization = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
  const linkUrl = (id) => `${API_BASE}/payment_links/${encodeURIComponent(id)}`;

  return {
    /**
     * @param {{ amountPaise: number, currency: string, referenceId: string, description: string,
     *           expiresAtSeconds: number, returnPath?: string }} p
     *   returnPath: the page to come back to. It only SHOWS the result; the webhook decides it.
     * @returns {Promise<{ id: string, shortUrl: string }>}
     */
    async createPaymentLink(p) {
      let res;
      try {
        res = await fetchImpl(`${API_BASE}/payment_links`, {
          method: "POST",
          headers: { Authorization: authorization, "Content-Type": "application/json" },
          body: JSON.stringify({
            amount: p.amountPaise,
            currency: p.currency,
            accept_partial: false,
            reference_id: p.referenceId,
            description: p.description,
            expire_by: p.expiresAtSeconds,
            reminder_enable: false,
            ...(siteUrl && p.returnPath
              ? { callback_url: new URL(p.returnPath, siteUrl).href, callback_method: "get" }
              : {}),
          }),
          signal: AbortSignal.timeout(8_000),
        });
      } catch {
        throw new AppError(502, "payment_provider_unavailable", "Payment service unavailable");
      }
      if (!res.ok) {
        throw new AppError(502, "payment_provider_error", "Could not start the payment");
      }
      let body;
      try {
        body = await res.json();
      } catch {
        throw new AppError(502, "payment_provider_error", "Could not start the payment");
      }
      // Only ever hand the customer an https URL on a Razorpay domain.
      let host = "";
      try {
        const u = new URL(body?.short_url);
        host = u.protocol === "https:" ? u.hostname : "";
      } catch {
        /* invalid URL */
      }
      if (typeof body?.id !== "string" || !/(^|\.)rzp\.io$|(^|\.)razorpay\.com$/.test(host)) {
        throw new AppError(502, "payment_provider_error", "Could not start the payment");
      }
      return { id: body.id, shortUrl: body.short_url };
    },

    /**
     * Asks Razorpay itself how a link stands. This answer (our own https call with our own key) is
     * what decides whether an order is paid; a webhook only tells us when to ask.
     * @param {string} id
     * @returns {Promise<{ id: string, referenceId: unknown, status: unknown, currency: unknown,
     *                     amountPaid: unknown, paymentId: string | null }>}
     *   paymentId: the captured payment, null while no money was captured
     */
    async fetchPaymentLink(id) {
      let body;
      try {
        const res = await fetchImpl(linkUrl(id), {
          headers: { Authorization: authorization },
          signal: AbortSignal.timeout(4_000), // Razorpay waits only a few seconds for our webhook answer
        });
        if (!res.ok) throw new Error("refused");
        body = await res.json();
      } catch {
        throw new AppError(502, "payment_provider_unavailable", "Payment service unavailable");
      }
      const payments = Array.isArray(body?.payments) ? body.payments : [];
      const captured = payments.find(
        (p) => p?.status === "captured" && typeof p.payment_id === "string",
      );
      return {
        id: body?.id,
        referenceId: body?.reference_id,
        status: body?.status,
        currency: body?.currency,
        amountPaid: body?.amount_paid,
        paymentId: captured?.payment_id ?? null,
      };
    },

    /**
     * Closes a link nobody should pay any more. False when Razorpay refuses (already paid or closed)
     * or cannot be reached; the link then still ends by itself.
     * @param {string} id
     * @returns {Promise<boolean>}
     */
    async cancelPaymentLink(id) {
      try {
        const res = await fetchImpl(`${linkUrl(id)}/cancel`, {
          method: "POST",
          headers: { Authorization: authorization },
          signal: AbortSignal.timeout(4_000),
        });
        return res.ok;
      } catch {
        return false;
      }
    },

    /**
     * Verifies `X-Razorpay-Signature` = HMAC-SHA256(rawBody, webhookSecret), in constant time.
     * @param {Buffer} rawBody the EXACT bytes received (not re-serialized JSON)
     * @param {string | undefined} signature
     */
    verifyWebhook(rawBody, signature) {
      if (!Buffer.isBuffer(rawBody) || typeof signature !== "string") return false;
      const expected = createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
      const given = Buffer.from(signature, "utf8");
      const wanted = Buffer.from(expected, "utf8");
      return given.length === wanted.length && timingSafeEqual(given, wanted);
    },
  };
}
