import { DIET_KEYS, DIETS, NUTRIENTS } from "#shared";
import { Router } from "express";
import { z } from "zod";
import { throwDbError } from "../../common/errors/db-error.js";
import { keyedLimiter } from "../../common/middleware/rate-limit.js";
import { validate } from "../../common/middleware/validate.js";
import { boundingBox, insideBox, reach } from "../discovery/area.js";
import { displayPrice, PRICE_COLUMNS } from "../menu/price.js";
import { toNutrition } from "../menu/nutrition.js";
import { menuStats } from "../menu/stats.js";
import { RESTAURANT_COLUMNS, toRestaurantDto } from "../restaurants/restaurants.service.js";

const term = z.string().trim().min(2).max(60);
export const searchQuerySchema = z
  .strictObject({
    q: term.optional(),
    diet: z.enum(DIET_KEYS).optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
  })
  .refine((v) => (v.lat === undefined) === (v.lng === undefined), {
    message: "Send both lat and lng, or neither",
  })
  .refine((v) => v.q !== undefined || v.diet !== undefined, {
    message: "Send a search word or a diet",
    path: ["q"],
  });
const historyBodySchema = z.strictObject({ query: term });
const historyParamsSchema = z.strictObject({ id: z.uuid() });

/** Escapes LIKE wildcards so user text is always matched literally. */
export const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

const ITEM_COLUMNS =
  `id, name, ${PRICE_COLUMNS}, image_url, is_veg, is_available, stock_qty, restaurant_id, ` +
  "restaurants!inner(id, name, status, is_open, latitude, longitude)";

/** Keeps the dishes that fit. Dishes whose restaurant stated nothing are NULL and drop out. */
function withinDiet(request, diet) {
  if (!diet) return request;
  const { nutrient, min, max } = DIETS[diet];
  const { column } = NUTRIENTS.find((n) => n.key === nutrient);
  const above = min === undefined ? request : request.gte(column, min);
  return max === undefined ? above : above.lte(column, max);
}

/**
 * Search + recent searches. Reads run as the user (RLS limits results to active restaurants and
 * their active dishes). User text goes only into single-column `ilike` filters, never into
 * `.or()` strings, so it cannot inject PostgREST filter syntax.
 *
 * With a location only restaurants that deliver there (and their dishes) are found, open ones first,
 * nearest first. Without one (the customer has not chosen a place yet) everything is searched.
 *
 * With a diet ("high protein") only dishes come back, because only dishes have nutrition; the word is
 * then optional.
 */
