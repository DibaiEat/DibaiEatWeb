import { Router } from "express";
import { z } from "zod";
import { AppError, notFound } from "../../common/errors/app-error.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { requireRole } from "../../common/middleware/authenticate.js";
import { keyedLimiter } from "../../common/middleware/rate-limit.js";
import { validate } from "../../common/middleware/validate.js";
import { orderLine } from "../orders/orders.schemas.js";

const MAX_PER_USER = 5;
const GRACE_MINUTES = 30;
const BATCH = 20;

const weekdays = z
  .array(z.number().int().min(1).max(7))
  .min(1)
  .max(7)
  .refine((d) => new Set(d).size === d.length, { message: "Each day once" });
const orderTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM");

export const createSubscriptionSchema = z.strictObject({
  restaurantId: z.uuid(),
  addressId: z.uuid(),
  items: z.array(orderLine).min(1).max(20),
  paymentMethod: z.enum(["cod", "wallet"]),
  weekdays,
  orderTime,
  note: z.string().trim().max(300).optional(),
});
export const updateSubscriptionSchema = z
  .strictObject({
    status: z.enum(["active", "paused"]),
    addressId: z.uuid(),
    paymentMethod: z.enum(["cod", "wallet"]),
    weekdays,
    orderTime,
    note: z.string().trim().max(300).nullable(),
  })
  .partial()
  .refine((b) => Object.keys(b).length > 0, { message: "Nothing to update" });
const idParams = z.strictObject({ id: z.uuid() });

const dto = (s, names, restaurantName) => ({
  id: s.id,
  restaurantId: s.restaurant_id,
  restaurantName: restaurantName ?? null,
  addressId: s.address_id,
  items: (s.lines ?? []).map((l) => ({
    itemId: l.itemId,
    name: names.get(l.itemId) ?? null,
    quantity: l.quantity,
  })),
  paymentMethod: s.payment_method,
  weekdays: s.weekdays,
  orderTime: String(s.order_time).slice(0, 5),
  note: s.note ?? null,
  status: s.status,
  nextRunAt: s.status === "active" ? s.next_run_at : null,
  lastRunAt: s.last_run_at,
  lastError: s.last_error ?? null,
  consecutiveFailures: s.consecutive_failures,
});

/** What the customer is told when a run fails (never a raw error). */
const failureText = (err) => (err instanceof AppError ? err.message : "Something went wrong.");

/**
 * Scheduled orders. A customer saves a cart with weekdays and a time; a background runner places
 * the order at that time through the SAME code path as an interactive order (prices are recomputed
 * then, never stored). Only cash on delivery and the wallet are allowed (an online payment needs
 * someone at the screen). The database claims each due run exactly once, skips runs that are more
 * than 30 minutes late, and pauses a schedule after 3 failures in a row.
 */
