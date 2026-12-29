import { distanceKm } from "#shared";
import { AppError, badRequest, forbidden, notFound } from "../../common/errors/app-error.js";
import { fetchAll } from "../../common/db/fetch-all.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { provisionStaffUser } from "../../common/services/provision-user.js";
import { recordAudit } from "../admin/audit.js";
import { zonedMidnight } from "../reports/reports.module.js";

const ACTIVE = ["driver_assigned", "picked_up"];
const MAX_SPEED_KMH = 160; // faster than this between two fixes is treated as spoofed GPS
const JITTER_KM = 0.05; // ignore movement below 50 m (GPS noise)
const LONG_GAP_S = 300; // after 5 minutes of silence any new position is plausible

const ORDER_SELECT =
  "id, order_number, status, payment_method, total_paise, delivery_fee_paise, delivery_distance_m, customer_note, placed_at, picked_up_at, delivered_at, delivery_address, restaurants(name, phone, address_line, latitude, longitude), order_items(id, name, variant_name, quantity, addons, note)";

const toActiveOrder = (o) => ({
  id: o.id,
  orderNumber: o.order_number,
  status: o.status,
  paymentMethod: o.payment_method,
  // Cash the driver must collect from the customer (0 when already paid online).
  collectPaise: o.payment_method === "cod" ? o.total_paise : 0,
  totalPaise: o.total_paise,
  deliveryFeePaise: o.delivery_fee_paise,
  distanceM: o.delivery_distance_m,
  customerNote: o.customer_note,
  placedAt: o.placed_at,
  pickedUpAt: o.picked_up_at,
  deliveredAt: o.delivered_at,
  restaurant: o.restaurants && {
    name: o.restaurants.name,
    phone: o.restaurants.phone,
    addressLine: o.restaurants.address_line,
    latitude: o.restaurants.latitude,
    longitude: o.restaurants.longitude,
  },
  customer: o.delivery_address && {
    name: o.delivery_address.contactName,
    phone: o.delivery_address.contactPhone,
    line1: o.delivery_address.line1,
    line2: o.delivery_address.line2,
    landmark: o.delivery_address.landmark,
    city: o.delivery_address.city,
    pincode: o.delivery_address.pincode,
    latitude: o.delivery_address.latitude,
    longitude: o.delivery_address.longitude,
  },
  items: o.order_items?.map((i) => ({
    name: i.name,
    variantName: i.variant_name,
    quantity: i.quantity,
    addons: i.addons,
    note: i.note,
  })),
});

/** True when moving from `prev` to `next` is physically possible (anti GPS-spoofing). */
export function isPlausibleMove(prev, next, now = Date.now()) {
  if (!prev || typeof prev.latitude !== "number" || !prev.location_at) return true;
  const seconds = (now - new Date(prev.location_at).getTime()) / 1000;
  if (seconds > LONG_GAP_S) return true;
  const km = distanceKm(prev, next);
  if (km < JITTER_KM) return true;
  return km / (Math.max(seconds, 1) / 3600) <= MAX_SPEED_KMH;
}

const FUNCTION_ERRORS = {
  NOT_ALLOWED: () => new AppError(409, "not_allowed", "This action is not allowed for this order."),
  NOT_FOUND: () => notFound("Offer not found"),
  NOT_PENDING: () => new AppError(409, "offer_closed", "This offer is no longer open."),
  EXPIRED: () => new AppError(409, "offer_expired", "This offer has expired."),
  UNAVAILABLE: () => new AppError(409, "order_unavailable", "The order is no longer available."),
  WRONG_CODE: () => badRequest("Wrong code. Ask the customer again."),
  LOCKED: () =>
    new AppError(
      403,
      "code_locked",
      "Too many wrong codes. Contact DEat support to finish this delivery.",
    ),
};

/**
 * Driver operations. Every query is scoped to the authenticated driver's id and every state
 * change goes through an atomic SQL function (they re-check ownership and state themselves).
 */
