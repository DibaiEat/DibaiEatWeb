import { AppError } from "../errors/app-error.js";
import { secureBeforeRole } from "./unproven-email.js";

// Which existing roles may be moved to the requested role. Never touches super_admin accounts,
// and a driver can't silently become restaurant staff (or the other way round).
const UPGRADABLE_FROM = {
  vendor_owner: [null, "customer", "store_manager", "vendor_owner"],
  store_manager: [null, "customer", "store_manager", "vendor_owner"],
  driver: [null, "customer", "driver"],
};

/**
 * Finds or creates a passwordless account and makes sure its role is `role` (or, for restaurant
 * staff, an equal/higher staff role). No email is sent: the person signs in via email OTP. A password
 * that somebody chose without proving the address stops working first.
 * @param {import("@supabase/supabase-js").SupabaseClient} admin
 * @param {string} email normalized (lowercase) email
 * @param {"vendor_owner" | "store_manager" | "driver"} role
 * @param {{ applied?: boolean }} [options] `applied`: this very account asked for the role and an admin
 *   checked the application, so the person keeps their password
 * @returns {Promise<{ userId: string, created: boolean, previousRole: string | null }>}
 */
export async function provisionStaffUser(admin, email, role, { applied = false } = {}) {
  const { data: found, error: lookupError } = await admin.rpc("find_user_by_email", {
    p_email: email,
  });
  if (lookupError) throw new Error(`user lookup failed: ${lookupError.code ?? "unknown"}`);

  const existing = Array.isArray(found) ? found[0] : null;
  if (!existing) {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      app_metadata: { role },
    });
    if (error || !data?.user)
      throw new AppError(502, "upstream_error", "Could not create the user");
    return { userId: data.user.id, created: true, previousRole: null };
  }

  const current = existing.role ?? null;
  if (!UPGRADABLE_FROM[role].includes(current)) {
    throw new AppError(409, "conflict", "This account has a role that cannot be used here");
  }

  // Keep the higher of the two staff roles (an owner of one shop can manage another).
  const finalRole = role !== "driver" && current === "vendor_owner" ? "vendor_owner" : role;
  if (current !== finalRole) {
    const { data: u, error: getError } = await admin.auth.admin.getUserById(existing.id);
    if (getError || !u?.user) throw new AppError(502, "upstream_error", "Could not load the user");
    const user = applied ? u.user : await secureBeforeRole(admin, u.user);
    const { error } = await admin.auth.admin.updateUserById(existing.id, {
      app_metadata: { ...user.app_metadata, role: finalRole },
    });
    if (error) throw new AppError(502, "upstream_error", "Could not update the user");
  }
  return { userId: existing.id, created: false, previousRole: current };
}

/**
 * A manager who was removed from their last restaurant becomes a plain account again: no staff rights
 * stay behind, and they can order food or register a restaurant of their own. Owners, drivers and
 * managers who still work somewhere are left alone.
 * @param {import("@supabase/supabase-js").SupabaseClient} admin
 * @param {string} userId
 */
export async function releaseManager(admin, userId) {
  const { data: rest, error } = await admin
    .from("restaurant_staff")
    .select("restaurant_id")
    .eq("user_id", userId)
    .limit(1);
  if (error) throw new Error(`staff lookup failed: ${error.code ?? "unknown"}`);
  if (rest?.length) return;

  const { data: u, error: getError } = await admin.auth.admin.getUserById(userId);
  if (getError || u?.user?.app_metadata?.role !== "store_manager") return;
  const { error: updateError } = await admin.auth.admin.updateUserById(userId, {
    app_metadata: { ...u.user.app_metadata, role: "customer" },
  });
  if (updateError) throw new Error(`role update failed: ${updateError.status ?? "unknown"}`);
}
