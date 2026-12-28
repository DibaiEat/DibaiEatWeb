import { requireRole } from "./authenticate.js";

/** Roles that can work on a restaurant. Real access is still enforced by RLS per restaurant. */
export const requireStaff = requireRole("super_admin", "vendor_owner", "store_manager");
export const requireSuperAdmin = requireRole("super_admin");
