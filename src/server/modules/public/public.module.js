import { Router } from "express";
import { z } from "zod";
import { strictLimiter } from "../../common/middleware/rate-limit.js";
import { validate } from "../../common/middleware/validate.js";
import { homeQuerySchema, listQuerySchema } from "../discovery/discovery.module.js";
import { searchQuerySchema } from "../search/search.module.js";
import { createTtlCache } from "./ttl-cache.js";

const restaurantParams = z.strictObject({ restaurantId: z.uuid() });
const reviewsQuery = z.strictObject({
  itemId: z.uuid().optional(),
  before: z.iso.datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
const couponsQuery = z.strictObject({ restaurantId: z.uuid().optional() });

/** About 100 m: neighbours share one cached answer. */
const near = ({ lat, lng }) => ({
  lat: Math.round(lat * 1000) / 1000,
  lng: Math.round(lng * 1000) / 1000,
});

/**
 * Mounted at /v1/public: what a visitor sees before signing in. Read-only, no user data. The answers
 * are the same for everybody, so they are kept for a few seconds: a crowd (or a bot) on the home page
 * costs the database almost nothing. Ordering, prices at checkout and everything personal still go
 * through the signed-in routes.
 */
export function createPublicRouter(guest) {
  const {
    categories,
    discovery,
    search,
    restaurants,
    menu,
    reviews,
    coupons,
    settings,
    payments,
    nutrition,
    phoneSignIn,
    customerPasswords,
  } = guest;
  const router = Router();
  const cache = createTtlCache({ ttlMs: 20_000, max: 1000 });

  // Mobile operators put many people behind one address, so these are generous.
  router.use(strictLimiter(1200, 60_000));
  const searchLimiter = strictLimiter(300, 60_000);

  const send = async (res, key, load) => {
    res.json(await cache.get(JSON.stringify(key), load));
  };

  router.get("/config", async (_req, res) => {
    await send(res, ["config"], async () => {
      const s = await settings.get();
      return {
        currency: s.currency,
        taxRateBps: s.taxRateBps,
        paymentMethods: await payments.methods(),
        phoneSignIn: await phoneSignIn(), // whether a code can be sent by SMS
        passwordSignIn: customerPasswords, // customers use a password instead of a code
        nutrition: await nutrition.enabled(), // whether restaurants can state it
        nutritionSearch: await nutrition.stated(), // whether filtering by it can find anything
      };
    });
  });

  router.get("/home", validate("query", homeQuerySchema), async (req, res) => {
    const at = near(req.query);
    await send(res, ["home", at], () => discovery.home(null, at));
  });

  router.get("/categories", async (_req, res) => {
    await send(res, ["categories"], async () => ({ categories: await categories.tree(null) }));
  });

  router.get("/search", searchLimiter, validate("query", searchQuerySchema), async (req, res) => {
    const { q, diet, lat, lng } = req.query;
    const query = { q: q?.toLowerCase(), diet, ...(lat === undefined ? {} : near({ lat, lng })) };
    await send(res, ["search", query], () => search.search(null, query));
  });

  router.get("/coupons", validate("query", couponsQuery), async (req, res) => {
    const id = req.query.restaurantId;
    await send(res, ["coupons", id], async () => ({ coupons: await coupons.available(null, id) }));
  });

  router.get("/restaurants", validate("query", listQuerySchema), async (req, res) => {
    const query = { ...req.query, ...near(req.query) };
    await send(res, ["list", query], async () => ({
      restaurants: await discovery.listNearby(null, query),
    }));
  });

  const params = validate("params", restaurantParams);

  router.get("/restaurants/:restaurantId", params, async (req, res) => {
    const id = req.params.restaurantId;
    await send(res, ["one", id], async () => ({ restaurant: await restaurants.get(null, id) }));
  });

  router.get("/restaurants/:restaurantId/menu", params, async (req, res) => {
    const id = req.params.restaurantId;
    await send(res, ["menu", id], async () => {
      await restaurants.get(null, id); // 404 unless the restaurant itself is live
      const items = await menu.listMenu(null, id);
      // How low the stock is allowed to get is the restaurant's own business.
      return { items: items.map(({ lowStockThreshold: _hidden, ...item }) => item) };
    });
  });

  router.get(
    "/restaurants/:restaurantId/delivery",
    params,
    validate("query", homeQuerySchema),
    async (req, res) => {
      res.json(await discovery.deliveryTo(null, req.params.restaurantId, req.query));
    },
  );

  router.get(
    "/restaurants/:restaurantId/reviews",
    params,
    validate("query", reviewsQuery),
    async (req, res) => {
      const id = req.params.restaurantId;
      await send(res, ["reviews", id, req.query], async () => {
        await restaurants.get(null, id);
        return { reviews: await reviews.forRestaurant(null, id, req.query) };
      });
    },
  );

  return router;
}