export function createSubscriptionsService({ admin, getUserClient, settings, orders, log }) {
  let running = false;

  async function nextRunAt(days, time, after = new Date()) {
    const { timezone } = await settings.get();
    const { data, error } = await admin.rpc("next_subscription_run", {
      p_weekdays: days,
      p_time: time,
      p_tz: timezone,
      p_after: after.toISOString(),
    });
    if (error || !data) throw new Error("could not compute the next run");
    return data;
  }

  async function names(rows) {
    const ids = [...new Set(rows.flatMap((s) => (s.lines ?? []).map((l) => l.itemId)))];
    if (ids.length === 0) return new Map();
    const { data, error } = await admin.from("menu_items").select("id, name").in("id", ids);
    throwDbError(error);
    return new Map((data ?? []).map((i) => [i.id, i.name]));
  }

  async function owned(userId, id) {
    const { data, error } = await admin
      .from("subscriptions")
      .select("*")
      .eq("id", id)
      .eq("user_id", userId)
      .maybeSingle();
    throwDbError(error);
    if (!data) throw notFound("Scheduled order not found");
    return data;
  }

  async function notify(userId, title, body, data) {
    const { error } = await admin.rpc("enqueue_notification", {
      p_user_id: userId,
      p_app: "customer",
      p_kind: "subscription",
      p_title: title,
      p_body: body,
      p_data: data,
    });
    if (error) log?.error({ code: error.code }, "subscription notification failed");
  }

  /** Places one claimed run. Never throws: a failure is recorded and the customer is told. */
  async function runOne(job) {
    let orderId = null;
    let reason = null;
    try {
      if (!job.addressId)
        throw new AppError(409, "address_missing", "The delivery address was deleted.");
      orderId = await orders.placeScheduled(
        { id: job.userId },
        {
          restaurantId: job.restaurantId,
          addressId: job.addressId,
          items: job.lines,
          paymentMethod: job.paymentMethod,
          customerNote: job.note ?? undefined,
        },
        job.runId, // unique per claimed run: a retry can never place a second order
      );
    } catch (err) {
      reason = failureText(err);
      if (!(err instanceof AppError)) log?.error({ err: err.message }, "scheduled order failed");
    }

    const { data: paused, error } = await admin.rpc("finish_subscription_run", {
      p_run_id: job.runId,
      p_order_id: orderId,
      p_error: reason,
    });
    if (error) log?.error({ code: error.code }, "finish_subscription_run failed");

    if (orderId) {
      await notify(job.userId, "Scheduled order placed", "We placed your scheduled order.", {
        orderId,
        subscriptionId: job.subscriptionId,
      });
    } else {
      await notify(
        job.userId,
        "Scheduled order not placed",
        paused
          ? `${reason} We paused this schedule after 3 failed attempts.`
          : `${reason} We will try again at the next scheduled time.`,
        { subscriptionId: job.subscriptionId },
      );
    }
    return Boolean(orderId);
  }

  /** Places every due scheduled order. Safe to run on several instances (claims are exclusive). */
  async function runDue() {
    if (running) return 0;
    running = true;
    try {
      const { timezone } = await settings.get();
      const { data, error } = await admin.rpc("claim_due_subscriptions", {
        p_limit: BATCH,
        p_tz: timezone,
        p_grace_minutes: GRACE_MINUTES,
      });
      if (error) throw new Error(`claim failed: ${error.code ?? "unknown"}`);
      let placed = 0;
      for (const job of Array.isArray(data) ? data : []) {
        if (await runOne(job)) placed += 1;
      }
      return placed;
    } catch (err) {
      log?.error({ err: err.message }, "subscription run failed");
      return 0;
    } finally {
      running = false;
    }
  }

  return {
    runDue,
    /** Starts the periodic runner. Returns a stop function. */
    start(intervalMs = 30_000) {
      const timer = setInterval(runDue, intervalMs);
      timer.unref?.();
      return () => clearInterval(timer);
    },

    async list(userId) {
      // Explicit owner filter: RLS also lets a super admin read every schedule.
      const { data, error } = await admin
        .from("subscriptions")
        .select("*, restaurants(name)")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(MAX_PER_USER);
      throwDbError(error);
      const rows = data ?? [];
      const nameMap = await names(rows);
      return rows.map((s) => dto(s, nameMap, s.restaurants?.name));
    },

    async create(token, user, input) {
      // Same checks as placing an order now (items, address, delivery area, minimum order).
      await orders.validateSchedule(token, user, {
        restaurantId: input.restaurantId,
        addressId: input.addressId,
        items: input.items,
      });
      const next = await nextRunAt(input.weekdays, input.orderTime);
      const { data, error } = await admin
        .from("subscriptions")
        .insert({
          user_id: user.id,
          restaurant_id: input.restaurantId,
          address_id: input.addressId,
          lines: input.items,
          payment_method: input.paymentMethod,
          weekdays: [...input.weekdays].sort((a, b) => a - b),
          order_time: input.orderTime,
          note: input.note ?? null,
          next_run_at: next,
        })
        .select("*")
        .single();
      if (error?.code === "23514" && /too many rows/i.test(error.message ?? "")) {
        throw new AppError(
          409,
          "too_many_subscriptions",
          `You can schedule up to ${MAX_PER_USER} orders.`,
        );
      }
      throwDbError(error);
      return dto(data, await names([data]), null);
    },

    async update(token, user, id, patch) {
      const current = await owned(user.id, id);
      const columns = {};

      if (patch.addressId !== undefined) {
        const { data: address, error } = await getUserClient(token)
          .from("addresses")
          .select("id")
          .eq("id", patch.addressId)
          .eq("user_id", user.id)
          .maybeSingle();
        throwDbError(error);
        if (!address) throw notFound("Address not found");
        columns.address_id = patch.addressId;
      }
      if (patch.paymentMethod !== undefined) columns.payment_method = patch.paymentMethod;
      if (patch.note !== undefined) columns.note = patch.note;
      if (patch.weekdays !== undefined)
        columns.weekdays = [...patch.weekdays].sort((a, b) => a - b);
      if (patch.orderTime !== undefined) columns.order_time = patch.orderTime;
      if (patch.status !== undefined) columns.status = patch.status;

      const status = patch.status ?? current.status;
      const addressId = columns.address_id ?? current.address_id;
      if (status === "active" && !addressId) {
        throw new AppError(409, "address_missing", "Choose a delivery address first.");
      }
      // A schedule that is (re)activated or re-timed gets a fresh next run, and a clean slate.
      if (status === "active" && (patch.status === "active" || patch.weekdays || patch.orderTime)) {
        columns.next_run_at = await nextRunAt(
          columns.weekdays ?? current.weekdays,
          columns.order_time ?? String(current.order_time).slice(0, 5),
        );
      }
      if (patch.status === "active") {
        columns.consecutive_failures = 0;
        columns.last_error = null;
      }

      const { data, error } = await admin
        .from("subscriptions")
        .update(columns)
        .eq("id", id)
        .eq("user_id", user.id)
        .select("*")
        .single();
      throwDbError(error);
      return dto(data, await names([data]), null);
    },

    async remove(userId, id) {
      await owned(userId, id);
      const { error } = await admin
        .from("subscriptions")
        .delete()
        .eq("id", id)
        .eq("user_id", userId);
      throwDbError(error);
    },
  };
}

const perUser = (name, max, windowMs = 60_000) =>
  keyedLimiter({ max, windowMs, key: (req) => `${name}:${req.auth.id}` });

/** Mounted at /v1/subscriptions (customers only). */
export function createSubscriptionsRouter({ subscriptions }) {
  const router = Router();
  router.use(requireRole("customer"));
  router.get("/", perUser("subs-list", 60), async (req, res) => {
    res.json({ subscriptions: await subscriptions.list(req.auth.id) });
  });
  router.post(
    "/",
    perUser("subs-create", 10, 10 * 60_000),
    validate("body", createSubscriptionSchema),
    async (req, res) => {
      res
        .status(201)
        .json({ subscription: await subscriptions.create(req.token, req.auth, req.body) });
    },
  );
  router.patch(
    "/:id",
    perUser("subs-update", 30),
    validate("params", idParams),
    validate("body", updateSubscriptionSchema),
    async (req, res) => {
      res.json({
        subscription: await subscriptions.update(req.token, req.auth, req.params.id, req.body),
      });
    },
  );
  router.delete(
    "/:id",
    perUser("subs-delete", 30),
    validate("params", idParams),
    async (req, res) => {
      await subscriptions.remove(req.auth.id, req.params.id);
      res.status(204).end();
    },
  );
  return router;
}
