import { Router } from "express";
import { z } from "zod";
import { requireStaff } from "../../common/middleware/roles.js";
import { validate } from "../../common/middleware/validate.js";

const params = z.strictObject({ restaurantId: z.uuid() });

/**
 * "What is waiting for a person": the numbers behind the sidebar badges and the bell. Counts only,
 * no customer data. Super admin sees the whole platform; staff see their restaurant.
 */
export function createAttentionService({ admin, access }) {
  const head = (table) => admin.from(table).select("id", { count: "exact", head: true });
  async function count(query) {
    const { count: n, error } = await query;
    if (error) throw new Error(`attention count failed: ${error.code ?? "unknown"}`);
    return n ?? 0;
  }

  return {
    async forAdmin() {
      const [newOrders, awaitingDriver, openSupport, lowStock] = await Promise.all([
        count(head("orders").eq("status", "placed")),
        count(
          head("orders").eq("order_type", "delivery").eq("status", "ready").is("driver_id", null),
        ),
        // a customer wrote last and the conversation is still open
        count(head("chat_threads").eq("status", "open").eq("last_sender_role", "user")),
        count(head("low_stock_items")),
      ]);
      return { newOrders, awaitingDriver, openSupport, lowStock };
    },

    async forRestaurant(user, restaurantId) {
      await access.assertStaff(user, restaurantId);
      const [newOrders, lowStock] = await Promise.all([
        count(head("orders").eq("restaurant_id", restaurantId).eq("status", "placed")),
        count(head("low_stock_items").eq("restaurant_id", restaurantId)),
      ]);
      return { newOrders, awaitingDriver: 0, openSupport: 0, lowStock };
    },
  };
}

/** Mounted at /v1/admin/attention behind requireSuperAdmin. */
export function createAdminAttentionRouter({ attention }) {
  const router = Router();
  router.get("/", async (_req, res) => {
    res.json({ attention: await attention.forAdmin() });
  });
  return router;
}

/** Mounted at /v1/restaurants (any staff member of that restaurant, or super admin). */
export function createRestaurantAttentionRouter({ attention }) {
  const router = Router();
  router.get(
    "/:restaurantId/attention",
    requireStaff,
    validate("params", params),
    async (req, res) => {
      res.json({ attention: await attention.forRestaurant(req.auth, req.params.restaurantId) });
    },
  );
  return router;
}