export function createSearchService({ admin, getUserClient, settings, nutrition }) {
  return {
    async search(token, { q, diet, lat, lng }) {
      const none = { data: [], error: null };
      if (diet && !(await nutrition.enabled()))
        return { restaurants: [], items: [], categories: [] };
      const itemColumns = await nutrition.columns(ITEM_COLUMNS);
      const client = getUserClient(token);
      const pattern = q ? `%${escapeLike(q)}%` : null;
      const here = lat === undefined ? null : { lat, lng };
      const delivery = here ? (await settings.get()).delivery : null;
      const near = (request, prefix) =>
        here ? insideBox(request, boundingBox(delivery, here), prefix) : request;
      /** Drops what is out of reach and sorts the rest; `restaurantOf` finds the restaurant in a row. */
      const reachable = (rows, restaurantOf, max) => {
        const list = rows.map((row) => {
          const at = here ? reach(delivery, here, restaurantOf(row)) : { km: 0, fee: 0 };
          return { row, ...at, open: Boolean(restaurantOf(row).is_open) };
        });
        return list
          .filter((r) => r.fee !== null)
          .sort((a, b) => Number(b.open) - Number(a.open) || a.km - b.km)
          .slice(0, max);
      };

      const activeRestaurants = () =>
        near(client.from("restaurants").select(RESTAURANT_COLUMNS).eq("status", "active"), "");
      const activeItems = () =>
        withinDiet(
          near(
            client
              .from("menu_items")
              .select(itemColumns)
              .eq("is_active", true)
              .eq("restaurants.status", "active"),
            "restaurants.",
          ),
          diet,
        );
      const [restaurants, named, categories] = await Promise.all([
        // Around a place there are few enough to read them all, so "North Indian" also finds the
        // restaurants that cook it, not only those that have it in their name.
        diet
          ? none
          : here
            ? activeRestaurants().limit(300)
            : activeRestaurants().ilike("name", pattern).limit(60),
        pattern ? activeItems().ilike("name", pattern).limit(90) : activeItems().limit(90),
        !pattern
          ? none
          : client
              .from("categories")
              .select("id, parent_id, name, slug, image_url")
              .eq("is_active", true)
              .ilike("name", pattern)
              .limit(10),
      ]);
      throwDbError(restaurants.error);
      throwDbError(named.error);
      throwDbError(categories.error);

      // Everything filed under a matching category (or its sub-categories) belongs to the answer too:
      // a "Margherita" is a pizza although its name does not say so.
      const categoryIds = (categories.data ?? []).map((c) => c.id);
      let filed = [];
      if (categoryIds.length > 0) {
        const children = await client
          .from("categories")
          .select("id")
          .eq("is_active", true)
          .in("parent_id", categoryIds)
          .limit(100);
        throwDbError(children.error);
        const ids = [...new Set([...categoryIds, ...(children.data ?? []).map((c) => c.id)])];
        const { data, error } = await activeItems().in("category_id", ids).limit(90);
        throwDbError(error);
        filed = data ?? [];
      }
      const byId = new Map([...(named.data ?? []), ...filed].map((i) => [i.id, i]));

      const word = (q ?? "").toLowerCase();
      const matches = (r) =>
        [r.name, ...(r.cuisines ?? [])].some((v) =>
          String(v ?? "")
            .toLowerCase()
            .includes(word),
        );
      const found = reachable((restaurants.data ?? []).filter(matches), (r) => r, 20);
      const stats = await menuStats(
        admin,
        found.map((r) => r.row.id),
      );
      const hasMenu = (id) => (stats.get(id)?.dish_count ?? 0) > 0;
      found.sort((a, b) => Number(hasMenu(b.row.id)) - Number(hasMenu(a.row.id))); // the rest keeps its order

      return {
        restaurants: found.map(({ row, km, fee }) => ({
          ...toRestaurantDto(row),
          hasMenu: hasMenu(row.id),
          ...(here ? { distanceKm: Math.round(km * 10) / 10, deliveryFeePaise: fee } : {}),
        })),
        items: reachable([...byId.values()], (i) => i.restaurants, 30).map(({ row: i }) => {
          const price = displayPrice(i);
          return {
            id: i.id,
            name: i.name,
            pricePaise: price.pricePaise,
            hasVariants: price.hasVariants,
            imageUrl: i.image_url,
            isVeg: i.is_veg,
            nutrition: toNutrition(i),
            isAvailable: Boolean(i.is_available) && i.stock_qty !== 0 && price.sellable,
            restaurant: {
              id: i.restaurants.id,
              name: i.restaurants.name,
              isOpen: i.restaurants.is_open,
            },
          };
        }),
        categories: (diet ? [] : (categories.data ?? [])).map((c) => ({
          id: c.id,
          parentId: c.parent_id,
          name: c.name,
          slug: c.slug,
          imageUrl: c.image_url,
        })),
      };
    },

    async history(token) {
      const { data, error } = await getUserClient(token)
        .from("search_history")
        .select("id, query, created_at")
        .order("created_at", { ascending: false })
        .limit(10);
      throwDbError(error);
      return (data ?? []).map((h) => ({ id: h.id, query: h.query, createdAt: h.created_at }));
    },

    async addHistory(token, userId, query) {
      const client = getUserClient(token);
      const normalized = query.toLowerCase();
      // Re-searching moves the term to the top: drop the old row, insert a fresh one.
      const { error: deleteError } = await client
        .from("search_history")
        .delete()
        .eq("user_id", userId)
        .eq("query", normalized);
      throwDbError(deleteError);
      const { error } = await client
        .from("search_history")
        .insert({ user_id: userId, query: normalized });
      throwDbError(error);
    },

    async removeHistory(token, id) {
      const { error } = await getUserClient(token).from("search_history").delete().eq("id", id);
      throwDbError(error);
    },

    async clearHistory(token, userId) {
      const { error } = await getUserClient(token)
        .from("search_history")
        .delete()
        .eq("user_id", userId);
      throwDbError(error);
    },
  };
}

/** Mounted at /v1/search (authenticated). */
export function createSearchRouter({ search }) {
  const router = Router();

  router.get(
    "/",
    keyedLimiter({ max: 60, windowMs: 60_000, key: (req) => `search:${req.auth.id}` }),
    validate("query", searchQuerySchema),
    async (req, res) => {
      res.json(await search.search(req.token, req.query));
    },
  );

  router.get("/history", async (req, res) => {
    res.json({ history: await search.history(req.token) });
  });
  router.post("/history", validate("body", historyBodySchema), async (req, res) => {
    await search.addHistory(req.token, req.auth.id, req.body.query);
    res.status(204).end();
  });
  router.delete("/history", async (req, res) => {
    await search.clearHistory(req.token, req.auth.id);
    res.status(204).end();
  });
  router.delete("/history/:id", validate("params", historyParamsSchema), async (req, res) => {
    await search.removeHistory(req.token, req.params.id);
    res.status(204).end();
  });

  return router;
}
