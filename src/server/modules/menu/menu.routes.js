import { Router } from "express";
import { requireStaff } from "../../common/middleware/roles.js";
import { validate } from "../../common/middleware/validate.js";
import {
  addonParamsSchema,
  createAddonSchema,
  createItemSchema,
  createVariantSchema,
  importBodySchema,
  itemParamsSchema,
  menuParamsSchema,
  updateAddonSchema,
  updateItemSchema,
  updateVariantSchema,
  variantParamsSchema,
} from "./menu.schemas.js";

/** Mounted at /v1/restaurants (authenticated). Writes need a staff role AND pass RLS. */
export function createMenuRouter({ menu }) {
  const router = Router();
  const restaurant = validate("params", menuParamsSchema);
  const item = validate("params", itemParamsSchema);

  // Customers and staff: RLS decides what is visible.
  router.get("/:restaurantId/menu", restaurant, async (req, res) => {
    res.json({ items: await menu.listMenu(req.token, req.params.restaurantId) });
  });

  router.get("/:restaurantId/menu/export", requireStaff, restaurant, async (req, res) => {
    res.json({ rows: await menu.exportItems(req.token, req.auth, req.params.restaurantId) });
  });

  // The larger JSON parser for this route is mounted in app.js AFTER authentication.
  router.post(
    "/:restaurantId/menu/import",
    requireStaff,
    restaurant,
    validate("body", importBodySchema),
    async (req, res) => {
      res.json(await menu.importItems(req.token, req.auth, req.params.restaurantId, req.body.rows));
    },
  );

  router.post(
    "/:restaurantId/items",
    requireStaff,
    restaurant,
    validate("body", createItemSchema),
    async (req, res) => {
      const created = await menu.createItem(req.token, req.auth, req.params.restaurantId, req.body);
      res.status(201).json({ item: created });
    },
  );

  router.patch(
    "/:restaurantId/items/:itemId",
    requireStaff,
    item,
    validate("body", updateItemSchema),
    async (req, res) => {
      const { restaurantId, itemId } = req.params;
      res.json({
        item: await menu.updateItem(req.token, req.auth, restaurantId, itemId, req.body),
      });
    },
  );

  router.delete("/:restaurantId/items/:itemId", requireStaff, item, async (req, res) => {
    await menu.deleteItem(req.token, req.params.restaurantId, req.params.itemId);
    res.status(204).end();
  });

  // ---- variants
  router.post(
    "/:restaurantId/items/:itemId/variants",
    requireStaff,
    item,
    validate("body", createVariantSchema),
    async (req, res) => {
      const { restaurantId, itemId } = req.params;
      res
        .status(201)
        .json({ variant: await menu.createVariant(req.token, restaurantId, itemId, req.body) });
    },
  );
  router.patch(
    "/:restaurantId/items/:itemId/variants/:variantId",
    requireStaff,
    validate("params", variantParamsSchema),
    validate("body", updateVariantSchema),
    async (req, res) => {
      const { restaurantId, itemId, variantId } = req.params;
      res.json({
        variant: await menu.updateVariant(req.token, restaurantId, itemId, variantId, req.body),
      });
    },
  );
  router.delete(
    "/:restaurantId/items/:itemId/variants/:variantId",
    requireStaff,
    validate("params", variantParamsSchema),
    async (req, res) => {
      const { restaurantId, itemId, variantId } = req.params;
      await menu.deleteVariant(req.token, restaurantId, itemId, variantId);
      res.status(204).end();
    },
  );

  // ---- add-ons (extra ingredients)
  router.post(
    "/:restaurantId/items/:itemId/addons",
    requireStaff,
    item,
    validate("body", createAddonSchema),
    async (req, res) => {
      const { restaurantId, itemId } = req.params;
      res
        .status(201)
        .json({ addon: await menu.createAddon(req.token, restaurantId, itemId, req.body) });
    },
  );
  router.patch(
    "/:restaurantId/items/:itemId/addons/:addonId",
    requireStaff,
    validate("params", addonParamsSchema),
    validate("body", updateAddonSchema),
    async (req, res) => {
      const { restaurantId, itemId, addonId } = req.params;
      res.json({
        addon: await menu.updateAddon(req.token, restaurantId, itemId, addonId, req.body),
      });
    },
  );
  router.delete(
    "/:restaurantId/items/:itemId/addons/:addonId",
    requireStaff,
    validate("params", addonParamsSchema),
    async (req, res) => {
      const { restaurantId, itemId, addonId } = req.params;
      await menu.deleteAddon(req.token, restaurantId, itemId, addonId);
      res.status(204).end();
    },
  );

  return router;
}
