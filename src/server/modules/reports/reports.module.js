import { Router } from "express";
import { z } from "zod";
import { badRequest } from "../../common/errors/app-error.js";
import { requireStaff } from "../../common/middleware/roles.js";
import { validate } from "../../common/middleware/validate.js";

const date = z.iso.date();
const query = z.strictObject({ from: date.optional(), to: date.optional() });
const adminQuery = z.strictObject({
  from: date.optional(),
  to: date.optional(),
  restaurantId: z.uuid().optional(),
});
const restaurantParams = z.strictObject({ restaurantId: z.uuid() });
const type = z.enum(["delivery", "pos"]);
const overviewQuery = z.strictObject({
  from: date.optional(),
  to: date.optional(),
  type: type.optional(),
});
const adminOverviewQuery = z.strictObject({
  from: date.optional(),
  to: date.optional(),
  type: type.optional(),
  restaurantId: z.uuid().optional(),
});

/** "Today" as YYYY-MM-DD in the business timezone. */
const todayIn = (tz, offsetDays = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(
    new Date(Date.now() + offsetDays * 86_400_000),
  );

/** The day after a YYYY-MM-DD string. */
const nextDay = (day) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
};

/** The instant a YYYY-MM-DD day starts in the time zone `tz` (two passes, so daylight saving is safe). */
export function zonedMidnight(day, tz) {
  const [y, m, d] = day.split("-").map(Number);
  const wall = Date.UTC(y, m - 1, d);
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  });
  const offsetAt = (ms) => {
    const p = Object.fromEntries(format.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - ms;
  };
  let t = wall - offsetAt(wall);
  t = wall - offsetAt(t);
  return new Date(t).toISOString();
}

/**
 * Sales reports (delivered orders: delivery + in-store). The numbers come from one SQL function so
 * they always agree with the database. Super admin: any restaurant or all. Restaurant: only the
 * owner of that restaurant.
 */
export function createReportsService({ admin, settings, access }) {
  async function run({ restaurantId, from, to }) {
    const { timezone } = await settings.get();
    const range = {
      from: from ?? todayIn(timezone, -29), // default: the last 30 days
      to: to ?? todayIn(timezone),
    };
    const { data, error } = await admin.rpc("sales_report", {
      p_from: range.from,
      p_to: range.to,
      p_restaurant: restaurantId ?? null,
      p_tz: timezone,
    });
    if (error) {
      if (error.message === "INVALID_RANGE")
        throw badRequest("Choose a range of at most 366 days.");
      throw new Error(`sales_report failed: ${error.code ?? "unknown"}`);
    }
    return data;
  }

  /**
   * How the orders PLACED in the range ended up: delivered, cancelled, rejected, or still in progress.
   * (A different question from the sales report, which counts by delivery date.)
   */
  async function overview({ restaurantId, type: orderType, from, to }) {
    const { timezone } = await settings.get();
    const range = { from: from ?? todayIn(timezone, -29), to: to ?? todayIn(timezone) };
    const days = (Date.parse(range.to) - Date.parse(range.from)) / 86_400_000;
    if (!(days >= 0) || days > 366) throw badRequest("Choose a range of at most 366 days.");
    const start = zonedMidnight(range.from, timezone);
    const end = zonedMidnight(nextDay(range.to), timezone);

    const count = async (narrow) => {
      let q = admin
        .from("orders")
        .select("id", { count: "exact", head: true })
        .gte("placed_at", start)
        .lt("placed_at", end);
      if (restaurantId) q = q.eq("restaurant_id", restaurantId);
      if (orderType) q = q.eq("order_type", orderType);
      const { count: n, error } = await narrow(q);
      if (error) throw new Error(`orders_overview failed: ${error.code ?? "unknown"}`);
      return n ?? 0;
    };
    const [delivered, cancelled, rejected, pending] = await Promise.all([
      count((q) => q.eq("status", "delivered")),
      count((q) => q.eq("status", "cancelled")),
      count((q) => q.eq("status", "rejected")),
      count((q) => q.not("status", "in", "(delivered,cancelled,rejected)")),
    ]);
    return {
      range: { ...range, timezone },
      type: orderType ?? null,
      counts: { delivered, cancelled, rejected, pending },
      total: delivered + cancelled + rejected + pending,
    };
  }

  return {
    forAdmin: (filters) => run(filters),
    async forRestaurant(user, restaurantId, range) {
      await access.assertOwner(user, restaurantId);
      return run({ restaurantId, ...range });
    },
    overviewForAdmin: (filters) => overview(filters),
    async overviewForRestaurant(user, restaurantId, filters) {
      await access.assertOwner(user, restaurantId);
      return overview({ restaurantId, ...filters });
    },
  };
}

/** Mounted at /v1/admin/reports behind requireSuperAdmin. */
export function createAdminReportsRouter({ reports }) {
  const router = Router();
  router.get("/sales", validate("query", adminQuery), async (req, res) => {
    res.json({ report: await reports.forAdmin(req.query) });
  });
  router.get("/orders-overview", validate("query", adminOverviewQuery), async (req, res) => {
    res.json({ overview: await reports.overviewForAdmin(req.query) });
  });
  return router;
}

/** Mounted at /v1/restaurants (owner of the restaurant or super admin). */
export function createRestaurantReportsRouter({ reports }) {
  const router = Router();
  router.get(
    "/:restaurantId/reports/sales",
    requireStaff,
    validate("params", restaurantParams),
    validate("query", query),
    async (req, res) => {
      res.json({
        report: await reports.forRestaurant(req.auth, req.params.restaurantId, req.query),
      });
    },
  );
  router.get(
    "/:restaurantId/reports/orders-overview",
    requireStaff,
    validate("params", restaurantParams),
    validate("query", overviewQuery),
    async (req, res) => {
      res.json({
        overview: await reports.overviewForRestaurant(req.auth, req.params.restaurantId, req.query),
      });
    },
  );
  return router;
}
