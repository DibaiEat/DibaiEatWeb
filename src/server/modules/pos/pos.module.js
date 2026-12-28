import { Router } from "express";
import { z } from "zod";
import { badRequest, notFound } from "../../common/errors/app-error.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { keyedLimiter } from "../../common/middleware/rate-limit.js";
import { requireStaff } from "../../common/middleware/roles.js";
import { validate } from "../../common/middleware/validate.js";
import { orderLine } from "../orders/orders.schemas.js";
import { mapOrderError, ORDER_COLUMNS, toOrderDto } from "../orders/orders.service.js";

const params = z.strictObject({ restaurantId: z.uuid() });
const body = z.strictObject({
  items: z.array(orderLine).min(1).max(50),
  paymentMethod: z.enum(["cash", "upi"]),
  customerName: z.string().trim().max(100).optional(),
  note: z.string().trim().max(300).optional(),
});
const METHOD = { cash: "pos_cash", upi: "pos_upi" };

/**
 * POS: restaurant staff ring up an in-store / phone sale. Prices come from the database, the tax
 * rate from the server settings, stock is reduced, and the sale is recorded as a completed, paid
 * order (so it appears in sales reports).
 */
export function createPosService({ admin, settings, access }) {
  return {
    async create(user, restaurantId, input, idempotencyKey) {
      await access.assertStaff(user, restaurantId);
      const { taxRateBps } = await settings.get();
      const { data: orderId, error } = await admin.rpc("place_pos_order", {
        p_restaurant_id: restaurantId,
        p_staff_id: user.id,
        p_idempotency_key: idempotencyKey,
        p_payment_method: METHOD[input.paymentMethod],
        p_lines: input.items.map((l) => ({
          item_id: l.itemId,
          variant_id: l.variantId ?? null,
          quantity: l.quantity,
          note: l.note ?? null,
          addons: (l.addons ?? []).map((a) => ({ addon_id: a.addonId, qty: a.quantity })),
        })),
        p_tax_rate_bps: taxRateBps,
        p_customer_name: input.customerName ?? null,
        p_note: input.note ?? null,
      });
      if (error) throw mapOrderError(error);

      const { data, error: readError } = await admin
        .from("orders")
        .select(
          `${ORDER_COLUMNS}, order_items(id, name, variant_name, unit_price_paise, quantity, addons, note, line_total_paise)`,
        )
        .eq("id", orderId)
        .eq("restaurant_id", restaurantId)
        .maybeSingle();
      throwDbError(readError);
      if (!data) throw notFound("Order not found");
      return toOrderDto(data);
    },
  };
}

/** Mounted at /v1/restaurants (staff of the restaurant). */
export function createPosRouter({ pos }) {
  const router = Router();
  router.post(
    "/:restaurantId/pos/orders",
    requireStaff,
    keyedLimiter({ max: 120, windowMs: 60_000, key: (req) => `pos:${req.auth.id}` }),
    validate("params", params),
    validate("body", body),
    async (req, res) => {
      const key = z.uuid().safeParse(req.get("idempotency-key"));
      if (!key.success) throw badRequest("Idempotency-Key header (a UUID) is required");
      res
        .status(201)
        .json({ order: await pos.create(req.auth, req.params.restaurantId, req.body, key.data) });
    },
  );
  return router;
}
