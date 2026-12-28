export const ORDER_STATUSES = Object.freeze([
  "placed",
  "accepted",
  "rejected",
  "preparing",
  "ready",
  "driver_assigned",
  "picked_up",
  "delivered",
  "cancelled",
]);

export const TERMINAL_STATUSES = Object.freeze(["rejected", "delivered", "cancelled"]);

const VENDOR = ["vendor_owner", "store_manager"];

/**
 * Allowed transitions: from-status -> [{ to, roles }].
 * The SERVER enforces this (role + current state). Never trust the client to do it.
 */
export const ORDER_TRANSITIONS = Object.freeze({
  placed: [
    { to: "accepted", roles: [...VENDOR, "super_admin"] },
    { to: "rejected", roles: [...VENDOR, "super_admin"] },
    { to: "cancelled", roles: ["customer", "super_admin"] },
  ],
  accepted: [
    { to: "preparing", roles: [...VENDOR, "super_admin"] },
    { to: "cancelled", roles: ["customer", "super_admin"] },
  ],
  preparing: [
    { to: "ready", roles: [...VENDOR, "super_admin"] },
    { to: "cancelled", roles: ["super_admin"] },
  ],
  ready: [
    { to: "driver_assigned", roles: ["super_admin", ...VENDOR] },
    { to: "cancelled", roles: ["super_admin"] },
  ],
  driver_assigned: [
    { to: "picked_up", roles: ["driver", "super_admin"] },
    // A driver may hand the order back before picking it up; it returns to the dispatch queue.
    { to: "ready", roles: ["driver", "super_admin"] },
    { to: "cancelled", roles: ["super_admin"] },
  ],
  picked_up: [
    { to: "delivered", roles: ["driver", "super_admin"] },
    // The customer could not be found: only the DEat team can give up on a delivery.
    { to: "cancelled", roles: ["super_admin"] },
  ],
  rejected: [],
  delivered: [],
  cancelled: [],
});

/**
 * @param {string} from current status
 * @param {string} to requested status
 * @param {string} role caller role
 * @returns {boolean}
 */
export function canTransition(from, to, role) {
  const options = ORDER_TRANSITIONS[from];
  if (!options) return false;
  return options.some((t) => t.to === to && t.roles.includes(role));
}

/** Customers may cancel (and get a wallet refund) only before the restaurant starts preparing. */
export function isCustomerCancellable(status) {
  return canTransition(status, "cancelled", "customer");
}
