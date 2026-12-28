const ALL = ["super_admin", "vendor_owner", "store_manager"];
const OWNER = ["super_admin", "vendor_owner"];
const ADMIN = ["super_admin"];

/**
 * Every address of the admin panel and who may open it. App.jsx builds the routes from this list and
 * vite.config.js tells the host about them, so any other address gets a real "404 Not Found".
 */
export const PAGES = {
  "/": OWNER,
  "/orders": ALL,
  "/pos": ALL,
  "/menu": ALL,
  "/customers": ADMIN,
  "/restaurants": ADMIN,
  "/catalog": ADMIN,
  "/drivers": ADMIN,
  "/payouts": ADMIN,
  "/applications": ADMIN,
  "/coupons": ADMIN,
  "/broadcast": ADMIN,
  "/support": ADMIN,
  "/reviews": ADMIN,
  "/languages": ADMIN,
  "/settings": ADMIN,
};
