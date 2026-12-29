import { forbidden } from "../errors/app-error.js";

/**
 * Explicit, server-side restaurant authorization (service-role lookups, always scoped by the
 * caller's id). Used where we can't lean on RLS, e.g. signing uploads and managing staff.
 * @param {import("@supabase/supabase-js").SupabaseClient} admin
 */
export function createRestaurantAccess(admin) {
  /** @returns {Promise<"super_admin" | "vendor_owner" | "store_manager" | null>} */
  async function membership(user, restaurantId) {
    if (user.role === "super_admin") return "super_admin";
    const { data, error } = await admin
      .from("restaurant_staff")
      .select("staff_role")
      .eq("restaurant_id", restaurantId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (error) throw new Error(`staff lookup failed: ${error.code ?? "unknown"}`);
    return data?.staff_role ?? null;
  }

  return {
    membership,
    /** Any staff member (or super admin) of the restaurant. Returns what they are there. */
    async assertStaff(user, restaurantId) {
      const m = await membership(user, restaurantId);
      if (!m) throw forbidden();
      return m;
    },
    /** The restaurant's owner (or super admin). */
    async assertOwner(user, restaurantId) {
      const m = await membership(user, restaurantId);
      if (m !== "super_admin" && m !== "vendor_owner") throw forbidden();
    },
  };
}
