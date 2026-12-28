/**
 * Read access for visitors who are not signed in.
 *
 * The database gives the anonymous role no access at all, so guest pages read with the service role.
 * This wrapper is what keeps that safe: it can ONLY select, ONLY from the tables below, and every
 * query already carries the filter that a signed-in customer's row-level security would apply. The
 * filters are added here, not by the callers, so a forgotten filter cannot leak a hidden row.
 */
const now = () => new Date().toISOString();

const VISIBLE = {
  restaurants: (q) => q.eq("status", "active"),
  menu_items: (q) => q.eq("is_active", true),
  categories: (q) => q.eq("is_active", true),
  banners: (q) =>
    q
      .eq("is_active", true)
      .or(`starts_at.is.null,starts_at.lte."${now()}"`)
      .or(`ends_at.is.null,ends_at.gt."${now()}"`),
  reviews: (q) => q.eq("is_hidden", false).eq("target_type", "item"),
};

/** @param {import("@supabase/supabase-js").SupabaseClient} admin */
export function createGuestClient(admin) {
  return Object.freeze({
    from(table) {
      const visible = Object.hasOwn(VISIBLE, table) ? VISIBLE[table] : null;
      if (!visible) throw new Error(`Guests cannot read "${table}"`);
      return Object.freeze({ select: (columns) => visible(admin.from(table).select(columns)) });
    },
  });
}
