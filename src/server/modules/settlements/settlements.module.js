import { Router } from "express";
import { z } from "zod";
import { AppError, notFound } from "../../common/errors/app-error.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { requireStaff } from "../../common/middleware/roles.js";
import { validate } from "../../common/middleware/validate.js";
import { safeText } from "../../common/schemas.js";
import { recordAudit } from "../admin/audit.js";

const restaurantParams = z.strictObject({ restaurantId: z.uuid() });
const commissionSchema = z.strictObject({ commissionBps: z.number().int().min(0).max(5000) });
const payoutSchema = z
  .strictObject({
    restaurantId: z.uuid().optional(),
    driverId: z.uuid().optional(),
    amountPaise: z.number().int().min(1).max(1_000_000_000),
    method: z.enum(["bank", "upi", "cash"]),
    reference: safeText(1, 100).optional(),
  })
  .refine((b) => Boolean(b.restaurantId) !== Boolean(b.driverId), {
    message: "Choose a restaurant or a rider",
  });

const toPayout = (p) => ({
  id: p.id,
  amountPaise: p.amount_paise,
  method: p.method,
  reference: p.reference ?? null,
  at: p.created_at,
});
const toBalance = (b) => ({
  commissionBps: b?.commission_bps ?? 0,
  salesPaise: Number(b?.sales_paise ?? 0),
  commissionPaise: Number(b?.commission_paise ?? 0),
  paidPaise: Number(b?.paid_paise ?? 0),
  duePaise: Number(b?.due_paise ?? 0),
});

/**
 * What DEat owes. Customers pay DEat, so a restaurant is owed its food sales minus the commission,
 * and a rider the delivery fees they earned. The sums live in the database; the tables are server
 * only, so every read and write here is authorized explicitly.
 */
