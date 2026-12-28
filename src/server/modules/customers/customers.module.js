import { Router } from "express";
import { z } from "zod";
import { fetchAll } from "../../common/db/fetch-all.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { roleFromAppMetadata } from "../../common/middleware/authenticate.js";
import { validate } from "../../common/middleware/validate.js";

const listQuery = z.strictObject({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(25),
});

/**
 * The customers' list for the DEat team. Customers are the accounts without a staff or driver role
 * (the role lives in the auth system), so we page through accounts and keep the customers.
 * Email, name, phone and totals are shown to the super admin only.
 */
export function createCustomersService({ admin }) {
  return {
    async list({ page, perPage }) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
      if (error) throw new Error(`customers list failed: ${error.status ?? "unknown"}`);
      const users = data?.users ?? [];
      const customers = users.filter((u) => roleFromAppMetadata(u.app_metadata) === "customer");
      const ids = customers.map((u) => u.id);

      let profiles = [];
      let orders = [];
      if (ids.length > 0) {
        const p = await admin
          .from("profiles")
          .select("id, full_name, phone, is_active")
          .in("id", ids);
        throwDbError(p.error);
        profiles = p.data ?? [];
        orders = await fetchAll(() =>
          admin
            .from("orders")
            .select("customer_id, total_paise")
            .in("customer_id", ids)
            .eq("status", "delivered")
            .order("id"),
        );
      }
      const profileById = new Map(profiles.map((p) => [p.id, p]));
      const totals = new Map();
      for (const o of orders) {
        const t = totals.get(o.customer_id) ?? { orders: 0, spentPaise: 0 };
        t.orders += 1;
        t.spentPaise += o.total_paise;
        totals.set(o.customer_id, t);
      }

      return {
        customers: customers.map((u) => ({
          id: u.id,
          email: u.email ?? null,
          name: profileById.get(u.id)?.full_name ?? null,
          phone: profileById.get(u.id)?.phone ?? null,
          active: profileById.get(u.id)?.is_active ?? true,
          joinedAt: u.created_at,
          orders: totals.get(u.id)?.orders ?? 0,
          spentPaise: totals.get(u.id)?.spentPaise ?? 0,
        })),
        nextPage: users.length === perPage ? page + 1 : null,
      };
    },
  };
}

/** Mounted at /v1/admin/customers behind requireSuperAdmin. */
export function createAdminCustomersRouter({ customers }) {
  const router = Router();
  router.get("/", validate("query", listQuery), async (req, res) => {
    res.json(await customers.list(req.query));
  });
  return router;
}
