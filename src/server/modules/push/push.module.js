import { canUseApp } from "#shared";
import { Router } from "express";
import { z } from "zod";
import { forbidden } from "../../common/errors/app-error.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { keyedLimiter } from "../../common/middleware/rate-limit.js";
import { validate } from "../../common/middleware/validate.js";
import { recordAudit } from "../admin/audit.js";

const MAX_TOKENS_PER_USER = 10;
const MAX_RECIPIENTS = 50_000;
const PAGE = 1000;
const AUDIENCES = {
  customers: ["customer"],
  vendors: ["vendor"],
  drivers: ["driver"],
  all: ["customer", "vendor", "driver"],
};

const tokenBody = z.strictObject({
  token: z.string().regex(/^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,}\]$/, "Invalid push token"),
  app: z.enum(["customer", "vendor", "driver"]),
  platform: z.enum(["android", "ios"]),
});
const removeBody = z.strictObject({ token: tokenBody.shape.token });
const broadcastBody = z.strictObject({
  title: z.string().trim().min(1).max(65),
  body: z.string().trim().min(1).max(240),
  audience: z.enum(Object.keys(AUDIENCES)),
});

/**
 * Push notifications. Apps register their Expo token (tied to the signed-in user, and only for an
 * app their role may use); only a super admin can broadcast, and every broadcast is audited.
 * @param {{ admin: import("@supabase/supabase-js").SupabaseClient,
 *           expoPush: ReturnType<typeof import("../../infra/expo/expo-push.js").createExpoPush> }} deps
 */
export function createPushService({ admin, expoPush }) {
  return {
    async register(user, { token, app, platform }) {
      // A driver cannot register as the customer app, etc.
      if (!canUseApp(app, user.role)) throw forbidden();

      const { data: mine, error: listError } = await admin
        .from("push_tokens")
        .select("id, token")
        .eq("user_id", user.id)
        .order("last_seen_at", { ascending: true })
        .limit(MAX_TOKENS_PER_USER + 1);
      throwDbError(listError);
      const rows = mine ?? [];
      if (rows.length >= MAX_TOKENS_PER_USER && !rows.some((r) => r.token === token)) {
        // keep the newest devices: drop the stalest one
        await admin.from("push_tokens").delete().eq("id", rows[0].id);
      }
      const { error } = await admin
        .from("push_tokens")
        .upsert(
          { user_id: user.id, token, app, platform, last_seen_at: new Date().toISOString() },
          { onConflict: "token" },
        );
      throwDbError(error);
    },

    async unregister(user, token) {
      const { error } = await admin
        .from("push_tokens")
        .delete()
        .eq("token", token)
        .eq("user_id", user.id);
      throwDbError(error);
    },

    async broadcast(actorId, { title, body, audience }) {
      const apps = AUDIENCES[audience];
      await recordAudit(admin, {
        actorId,
        action: "push.broadcast",
        targetType: "push",
        targetId: audience,
        metadata: { title, audience },
      });

      const tokens = [];
      for (let from = 0; tokens.length < MAX_RECIPIENTS; from += PAGE) {
        const { data, error } = await admin
          .from("push_tokens")
          .select("token")
          .in("app", apps)
          .order("created_at", { ascending: true })
          .range(from, from + PAGE - 1);
        throwDbError(error);
        tokens.push(...(data ?? []).map((r) => r.token));
        if ((data ?? []).length < PAGE) break;
      }

      const result = await expoPush.send(tokens.map((to) => ({ to, title, body })));
      // Devices Expo says are gone are removed so they are not messaged again.
      for (let i = 0; i < result.invalidTokens.length; i += 100) {
        await admin
          .from("push_tokens")
          .delete()
          .in("token", result.invalidTokens.slice(i, i + 100));
      }
      await recordAudit(admin, {
        actorId,
        action: "push.broadcast_completed",
        targetType: "push",
        targetId: audience,
        metadata: {
          targeted: tokens.length,
          sent: result.sent,
          failed: result.failed,
          removed: result.invalidTokens.length,
        },
      });
      return {
        targeted: tokens.length,
        sent: result.sent,
        failed: result.failed,
        removed: result.invalidTokens.length,
      };
    },
  };
}

/** Mounted at /v1/push (any signed-in user). */
export function createPushRouter({ push }) {
  const router = Router();
  const perUser = (name, max) =>
    keyedLimiter({ max, windowMs: 60_000, key: (req) => `${name}:${req.auth.id}` });
  router.post(
    "/token",
    perUser("push-register", 20),
    validate("body", tokenBody),
    async (req, res) => {
      await push.register(req.auth, req.body);
      res.status(204).end();
    },
  );
  router.delete(
    "/token",
    perUser("push-remove", 20),
    validate("body", removeBody),
    async (req, res) => {
      await push.unregister(req.auth, req.body.token);
      res.status(204).end();
    },
  );
  return router;
}

/** Mounted at /v1/admin/push behind requireSuperAdmin. */
export function createAdminPushRouter({ push }) {
  const router = Router();
  router.post(
    "/broadcast",
    keyedLimiter({ max: 5, windowMs: 60 * 60_000, key: (req) => `broadcast:${req.auth.id}` }),
    validate("body", broadcastBody),
    async (req, res) => {
      res.json(await push.broadcast(req.auth.id, req.body));
    },
  );
  return router;
}
