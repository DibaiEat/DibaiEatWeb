import { Router } from "express";
import { z } from "zod";
import { throwDbError } from "../../common/errors/db-error.js";
import { validate } from "../../common/middleware/validate.js";
import { recordAudit } from "../admin/audit.js";

const money = z.number().int().min(0).max(10_000_000);

export const deliverySchema = z
  .object({
    mode: z.enum(["fixed", "distance", "flexible"]),
    fixedPaise: money,
    basePaise: money,
    perKmPaise: money,
    freeKm: z.number().min(0).max(100),
    maxKm: z.number().min(0.5).max(100),
    tiers: z.array(z.object({ uptoKm: z.number().min(0).max(100), feePaise: money })).max(10),
  })
  .refine((d) => d.mode !== "flexible" || d.tiers.length > 0, {
    message: "Flexible mode needs at least one tier",
    path: ["tiers"],
  });

export const dispatchSchema = z.object({
  radiusKm: z.number().min(0.5).max(50),
  offerSeconds: z.number().int().min(10).max(300),
  maxAttempts: z.number().int().min(1).max(50),
});

const currencySchema = z.object({ code: z.string().length(3), symbol: z.string().min(1).max(4) });
const taxSchema = z.number().int().min(0).max(10_000);

const paymentMethodsSchema = z
  .object({ cod: z.boolean(), wallet: z.boolean(), razorpay: z.boolean() })
  .refine((m) => m.cod || m.wallet || m.razorpay, {
    message: "At least one payment method must stay enabled",
  });

// Used for the "day" boundaries of sales reports.
const timezoneSchema = z
  .string()
  .min(1)
  .max(60)
  .refine(
    (tz) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    },
    { message: "Unknown timezone" },
  );

const settingsSchema = z.object({
  taxRateBps: taxSchema,
  currency: currencySchema,
  delivery: deliverySchema,
  // How far from the restaurant a driver may be, how long an offer lasts, and how many drivers
  // are tried before the order is left for an admin.
  dispatch: dispatchSchema.default({ radiusKm: 5, offerSeconds: 45, maxAttempts: 8 }),
  // Which payment methods customers may choose (online also needs Razorpay to be configured).
  paymentMethods: paymentMethodsSchema.default({ cod: true, wallet: true, razorpay: true }),
  timezone: timezoneSchema.default("Asia/Kolkata"),
  // DEat's share of the food sales of a restaurant without a rate of its own (1500 = 15%). Changed on
  // the Payouts page (settlements), because the restaurants on this rate change with it.
  commissionBps: z.number().int().min(0).max(5000).default(1500),
});

const CACHE_MS = 30_000;

// API field -> app_settings key
const KEYS = {
  taxRateBps: "tax_rate_bps",
  currency: "currency",
  delivery: "delivery",
  dispatch: "dispatch",
  paymentMethods: "payment_methods",
  timezone: "timezone",
  commissionBps: "commission_bps",
};

/**
 * Admin-managed settings (tax, delivery fee rules, currency, dispatch). Read with the service key
 * and validated, so a malformed row can never produce a nonsense price. Cached for 30 seconds
 * (and dropped immediately when an admin changes a value).
 * @param {{ admin: import("@supabase/supabase-js").SupabaseClient }} deps
 */
export function createSettingsService({ admin }) {
  let cache = null;

  const service = {
    async get() {
      if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;
      const { data, error } = await admin.from("app_settings").select("key, value");
      if (error) throw new Error(`settings query failed: ${error.code ?? "unknown"}`);
      const byKey = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
      const parsed = settingsSchema.safeParse({
        taxRateBps: byKey.tax_rate_bps,
        currency: byKey.currency,
        delivery: byKey.delivery,
        dispatch: byKey.dispatch,
        paymentMethods: byKey.payment_methods,
        timezone: byKey.timezone,
        commissionBps: byKey.commission_bps,
      });
      if (!parsed.success) throw new Error("app_settings are invalid");
      cache = { at: Date.now(), value: parsed.data };
      return parsed.data;
    },

    invalidate() {
      cache = null;
    },

    /** Super admin: change one or more settings (audited first; each value re-validated). */
    async update(actorId, changes) {
      await recordAudit(admin, {
        actorId,
        action: "settings.updated",
        targetType: "settings",
        targetId: "app_settings",
        metadata: { keys: Object.keys(changes), values: changes },
      });
      for (const [field, value] of Object.entries(changes)) {
        const { error } = await admin
          .from("app_settings")
          .upsert({ key: KEYS[field], value }, { onConflict: "key" });
        throwDbError(error);
      }
      service.invalidate();
      return service.get();
    },
  };
  return service;
}

const updateSchema = z
  .strictObject({
    taxRateBps: taxSchema,
    currency: currencySchema,
    delivery: deliverySchema,
    dispatch: dispatchSchema,
    paymentMethods: paymentMethodsSchema,
    timezone: timezoneSchema,
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, { message: "No settings to update" });

/** Mounted at /v1/admin/settings behind requireSuperAdmin. */
export function createAdminSettingsRouter({ settings }) {
  const router = Router();
  router.get("/", async (_req, res) => {
    res.json({ settings: await settings.get() });
  });
  router.put("/", validate("body", updateSchema), async (req, res) => {
    res.json({ settings: await settings.update(req.auth.id, req.body) });
  });
  return router;
}

/** Mounted at /v1/config (any signed-in user): what the apps need to render prices and payments. */
export function createConfigRouter({ settings, payments }) {
  const router = Router();
  router.get("/", async (_req, res) => {
    const s = await settings.get();
    res.json({
      currency: s.currency,
      taxRateBps: s.taxRateBps,
      paymentMethods: await payments.methods(),
    });
  });
  return router;
}
