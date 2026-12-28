import { randomUUID } from "node:crypto";
import { couponDiscount } from "#shared";
import { Router } from "express";
import { z } from "zod";
import { AppError, notFound } from "../../common/errors/app-error.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { requireRole } from "../../common/middleware/authenticate.js";
import { keyedLimiter } from "../../common/middleware/rate-limit.js";
import { validate } from "../../common/middleware/validate.js";
import { createAttemptGuard } from "../../common/services/attempt-guard.js";
import { compact, paise } from "../../common/schemas.js";
import { recordAudit } from "../admin/audit.js";

export const couponCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{3,20}$/, "Coupon codes are 3-20 letters or digits");

const invalid = () =>
  new AppError(400, "coupon_invalid", "This coupon is not valid for your order.");
const expired = () => new AppError(400, "coupon_expired", "This coupon has expired.");
const minOrder = () => new AppError(400, "coupon_min_order", "Add more items to use this coupon.");
const used = () => new AppError(400, "coupon_limit", "This coupon has already been used.");

const COLUMNS =
  "id, code, description, discount_type, value, max_discount_paise, min_order_paise, restaurant_id, starts_at, ends_at, usage_limit, per_user_limit, used_count, is_active, is_public";

const toDto = (c) => ({
  id: c.id,
  code: c.code,
  description: c.description,
  discountType: c.discount_type,
  value: c.value,
  maxDiscountPaise: c.max_discount_paise,
  minOrderPaise: c.min_order_paise,
  restaurantId: c.restaurant_id,
  startsAt: c.starts_at,
  endsAt: c.ends_at,
  usageLimit: c.usage_limit,
  perUserLimit: c.per_user_limit,
  usedCount: c.used_count,
  isActive: c.is_active,
  isPublic: c.is_public,
});

/** What a customer sees of a coupon. */
const offer = (c) => ({
  code: c.code,
  description: c.description,
  discountType: c.discount_type,
  value: c.value,
  maxDiscountPaise: c.max_discount_paise,
  minOrderPaise: c.min_order_paise,
  restaurant: c.restaurant_id ? { id: c.restaurant_id, name: c.restaurants?.name ?? null } : null,
  endsAt: c.ends_at,
});

/**
 * Coupons are never readable by clients (the table has no grants), so codes cannot be listed or
 * guessed from the app. `preview` validates a code for the cart screen using the SAME rules and
 * discount formula as `place_order`, which re-checks and redeems the coupon atomically.
 */
export function createCouponsService({ admin }) {
  // Codes are short, so guessing is the attack: 10 wrong tries per 15 minutes per customer.
  const guesses = createAttemptGuard({
    max: 10,
    windowMs: 15 * 60_000,
    code: "coupon_attempts",
    message: "Too many coupon attempts. Please try again later.",
  });

  async function previewCode(userId, code, restaurantId, subtotal) {
    const { data: c, error } = await admin
      .from("coupons")
      .select(COLUMNS)
      .eq("code", code)
      .eq("is_active", true)
      .maybeSingle();
    throwDbError(error);
    if (!c) throw invalid();

    const now = Date.now();
    if (c.starts_at && new Date(c.starts_at).getTime() > now) throw invalid();
    if (c.ends_at && new Date(c.ends_at).getTime() <= now) throw expired();
    if (c.restaurant_id && c.restaurant_id !== restaurantId) throw invalid();
    if (subtotal < c.min_order_paise) throw minOrder();
    if (c.usage_limit !== null && c.used_count >= c.usage_limit) throw used();

    const { data: mine, error: redemptionError } = await admin
      .from("coupon_redemptions")
      .select("id")
      .eq("coupon_id", c.id)
      .eq("user_id", userId)
      .limit(c.per_user_limit);
    throwDbError(redemptionError);
    if ((mine ?? []).length >= c.per_user_limit) throw used();

    return {
      id: c.id,
      code: c.code,
      discountPaise: couponDiscount(
        { type: c.discount_type, value: c.value, maxDiscountPaise: c.max_discount_paise },
        subtotal,
      ),
    };
  }

  return {
    /**
     * Validates a code for the cart. A WRONG code (any coupon error) counts against the customer’s
     * guess budget, a correct one does not, so a valid code cannot be found by trying many.
     */
    async preview(userId, code, restaurantId, subtotal) {
      guesses.assertAllowed(userId);
      try {
        return await previewCode(userId, code, restaurantId, subtotal);
      } catch (err) {
        if (err instanceof AppError && err.code.startsWith("coupon_")) guesses.fail(userId);
        throw err;
      }
    },

    /**
     * The coupons the admin chose to show customers, that this customer can use right now: switched on,
     * inside their dates, not used up, not already used up by this customer, and (when `restaurantId`
     * is given) valid for that restaurant. Private coupons never appear here.
     */
    async available(userId, restaurantId) {
      const { data, error } = await admin
        .from("coupons")
        .select(`${COLUMNS}, restaurants(name)`)
        .eq("is_active", true)
        .eq("is_public", true)
        .order("created_at", { ascending: false })
        .limit(50);
      throwDbError(error);
      const now = Date.now();
      const open = (data ?? []).filter(
        (c) =>
          (!c.starts_at || new Date(c.starts_at).getTime() <= now) &&
          (!c.ends_at || new Date(c.ends_at).getTime() > now) &&
          (c.usage_limit === null || c.used_count < c.usage_limit) &&
          (!restaurantId || !c.restaurant_id || c.restaurant_id === restaurantId),
      );
      if (open.length === 0) return [];
      if (!userId) return open.map(offer); // a visitor who is not signed in has used none
      const { data: mine, error: redemptionError } = await admin
        .from("coupon_redemptions")
        .select("coupon_id")
        .eq("user_id", userId)
        .in(
          "coupon_id",
          open.map((c) => c.id),
        );
      throwDbError(redemptionError);
      const usedBy = new Map();
      for (const r of mine ?? []) usedBy.set(r.coupon_id, (usedBy.get(r.coupon_id) ?? 0) + 1);
      return open.filter((c) => (usedBy.get(c.id) ?? 0) < c.per_user_limit).map(offer);
    },

    // ---- admin ----
    async list() {
      const { data, error } = await admin
        .from("coupons")
        .select(COLUMNS)
        .order("created_at", { ascending: false })
        .limit(200);
      throwDbError(error);
      return (data ?? []).map(toDto);
    },

    async create(actorId, input) {
      const id = randomUUID();
      await recordAudit(admin, {
        actorId,
        action: "coupon.created",
        targetType: "coupon",
        targetId: id,
        metadata: { code: input.code },
      });
      const { data, error } = await admin
        .from("coupons")
        .insert({
          id,
          code: input.code,
          description: input.description ?? null,
          discount_type: input.discountType,
          value: input.value,
          max_discount_paise: input.maxDiscountPaise ?? null,
          min_order_paise: input.minOrderPaise ?? 0,
          restaurant_id: input.restaurantId ?? null,
          starts_at: input.startsAt ?? null,
          ends_at: input.endsAt ?? null,
          usage_limit: input.usageLimit ?? null,
          per_user_limit: input.perUserLimit ?? 1,
          is_public: input.isPublic ?? false,
        })
        .select(COLUMNS)
        .single();
      throwDbError(error);
      return toDto(data);
    },

    /** Only operational fields can change; type/value are fixed so past orders stay explainable. */
    async update(actorId, couponId, input) {
      const patch = compact({
        description: input.description,
        is_active: input.isActive,
        starts_at: input.startsAt,
        ends_at: input.endsAt,
        usage_limit: input.usageLimit,
        per_user_limit: input.perUserLimit,
        is_public: input.isPublic,
        min_order_paise: input.minOrderPaise,
        max_discount_paise: input.maxDiscountPaise,
      });
      await recordAudit(admin, {
        actorId,
        action: "coupon.updated",
        targetType: "coupon",
        targetId: couponId,
        metadata: { fields: Object.keys(patch) },
      });
      const { data, error } = await admin
        .from("coupons")
        .update(patch)
        .eq("id", couponId)
        .select(COLUMNS)
        .maybeSingle();
      throwDbError(error);
      if (!data) throw notFound("Coupon not found");
      return toDto(data);
    },
  };
}

