/** All user roles. The role lives in Supabase `app_metadata` (server-controlled). */
export const ROLES = Object.freeze([
  "customer",
  "vendor_owner",
  "store_manager",
  "driver",
  "super_admin",
]);

/**
 * @param {unknown} value
 * @returns {boolean}
 */
export function isRole(value) {
  return typeof value === "string" && ROLES.includes(value);
}

/** Roles allowed to sign in to the admin CMS. */
export const CMS_ROLES = Object.freeze(["super_admin", "vendor_owner", "store_manager"]);

/** The client apps. Each app only lets its own roles sign in. */
export const APPS = Object.freeze(["customer", "vendor", "driver", "admin"]);

export const APP_ROLES = Object.freeze({
  customer: Object.freeze(["customer"]),
  vendor: Object.freeze(["vendor_owner", "store_manager"]),
  driver: Object.freeze(["driver"]),
  admin: CMS_ROLES,
});

/**
 * @param {string} app one of APPS
 * @param {string} role
 * @returns {boolean}
 */
export function canUseApp(app, role) {
  const allowed = APP_ROLES[app];
  return Array.isArray(allowed) && allowed.includes(role);
}

/**
 * Who may SIGN IN to an app. The same as canUseApp, plus plain accounts in the vendor app: somebody
 * who wants to register a restaurant has to sign in before they own one. It opens nothing else:
 * every restaurant route still checks the role and the restaurant itself.
 * @param {string} app one of APPS
 * @param {string} role
 * @returns {boolean}
 */
export function canSignIn(app, role) {
  return canUseApp(app, role) || (app === "vendor" && role === "customer");
}