export function createDriverService({ admin, dispatcher, settings, settlements }) {
  async function profileOf(userId) {
    const { data, error } = await admin
      .from("driver_profiles")
      .select(
        "user_id, vehicle_type, vehicle_number, status, is_online, latitude, longitude, location_at, rating_avg, rating_count",
      )
      .eq("user_id", userId)
      .maybeSingle();
    throwDbError(error);
    if (!data) throw notFound("Driver profile not found. Ask DEat to set up your account.");
    return data;
  }

  async function activeOrderRow(userId) {
    const { data, error } = await admin
      .from("orders")
      .select(ORDER_SELECT)
      .eq("driver_id", userId)
      .in("status", ACTIVE)
      .limit(1)
      .maybeSingle();
    throwDbError(error);
    return data;
  }

  async function run(fn, args) {
    const { data, error } = await admin.rpc(fn, args);
    if (error) throw new Error(`${fn} failed: ${error.code ?? "unknown"}`);
    return data;
  }

  /** Cash of delivered cash-on-delivery orders that the rider has not handed over yet. */
  async function cashDue(ids) {
    const rows = await run("driver_cash_due", { p_driver_ids: ids });
    return new Map((rows ?? []).map((r) => [r.driver_id, Number(r.due_paise)]));
  }

  return {
    async me(userId) {
      const p = await profileOf(userId);
      const active = await activeOrderRow(userId);
      return {
        status: p.status,
        isOnline: p.is_online,
        vehicleType: p.vehicle_type,
        vehicleNumber: p.vehicle_number,
        // the average only: a driver never sees who rated them or what they wrote
        rating: p.rating_avg === null || p.rating_avg === undefined ? null : Number(p.rating_avg),
        ratingCount: p.rating_count ?? 0,
        activeOrderId: active?.id ?? null,
      };
    },

    async setOnline(userId, { online, latitude, longitude }) {
      const p = await profileOf(userId);
      if (!online) {
        if (await activeOrderRow(userId)) {
          throw new AppError(409, "has_active_delivery", "Finish your current delivery first.");
        }
        const { error } = await admin
          .from("driver_profiles")
          .update({ is_online: false })
          .eq("user_id", userId);
        throwDbError(error);
        // An open offer for an offline driver would only delay the customer.
        await admin
          .from("delivery_offers")
          .update({ status: "expired", responded_at: new Date().toISOString() })
          .eq("driver_id", userId)
          .eq("status", "pending");
        return { isOnline: false };
      }
      if (p.status !== "approved") {
        throw forbidden("Your driver account is not approved.");
      }
      const { error } = await admin
        .from("driver_profiles")
        .update({
          is_online: true,
          latitude,
          longitude,
          location_at: new Date().toISOString(),
        })
        .eq("user_id", userId);
      throwDbError(error);
      dispatcher?.trigger();
      return { isOnline: true };
    },

    /** GPS ping. Rejects impossible jumps so a spoofed location cannot win orders. */
    async updateLocation(userId, { latitude, longitude }) {
      const p = await profileOf(userId);
      if (!p.is_online) throw new AppError(409, "offline", "Go online to share your location.");
      if (!isPlausibleMove(p, { latitude, longitude })) {
        throw badRequest("Location rejected: movement looks impossible.");
      }
      const { error } = await admin
        .from("driver_profiles")
        .update({ latitude, longitude, location_at: new Date().toISOString() })
        .eq("user_id", userId);
      throwDbError(error);
    },

    /** The open offer for this driver, WITHOUT any customer details (privacy before acceptance). */
    async currentOffer(userId) {
      const { data, error } = await admin
        .from("delivery_offers")
        .select(
          "id, expires_at, distance_to_restaurant_m, orders(id, order_number, payment_method, total_paise, delivery_fee_paise, delivery_distance_m, restaurants(name, address_line, latitude, longitude))",
        )
        .eq("driver_id", userId)
        .eq("status", "pending")
        .gt("expires_at", new Date().toISOString())
        .limit(1)
        .maybeSingle();
      throwDbError(error);
      if (!data) return null;
      const o = data.orders;
      return {
        id: data.id,
        expiresAt: data.expires_at,
        distanceToRestaurantM: data.distance_to_restaurant_m,
        order: {
          id: o.id,
          orderNumber: o.order_number,
          paymentMethod: o.payment_method,
          collectPaise: o.payment_method === "cod" ? o.total_paise : 0,
          deliveryFeePaise: o.delivery_fee_paise,
          deliveryDistanceM: o.delivery_distance_m,
        },
        restaurant: {
          name: o.restaurants.name,
          addressLine: o.restaurants.address_line,
          latitude: o.restaurants.latitude,
          longitude: o.restaurants.longitude,
        },
      };
    },

    async respond(userId, offerId, { accept, reason }) {
      const result = await run("respond_offer", {
        p_offer_id: offerId,
        p_driver_id: userId,
        p_accept: accept,
        p_reason: reason ?? null,
      });
      if (result === "ACCEPTED")
        return { result: "accepted", order: toActiveOrder(await activeOrderRow(userId)) };
      if (result === "REJECTED") {
        dispatcher?.trigger(); // offer the order to the next driver right away
        return { result: "rejected" };
      }
      throw (FUNCTION_ERRORS[result] ?? (() => new Error(`unexpected result ${result}`)))();
    },

    async activeOrder(userId) {
      const row = await activeOrderRow(userId);
      return row ? toActiveOrder(row) : null;
    },

    async pickUp(userId, orderId) {
      const result = await run("pickup_order", { p_order_id: orderId, p_driver_id: userId });
      if (result !== "PICKED_UP") throw FUNCTION_ERRORS.NOT_ALLOWED();
      return toActiveOrder(await activeOrderRow(userId));
    },

    async deliver(userId, orderId, code) {
      const result = await run("complete_delivery", {
        p_order_id: orderId,
        p_driver_id: userId,
        p_code: code,
      });
      if (result !== "DELIVERED") throw (FUNCTION_ERRORS[result] ?? FUNCTION_ERRORS.NOT_ALLOWED)();
    },

    async release(userId, orderId, reason) {
      const result = await run("release_order", {
        p_order_id: orderId,
        p_driver_id: userId,
        p_reason: reason,
      });
      if (result !== "RELEASED") throw FUNCTION_ERRORS.NOT_ALLOWED();
      dispatcher?.trigger();
    },

    /**
     * What the driver earned from delivered orders: today, the last 7 days and the last 30 days
     * (days counted in the business time zone), and each of those 30 days by itself in `daily`, today
     * last. Only the delivery fee of each order is counted; there is no bonus or incentive data.
     */
    async earnings(userId) {
      const { timezone } = await settings.get();
      const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: timezone });
      const now = Date.now();
      const dayAt = (offset) => dayFormat.format(new Date(now + offset * 86_400_000));
      const starts = {
        today: zonedMidnight(dayAt(0), timezone),
        week: zonedMidnight(dayAt(-6), timezone),
        month: zonedMidnight(dayAt(-29), timezone),
      };
      const [pay, data, due, receipts] = await Promise.all([
        settlements.forDriver(userId),
        fetchAll(() =>
          admin
            .from("orders")
            .select("delivered_at, delivery_fee_paise, delivery_distance_m")
            .eq("driver_id", userId)
            .eq("status", "delivered")
            .gte("delivered_at", starts.month)
            .order("id"),
        ),
        cashDue([userId]),
        admin
          .from("driver_cash_receipts")
          .select("id, amount_paise, created_at")
          .eq("driver_id", userId)
          .order("created_at", { ascending: false })
          .limit(10),
      ]);
      throwDbError(receipts.error);
      const total = (from) => {
        const rows = data.filter((o) => o.delivered_at >= from);
        return {
          deliveries: rows.length,
          feePaise: rows.reduce((n, o) => n + (o.delivery_fee_paise ?? 0), 0),
          distanceM: rows.reduce((n, o) => n + (o.delivery_distance_m ?? 0), 0),
        };
      };
      const daily = Array.from({ length: 30 }, (_, i) => ({
        date: dayAt(i - 29),
        deliveries: 0,
        feePaise: 0,
      }));
      const byDate = new Map(daily.map((d) => [d.date, d]));
      for (const o of data) {
        const day = byDate.get(dayFormat.format(new Date(o.delivered_at)));
        if (!day) continue;
        day.deliveries += 1;
        day.feePaise += o.delivery_fee_paise ?? 0;
      }
      return {
        timezone,
        pay,
        today: total(starts.today),
        week: total(starts.week),
        month: total(starts.month),
        daily,
        cash: {
          inHandPaise: due.get(userId) ?? 0,
          handedOver: (receipts.data ?? []).map((r) => ({
            id: r.id,
            amountPaise: r.amount_paise,
            at: r.created_at,
          })),
        },
      };
    },

    async history(userId, { before, limit }) {
      let request = admin
        .from("orders")
        .select(ORDER_SELECT)
        .eq("driver_id", userId)
        .eq("status", "delivered")
        .order("delivered_at", { ascending: false });
      if (before) request = request.lt("delivered_at", before);
      const { data, error } = await request.limit(limit);
      throwDbError(error);
      return (data ?? []).map(toActiveOrder).map(({ customer, ...rest }) => ({
        ...rest,
        // Past deliveries keep only the area, not the customer's full address or phone.
        customer: customer && { city: customer.city },
      }));
    },

    // ---- admin (super admin only; audited first) ----------------------------------------------
    async adminList() {
      const { data, error } = await admin
        .from("driver_profiles")
        .select(
          "user_id, vehicle_type, vehicle_number, status, is_online, latitude, longitude, location_at, rating_avg, rating_count, created_at",
        )
        .order("created_at", { ascending: false })
        .limit(500);
      throwDbError(error);
      const rows = data ?? [];
      if (rows.length === 0) return [];
      const ids = rows.map((r) => r.user_id);
      const [people, active, due] = await Promise.all([
        admin.from("profiles").select("id, full_name, phone").in("id", ids),
        admin
          .from("orders")
          .select("id, driver_id, order_number, status")
          .in("driver_id", ids)
          .in("status", ACTIVE),
        cashDue(ids),
      ]);
      throwDbError(people.error ?? active.error);
      const names = new Map((people.data ?? []).map((p) => [p.id, p]));
      const busy = new Map((active.data ?? []).map((o) => [o.driver_id, o]));
      return rows.map((r) => ({
        userId: r.user_id,
        name: names.get(r.user_id)?.full_name ?? null,
        phone: names.get(r.user_id)?.phone ?? null,
        vehicleType: r.vehicle_type,
        vehicleNumber: r.vehicle_number,
        status: r.status,
        isOnline: r.is_online,
        lastSeenAt: r.location_at,
        // Only while they work: nobody's position is shown after they go offline.
        location:
          r.is_online && typeof r.latitude === "number"
            ? { latitude: r.latitude, longitude: r.longitude }
            : null,
        rating: r.rating_count > 0 ? Number(r.rating_avg) : null,
        ratingCount: r.rating_count ?? 0,
        cashInHandPaise: due.get(r.user_id) ?? 0,
        activeOrder: busy.has(r.user_id)
          ? {
              id: busy.get(r.user_id).id,
              orderNumber: busy.get(r.user_id).order_number,
              status: busy.get(r.user_id).status,
            }
          : null,
      }));
    },

    async adminCreate(actorId, input) {
      const person = await provisionStaffUser(admin, input.email, "driver");
      await recordAudit(admin, {
        actorId,
        action: "driver.created",
        targetType: "user",
        targetId: person.userId,
        metadata: { vehicleType: input.vehicleType },
      });
      const { error } = await admin.from("driver_profiles").insert({
        user_id: person.userId,
        vehicle_type: input.vehicleType,
        vehicle_number: input.vehicleNumber ?? null,
        status: "approved",
      });
      throwDbError(error);
      if (input.fullName) {
        await admin.from("profiles").update({ full_name: input.fullName }).eq("id", person.userId);
      }
      return { userId: person.userId, status: "approved" };
    },

    async adminUpdate(actorId, userId, input) {
      await profileOf(userId);
      const patch = {
        ...(input.vehicleType ? { vehicle_type: input.vehicleType } : {}),
        ...(input.vehicleNumber !== undefined ? { vehicle_number: input.vehicleNumber } : {}),
      };
      await recordAudit(admin, {
        actorId,
        action: "driver.updated",
        targetType: "user",
        targetId: userId,
        metadata: { fields: Object.keys(input) },
      });
      const { error } = await admin.from("driver_profiles").update(patch).eq("user_id", userId);
      throwDbError(error);
      return { userId, ...input };
    },

    async adminReceiveCash(actorId, userId, { amountPaise, note }) {
      await profileOf(userId);
      await recordAudit(admin, {
        actorId,
        action: "driver.cash_received",
        targetType: "user",
        targetId: userId,
        metadata: { amountPaise },
      });
      const result = await run("receive_driver_cash", {
        p_driver_id: userId,
        p_amount_paise: amountPaise,
        p_admin_id: actorId,
        p_note: note ?? null,
      });
      if (result === "TOO_MUCH") {
        throw new AppError(
          409,
          "more_than_due",
          "That is more cash than this rider holds. Refresh and check the amount.",
        );
      }
      if (result !== "OK") throw notFound("Driver profile not found.");
      return { cashInHandPaise: (await cashDue([userId])).get(userId) ?? 0 };
    },

    async adminSetStatus(actorId, userId, status) {
      await profileOf(userId);
      await recordAudit(admin, {
        actorId,
        action: status === "suspended" ? "driver.suspended" : "driver.approved",
        targetType: "user",
        targetId: userId,
      });
      const patch = status === "suspended" ? { status, is_online: false } : { status };
      const { error } = await admin.from("driver_profiles").update(patch).eq("user_id", userId);
      throwDbError(error);
      if (status === "suspended") {
        await admin
          .from("delivery_offers")
          .update({ status: "expired", responded_at: new Date().toISOString() })
          .eq("driver_id", userId)
          .eq("status", "pending");
      }
      return { userId, status };
    },
  };
}
