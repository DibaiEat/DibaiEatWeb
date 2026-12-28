import { Router } from "express";
import { z } from "zod";
import { AppError, badRequest, notFound } from "../../common/errors/app-error.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { keyedLimiter } from "../../common/middleware/rate-limit.js";
import { validate } from "../../common/middleware/validate.js";
import { recordAudit } from "../admin/audit.js";

const rating = z.number().int().min(1).max(5);
const comment = z.string().trim().max(500).optional();

const orderParams = z.strictObject({ orderId: z.uuid() });
const restaurantParams = z.strictObject({ restaurantId: z.uuid() });
const reviewParams = z.strictObject({ id: z.uuid() });
const pageQuery = {
  before: z.iso.datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
};
const restaurantQuery = z.strictObject({ ...pageQuery, itemId: z.uuid().optional() });
const adminQuery = z.strictObject({
  ...pageQuery,
  type: z.enum(["item", "driver"]).optional(),
  hidden: z.enum(["true", "false"]).optional(),
});

export const submitReviewSchema = z
  .strictObject({
    items: z
      .array(z.strictObject({ itemId: z.uuid(), rating, comment }))
      .max(20)
      .default([]),
    driver: z.strictObject({ rating, comment }).optional(),
  })
  .refine((b) => b.items.length > 0 || b.driver, {
    message: "Rate at least one dish or the driver",
  })
  .refine((b) => new Set(b.items.map((i) => i.itemId)).size === b.items.length, {
    message: "A dish can be rated once",
  });

const conflict = (code, message) => new AppError(409, code, message);
const REVIEW_ERRORS = {
  NOT_FOUND: () => notFound("Order not found"),
  NOT_DELIVERED: () =>
    conflict("not_delivered", "You can rate an order after it has been delivered."),
  REVIEW_WINDOW_CLOSED: () =>
    conflict("review_window_closed", "Ratings are open for 14 days after delivery."),
  ALREADY_REVIEWED: () => conflict("already_reviewed", "You already rated this order."),
  ITEM_NOT_IN_ORDER: () => badRequest("That dish is not part of this order."),
  NO_DRIVER: () => badRequest("This order had no delivery partner to rate."),
  INVALID_REVIEW: () => badRequest("Invalid rating"),
};

