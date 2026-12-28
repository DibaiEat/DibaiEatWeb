import { Router } from "express";
import { z } from "zod";
import { AppError, notFound } from "../../common/errors/app-error.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { keyedLimiter } from "../../common/middleware/rate-limit.js";
import { requireRole } from "../../common/middleware/authenticate.js";
import { validate } from "../../common/middleware/validate.js";

export const toWalletDto = (row) => ({ balancePaise: row?.balance_paise ?? 0 });

/** What a customer may add in one go (paise): Rs 50 to Rs 10,000. */
export const TOPUP_MIN_PAISE = 5_000;
export const TOPUP_MAX_PAISE = 1_000_000;
export const TOPUP_PRESETS_PAISE = [10_000, 25_000, 50_000, 100_000, 200_000, 500_000];

const topupSchema = z.strictObject({
  amountPaise: z.number().int().min(TOPUP_MIN_PAISE).max(TOPUP_MAX_PAISE),
});
const topupParams = z.strictObject({ id: z.uuid() });

const toTransaction = (t) => ({
  id: t.id,
  kind: t.kind,
  amountPaise: t.amount_paise,
  balanceAfterPaise: t.balance_after_paise,
  reason: t.reason,
  orderId: t.order_id,
  note: t.note,
  createdAt: t.created_at,
});

/**
 * The customer's DEat wallet (refunds, top-ups and wallet payments). Balances only ever change inside
 * the `wallet_apply` database function (append-only ledger); a top-up is credited by the verified
 * payment webhook, never by anything the app sends.
 */
export function createWalletService({ getUserClient }) {
  return {
    async get(token, userId) {
      const client = getUserClient(token);
      const [wallet, ledger] = await Promise.all([
        client.from("wallets").select("balance_paise").eq("user_id", userId).maybeSingle(),
        client
          .from("wallet_transactions")
          .select("id, kind, amount_paise, balance_after_paise, reason, order_id, note, created_at")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(30),
      ]);
      throwDbError(wallet.error);
      throwDbError(ledger.error);
      return { ...toWalletDto(wallet.data), transactions: (ledger.data ?? []).map(toTransaction) };
    },

    /** One top-up of the caller's (RLS: own rows only) and the balance now. */
    async topupStatus(token, userId, paymentId) {
      const client = getUserClient(token);
      const { data, error } = await client
        .from("payments")
        .select("id, status, amount_paise, paid_at, expires_at, purpose")
        .eq("id", paymentId)
        .eq("user_id", userId)
        .eq("purpose", "topup")
        .maybeSingle();
      throwDbError(error);
      if (!data) throw notFound("Top-up not found");
      const { data: wallet, error: walletError } = await client
        .from("wallets")
        .select("balance_paise")
        .eq("user_id", userId)
        .maybeSingle();
      throwDbError(walletError);
      const expired = data.status === "created" && new Date(data.expires_at) < new Date();
      return {
        id: data.id,
        status: expired ? "expired" : data.status,
        amountPaise: data.amount_paise,
        paidAt: data.paid_at,
        ...toWalletDto(wallet),
      };
    },
  };
}

/** Mounted at /v1/wallet (customers only). */
export function createWalletRouter({ wallet, payments, settings }) {
  const router = Router();
  router.use(requireRole("customer"));
  router.get("/", async (req, res) => {
    res.json(await wallet.get(req.token, req.auth.id));
  });

  // What the "add money" screen may offer (online payments must be on and configured).
  router.get("/topup-options", async (req, res) => {
    const { paymentMethods } = await settings.get();
    res.json({
      enabled: Boolean(payments.enabled && paymentMethods.razorpay),
      minPaise: TOPUP_MIN_PAISE,
      maxPaise: TOPUP_MAX_PAISE,
      presetsPaise: TOPUP_PRESETS_PAISE,
    });
  });

  router.post(
    "/topups",
    keyedLimiter({ max: 10, windowMs: 10 * 60_000, key: (req) => `topup:${req.auth.id}` }),
    validate("body", topupSchema),
    async (req, res) => {
      const { paymentMethods } = await settings.get();
      if (!paymentMethods.razorpay) {
        throw new AppError(503, "online_payments_unavailable", "Online payment is not available.");
      }
      const top = await payments.startTopup(req.auth.id, req.body.amountPaise);
      res.status(201).json({ topup: top });
    },
  );

  router.get("/topups/:id", validate("params", topupParams), async (req, res) => {
    let topup = await wallet.topupStatus(req.token, req.auth.id, req.params.id); // own rows only
    if (topup.status !== "paid" && (await payments.refresh({ paymentId: topup.id }))) {
      topup = await wallet.topupStatus(req.token, req.auth.id, req.params.id);
    }
    res.json({ topup });
  });
  return router;
}
