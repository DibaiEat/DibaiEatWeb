import { computeDeliveryFee, computePrice, distanceKm, isCustomerCancellable } from "#shared";
import { toWalletDto } from "../wallet/wallet.module.js";
import { AppError, badRequest, notFound } from "../../common/errors/app-error.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { toAddressDto } from "../addresses/addresses.service.js";

const OPEN_STATUSES = ["placed", "accepted", "preparing", "ready", "driver_assigned", "picked_up"];
const MAX_OPEN_ORDERS = 5;
const DELIVERY_STATUSES = ["driver_assigned", "picked_up"];

export const ORDER_COLUMNS =
  "id, order_number, restaurant_id, status, payment_method, payment_status, subtotal_paise, discount_paise, coupon_code, tax_rate_bps, tax_paise, delivery_fee_paise, total_paise, customer_note, cancel_reason, driver_id, delivery_distance_m, placed_at, updated_at";
const ITEM_SELECT =
  "id, name, price_paise, is_available, stock_qty, item_variants(id, name, price_paise, is_available), item_addons(id, name, price_paise, max_qty, is_available)";
const ADDRESS_COLUMNS =
  "id, label, contact_name, contact_phone, line1, line2, landmark, city, pincode, latitude, longitude, is_default";

const conflict = (code, message) => new AppError(409, code, message);

// Messages raised by place_order / transition_order (see the orders migration).
const ORDER_ERRORS = {
  PRICE_CHANGED: () => conflict("prices_changed", "Prices changed. Please review your cart."),
  OUT_OF_STOCK: () => conflict("out_of_stock", "An item is out of stock."),
  ITEM_UNAVAILABLE: () => conflict("item_unavailable", "An item is no longer available."),
  RESTAURANT_CLOSED: () => conflict("restaurant_closed", "The restaurant is closed right now."),
  RESTAURANT_UNAVAILABLE: () =>
    conflict("restaurant_unavailable", "The restaurant is unavailable."),
  STATE_CHANGED: () => conflict("state_changed", "The order was just updated. Refresh and retry."),
  MIN_ORDER: () => badRequest("The order is below the restaurant's minimum."),
  INSUFFICIENT_FUNDS: () =>
    conflict("insufficient_funds", "Not enough balance in your DEat wallet."),
  COUPON_INVALID: () =>
    new AppError(400, "coupon_invalid", "This coupon is not valid for your order."),
  COUPON_EXPIRED: () => new AppError(400, "coupon_expired", "This coupon has expired."),
  COUPON_MIN_ORDER: () =>
    new AppError(400, "coupon_min_order", "Add more items to use this coupon."),
  COUPON_LIMIT: () => new AppError(400, "coupon_limit", "This coupon has already been used."),
};
const INVALID = new Set([
  "VARIANT_REQUIRED",
  "INVALID_VARIANT",
  "INVALID_ADDON",
  "INVALID_QUANTITY",
  "INVALID_LINES",
  "INVALID_AMOUNT",
  "INVALID_PAYMENT",
]);

export function mapOrderError(error) {
  const make = ORDER_ERRORS[error?.message];
  if (make) return make();
  if (INVALID.has(error?.message)) return badRequest("Invalid order");
  return new Error(`order rpc failed: ${error?.code ?? "unknown"}`);
}

