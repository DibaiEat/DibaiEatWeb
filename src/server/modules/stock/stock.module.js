import { Router } from "express";
import { z } from "zod";
import { throwDbError } from "../../common/errors/db-error.js";
import { requireStaff } from "../../common/middleware/roles.js";
import { validate } from "../../common/middleware/validate.js";

const params = z.strictObject({ restaurantId: z.uuid() });

const toDto = (r) => ({
  itemId: r.id,
  restaurantId: r.restaurant_id,
  name: r.name,
  stockQty: r.stock_qty,
  threshold: r.low_stock_threshold,
});

/** Dishes at or below their low-stock threshold. Staff read the view as themselves (RLS applies). */
export function createStockService({ admin, getUserClient }) {
  return {
    async forRestaurant(token, restaurantId) {
      const { data, error } = await getUserClient(token)
        .from("low_stock_items")
        .select("id, restaurant_id, name, stock_qty, low_stock_threshold")
        .eq("restaurant_id", restaurantId)
        .order("stock_qty", { ascending: true })
        .limit(200);
      throwDbError(error);
      return (data ?? []).map(toDto);
    },

    /** Super admin: every restaurant, with the restaurant's name. */
    async all() {
      const { data, error } = await admin
        .from("low_stock_items")
        .select("id, restaurant_id, name, stock_qty, low_stock_threshold")
        .order("stock_qty", { ascending: true })
        .limit(500);
      throwDbError(error);
      const rows = data ?? [];
      const ids = [...new Set(rows.map((r) => r.restaurant_id))];
      const names = new Map();
      if (ids.length > 0) {
        const { data: restaurants } = await admin
          .from("restaurants")
          .select("id, name")
          .in("id", ids);
        for (const r of restaurants ?? []) names.set(r.id, r.name);
      }
      return rows.map((r) => ({ ...toDto(r), restaurantName: names.get(r.restaurant_id) ?? null }));
    },
  };
}

/** Mounted at /v1/restaurants (staff; RLS limits the rows to their own restaurant). */
export function createRestaurantStockRouter({ stock }) {
  const router = Router();
  router.get(
    "/:restaurantId/stock-alerts",
    requireStaff,
    validate("params", params),
    async (req, res) => {
      res.json({ items: await stock.forRestaurant(req.token, req.params.restaurantId) });
    },
  );
  return router;
}

/** Mounted at /v1/admin/stock-alerts behind requireSuperAdmin. */
export function createAdminStockRouter({ stock }) {
  const router = Router();
  router.get("/", async (_req, res) => {
    res.json({ items: await stock.all() });
  });
  return router;
}
