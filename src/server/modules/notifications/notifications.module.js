import { Router } from "express";
import { z } from "zod";
import { throwDbError } from "../../common/errors/db-error.js";
import { keyedLimiter } from "../../common/middleware/rate-limit.js";
import { validate } from "../../common/middleware/validate.js";

const listQuery = z.strictObject({
  before: z.iso.datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
const readBody = z.strictObject({
  ids: z.array(z.uuid()).min(1).max(100).optional(),
  all: z.literal(true).optional(),
});

export const toNotificationDto = (n) => ({
  id: n.id,
  kind: n.kind,
  title: n.title,
  body: n.body,
  data: n.data ?? {},
  read: Boolean(n.read_at),
  createdAt: n.created_at,
});

/**
 * Notifications. The DATABASE decides who must be told about what (triggers on order status,
 * payments, delivery offers and chat write rows into `notifications`). This service only
 *  - sends the not-yet-pushed rows to the user's devices through Expo (`flush`, run on a timer), and
 *  - serves the user's inbox.
 * Because the rows are written in the same transaction as the event, no caller can forget to notify.
 *
 * @param {{ admin: import("@supabase/supabase-js").SupabaseClient,
 *           getUserClient: (token: string) => import("@supabase/supabase-js").SupabaseClient,
 *           expoPush: { send: Function },
 *           orderMails?: { send: (rows: object[]) => Promise<void> },
 *           log?: { error: Function } }} deps
 */
export function createNotificationsService({ admin, getUserClient, expoPush, orderMails, log }) {
  let running = false;

  /** Pushes everything that is waiting. Safe to call from several instances (rows are claimed once). */
  async function flush() {
    if (running) return 0;
    running = true;
    let mails;
    try {
      const { data, error } = await admin.rpc("claim_unpushed_notifications", { p_limit: 100 });
      if (error) throw new Error(`claim failed: ${error.code ?? "unknown"}`);
      const rows = Array.isArray(data) ? data : [];
      if (rows.length === 0) return 0;
      mails = orderMails?.send(rows); // at the same time as the phones

      const userIds = [...new Set(rows.map((r) => r.user_id))];
      const { data: tokens, error: tokenError } = await admin
        .from("push_tokens")
        .select("user_id, token, app")
        .in("user_id", userIds);
      if (tokenError) throw new Error(`tokens failed: ${tokenError.code ?? "unknown"}`);

      const messages = [];
      for (const row of rows) {
        for (const t of tokens ?? []) {
          if (t.user_id !== row.user_id) continue;
          if (row.target_app && t.app !== row.target_app) continue; // order news go to the customer app only
          messages.push({
            to: t.token,
            title: row.title,
            body: row.body,
            data: { ...(row.data ?? {}), notificationId: row.id },
          });
        }
      }
      if (messages.length === 0) return 0;

      const result = await expoPush.send(messages);
      // Devices Expo says are gone are forgotten so they are not messaged again.
      for (let i = 0; i < result.invalidTokens.length; i += 100) {
        await admin
          .from("push_tokens")
          .delete()
          .in("token", result.invalidTokens.slice(i, i + 100));
      }
      return result.sent;
    } catch (err) {
      log?.error({ err: err.message }, "push flush failed");
      return 0;
    } finally {
      await mails?.catch((err) => log?.error({ err: err.message }, "order mails failed"));
      running = false;
    }
  }

  return {
    flush,
    /** Fire-and-forget. */
    trigger() {
      void flush();
    },
    /** Starts the periodic sender. Returns a stop function. */
    start(intervalMs = 3_000) {
      const timer = setInterval(flush, intervalMs);
      timer.unref?.();
      return () => clearInterval(timer);
    },

    /** The user's inbox (RLS: own rows only). */
    async list(token, { before, limit }) {
      let request = getUserClient(token)
        .from("notifications")
        .select("id, kind, title, body, data, read_at, created_at")
        .order("created_at", { ascending: false });
      if (before) request = request.lt("created_at", before);
      const { data, error } = await request.limit(limit);
      throwDbError(error);
      const rows = data ?? [];

      // The inbox keeps at most 100 rows, so one extra query is enough to count what is unread.
      const { data: unread, error: unreadError } = await getUserClient(token)
        .from("notifications")
        .select("id")
        .is("read_at", null)
        .limit(100);
      throwDbError(unreadError);
      return { notifications: rows.map(toNotificationDto), unreadCount: (unread ?? []).length };
    },

    async markRead(userId, { ids, all }) {
      let request = admin
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("user_id", userId)
        .is("read_at", null);
      if (!all && ids) request = request.in("id", ids);
      const { error } = await request;
      throwDbError(error);
    },
  };
}

/** Mounted at /v1/notifications (any signed-in user). */
export function createNotificationsRouter({ notifications }) {
  const router = Router();
  const perUser = (name, max) =>
    keyedLimiter({ max, windowMs: 60_000, key: (req) => `${name}:${req.auth.id}` });

  router.get(
    "/",
    perUser("notifications-list", 60),
    validate("query", listQuery),
    async (req, res) => {
      res.json(await notifications.list(req.token, req.query));
    },
  );
  router.post(
    "/read",
    perUser("notifications-read", 30),
    validate("body", readBody),
    async (req, res) => {
      if (!req.body.all && !req.body.ids) {
        return res.status(400).json({
          error: { code: "bad_request", message: "Send ids or all: true" },
        });
      }
      await notifications.markRead(req.auth.id, req.body);
      res.status(204).end();
    },
  );
  return router;
}
