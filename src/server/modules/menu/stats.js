import { throwDbError } from "../../common/errors/db-error.js";

/**
 * What the menus of these restaurants say, counted in the database (see restaurant_menu_stats): how
 * many dishes, how many can be ordered, deals, veg dishes, average price. A restaurant with no dish at
 * all has no entry. The function is server-only, so pass ids that the caller was allowed to read.
 * @returns {Promise<Map<string, object>>} by restaurant id
 */
export async function menuStats(admin, ids) {
  if (ids.length === 0) return new Map();
  const { data, error } = await admin.rpc("restaurant_menu_stats", { p_restaurant_ids: ids });
  throwDbError(error);
  return new Map((data ?? []).map((s) => [s.restaurant_id, s]));
}
