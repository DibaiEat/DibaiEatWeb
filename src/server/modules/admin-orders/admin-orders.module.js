import { canTransition, ORDER_STATUSES } from "#shared";
import { Router } from "express";
import { z } from "zod";
import { AppError, badRequest, notFound } from "../../common/errors/app-error.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { validate } from "../../common/middleware/validate.js";
import { recordAudit } from "../admin/audit.js";
import { ORDER_COLUMNS, toOrderDto } from "../orders/orders.service.js";
import { escapeLike } from "../search/search.module.js";

const LIST_SELECT = `${ORDER_COLUMNS}, order_type, driver_id, admin_note, delivered_at, delivery_address, restaurants(name, phone, latitude, longitude)`;
const DETAIL_SELECT = `${LIST_SELECT}, order_items(id, name, variant_name, unit_price_paise, quantity, addons, note, line_total_paise), order_status_history(from_status, to_status, actor_role, created_at, note)`;

// Statuses an admin may force. "ready" on an order a rider has accepted takes it back from that rider;
// "delivered" finishes a delivery whose handover code could not be used. Both leave a reason.
const ADMIN_TARGETS = ["accepted", "rejected", "preparing", "ready", "delivered", "cancelled"];
const NEEDS_REASON = ["rejected", "cancelled", "delivered"];

const ASSIGN_ERRORS = {
  NOT_FOUND: () => notFound("Order not found"),
  NOT_ASSIGNABLE: () =>
    new AppError(
      409,
      "not_assignable",
      "Only a READY delivery order without a driver can be assigned.",
    ),
  DRIVER_UNAVAILABLE: () =>
    new AppError(409, "driver_unavailable", "This driver is not approved or does not exist."),
  DRIVER_BUSY: () =>
    new AppError(409, "driver_busy", "This driver already has an active delivery."),
};