export const toOrderDto = (o) => ({
  id: o.id,
  orderNumber: o.order_number,
  restaurantId: o.restaurant_id,
  restaurant: o.restaurants
    ? {
        name: o.restaurants.name,
        cuisines: o.restaurants.cuisines ?? [],
        phone: o.restaurants.phone ?? null,
        logoUrl: o.restaurants.logo_url,
        coverUrl: o.restaurants.cover_url ?? null,
        avgPrepMinutes: o.restaurants.avg_prep_minutes ?? null,
        addressLine: o.restaurants.address_line ?? null,
        latitude: o.restaurants.latitude ?? null,
        longitude: o.restaurants.longitude ?? null,
      }
    : undefined,
  status: o.status,
  paymentMethod: o.payment_method,
  paymentStatus: o.payment_status,
  subtotalPaise: o.subtotal_paise,
  discountPaise: o.discount_paise,
  couponCode: o.coupon_code ?? null,
  taxRateBps: o.tax_rate_bps,
  taxPaise: o.tax_paise,
  deliveryFeePaise: o.delivery_fee_paise,
  totalPaise: o.total_paise,
  customerNote: o.customer_note,
  cancelReason: o.cancel_reason,
  placedAt: o.placed_at,
  updatedAt: o.updated_at,
  deliveryAddress: o.delivery_address,
  distanceM: o.delivery_distance_m ?? null,
  // only whether a delivery partner was involved (to offer a rating), never who
  hasDriver: Boolean(o.driver_id),
  itemCount: o.order_items?.reduce((n, i) => n + (i.quantity ?? 0), 0),
  items: o.order_items?.map((i) => ({
    id: i.id,
    itemId: i.menu_item_id ?? null,
    name: i.name,
    variantName: i.variant_name,
    unitPricePaise: i.unit_price_paise,
    quantity: i.quantity,
    addons: i.addons,
    note: i.note,
    lineTotalPaise: i.line_total_paise,
  })),
  history: o.order_status_history
    ?.slice()
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((h) => ({ from: h.from_status, to: h.to_status, at: h.created_at, note: h.note })),
});

/**
 * Orders. Reads run as the customer (RLS). The price is ALWAYS computed on the server from
 * database prices; `place_order` re-reads and re-validates everything atomically and the order
 * rows can only be created/changed by it (clients have no write access to the tables).
 */
