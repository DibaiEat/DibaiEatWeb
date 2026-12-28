import { createHash, randomUUID } from "node:crypto";
import { Router } from "express";
import { AppError, badRequest } from "../../common/errors/app-error.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { createPaymentChecker } from "./payment-checker.js";

const LINK_TTL_MINUTES = 18; // Razorpay needs >= 15; the unpaid-order sweeper runs at 20
const LINK_EVENTS = new Set([
  "payment_link.paid",
  "payment_link.expired",
  "payment_link.cancelled",
]);

/**
 * Online payments (Razorpay payment links) + the webhook that confirms them.
 * @param {{ admin: import("@supabase/supabase-js").SupabaseClient,
 *           razorpay?: ReturnType<typeof import("../../infra/razorpay/razorpay.js").createRazorpay>,
 *           settings: { get: () => Promise<{ currency: { code: string } }> },
 *           log?: { info: Function, warn: Function, error: Function } }} deps
 */
export function createPaymentsService({ admin, razorpay, settings, log }) {
  const checker = razorpay ? createPaymentChecker({ admin, razorpay, settings, log }) : null;

  return {
    enabled: Boolean(razorpay),

    /**
     * Looks up the open payment of an order (or one top-up) at Razorpay and books it if it was paid,
     * so a late or lost webhook never leaves a customer who paid with an unpaid order. Never throws.
     * @param {{ orderId?: string, paymentId?: string, force?: boolean }} which
     * @returns {Promise<boolean>} true when something changed (read the order or top-up again)
     */
    refresh: async (which) => (checker ? checker.refresh(which) : false),

    /** After an unpaid order was cancelled: close its pay page at Razorpay too. Never throws. */
    closeLinks: async (orderId) => {
      await checker?.closeLinks(orderId);
    },

    /** One round over recent unconfirmed payments (background job). */
    sweep: async () => (checker ? checker.sweep() : 0),

    /** Starts that round every minute. Returns a stop function. */
    start: (intervalMs = 60_000) => {
      if (!checker) return () => {};
      const timer = setInterval(checker.sweep, intervalMs);
      timer.unref?.();
      return () => clearInterval(timer);
    },

    /** Payment methods customers may use right now: enabled by the admin AND (for online) configured. */
    async methods() {
      const { paymentMethods } = await settings.get();
      return ["cod", "wallet", "razorpay"].filter(
        (m) => paymentMethods[m] && (m !== "razorpay" || razorpay),
      );
    },

    /**
     * Creates (or reuses) the pay link of an unpaid order. The amount comes from the ORDER row
     * (computed by the server), never from the client.
     * @param {{ id: string, userId: string, orderNumber: string, totalPaise: number }} order
     */
    async startPayment(order) {
      if (!razorpay) {
        throw new AppError(503, "online_payments_unavailable", "Online payment is not available.");
      }
      const { data: existing, error: existingError } = await admin
        .from("payments")
        .select("id, short_url, expires_at")
        .eq("order_id", order.id)
        .eq("status", "created")
        .gt("expires_at", new Date().toISOString())
        .limit(1)
        .maybeSingle();
      throwDbError(existingError);
      if (existing)
        return { paymentId: existing.id, url: existing.short_url, expiresAt: existing.expires_at };

      const paymentId = randomUUID();
      const expiresAt = new Date(Date.now() + LINK_TTL_MINUTES * 60_000);
      const { currency } = await settings.get();
      const link = await razorpay.createPaymentLink({
        amountPaise: order.totalPaise,
        currency: currency.code,
        referenceId: paymentId, // our id: how the webhook finds this payment again
        description: `DEat order ${order.orderNumber}`,
        returnPath: `/order/${order.id}`,
        expiresAtSeconds: Math.floor(expiresAt.getTime() / 1000),
      });
      const { error } = await admin.from("payments").insert({
        id: paymentId,
        order_id: order.id,
        user_id: order.userId,
        provider_ref: link.id,
        short_url: link.shortUrl,
        amount_paise: order.totalPaise,
        expires_at: expiresAt.toISOString(),
      });
      throwDbError(error);
      return { paymentId, url: link.shortUrl, expiresAt: expiresAt.toISOString() };
    },

    /**
     * Starts a wallet top-up: a Razorpay link for exactly `amountPaise`, owned by `userId`. The wallet
     * is credited only when the verified webhook says it was paid. An unpaid link of the same amount
     * is reused, so tapping "pay" again never piles up links.
     */
    async startTopup(userId, amountPaise) {
      if (!razorpay) {
        throw new AppError(503, "online_payments_unavailable", "Online payment is not available.");
      }
      const { data: existing, error: existingError } = await admin
        .from("payments")
        .select("id, short_url, expires_at")
        .eq("user_id", userId)
        .eq("purpose", "topup")
        .eq("status", "created")
        .eq("amount_paise", amountPaise)
        .gt("expires_at", new Date(Date.now() + 2 * 60_000).toISOString())
        .limit(1)
        .maybeSingle();
      throwDbError(existingError);
      if (existing) {
        return {
          paymentId: existing.id,
          url: existing.short_url,
          expiresAt: existing.expires_at,
          amountPaise,
        };
      }

      const paymentId = randomUUID();
      const expiresAt = new Date(Date.now() + LINK_TTL_MINUTES * 60_000);
      const { currency } = await settings.get();
      const link = await razorpay.createPaymentLink({
        amountPaise,
        currency: currency.code,
        referenceId: paymentId,
        description: "DEat wallet top-up",
        returnPath: `/wallet-success?id=${paymentId}`,
        expiresAtSeconds: Math.floor(expiresAt.getTime() / 1000),
      });
      const { error } = await admin.from("payments").insert({
        id: paymentId,
        order_id: null,
        purpose: "topup",
        user_id: userId,
        provider_ref: link.id,
        short_url: link.shortUrl,
        amount_paise: amountPaise,
        expires_at: expiresAt.toISOString(),
      });
      throwDbError(error);
      return { paymentId, url: link.shortUrl, expiresAt: expiresAt.toISOString(), amountPaise };
    },

    /**
     * Handles a Razorpay webhook. `rawBody` MUST be the untouched request bytes.
     * Steps: verify the signature, dedupe by event id, then ask Razorpay how that link stands. The
     * amounts in the event itself are not used, so even somebody who knew the webhook secret could
     * not make an unpaid order look paid. Always safe to receive twice.
     */
    async handleWebhook(rawBody, signature, eventIdHeader) {
      if (!razorpay) throw new AppError(404, "not_found", "Not found");
      if (!razorpay.verifyWebhook(rawBody, signature)) {
        log?.warn({}, "razorpay webhook: bad signature");
        throw new AppError(400, "invalid_signature", "Invalid signature");
      }

      let event;
      try {
        event = JSON.parse(rawBody.toString("utf8"));
      } catch {
        throw badRequest("Invalid payload");
      }
      const type = typeof event?.event === "string" ? event.event.slice(0, 60) : "unknown";
      const link = event?.payload?.payment_link?.entity;
      const eventId = (eventIdHeader || createHash("sha256").update(rawBody).digest("hex")).slice(
        0,
        100,
      );

      // Remember the event first: a replay of the same event does nothing.
      const { error: dedupeError } = await admin
        .from("payment_events")
        .insert({ event_id: eventId, event_type: type, provider_ref: link?.id ?? null });
      if (dedupeError?.code === "23505") return { duplicate: true };
      throwDbError(dedupeError);

      try {
        if (LINK_EVENTS.has(type) && typeof link?.id === "string") {
          const result = await checker.checkLink(link.id);
          // Razorpay said "paid" but its own record does not yet: have it call again
          if (type === "payment_link.paid" && result === "open") {
            throw new AppError(503, "payment_not_settled", "Try again");
          }
        }
        // any other event type is acknowledged and ignored
      } catch (err) {
        // let Razorpay retry: forget the event so the retry is processed
        await admin.from("payment_events").delete().eq("event_id", eventId);
        throw err;
      }
      return { ok: true };
    },
  };
}

/** Mounted BEFORE the JSON parser (needs the raw body): POST /v1/webhooks/razorpay */
export function createWebhookRouter({ payments, rawBody, limiter }) {
  const router = Router();
  router.post("/razorpay", limiter, rawBody, async (req, res) => {
    const result = await payments.handleWebhook(
      req.body,
      req.get("x-razorpay-signature"),
      req.get("x-razorpay-event-id"),
    );
    res.status(200).json(result);
  });
  return router;
}