const params = z.strictObject({ orderId: z.uuid() });
const when = z.iso.datetime({ offset: true });
const listQuery = z.strictObject({
  status: z.enum(ORDER_STATUSES).optional(),
  type: z.enum(["delivery", "pos"]).optional(),
  restaurantId: z.uuid().optional(),
  q: z.string().trim().min(2).max(30).optional(),
  from: when.optional(),
  to: when.optional(),
  before: when.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
const statusBody = z
  .strictObject({
    status: z.enum(ADMIN_TARGETS),
    reason: z.string().trim().min(2).max(200).optional(),
  })
  .refine((b) => !NEEDS_REASON.includes(b.status) || b.reason, {
    message: "A reason is required",
    path: ["reason"],
  });
const assignBody = z.strictObject({ driverId: z.uuid() });
const noteBody = z.strictObject({ adminNote: z.string().trim().max(500).nullable() });

const toRow = (o) => ({
  ...toOrderDto(o),
  orderType: o.order_type,
  restaurantName: o.restaurants?.name ?? null,
  driverId: o.driver_id,
  adminNote: o.admin_note,
  deliveredAt: o.delivered_at,
  customer: o.delivery_address && {
    name: o.delivery_address.contactName ?? null,
    phone: o.delivery_address.contactPhone ?? null,
  },
});

/** Super-admin view of every order (service role, so every filter is explicit and validated). */
export function createAdminOrdersService({ admin, dispatcher, settlements }) {
  async function load(orderId) {
    const { data, error } = await admin
      .from("orders")
      .select(DETAIL_SELECT)
      .eq("id", orderId)
      .maybeSingle();
    throwDbError(error);
    if (!data) throw notFound("Order not found");
    return data;
  }

  async function detail(orderId) {
    const o = await load(orderId);
    const dto = toRow(o);
    dto.history = (o.order_status_history ?? [])
      .slice()
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((h) => ({
        from: h.from_status,
        to: h.to_status,
        by: h.actor_role,
        at: h.created_at,
        note: h.note,
      }));
    dto.commission = await settlements.forOrder(dto).catch(() => null);
    if (o.driver_id) {
      const [driver, person] = await Promise.all([
        admin
          .from("driver_profiles")
          .select("vehicle_type, vehicle_number, latitude, longitude, location_at")
          .eq("user_id", o.driver_id)
          .maybeSingle(),
        admin.from("profiles").select("full_name, phone").eq("id", o.driver_id).maybeSingle(),
      ]);
      dto.driver = {
        id: o.driver_id,
        name: person.data?.full_name ?? null,
        phone: person.data?.phone ?? null,
        // Where the rider is matters only while they carry this order.
        location:
          ["driver_assigned", "picked_up"].includes(o.status) &&
          typeof driver.data?.latitude === "number"
            ? {
                latitude: driver.data.latitude,
                longitude: driver.data.longitude,
                at: driver.data.location_at,
              }
            : null,
        vehicleType: driver.data?.vehicle_type ?? null,
        vehicleNumber: driver.data?.vehicle_number ?? null,
      };
    }
    return dto;
  }

  return {
    async list({ status, type, restaurantId, q, from, to, before, limit }) {
      let request = admin
        .from("orders")
        .select(LIST_SELECT)
        .order("placed_at", { ascending: false });
      if (status) request = request.eq("status", status);
      if (type) request = request.eq("order_type", type);
      if (restaurantId) request = request.eq("restaurant_id", restaurantId);
      if (q) request = request.ilike("order_number", `%${escapeLike(q)}%`);
      if (from) request = request.gte("placed_at", from);
      if (to) request = request.lte("placed_at", to);
      if (before) request = request.lt("placed_at", before);
      const { data, error } = await request.limit(limit);
      throwDbError(error);
      return (data ?? []).map(toRow);
    },

    get: detail,

    async setStatus(actorId, orderId, { status, reason }) {
      const o = await load(orderId);
      if (o.order_type === "pos") {
        throw new AppError(409, "not_editable", "In-store sales are final.");
      }
      if (!canTransition(o.status, status, "super_admin")) {
        throw new AppError(
          409,
          "invalid_transition",
          `Cannot move an order from ${o.status} to ${status}.`,
        );
      }
      const takeBack = o.status === "driver_assigned" && status === "ready";
      if (takeBack && !reason) throw badRequest("A reason is required");
      await recordAudit(admin, {
        actorId,
        action: "order.status_changed",
        targetType: "order",
        targetId: orderId,
        metadata: { from: o.status, to: status, reason: reason ?? null },
      });
      if (takeBack || status === "delivered") {
        const fn = takeBack ? "admin_release_order" : "admin_complete_delivery";
        const { data, error } = await admin.rpc(fn, {
          p_order_id: orderId,
          p_actor_id: actorId,
          p_note: reason,
        });
        if (error) throw new Error(`${fn} failed: ${error.code ?? "unknown"}`);
        if (data === "NOT_ALLOWED") {
          throw new AppError(
            409,
            "state_changed",
            "The order was just updated. Refresh and retry.",
          );
        }
        if (takeBack) dispatcher?.trigger(); // straight to the next rider
        return detail(orderId);
      }
      if (status === "accepted") await settlements.ensureTerms([o.restaurant_id]);
      // Cancelling/rejecting restocks, releases the coupon and refunds paid orders to the wallet.
      const { error } = await admin.rpc("transition_order", {
        p_order_id: orderId,
        p_expected_from: o.status,
        p_to: status,
        p_actor_id: actorId,
        p_actor_role: "super_admin",
        p_note: reason ?? null,
      });
      if (error) {
        if (error.message === "STATE_CHANGED") {
          throw new AppError(
            409,
            "state_changed",
            "The order was just updated. Refresh and retry.",
          );
        }
        throw new Error(`transition failed: ${error.code ?? "unknown"}`);
      }
      if (status === "ready") dispatcher?.trigger();
      return detail(orderId);
    },

    async assignDriver(actorId, orderId, driverId) {
      await recordAudit(admin, {
        actorId,
        action: "order.driver_assigned",
        targetType: "order",
        targetId: orderId,
        metadata: { driverId },
      });
      const { data, error } = await admin.rpc("admin_assign_driver", {
        p_order_id: orderId,
        p_driver_id: driverId,
        p_actor_id: actorId,
      });
      if (error) throw new Error(`assign failed: ${error.code ?? "unknown"}`);
      if (data !== "ASSIGNED") throw (ASSIGN_ERRORS[data] ?? ASSIGN_ERRORS.NOT_ASSIGNABLE)();
      return detail(orderId);
    },

    /** Internal note only (never shown to the customer, restaurant or driver). */
    async setNote(actorId, orderId, adminNote) {
      await recordAudit(admin, {
        actorId,
        action: "order.note_changed",
        targetType: "order",
        targetId: orderId,
      });
      const { data, error } = await admin
        .from("orders")
        .update({ admin_note: adminNote })
        .eq("id", orderId)
        .select("id")
        .maybeSingle();
      throwDbError(error);
      if (!data) throw notFound("Order not found");
      return detail(orderId);
    },
  };
}

/** Mounted at /v1/admin/orders behind requireSuperAdmin. */
export function createAdminOrdersRouter({ adminOrders }) {
  const router = Router();
  router.get("/", validate("query", listQuery), async (req, res) => {
    res.json({ orders: await adminOrders.list(req.query) });
  });
  router.get("/:orderId", validate("params", params), async (req, res) => {
    res.json({ order: await adminOrders.get(req.params.orderId) });
  });
  router.post(
    "/:orderId/status",
    validate("params", params),
    validate("body", statusBody),
    async (req, res) => {
      res.json({ order: await adminOrders.setStatus(req.auth.id, req.params.orderId, req.body) });
    },
  );
  router.post(
    "/:orderId/assign-driver",
    validate("params", params),
    validate("body", assignBody),
    async (req, res) => {
      res.json({
        order: await adminOrders.assignDriver(req.auth.id, req.params.orderId, req.body.driverId),
      });
    },
  );
  router.patch(
    "/:orderId",
    validate("params", params),
    validate("body", noteBody),
    async (req, res) => {
      res.json({
        order: await adminOrders.setNote(req.auth.id, req.params.orderId, req.body.adminNote),
      });
    },
  );
  return router;
}
