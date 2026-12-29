import { canTransition } from "#shared";
import { Router } from "express";
import { z } from "zod";
import { AppError, notFound } from "../../common/errors/app-error.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { requireStaff } from "../../common/middleware/roles.js";
import { keyedLimiter } from "../../common/middleware/rate-limit.js";
import { validate } from "../../common/middleware/validate.js";
import { ORDER_COLUMNS, toOrderDto } from "../orders/orders.service.js";

const ACTIVE = ["placed", "accepted", "preparing", "ready", "driver_assigned", "picked_up"];
const HISTORY = ["delivered", "rejected", "cancelled"];

// The only statuses the restaurant itself may set. Dispatch (driver_assigned/picked_up/delivered)
// belongs to the delivery flow, and cancelling an accepted order is an admin decision.
const VENDOR_STATUSES = ["accepted", "rejected", "preparing", "ready"];

const restaurantParams = z.strictObject({ restaurantId: z.uuid() });
const orderParams = z.strictObject({ restaurantId: z.uuid(), orderId: z.uuid() });
const listQuery = z.strictObject({
  scope: z.enum(["active", "history"]).default("active"),
  before: z.iso.datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(30),
});
const statusBody = z
  .strictObject({
    status: z.enum(VENDOR_STATUSES),
    reason: z.string().trim().min(2).max(200).optional(),
  })
  .refine((b) => b.status !== "rejected" || b.reason, {
    message: "A reason is required when rejecting an order",
    path: ["reason"],
  });

const DETAIL = `${ORDER_COLUMNS}, delivery_address, order_items(id, menu_item_id, name, variant_name, unit_price_paise, quantity, addons, note, line_total_paise), order_status_history(from_status, to_status, created_at, note)`;

/**
 * Restaurant-side order handling. Reads run as the staff member (RLS: can_manage_restaurant);
 * status changes go through the shared state machine and the atomic `transition_order` function.
 */
export function createVendorOrdersService({
  admin,
  getUserClient,
  access,
  dispatcher,
  settlements,
}) {
  async function load(token, restaurantId, orderId) {
    const { data, error } = await getUserClient(token)
      .from("orders")
      .select(DETAIL)
      .eq("id", orderId)
      .eq("restaurant_id", restaurantId)
      .maybeSingle();
    throwDbError(error);
    if (!data) throw notFound("Order not found");
    return toOrderDto(data);
  }

  /** The order with DEat's commission, which is money: for the owner and the DEat team, not managers. */
  async function withCommission(order, membership) {
    if (membership === "store_manager") return order;
    // The kitchen must see its order even when the commission cannot be read.
    const commission = await settlements.forOrder(order).catch(() => null);
    return { ...order, commission };
  }

  return {
    async list(token, user, restaurantId, { scope, before, limit }) {
      await access.assertStaff(user, restaurantId);
      let request = getUserClient(token)
        .from("orders")
        .select(DETAIL)
        .eq("restaurant_id", restaurantId)
        .in("status", scope === "active" ? ACTIVE : HISTORY)
        // kitchen queue is oldest-first; history is newest-first
        .order("placed_at", { ascending: scope === "active" });
      if (before) request = request.lt("placed_at", before);
      const { data, error } = await request.limit(limit);
      throwDbError(error);
      return (data ?? []).map(toOrderDto);
    },

    async get(token, user, restaurantId, orderId) {
      const membership = await access.assertStaff(user, restaurantId);
      return withCommission(await load(token, restaurantId, orderId), membership);
    },

    async setStatus(token, user, restaurantId, orderId, { status, reason }) {
      await access.assertStaff(user, restaurantId);
      const order = await load(token, restaurantId, orderId);
      if (!canTransition(order.status, status, user.role)) {
        throw new AppError(
          409,
          "invalid_transition",
          `Cannot move an order from ${order.status} to ${status}.`,
        );
      }
      if (status === "accepted") await settlements.ensureTerms([restaurantId]);
      const { error } = await admin.rpc("transition_order", {
        p_order_id: orderId,
        p_expected_from: order.status,
        p_to: status,
        p_actor_id: user.id,
        p_actor_role: user.role,
        p_note: reason ?? null,
      });
      if (error) {
        if (error.message === "STATE_CHANGED") {
          throw new AppError(
            409,
            "state_changed",
            "The order was just updated. Refresh and retry.",
          );
        }
        throw new Error(`transition failed: ${error.code ?? "unknown"}`);
      }
      // Food is ready: look for the nearest free driver right away (the 5 s loop is the safety net).
      if (status === "ready") dispatcher?.trigger();
      return load(token, restaurantId, orderId);
    },
  };
}

/** Mounted at /v1/restaurants (authenticated). */
export function createVendorOrdersRouter({ vendorOrders }) {
  const router = Router();
  router.use(requireStaff);

  router.get(
    "/:restaurantId/orders",
    validate("params", restaurantParams),
    validate("query", listQuery),
    async (req, res) => {
      res.json({
        orders: await vendorOrders.list(req.token, req.auth, req.params.restaurantId, req.query),
      });
    },
  );

  router.get(
    "/:restaurantId/orders/:orderId",
    validate("params", orderParams),
    async (req, res) => {
      const { restaurantId, orderId } = req.params;
      res.json({ order: await vendorOrders.get(req.token, req.auth, restaurantId, orderId) });
    },
  );

  router.post(
    "/:restaurantId/orders/:orderId/status",
    keyedLimiter({ max: 120, windowMs: 60_000, key: (req) => `order-status:${req.auth.id}` }),
    validate("params", orderParams),
    validate("body", statusBody),
    async (req, res) => {
      const { restaurantId, orderId } = req.params;
      res.json({
        order: await vendorOrders.setStatus(req.token, req.auth, restaurantId, orderId, req.body),
      });
    },
  );

  return router;
}