/** "Asha Rao" -> "Asha R." (public reviews never show a full name). */
export function shortName(fullName) {
  const parts = String(fullName ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "A customer";
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[1][0]}.`;
}

const dto = (r, names, { full = false } = {}) => ({
  id: r.id,
  targetType: r.target_type,
  itemId: r.menu_item_id,
  itemName: r.menu_items?.name ?? null,
  rating: r.rating,
  comment: r.comment,
  createdAt: r.created_at,
  reviewer: full ? (names.get(r.user_id) ?? null) : shortName(names.get(r.user_id)),
});

/**
 * Ratings. Customers rate dishes and the delivery partner AFTER delivery (the database checks that
 * the order is theirs, delivered and recent, and refuses a second rating). Dish reviews are
 * public, driver ratings are private (the driver only ever sees the average). Averages are
 * computed by a database trigger, never by the client.
 */
export function createReviewsService({ admin, getUserClient }) {
  async function namesOf(ids) {
    const unique = [...new Set(ids.filter(Boolean))];
    if (unique.length === 0) return new Map();
    const { data, error } = await admin.from("profiles").select("id, full_name").in("id", unique);
    throwDbError(error);
    return new Map((data ?? []).map((p) => [p.id, p.full_name]));
  }

  return {
    async submit(user, orderId, body) {
      const { error } = await admin.rpc("submit_review", {
        p_user_id: user.id,
        p_order_id: orderId,
        p_items: body.items,
        p_driver: body.driver ?? null,
      });
      if (error) {
        const make = REVIEW_ERRORS[error.message];
        if (make) throw make();
        throwDbError(error); // check violations (rating range) -> 400
        throw new Error("review rpc failed");
      }
    },

    /** What the caller already rated on this order (RLS: own rows). */
    async mine(token, userId, orderId) {
      const { data, error } = await getUserClient(token)
        .from("reviews")
        .select("id, target_type, menu_item_id, rating, comment, created_at, user_id")
        .eq("order_id", orderId)
        .eq("user_id", userId);
      throwDbError(error);
      return (data ?? []).map((r) => dto(r, new Map([[userId, null]]), { full: true }));
    },

    /** Public dish reviews of a restaurant (hidden ones never appear). */
    async forRestaurant(token, restaurantId, { itemId, before, limit }) {
      let request = getUserClient(token)
        .from("reviews")
        .select(
          "id, target_type, menu_item_id, rating, comment, created_at, user_id, menu_items(name)",
        )
        .eq("restaurant_id", restaurantId)
        .eq("target_type", "item")
        .eq("is_hidden", false)
        .order("created_at", { ascending: false });
      if (itemId) request = request.eq("menu_item_id", itemId);
      if (before) request = request.lt("created_at", before);
      const { data, error } = await request.limit(limit);
      throwDbError(error);
      const rows = data ?? [];
      const names = await namesOf(rows.map((r) => r.user_id));
      return rows.map((r) => dto(r, names));
    },

    async adminList({ type, hidden, before, limit }) {
      let request = admin
        .from("reviews")
        .select(
          "id, order_id, target_type, menu_item_id, driver_id, restaurant_id, rating, comment, is_hidden, created_at, user_id, menu_items(name), restaurants(name)",
        )
        .order("created_at", { ascending: false });
      if (type) request = request.eq("target_type", type);
      if (hidden) request = request.eq("is_hidden", hidden === "true");
      if (before) request = request.lt("created_at", before);
      const { data, error } = await request.limit(limit);
      throwDbError(error);
      const rows = data ?? [];
      const names = await namesOf(rows.flatMap((r) => [r.user_id, r.driver_id]));
      return rows.map((r) => ({
        ...dto(r, names, { full: true }),
        orderId: r.order_id,
        restaurant: r.restaurants?.name ?? null,
        driver: r.driver_id ? (names.get(r.driver_id) ?? null) : null,
        hidden: r.is_hidden,
      }));
    },

    /** Moderation: hide/unhide a review (the averages follow). Audited before it happens. */
    async setHidden(actorId, id, hidden) {
      const { data: row, error } = await admin
        .from("reviews")
        .select("id, is_hidden")
        .eq("id", id)
        .maybeSingle();
      throwDbError(error);
      if (!row) throw notFound("Review not found");
      await recordAudit(admin, {
        actorId,
        action: hidden ? "review.hide" : "review.unhide",
        targetType: "review",
        targetId: id,
      });
      const { error: updateError } = await admin
        .from("reviews")
        .update({ is_hidden: hidden })
        .eq("id", id);
      throwDbError(updateError);
    },
  };
}

const perUser = (name, max, windowMs = 60_000) =>
  keyedLimiter({ max, windowMs, key: (req) => `${name}:${req.auth.id}` });

/** Mounted at /v1/orders/:orderId/reviews (customers only). */
export function createOrderReviewsRouter({ reviews }) {
  const router = Router({ mergeParams: true });
  router.get("/", validate("params", orderParams), async (req, res) => {
    res.json({ reviews: await reviews.mine(req.token, req.auth.id, req.params.orderId) });
  });
  router.post(
    "/",
    perUser("review-submit", 20, 10 * 60_000),
    validate("params", orderParams),
    validate("body", submitReviewSchema),
    async (req, res) => {
      await reviews.submit(req.auth, req.params.orderId, req.body);
      res
        .status(201)
        .json({ reviews: await reviews.mine(req.token, req.auth.id, req.params.orderId) });
    },
  );
  return router;
}

/** Added to the /v1/restaurants router: GET /:restaurantId/reviews (any signed-in user). */
export function createRestaurantReviewsRouter({ reviews }) {
  const router = Router();
  router.get(
    "/:restaurantId/reviews",
    perUser("reviews-list", 120),
    validate("params", restaurantParams),
    validate("query", restaurantQuery),
    async (req, res) => {
      res.json({
        reviews: await reviews.forRestaurant(req.token, req.params.restaurantId, req.query),
      });
    },
  );
  return router;
}

/** Mounted at /v1/admin/reviews behind requireSuperAdmin. */
export function createAdminReviewsRouter({ reviews }) {
  const router = Router();
  router.get("/", validate("query", adminQuery), async (req, res) => {
    res.json({ reviews: await reviews.adminList(req.query) });
  });
  router.patch(
    "/:id",
    validate("params", reviewParams),
    validate("body", z.strictObject({ hidden: z.boolean() })),
    async (req, res) => {
      await reviews.setHidden(req.auth.id, req.params.id, req.body.hidden);
      res.status(204).end();
    },
  );
  return router;
}