const when = z.iso.datetime({ offset: true });
const createSchema = z
  .strictObject({
    code: couponCode,
    description: z.string().trim().min(1).max(200).optional(),
    discountType: z.enum(["percent", "flat"]),
    value: z.number().int().min(1).max(10_000_000),
    maxDiscountPaise: paise.min(1).optional(),
    minOrderPaise: paise.optional(),
    restaurantId: z.uuid().optional(),
    startsAt: when.optional(),
    endsAt: when.optional(),
    usageLimit: z.number().int().min(1).max(1_000_000).optional(),
    perUserLimit: z.number().int().min(1).max(100).optional(),
    isPublic: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.discountType === "percent" && v.value > 100) {
      ctx.addIssue({ code: "custom", path: ["value"], message: "A percent coupon is 1-100" });
    }
    if (v.startsAt && v.endsAt && new Date(v.endsAt) <= new Date(v.startsAt)) {
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: "endsAt must be after startsAt" });
    }
  });

const updateSchema = z
  .strictObject({
    description: z.string().trim().min(1).max(200).nullable(),
    isActive: z.boolean(),
    startsAt: when.nullable(),
    endsAt: when.nullable(),
    usageLimit: z.number().int().min(1).max(1_000_000).nullable(),
    perUserLimit: z.number().int().min(1).max(100),
    isPublic: z.boolean(),
    minOrderPaise: paise,
    maxDiscountPaise: paise.min(1).nullable(),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, { message: "No fields to update" });

const params = z.strictObject({ couponId: z.uuid() });

/** Mounted at /v1/admin/coupons behind requireSuperAdmin. */
export function createAdminCouponsRouter({ coupons }) {
  const router = Router();
  router.get("/", async (_req, res) => {
    res.json({ coupons: await coupons.list() });
  });
  router.post("/", validate("body", createSchema), async (req, res) => {
    res.status(201).json({ coupon: await coupons.create(req.auth.id, req.body) });
  });
  router.patch(
    "/:couponId",
    validate("params", params),
    validate("body", updateSchema),
    async (req, res) => {
      res.json({ coupon: await coupons.update(req.auth.id, req.params.couponId, req.body) });
    },
  );
  return router;
}

const availableQuery = z.strictObject({ restaurantId: z.uuid().optional() });

/** Mounted at /v1/coupons (customers only): the public coupons this customer can use. */
export function createCustomerCouponsRouter({ coupons }) {
  const router = Router();
  router.use(requireRole("customer"));
  router.get(
    "/",
    keyedLimiter({ max: 60, windowMs: 60_000, key: (req) => `coupons-list:${req.auth.id}` }),
    validate("query", availableQuery),
    async (req, res) => {
      res.json({ coupons: await coupons.available(req.auth.id, req.query.restaurantId) });
    },
  );
  return router;
}
