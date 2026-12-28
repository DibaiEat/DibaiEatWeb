import { throwDbError } from "../../common/errors/db-error.js";

const COLUMNS = "id, status, provider_ref, created_at";
const LOOK_BACK_MS = 24 * 60 * 60_000; // a link lives 18 minutes; the rest is for outages
const YOUNG_MS = 30 * 60_000;
const PER_ROUND = 20; // calls to Razorpay in one background round
const PAGE_GAP_MS = 8_000; // a waiting page asks every few seconds; Razorpay is asked less often
const REMEMBERED = 5_000;

/**
 * Finds out from Razorpay itself whether a payment link was paid, and books it.
 *
 * Used by the webhook, by the page a customer returns to, and by a background round, so one lost
 * message never costs anybody money. All of them end in `mark_payment_paid`, which is atomic,
 * insists on the exact amount and does nothing the second time.
 *
 * @param {{ admin: import("@supabase/supabase-js").SupabaseClient,
 *           razorpay: ReturnType<typeof import("../../infra/razorpay/razorpay.js").createRazorpay>,
 *           settings: { get: () => Promise<{ currency: { code: string } }> },
 *           log?: { info: Function, warn: Function, error: Function } }} deps
 */
export function createPaymentChecker({ admin, razorpay, settings, log }) {
  /** payment id: when Razorpay may be asked again (Infinity = it gave its final answer) */
  const nextCheck = new Map();
  let running = false;

  const wait = (id, until) => {
    if (nextCheck.size >= REMEMBERED) nextCheck.clear();
    nextCheck.set(id, until);
  };
  const isDue = (id, now) => (nextCheck.get(id) ?? 0) <= now;

  /** @returns {Promise<"paid" | "closed" | "open">} */
  async function check(stored) {
    if (stored.status === "paid" || stored.status === "refunded") return "paid";
    const link = await razorpay.fetchPaymentLink(stored.provider_ref);
    const about = { paymentId: stored.id };

    if (link.id !== stored.provider_ref || link.referenceId !== stored.id) {
      log?.error(about, "razorpay: the link belongs to another payment");
      return "closed";
    }
    if (link.status === "expired" || link.status === "cancelled") {
      const { error } = await admin
        .from("payments")
        .update({ status: "expired" })
        .eq("id", stored.id)
        .eq("status", "created");
      throwDbError(error);
      return "closed";
    }
    if (link.status !== "paid" || !link.paymentId) return "open"; // nothing captured (yet)

    const { currency } = await settings.get();
    if (
      link.currency !== currency.code ||
      !Number.isSafeInteger(link.amountPaid) ||
      link.amountPaid <= 0
    ) {
      log?.error(about, "razorpay: paid in another currency or with an unusable amount");
      return "closed";
    }
    const { data: result, error } = await admin.rpc("mark_payment_paid", {
      p_payment_id: stored.id,
      p_provider_payment_id: link.paymentId.slice(0, 60),
      p_amount: link.amountPaid,
    });
    if (error) throw new Error(`mark_payment_paid failed: ${error.code ?? "unknown"}`);
    if (result === "AMOUNT_MISMATCH") {
      log?.error(about, "payment amount mismatch");
      return "closed";
    }
    log?.info({ ...about, result }, "payment confirmed");
    return "paid";
  }

  /** Asks, and remembers when to ask again. Throws when Razorpay or the database cannot answer. */
  async function ask(stored, now = Date.now()) {
    const young = now - new Date(stored.created_at).getTime() < YOUNG_MS;
    wait(stored.id, now + PAGE_GAP_MS); // also keeps two requests from asking at the same moment
    const result = await check(stored);
    if (result !== "open") wait(stored.id, Infinity);
    else if (!young) wait(stored.id, now + YOUNG_MS);
    return result;
  }

  /** Payments of one order, or one top-up, that have not been booked as paid. */
  async function unconfirmed({ orderId, paymentId }) {
    const { data, error } = await admin
      .from("payments")
      .select(COLUMNS)
      .eq(orderId ? "order_id" : "id", orderId ?? paymentId)
      .in("status", ["created", "expired"])
      .order("created_at", { ascending: false })
      .limit(5);
    throwDbError(error);
    return data ?? [];
  }

  return {
    /** For the webhook: how the link `linkId` stands. "unknown" when it is not one of ours. */
    async checkLink(linkId) {
      const { data: stored, error } = await admin
        .from("payments")
        .select(COLUMNS)
        .eq("provider_ref", linkId)
        .maybeSingle();
      throwDbError(error);
      if (!stored) {
        log?.warn({}, "razorpay webhook: not a payment of this website");
        return "unknown";
      }
      return ask(stored);
    },

    async refresh({ orderId, paymentId, force = false }) {
      try {
        const now = Date.now();
        const rows = (await unconfirmed({ orderId, paymentId })).filter(
          (p) => force || isDue(p.id, now),
        );
        const results = await Promise.all(rows.map((p) => ask(p, now)));
        return results.some((r) => r !== "open");
      } catch (err) {
        log?.warn({ err: err.message }, "payment check failed");
        return false;
      }
    },

    async closeLinks(orderId) {
      try {
        const rows = await unconfirmed({ orderId });
        await Promise.all(
          rows.map(async (p) => {
            // Refused: it was paid at the last moment (then the money goes to the wallet) or is over.
            if (!(await razorpay.cancelPaymentLink(p.provider_ref))) await ask(p);
            else wait(p.id, Infinity);
          }),
        );
      } catch (err) {
        log?.warn({ err: err.message }, "closing a payment link failed"); // the round looks again
      }
    },

    /** @returns {Promise<number>} how many payments were booked */
    async sweep() {
      if (running) return 0;
      running = true;
      let booked = 0;
      try {
        const now = Date.now();
        const { data, error } = await admin
          .from("payments")
          .select(COLUMNS)
          // An order that was cancelled as unpaid has "expired" here before Razorpay said so.
          .in("status", ["created", "expired"])
          .gt("created_at", new Date(now - LOOK_BACK_MS).toISOString())
          .order("created_at", { ascending: false })
          .limit(500);
        throwDbError(error);
        for (const p of (data ?? []).filter((row) => isDue(row.id, now)).slice(0, PER_ROUND)) {
          try {
            if ((await ask(p)) === "paid") booked += 1;
          } catch (err) {
            wait(p.id, Date.now() + 5 * 60_000);
            log?.warn({ paymentId: p.id, err: err.message }, "payment check failed");
          }
        }
      } catch (err) {
        log?.error({ err: err.message }, "payment round failed");
      } finally {
        running = false;
      }
      return booked;
    },
  };
}
