import { Router } from "express";
import { requireRole } from "../../common/middleware/authenticate.js";
import { keyedLimiter } from "../../common/middleware/rate-limit.js";
import { validate } from "../../common/middleware/validate.js";
import {
  createDriverSchema,
  deliverSchema,
  driverStatusSchema,
  historyQuerySchema,
  locationSchema,
  offerParamsSchema,
  onlineSchema,
  orderParamsSchema,
  receiveCashSchema,
  releaseSchema,
  respondSchema,
  updateDriverSchema,
  userParamsSchema,
} from "./driver.schemas.js";

const perUser = (name, max, windowMs = 60_000) =>
  keyedLimiter({ max, windowMs, key: (req) => `${name}:${req.auth.id}` });

/** Mounted at /v1/driver (authenticated, drivers only). */
export function createDriverRouter({ drivers }) {
  const router = Router();
  router.use(requireRole("driver"));
  const order = validate("params", orderParamsSchema);

  router.get("/me", async (req, res) => {
    res.json(await drivers.me(req.auth.id));
  });

  router.put("/online", perUser("online", 20), validate("body", onlineSchema), async (req, res) => {
    res.json(await drivers.setOnline(req.auth.id, req.body));
  });

  router.post(
    "/location",
    perUser("location", 60),
    validate("body", locationSchema),
    async (req, res) => {
      await drivers.updateLocation(req.auth.id, req.body);
      res.status(204).end();
    },
  );

  router.get("/offer", async (req, res) => {
    res.json({ offer: await drivers.currentOffer(req.auth.id) });
  });

  router.post(
    "/offers/:offerId/respond",
    perUser("respond", 30),
    validate("params", offerParamsSchema),
    validate("body", respondSchema),
    async (req, res) => {
      res.json(await drivers.respond(req.auth.id, req.params.offerId, req.body));
    },
  );

  router.get("/orders/active", async (req, res) => {
    res.json({ order: await drivers.activeOrder(req.auth.id) });
  });

  router.get("/earnings", async (req, res) => {
    res.json(await drivers.earnings(req.auth.id));
  });

  router.get("/orders/history", validate("query", historyQuerySchema), async (req, res) => {
    res.json({ orders: await drivers.history(req.auth.id, req.query) });
  });

  router.post("/orders/:orderId/picked-up", perUser("pickup", 30), order, async (req, res) => {
    res.json({ order: await drivers.pickUp(req.auth.id, req.params.orderId) });
  });

  // Few attempts per minute on top of the database's own 5-wrong-codes lockout.
  router.post(
    "/orders/:orderId/delivered",
    perUser("deliver", 10),
    order,
    validate("body", deliverSchema),
    async (req, res) => {
      await drivers.deliver(req.auth.id, req.params.orderId, req.body.code);
      res.status(204).end();
    },
  );

  router.post(
    "/orders/:orderId/release",
    perUser("release", 10),
    order,
    validate("body", releaseSchema),
    async (req, res) => {
      await drivers.release(req.auth.id, req.params.orderId, req.body.reason);
      res.status(204).end();
    },
  );

  return router;
}

/** Mounted at /v1/admin/drivers behind requireSuperAdmin. */
export function createAdminDriversRouter({ drivers }) {
  const router = Router();

  router.get("/", async (_req, res) => {
    res.json({ drivers: await drivers.adminList() });
  });

  router.post("/", validate("body", createDriverSchema), async (req, res) => {
    res.status(201).json(await drivers.adminCreate(req.auth.id, req.body));
  });

  router.patch(
    "/:userId",
    validate("params", userParamsSchema),
    validate("body", updateDriverSchema),
    async (req, res) => {
      res.json(await drivers.adminUpdate(req.auth.id, req.params.userId, req.body));
    },
  );

  // The rider handed over the cash of their cash-on-delivery orders.
  router.post(
    "/:userId/cash",
    validate("params", userParamsSchema),
    validate("body", receiveCashSchema),
    async (req, res) => {
      res
        .status(201)
        .json(await drivers.adminReceiveCash(req.auth.id, req.params.userId, req.body));
    },
  );

  router.put(
    "/:userId/status",
    validate("params", userParamsSchema),
    validate("body", driverStatusSchema),
    async (req, res) => {
      res.json(await drivers.adminSetStatus(req.auth.id, req.params.userId, req.body.status));
    },
  );

  return router;
}
