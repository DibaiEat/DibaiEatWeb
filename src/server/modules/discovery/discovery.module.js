import { Router } from "express";
import { z } from "zod";
import { notFound } from "../../common/errors/app-error.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { validate } from "../../common/middleware/validate.js";
import { displayPrice, PRICE_COLUMNS } from "../menu/price.js";
import { menuStats } from "../menu/stats.js";
import { escapeLike } from "../search/search.module.js";
import { RESTAURANT_COLUMNS, toRestaurantDto } from "../restaurants/restaurants.service.js";
import { boundingBox, insideBox, reach } from "./area.js";

export const listQuerySchema = z.strictObject({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  q: z.string().trim().min(2).max(60).optional(),
  cuisine: z.string().trim().min(2).max(30).optional(),
  openOnly: z.enum(["true", "false"]).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).max(1000).default(0),
});

const deliveryParams = z.strictObject({ restaurantId: z.uuid() });
export const homeQuerySchema = z.strictObject({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

/**
 * Restaurant discovery near a location. Only ACTIVE restaurants inside the admin-configured
 * delivery radius are returned; distance and the delivery-fee estimate are computed on the
 * server (a bounding box in SQL, exact haversine in code).
 */
export function createDiscoveryService({ admin, getUserClient, settings, banners, categories }) {
  /** Restaurant id -> its place (1, 2, 3...) by delivered orders. The counts are not given away. */
  async function popularRanks(ids) {
    if (ids.length === 0) return new Map();
    const { data, error } = await admin.rpc("popular_restaurants", { p_restaurant_ids: ids });
    throwDbError(error);
    return new Map(
      [...(data ?? [])]
        .sort((a, b) => b.order_count - a.order_count)
        .map((r, i) => [r.restaurant_id, i + 1]),
    );
  }

  async function listNearby(token, query) {
    const { delivery } = await settings.get();

    let request = insideBox(
      getUserClient(token)
        .from("restaurants")
        .select(`${RESTAURANT_COLUMNS}, created_at`)
        .eq("status", "active"),
      boundingBox(delivery, query),
    );
    if (query.q) request = request.ilike("name", `%${escapeLike(query.q)}%`);
    if (query.cuisine) request = request.contains("cuisines", [query.cuisine]);
    if (query.openOnly === "true") request = request.eq("is_open", true);

    const { data, error } = await request.limit(300);
    throwDbError(error);

    const inReach = (data ?? [])
      .map((row) => ({ row, ...reach(delivery, query, row) }))
      .filter((r) => r.fee !== null); // outside the delivery radius
    // The ids come from the read above, made with the customer's own rights.
    const ids = inReach.map((r) => r.row.id);
    const [stats, ranks] = await Promise.all([menuStats(admin, ids), popularRanks(ids)]);
    const hasMenu = (r) => (stats.get(r.row.id)?.dish_count ?? 0) > 0;
    // Where you can order now, then the closed ones, then those that have no menu yet; nearest first.
    const rank = (r) => (hasMenu(r) ? 0 : 2) + (r.row.is_open ? 0 : 1);

    return inReach
      .sort((a, b) => rank(a) - rank(b) || a.km - b.km)
      .slice(query.offset, query.offset + query.limit)
      .map((r) => {
        const m = stats.get(r.row.id);
        const orderable = m?.available_count ?? 0;
        return {
          ...toRestaurantDto(r.row),
          createdAt: r.row.created_at ?? null,
          distanceKm: Math.round(r.km * 10) / 10,
          deliveryFeePaise: r.fee,
          hasMenu: hasMenu(r),
          hasOffers: (m?.deal_count ?? 0) > 0,
          bestDealPercent: m?.best_deal_percent ?? 0, // the biggest MRP-vs-price saving on any dish
          isPureVeg: orderable > 0 && m.veg_count === orderable,
          avgPricePaise: m?.avg_price_paise ?? null,
          // 1 = most ordered nearby in the last 30 days; null = no delivered order yet
          popularRank: ranks.get(r.row.id) ?? null,
        };
      });
  }

  /**
   * Dishes to show on the home screen: orderable dishes of the OPEN restaurants found nearby, the most
   * ordered ones first (`trending`), then the most rated.
   */
  async function popularDishes(token, restaurants) {
    const open = restaurants.filter((r) => r.isOpen && r.hasMenu);
    if (open.length === 0) return [];
    const ids = open.map((r) => r.id);
    const best = await admin.rpc("popular_items", { p_restaurant_ids: ids });
    throwDbError(best.error);
    const sold = new Map((best.data ?? []).map((b) => [b.item_id, b.sold]));

    const orderable = () =>
      getUserClient(token)
        .from("menu_items")
        .select(
          `id, restaurant_id, name, ${PRICE_COLUMNS}, image_url, is_veg, rating_avg, rating_count`,
        )
        .in("restaurant_id", ids)
        .eq("is_active", true)
        .eq("is_available", true)
        .or("stock_qty.is.null,stock_qty.gt.0"); // not sold out (null = unlimited)
    const [ordered, others] = await Promise.all([
      sold.size > 0 ? orderable().in("id", [...sold.keys()]) : { data: [], error: null },
      orderable()
        .order("rating_count", { ascending: false })
        .order("sort_order", { ascending: true })
        .limit(30),
    ]);
    throwDbError(ordered.error);
    throwDbError(others.error);
    const top = [...(ordered.data ?? [])].sort((a, b) => sold.get(b.id) - sold.get(a.id));
    const data = [...top, ...(others.data ?? []).filter((i) => !sold.has(i.id))];
    const names = new Map(open.map((r) => [r.id, r.name]));
    return data
      .map((i) => ({ i, price: displayPrice(i) }))
      .filter(({ price }) => price.sellable) // every size switched off = nothing to order
      .slice(0, 12)
      .map(({ i, price }) => ({
        id: i.id,
        trending: sold.has(i.id),
        restaurantId: i.restaurant_id,
        restaurantName: names.get(i.restaurant_id) ?? null,
        name: i.name,
        pricePaise: price.pricePaise,
        mrpPaise: price.mrpPaise,
        hasVariants: price.hasVariants,
        imageUrl: i.image_url,
        isVeg: i.is_veg,
        rating: i.rating_avg === null || i.rating_avg === undefined ? null : Number(i.rating_avg),
        ratingCount: i.rating_count ?? 0,
      }));
  }

  /** Distance and fee from one restaurant to a point, and whether it delivers there at all. */
  async function deliveryTo(token, restaurantId, point) {
    const { delivery } = await settings.get();
    const { data, error } = await getUserClient(token)
      .from("restaurants")
      .select("latitude, longitude")
      .eq("id", restaurantId)
      .maybeSingle();
    throwDbError(error);
    if (!data) throw notFound("Restaurant not found");
    const { km, fee } = reach(delivery, point, data);
    return {
      delivers: fee !== null,
      distanceKm: Math.round(km * 10) / 10,
      deliveryFeePaise: fee,
    };
  }

  return {
    listNearby,
    deliveryTo,

    /** One call for the app's home screen. */
    async home(token, query) {
      const [bannerList, categoryTree, restaurants, config] = await Promise.all([
        banners.list(token),
        categories.tree(token),
        listNearby(token, { ...query, limit: 20, offset: 0 }),
        settings.get(),
      ]);
      return {
        banners: bannerList,
        categories: categoryTree,
        restaurants,
        dishes: await popularDishes(token, restaurants),
        currency: config.currency,
      };
    },
  };
}

/** Mounted at /v1/restaurants BEFORE the restaurants router, so `GET /` is the nearby list. */
export function createDiscoveryRouter({ discovery }) {
  const router = Router();
  router.get("/", validate("query", listQuerySchema), async (req, res) => {
    res.json({
      restaurants: await discovery.listNearby(req.token, req.query),
    });
  });
  router.get(
    "/:restaurantId/delivery",
    validate("params", deliveryParams),
    validate("query", homeQuerySchema),
    async (req, res) => {
      res.json(await discovery.deliveryTo(req.token, req.params.restaurantId, req.query));
    },
  );
  return router;
}

/** Mounted at /v1/home. */
export function createHomeRouter({ discovery }) {
  const router = Router();
  router.get("/", validate("query", homeQuerySchema), async (req, res) => {
    res.json(await discovery.home(req.token, req.query));
  });
  return router;
}
