import { Router } from "express";
import { z } from "zod";
import { throwDbError } from "../../common/errors/db-error.js";
import { validate } from "../../common/middleware/validate.js";
import { displayPrice, PRICE_COLUMNS } from "../menu/price.js";

const idParams = z.strictObject({ id: z.uuid() });

const SELECT =
  "id, restaurant_id, item_id, restaurants(id, name, slug, logo_url, cover_url, cuisines, is_open), " +
  `menu_items(id, name, ${PRICE_COLUMNS}, image_url, is_veg, restaurant_id)`;

/** Favorites (restaurants and dishes). All queries run as the user (RLS own rows). */
export function createFavoritesService({ getUserClient }) {
  async function add(token, userId, column, id) {
    const { error } = await getUserClient(token)
      .from("favorites")
      .insert({ user_id: userId, [column]: id });
    if (error?.code === "23505") return; // already a favorite: idempotent
    throwDbError(error);
  }
  async function remove(token, userId, column, id) {
    const { error } = await getUserClient(token)
      .from("favorites")
      .delete()
      .eq("user_id", userId)
      .eq(column, id);
    throwDbError(error);
  }

  return {
    async list(token) {
      const { data, error } = await getUserClient(token)
        .from("favorites")
        .select(SELECT)
        .order("created_at", { ascending: false })
        .limit(200);
      throwDbError(error);
      const rows = data ?? [];
      return {
        restaurants: rows
          .filter((r) => r.restaurants)
          .map((r) => ({
            id: r.restaurants.id,
            name: r.restaurants.name,
            slug: r.restaurants.slug,
            logoUrl: r.restaurants.logo_url,
            coverUrl: r.restaurants.cover_url ?? null,
            cuisines: r.restaurants.cuisines,
            isOpen: r.restaurants.is_open,
          })),
        items: rows
          .filter((r) => r.menu_items)
          .map((r) => ({
            id: r.menu_items.id,
            name: r.menu_items.name,
            pricePaise: displayPrice(r.menu_items).pricePaise,
            hasVariants: displayPrice(r.menu_items).hasVariants,
            imageUrl: r.menu_items.image_url,
            isVeg: r.menu_items.is_veg,
            restaurantId: r.menu_items.restaurant_id,
          })),
      };
    },
    addRestaurant: (token, userId, id) => add(token, userId, "restaurant_id", id),
    removeRestaurant: (token, userId, id) => remove(token, userId, "restaurant_id", id),
    addItem: (token, userId, id) => add(token, userId, "item_id", id),
    removeItem: (token, userId, id) => remove(token, userId, "item_id", id),
  };
}

/** Mounted at /v1/favorites (authenticated). */
export function createFavoritesRouter({ favorites }) {
  const router = Router();
  const params = validate("params", idParams);

  router.get("/", async (req, res) => {
    res.json(await favorites.list(req.token));
  });

  for (const [segment, kind] of [
    ["restaurants", "Restaurant"],
    ["items", "Item"],
  ]) {
    router.put(`/${segment}/:id`, params, async (req, res) => {
      await favorites[`add${kind}`](req.token, req.auth.id, req.params.id);
      res.status(204).end();
    });
    router.delete(`/${segment}/:id`, params, async (req, res) => {
      await favorites[`remove${kind}`](req.token, req.auth.id, req.params.id);
      res.status(204).end();
    });
  }

  return router;
}
