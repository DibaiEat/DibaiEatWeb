import { Router } from "express";
import { z } from "zod";
import { badRequest } from "../../common/errors/app-error.js";
import { keyedLimiter } from "../../common/middleware/rate-limit.js";
import { requireRole } from "../../common/middleware/authenticate.js";
import { validate } from "../../common/middleware/validate.js";
import {
  cancelOrderSchema,
  listOrdersQuerySchema,
  orderParamsSchema,
  placeOrderSchema,
  quoteSchema,
} from "./orders.schemas.js";

const perUser = (name, max, windowMs) =>
  keyedLimiter({ max, windowMs, key: (req) => `${name}:${req.auth.id}` });

/** Mounted at /v1/orders (authenticated, customers only). */
export function createOrdersRouter({ orders }) {
  const router = Router();
  router.use(requireRole("customer"));
  const params = validate("params", orderParamsSchema);

  // Price preview for the cart screen. Same code path as placing an order.
  router.post(
    "/quote",
    perUser("quote", 60, 60_000),
    validate("body", quoteSchema),
    async (req, res) => {
      res.json(await orders.quote(req.token, req.auth, req.body));
    },
  );

  // Requires an Idempotency-Key so a retry or double tap can never create two orders.
  router.post(
    "/",
    perUser("place-order", 10, 10 * 60_000),
    validate("body", placeOrderSchema),
    async (req, res) => {
      const key = z.uuid().safeParse(req.get("idempotency-key"));
      if (!key.success) throw badRequest("Idempotency-Key header (a UUID) is required");
      res.status(201).json({ order: await orders.place(req.token, req.auth, req.body, key.data) });
    },
  );

  router.get("/", validate("query", listOrdersQuerySchema), async (req, res) => {
    res.json({ orders: await orders.list(req.token, req.auth.id, req.query) });
  });

  router.get("/:orderId", params, async (req, res) => {
    res.json({ order: await orders.get(req.token, req.auth.id, req.params.orderId) });
  });

  // Pay link for an online order that is still unpaid (new link if the old one expired).
  router.post("/:orderId/pay", perUser("pay-order", 20, 10 * 60_000), params, async (req, res) => {
    res.json({ order: await orders.pay(req.token, req.auth, req.params.orderId) });
  });

  router.post(
    "/:orderId/cancel",
    perUser("cancel-order", 10, 10 * 60_000),
    params,
    validate("body", cancelOrderSchema),
    async (req, res) => {
      res.json({
        order: await orders.cancel(req.token, req.auth, req.params.orderId, req.body.reason),
      });
    },
  );

  return router;
}
