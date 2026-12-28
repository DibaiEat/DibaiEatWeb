import { z } from "zod";
import { couponCode } from "../coupons/coupons.module.js";

export const orderParamsSchema = z.strictObject({ orderId: z.uuid() });

export const orderLine = z.strictObject({
  itemId: z.uuid(),
  variantId: z.uuid().nullable().optional(),
  quantity: z.number().int().min(1).max(50),
  addons: z
    .array(z.strictObject({ addonId: z.uuid(), quantity: z.number().int().min(1).max(10) }))
    .max(30)
    .optional(),
  note: z.string().trim().max(200).optional(),
});

/**
 * The client only says WHAT it wants. Prices, fees, tax and totals are never accepted from it:
 * there is deliberately no field for them.
 */
export const quoteSchema = z.strictObject({
  restaurantId: z.uuid(),
  addressId: z.uuid(),
  items: z.array(orderLine).min(1).max(50),
  // The discount is computed by the server from the code; the client cannot name an amount.
  couponCode: couponCode.optional(),
});

export const placeOrderSchema = quoteSchema.extend({
  paymentMethod: z.enum(["cod", "wallet", "razorpay"]),
  customerNote: z.string().trim().max(300).optional(),
});

export const cancelOrderSchema = z
  .strictObject({ reason: z.string().trim().min(2).max(200).optional() })
  .default({});

export const listOrdersQuerySchema = z.strictObject({
  before: z.iso.datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