export function createSettlementsService({ admin, access }) {
  async function call(name, args) {
    const { data, error } = await admin.rpc(name, args);
    if (error) throw new Error(`${name} failed: ${error.code ?? "unknown"}`);
    return data ?? [];
  }
  /** The database functions take 500 ids at a time. */
  async function inChunks(name, key, ids) {
    const rows = [];
    for (let i = 0; i < ids.length; i += 500)
      rows.push(...(await call(name, { [key]: ids.slice(i, i + 500) })));
    return rows;
  }
  async function recentPayouts(column, id, limit) {
    let query = admin
      .from("payouts")
      .select("id, restaurant_id, driver_id, amount_paise, method, reference, created_at");
    if (column) query = query.eq(column, id);
    const { data, error } = await query.order("created_at", { ascending: false }).limit(limit);
    throwDbError(error);
    return data ?? [];
  }

  return {
    async adminOverview() {
      const [restaurants, drivers, payouts] = await Promise.all([
        admin.from("restaurants").select("id, name, status").order("name").limit(2000),
        admin.from("driver_profiles").select("user_id, status").limit(2000),
        recentPayouts(null, null, 50),
      ]);
      throwDbError(restaurants.error ?? drivers.error);
      const places = restaurants.data ?? [];
      const riders = drivers.data ?? [];
      const riderIds = riders.map((r) => r.user_id);
      const [balances, due, cash] = await Promise.all([
        inChunks(
          "restaurant_balances",
          "p_restaurant_ids",
          places.map((r) => r.id),
        ),
        inChunks("driver_pay_due", "p_driver_ids", riderIds),
        inChunks("driver_cash_due", "p_driver_ids", riderIds),
      ]);
      const people = new Map();
      for (let i = 0; i < riderIds.length; i += 200) {
        const { data, error } = await admin
          .from("profiles")
          .select("id, full_name, phone")
          .in("id", riderIds.slice(i, i + 200));
        throwDbError(error);
        for (const p of data ?? []) people.set(p.id, p);
      }
      const by = (rows, key) => new Map(rows.map((r) => [r[key], r]));
      const balanceOf = by(balances, "restaurant_id");
      const dueOf = by(due, "driver_id");
      const cashOf = by(cash, "driver_id");
      const nameOf = by(places, "id");
      return {
        restaurants: places.map((r) => ({
          id: r.id,
          name: r.name,
          status: r.status,
          ...toBalance(balanceOf.get(r.id)),
        })),
        riders: riders.map((r) => ({
          id: r.user_id,
          name: people.get(r.user_id)?.full_name ?? null,
          phone: people.get(r.user_id)?.phone ?? null,
          duePaise: Number(dueOf.get(r.user_id)?.due_paise ?? 0),
          cashInHandPaise: Number(cashOf.get(r.user_id)?.due_paise ?? 0),
        })),
        payouts: payouts.map((p) => ({
          ...toPayout(p),
          to: p.restaurant_id
            ? (nameOf.get(p.restaurant_id)?.name ?? null)
            : (people.get(p.driver_id)?.full_name ?? null),
          kind: p.restaurant_id ? "restaurant" : "rider",
        })),
      };
    },

    /** Applies to orders delivered from now on; the past keeps the commission it was sold with. */
    async setCommission(actorId, restaurantId, commissionBps) {
      const { data, error } = await admin
        .from("restaurants")
        .select("id")
        .eq("id", restaurantId)
        .maybeSingle();
      throwDbError(error);
      if (!data) throw notFound("Restaurant not found");
      await recordAudit(admin, {
        actorId,
        action: "restaurant.commission_changed",
        targetType: "restaurant",
        targetId: restaurantId,
        metadata: { commissionBps },
      });
      const { error: saveError } = await admin.from("restaurant_terms").upsert(
        {
          restaurant_id: restaurantId,
          commission_bps: commissionBps,
          updated_by: actorId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "restaurant_id" },
      );
      throwDbError(saveError);
      return { restaurantId, commissionBps };
    },

    async recordPayout(actorId, { restaurantId, driverId, amountPaise, method, reference }) {
      await recordAudit(admin, {
        actorId,
        action: "payout.recorded",
        targetType: restaurantId ? "restaurant" : "user",
        targetId: restaurantId ?? driverId,
        metadata: { amountPaise, method },
      });
      const result = await call("record_payout", {
        p_restaurant_id: restaurantId ?? null,
        p_driver_id: driverId ?? null,
        p_amount_paise: amountPaise,
        p_method: method,
        p_reference: reference ?? null,
        p_admin_id: actorId,
      });
      if (result === "TOO_MUCH")
        throw new AppError(
          409,
          "more_than_due",
          "That is more than is owed. Refresh and check the amount.",
        );
      if (result !== "OK") throw notFound("Restaurant or rider not found");
      return { ok: true };
    },

    /** The owner's view of their own money. Managers do not see it. */
    async forRestaurant(user, restaurantId) {
      await access.assertOwner(user, restaurantId);
      const [balances, payouts] = await Promise.all([
        call("restaurant_balances", { p_restaurant_ids: [restaurantId] }),
        recentPayouts("restaurant_id", restaurantId, 20),
      ]);
      return { ...toBalance(balances[0]), payouts: payouts.map(toPayout) };
    },

    /** The rider's own pay (called with the signed-in rider's id only). */
    async forDriver(userId) {
      const [due, payouts] = await Promise.all([
        call("driver_pay_due", { p_driver_ids: [userId] }),
        recentPayouts("driver_id", userId, 10),
      ]);
      return { duePaise: Number(due[0]?.due_paise ?? 0), payouts: payouts.map(toPayout) };
    },
  };
}

/** Mounted at /v1/admin/settlements behind requireSuperAdmin. */
export function createAdminSettlementsRouter({ settlements }) {
  const router = Router();
  router.get("/", async (_req, res) => {
    res.json(await settlements.adminOverview());
  });
  router.put(
    "/restaurants/:restaurantId/commission",
    validate("params", restaurantParams),
    validate("body", commissionSchema),
    async (req, res) => {
      res.json(
        await settlements.setCommission(
          req.auth.id,
          req.params.restaurantId,
          req.body.commissionBps,
        ),
      );
    },
  );
  router.post("/payouts", validate("body", payoutSchema), async (req, res) => {
    res.status(201).json(await settlements.recordPayout(req.auth.id, req.body));
  });
  return router;
}

/** Mounted at /v1/restaurants (the owner of that restaurant, or a super admin). */
export function createRestaurantSettlementRouter({ settlements }) {
  const router = Router();
  router.get(
    "/:restaurantId/settlement",
    requireStaff,
    validate("params", restaurantParams),
    async (req, res) => {
      res.json(await settlements.forRestaurant(req.auth, req.params.restaurantId));
    },
  );
  return router;
}