export function createOrdersService({ admin, getUserClient, settings, coupons, payments }) {
  /**
   * Validates the cart against live data and computes the full price breakdown.
   * `client` is the caller's own (RLS) client for interactive requests. The scheduled-order runner
   * has no user token, so it passes the service client; every read below is therefore also
   * filtered explicitly by the owner, never relying on RLS alone.
   * `forSchedule` (used when a schedule is created) skips the "open right now" and stock checks:
   * they are re-checked when the order is really placed.
   */
  async function buildQuote(client, user, input, { forSchedule = false } = {}) {
    const { data: restaurant, error: restaurantError } = await client
      .from("restaurants")
      .select("id, name, status, is_open, latitude, longitude, min_order_paise")
      .eq("id", input.restaurantId)
      .maybeSingle();
    throwDbError(restaurantError);
    if (!restaurant) throw notFound("Restaurant not found");
    if (restaurant.status !== "active")
      throw conflict("restaurant_unavailable", "The restaurant is unavailable.");
    if (!restaurant.is_open && !forSchedule)
      throw conflict("restaurant_closed", "The restaurant is closed right now.");

    const { data: address, error: addressError } = await client
      .from("addresses")
      .select(ADDRESS_COLUMNS)
      .eq("id", input.addressId)
      .eq("user_id", user.id)
      .maybeSingle();
    throwDbError(addressError);
    if (!address) throw notFound("Address not found");

    const itemIds = [...new Set(input.items.map((l) => l.itemId))];
    const { data: items, error: itemsError } = await client
      .from("menu_items")
      .select(ITEM_SELECT)
      .eq("restaurant_id", input.restaurantId)
      .eq("is_active", true)
      .in("id", itemIds);
    throwDbError(itemsError);
    const byId = new Map((items ?? []).map((i) => [i.id, i]));

    // Total requested quantity per item, for the stock check.
    const requested = new Map();
    for (const l of input.items)
      requested.set(l.itemId, (requested.get(l.itemId) ?? 0) + l.quantity);

    const lines = input.items.map((l) => {
      const item = byId.get(l.itemId);
      if (!item || !item.is_available) {
        throw conflict("item_unavailable", `${item?.name ?? "An item"} is not available.`);
      }
      if (!forSchedule && item.stock_qty !== null && requested.get(item.id) > item.stock_qty) {
        throw conflict("out_of_stock", `${item.name} is out of stock.`);
      }

      let unitPrice = item.price_paise;
      let variantName = null;
      const variants = item.item_variants ?? [];
      if (variants.length > 0) {
        const variant = variants.find((v) => v.id === l.variantId && v.is_available);
        if (!variant) throw badRequest(`Choose an option for ${item.name}.`);
        unitPrice = variant.price_paise;
        variantName = variant.name;
      } else if (l.variantId) {
        throw badRequest(`${item.name} has no options.`);
      }

      const seen = new Set();
      const addons = (l.addons ?? []).map((a) => {
        const addon = (item.item_addons ?? []).find((x) => x.id === a.addonId && x.is_available);
        if (!addon || seen.has(a.addonId) || a.quantity > addon.max_qty) {
          throw badRequest(`Invalid extra for ${item.name}.`);
        }
        seen.add(a.addonId);
        unitPrice += addon.price_paise * a.quantity;
        return {
          addonId: addon.id,
          name: addon.name,
          pricePaise: addon.price_paise,
          quantity: a.quantity,
        };
      });

      return {
        itemId: item.id,
        variantId: l.variantId ?? null,
        name: item.name,
        variantName,
        addons,
        note: l.note ?? null,
        quantity: l.quantity,
        unitPricePaise: unitPrice,
        lineTotalPaise: unitPrice * l.quantity,
      };
    });

    const config = await settings.get();
    const km = distanceKm(restaurant, address);
    const deliveryFee = computeDeliveryFee(config.delivery, km);
    if (deliveryFee === null) throw badRequest("This address is outside the delivery area.");

    const subtotal = lines.reduce((sum, l) => sum + l.lineTotalPaise, 0);
    // Coupon: validated with the same rules and discount formula the database re-applies on order.
    const coupon = input.couponCode
      ? await coupons.preview(user.id, input.couponCode, input.restaurantId, subtotal)
      : null;

    let breakdown;
    try {
      breakdown = computePrice({
        lines: lines.map((l) => ({ unitPrice: l.unitPricePaise, quantity: l.quantity })),
        deliveryFee,
        taxRateBps: config.taxRateBps,
        discount: coupon?.discountPaise ?? 0,
      });
    } catch {
      throw badRequest("Invalid order");
    }
    if (breakdown.subtotal < restaurant.min_order_paise) {
      throw badRequest(`The minimum order is ${restaurant.min_order_paise / 100}.`);
    }

    return {
      restaurant: { id: restaurant.id, name: restaurant.name },
      address,
      lines,
      breakdown,
      coupon,
      taxRateBps: config.taxRateBps,
      distanceM: Math.round(km * 1000),
      currency: config.currency,
    };
  }

  /** The caller's wallet balance (own row, through RLS). */
  async function walletBalance(token) {
    const { data, error } = await getUserClient(token)
      .from("wallets")
      .select("balance_paise")
      .maybeSingle();
    throwDbError(error);
    return toWalletDto(data).balancePaise;
  }

  async function getOrder(token, userId, orderId) {
    const { data, error } = await getUserClient(token)
      .from("orders")
      .select(
        `${ORDER_COLUMNS}, delivery_address, restaurants(name, cuisines, phone, logo_url, cover_url, avg_prep_minutes, address_line, latitude, longitude), order_items(id, menu_item_id, name, variant_name, unit_price_paise, quantity, addons, note, line_total_paise), order_status_history(from_status, to_status, created_at, note)`,
      )
      .eq("id", orderId)
      .eq("customer_id", userId)
      .maybeSingle();
    throwDbError(error);
    if (!data) throw notFound("Order not found");
    const dto = toOrderDto(data);
    // Online payment still due: the customer needs the pay link (own payments only, RLS).
    if (
      dto.paymentMethod === "razorpay" &&
      dto.paymentStatus === "pending" &&
      dto.status === "placed"
    ) {
      const { data: pay } = await getUserClient(token)
        .from("payments")
        .select("short_url, expires_at, status")
        .eq("order_id", orderId)
        .eq("status", "created")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      dto.payment = pay
        ? { url: pay.short_url, expiresAt: pay.expires_at }
        : { url: null, expiresAt: null };
    }
    // The handover code and the driver's live position are shown to the CUSTOMER only
    // (this endpoint is customer-scoped); the driver and restaurant never see the code.
    if (DELIVERY_STATUSES.includes(dto.status)) dto.delivery = await loadDelivery(orderId);
    return dto;
  }

  async function loadDelivery(orderId) {
    const { data: assigned } = await admin
      .from("orders")
      .select("driver_id")
      .eq("id", orderId)
      .maybeSingle();
    const driverId = assigned?.driver_id;
    if (!driverId) return null;
    const [driver, person, code] = await Promise.all([
      admin
        .from("driver_profiles")
        .select("vehicle_type, vehicle_number, latitude, longitude, location_at")
        .eq("user_id", driverId)
        .maybeSingle(),
      admin.from("profiles").select("full_name").eq("id", driverId).maybeSingle(),
      admin.from("order_delivery_codes").select("code").eq("order_id", orderId).maybeSingle(),
    ]);
    const d = driver.data;
    return {
      driver: {
        name: person.data?.full_name ?? "Your delivery partner",
        vehicleType: d?.vehicle_type ?? null,
        vehicleNumber: d?.vehicle_number ?? null,
      },
      location:
        typeof d?.latitude === "number"
          ? { latitude: d.latitude, longitude: d.longitude, updatedAt: d.location_at }
          : null,
      code: code.data?.code ?? null,
    };
  }

  /**
   * Re-validates the order and places it through the `place_order` database function (which
   * re-checks prices, stock, coupon and wallet atomically). Returns the new order id.
   * `client` is the caller's own client, or the service client for a scheduled run.
   */
  async function placeCore(client, user, input, idempotencyKey) {
    const { data: open, error: openError } = await client
      .from("orders")
      .select("id")
      .eq("customer_id", user.id)
      .in("status", OPEN_STATUSES)
      .limit(MAX_OPEN_ORDERS + 1);
    throwDbError(openError);
    if ((open ?? []).length >= MAX_OPEN_ORDERS) {
      throw new AppError(429, "too_many_open_orders", "You have too many open orders.");
    }

    if (input.paymentMethod === "razorpay" && !payments.enabled) {
      throw new AppError(
        503,
        "online_payments_unavailable",
        "Online payment is not available right now.",
      );
    }

    if (!(await payments.methods()).includes(input.paymentMethod)) {
      throw badRequest("This payment method is not available right now.");
    }

    const q = await buildQuote(client, user, input);
    const { data: orderId, error } = await admin.rpc("place_order", {
      p_customer_id: user.id,
      p_restaurant_id: input.restaurantId,
      p_idempotency_key: idempotencyKey,
      p_payment_method: input.paymentMethod,
      p_address: {
        label: q.address.label,
        contactName: q.address.contact_name,
        contactPhone: q.address.contact_phone,
        line1: q.address.line1,
        line2: q.address.line2,
        landmark: q.address.landmark,
        city: q.address.city,
        pincode: q.address.pincode,
        latitude: q.address.latitude,
        longitude: q.address.longitude,
      },
      p_distance_m: q.distanceM,
      p_lines: q.lines.map((l) => ({
        item_id: l.itemId,
        variant_id: l.variantId,
        quantity: l.quantity,
        note: l.note,
        addons: l.addons.map((a) => ({ addon_id: a.addonId, qty: a.quantity })),
      })),
      p_expected_subtotal: q.breakdown.subtotal,
      p_tax_rate_bps: q.taxRateBps,
      p_delivery_fee: q.breakdown.deliveryFee,
      p_discount: q.breakdown.discount,
      p_note: input.customerNote ?? null,
      p_coupon_code: q.coupon?.code ?? null,
    });
    if (error) throw mapOrderError(error);
    return orderId;
  }

  /** Online payment: create the pay link now. If that fails, cancel the order instead of leaving an unpayable one behind. */
  async function finishPlacement(token, user, input, orderId) {
    // Online payment: create the pay link now. If that fails, cancel the order (stock and
    // coupon are released by transition_order) instead of leaving an unpayable order behind.
    if (input.paymentMethod === "razorpay") {
      const order = await getOrder(token, user.id, orderId);
      if (order.paymentStatus === "pending") {
        try {
          await payments.startPayment({
            id: orderId,
            userId: user.id,
            orderNumber: order.orderNumber,
            totalPaise: order.totalPaise,
          });
        } catch (err) {
          await admin.rpc("transition_order", {
            p_order_id: orderId,
            p_expected_from: "placed",
            p_to: "cancelled",
            p_actor_id: user.id,
            p_actor_role: "customer",
            p_note: "Payment could not be started",
          });
          throw err;
        }
      }
    }
    return getOrder(token, user.id, orderId);
  }

  const isUnpaidOnline = (order) =>
    order.paymentMethod === "razorpay" &&
    order.paymentStatus === "pending" &&
    order.status === "placed";

  /**
   * The customer's order as it stands now: for an unpaid online order Razorpay is asked first, so a
   * customer coming back from the pay page need not wait for the webhook.
   */
  async function getCurrentOrder(token, userId, orderId, { force } = {}) {
    const order = await getOrder(token, userId, orderId); // own orders only
    if (!isUnpaidOnline(order) || !(await payments.refresh({ orderId, force }))) return order;
    return getOrder(token, userId, orderId);
  }

  return {
    async quote(token, user, input) {
      const [q, balance] = await Promise.all([
        buildQuote(getUserClient(token), user, input),
        walletBalance(token),
      ]);
      return {
        coupon: q.coupon && { code: q.coupon.code, discountPaise: q.coupon.discountPaise },
        wallet: { balancePaise: balance },
        paymentMethods: await payments.methods(),
        restaurant: q.restaurant,
        address: toAddressDto(q.address),
        items: q.lines.map(
          ({
            itemId,
            variantId,
            name,
            variantName,
            addons,
            quantity,
            unitPricePaise,
            lineTotalPaise,
          }) => ({
            itemId,
            variantId,
            name,
            variantName,
            addons,
            quantity,
            unitPricePaise,
            lineTotalPaise,
          }),
        ),
        breakdown: q.breakdown,
        distanceKm: Math.round(q.distanceM / 100) / 10,
        currency: q.currency,
      };
    },

    /**
     * Checks a schedule (items, address, delivery area, price) the same way an order is checked,
     * without placing anything. Throws a client error if it can never work.
     */
    async validateSchedule(token, user, input) {
      await buildQuote(getUserClient(token), user, input, { forSchedule: true });
    },

    /**
     * Places an order for a customer who is not holding a session (the scheduled-order runner).
     * Same rules and the same `place_order` function as an interactive order; only cash on delivery
     * and the wallet are possible because nobody is there to complete an online payment.
     * Returns the order id.
     */
    async placeScheduled(user, input, idempotencyKey) {
      if (!["cod", "wallet"].includes(input.paymentMethod)) {
        throw badRequest("Scheduled orders support cash on delivery and the wallet only.");
      }
      return placeCore(admin, user, input, idempotencyKey);
    },

    async place(token, user, input, idempotencyKey) {
      const orderId = await placeCore(getUserClient(token), user, input, idempotencyKey);
      return finishPlacement(token, user, input, orderId);
    },

    /** (Re)creates or returns the pay link of an unpaid online order. */
    async pay(token, user, orderId) {
      const before = await getOrder(token, user.id, orderId);
      if (!isUnpaidOnline(before)) {
        throw conflict("not_payable", "This order does not need a payment.");
      }
      // Never ask for the money twice: it may be paid already without us having heard of it.
      const order = await getCurrentOrder(token, user.id, orderId, { force: true });
      if (!isUnpaidOnline(order)) return order;
      await payments.startPayment({
        id: orderId,
        userId: user.id,
        orderNumber: order.orderNumber,
        totalPaise: order.totalPaise,
      });
      return getOrder(token, user.id, orderId);
    },

    async list(token, userId, { before, limit }) {
      let request = getUserClient(token)
        .from("orders")
        .select(
          `${ORDER_COLUMNS}, delivery_address, restaurants(name, cuisines, logo_url, cover_url, avg_prep_minutes), order_items(quantity)`,
        )
        .eq("customer_id", userId)
        .order("placed_at", { ascending: false });
      if (before) request = request.lt("placed_at", before);
      const { data, error } = await request.limit(limit);
      throwDbError(error);
      // The list carries only the item COUNT; the full lines come with one order.
      return (data ?? []).map((row) => {
        const dto = toOrderDto(row);
        delete dto.items;
        delete dto.history;
        return dto;
      });
    },

    get: getCurrentOrder,

    async cancel(token, user, orderId, reason) {
      const order = await getCurrentOrder(token, user.id, orderId);
      if (!isCustomerCancellable(order.status)) {
        throw conflict("cannot_cancel", "This order can no longer be cancelled.");
      }
      const { error } = await admin.rpc("transition_order", {
        p_order_id: orderId,
        p_expected_from: order.status,
        p_to: "cancelled",
        p_actor_id: user.id,
        p_actor_role: "customer",
        p_note: reason ?? null,
      });
      if (error) throw mapOrderError(error);
      if (isUnpaidOnline(order)) await payments.closeLinks(orderId); // nobody should pay it any more
      return getOrder(token, user.id, orderId);
    },
  };
}
