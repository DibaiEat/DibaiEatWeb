import { Router } from "express";
import { requireRole } from "../../common/middleware/authenticate.js";
import { requireStaff } from "../../common/middleware/roles.js";
import { validate } from "../../common/middleware/validate.js";
import {
  addStaffSchema,
  createRestaurantSchema,
  restaurantParamsSchema,
  setRestaurantStatusSchema,
  staffParamsSchema,
  updateRestaurantSchema,
} from "./restaurants.schemas.js";

/** Mounted at /v1/restaurants (authenticated). Fine-grained access is enforced by RLS + service checks. */
export function createRestaurantsRouter({ restaurants }) {
  const router = Router();
  const params = validate("params", restaurantParamsSchema);

  // Restaurants the caller works at (all of them for super admin). A plain account that is still
  // registering its restaurant may ask too: it works nowhere yet, so the list is empty.
  const mayAsk = requireRole("customer", "store_manager", "vendor_owner", "super_admin");
  router.get("/mine", mayAsk, async (req, res) => {
    res.json({ restaurants: await restaurants.listMine(req.token, req.auth) });
  });

  // Any signed-in user: RLS only returns ACTIVE restaurants (or ones the caller manages).
  router.get("/:restaurantId", params, async (req, res) => {
    res.json({ restaurant: await restaurants.get(req.token, req.params.restaurantId) });
  });

  router.patch(
    "/:restaurantId",
    requireStaff,
    params,
    validate("body", updateRestaurantSchema),
    async (req, res) => {
      res.json({
        restaurant: await restaurants.update(
          req.token,
          req.auth,
          req.params.restaurantId,
          req.body,
        ),
      });
    },
  );

  router.get("/:restaurantId/staff", requireStaff, params, async (req, res) => {
    res.json({ staff: await restaurants.listStaff(req.auth, req.params.restaurantId) });
  });

  router.post(
    "/:restaurantId/staff",
    requireStaff,
    params,
    validate("body", addStaffSchema),
    async (req, res) => {
      const staff = await restaurants.addStaff(req.auth, req.params.restaurantId, req.body.email);
      res.status(201).json({ staff });
    },
  );

  router.delete(
    "/:restaurantId/staff/:userId",
    requireStaff,
    validate("params", staffParamsSchema),
    async (req, res) => {
      await restaurants.removeStaff(req.auth, req.params.restaurantId, req.params.userId);
      res.status(204).end();
    },
  );

  return router;
}

/** Mounted at /v1/admin/restaurants behind requireSuperAdmin. */
export function createAdminRestaurantsRouter({ restaurants }) {
  const router = Router();

  router.post("/", validate("body", createRestaurantSchema), async (req, res) => {
    res.status(201).json(await restaurants.adminCreate(req.auth.id, req.body));
  });

  router.put(
    "/:restaurantId/status",
    validate("params", restaurantParamsSchema),
    validate("body", setRestaurantStatusSchema),
    async (req, res) => {
      res.json(
        await restaurants.adminSetStatus(req.auth.id, req.params.restaurantId, req.body.status),
      );
    },
  );

  return router;
}
