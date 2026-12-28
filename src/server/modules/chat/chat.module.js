import { Router } from "express";
import { z } from "zod";
import { AppError, forbidden, notFound } from "../../common/errors/app-error.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { keyedLimiter } from "../../common/middleware/rate-limit.js";
import { validate } from "../../common/middleware/validate.js";

const messageBody = z.strictObject({ body: z.string().trim().min(1).max(1000) });
const messagesQuery = z.strictObject({
  after: z.coerce.number().int().min(0).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
const userParams = z.strictObject({ userId: z.uuid() });
const threadsQuery = z.strictObject({
  status: z.enum(["open", "closed"]).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(30),
});
const statusBody = z.strictObject({ status: z.enum(["open", "closed"]) });

/** A row of chat_messages, or the jsonb that chat_post returns (camelCase). */
const sender = (m) => m.sender_role ?? m.senderRole;
const stamp = (m) => m.created_at ?? m.createdAt;
const toUserMessage = (m) => ({
  id: Number(m.id),
  from: sender(m) === "admin" ? "team" : "me",
  body: m.body,
  createdAt: stamp(m),
});
const toAdminMessage = (m) => ({
  id: Number(m.id),
  from: sender(m) === "admin" ? "team" : "user",
  body: m.body,
  createdAt: stamp(m),
});

function mapChatError(error) {
  switch (error?.message) {
    case "NOT_FOUND":
      return notFound("Conversation not found");
    case "INVALID_ROLE":
      return forbidden();
    case "THREAD_FULL":
      return new AppError(
        429,
        "thread_full",
        "This conversation is full. Please contact us by email.",
      );
    default:
      return null;
  }
}

/**
 * Support chat: one conversation per user with the DEat team.
 * The user reads their own thread through RLS; every write goes through `chat_post`, where the
 * DATABASE decides who the sender is (a client can never claim to be "admin").
 * Clients poll `GET /v1/chat?after=<id>`; it only returns new rows, so it is cheap.
 */
export function createChatService({ admin, getUserClient }) {
  async function post(userId, senderId, role, body) {
    const { data, error } = await admin.rpc("chat_post", {
      p_user_id: userId,
      p_sender_id: senderId,
      p_sender_role: role,
      p_body: body,
    });
    if (error) {
      const mapped = mapChatError(error);
      if (mapped) throw mapped;
      throwDbError(error);
      throw new Error("chat rpc failed");
    }
    return data;
  }

  /** Messages of a thread after a cursor (ascending), or the newest ones on first load. */
  async function page(client, threadId, { after, limit }) {
    let request = client
      .from("chat_messages")
      .select("id, sender_role, body, created_at")
      .eq("thread_id", threadId);
    if (after !== undefined) {
      const { data, error } = await request
        .gt("id", after)
        .order("id", { ascending: true })
        .limit(limit);
      throwDbError(error);
      return data ?? [];
    }
    request = request.order("id", { ascending: false });
    const { data, error } = await request.limit(limit);
    throwDbError(error);
    return (data ?? []).slice().reverse(); // newest N, shown oldest first
  }

  return {
    // ---- the user --------------------------------------------------------------------------------
    async conversation(token, userId, query) {
      const client = getUserClient(token);
      // Explicit owner filter: RLS also lets a super admin read every thread.
      const { data: thread, error } = await client
        .from("chat_threads")
        .select("id, status, last_message_at, last_sender_role, user_last_read_at")
        .eq("user_id", userId)
        .maybeSingle();
      throwDbError(error);
      if (!thread) return { thread: null, messages: [] };
      const rows = await page(client, thread.id, query);
      const unread =
        thread.last_sender_role === "admin" &&
        (!thread.user_last_read_at || thread.user_last_read_at < thread.last_message_at);
      return { thread: { status: thread.status, unread }, messages: rows.map(toUserMessage) };
    },

    async send(user, body) {
      return toUserMessage(await post(user.id, user.id, "user", body));
    },

    async markRead(userId) {
      const { error } = await admin
        .from("chat_threads")
        .update({ user_last_read_at: new Date().toISOString() })
        .eq("user_id", userId);
      throwDbError(error);
    },

    // ---- the DEat team (super admin) -----------------------------------------------------------------
    async threads({ status, limit }) {
      let request = admin
        .from("chat_threads")
        .select("id, user_id, status, last_message_at, last_sender_role, admin_last_read_at")
        .order("last_message_at", { ascending: false });
      if (status) request = request.eq("status", status);
      const { data, error } = await request.limit(limit);
      throwDbError(error);
      const rows = data ?? [];

      const ids = rows.map((r) => r.user_id);
      const { data: profiles, error: profileError } = ids.length
        ? await admin.from("profiles").select("id, full_name, phone").in("id", ids)
        : { data: [], error: null };
      throwDbError(profileError);
      const byId = new Map((profiles ?? []).map((p) => [p.id, p]));

      // Email and role live in the auth system (max 50 rows, admin only).
      const people = await Promise.all(
        ids.map(async (id) => {
          const { data: res } = await admin.auth.admin.getUserById(id);
          const u = res?.user;
          return [id, { email: u?.email ?? null, role: u?.app_metadata?.role ?? "customer" }];
        }),
      );
      const authById = new Map(people);

      return rows.map((r) => ({
        userId: r.user_id,
        name: byId.get(r.user_id)?.full_name ?? null,
        phone: byId.get(r.user_id)?.phone ?? null,
        email: authById.get(r.user_id)?.email ?? null,
        role: authById.get(r.user_id)?.role ?? "customer",
        status: r.status,
        lastMessageAt: r.last_message_at,
        awaitingReply: r.last_sender_role === "user",
        unread:
          r.last_sender_role === "user" &&
          (!r.admin_last_read_at || r.admin_last_read_at < r.last_message_at),
      }));
    },

    async threadMessages(userId, query) {
      const { data: thread, error } = await admin
        .from("chat_threads")
        .select("id, status")
        .eq("user_id", userId)
        .maybeSingle();
      throwDbError(error);
      if (!thread) throw notFound("Conversation not found");
      const rows = await page(admin, thread.id, query);
      return { status: thread.status, messages: rows.map(toAdminMessage) };
    },

    async reply(adminId, userId, body) {
      return toAdminMessage(await post(userId, adminId, "admin", body));
    },

    async adminMarkRead(userId) {
      const { error } = await admin
        .from("chat_threads")
        .update({ admin_last_read_at: new Date().toISOString() })
        .eq("user_id", userId);
      throwDbError(error);
    },

    async setStatus(userId, status) {
      const { error } = await admin.from("chat_threads").update({ status }).eq("user_id", userId);
      throwDbError(error);
    },
  };
}

const perUser = (name, max, windowMs = 60_000) =>
  keyedLimiter({ max, windowMs, key: (req) => `${name}:${req.auth.id}` });

/** Mounted at /v1/chat (any signed-in user; they only ever see their own conversation). */
export function createChatRouter({ chat }) {
  const router = Router();
  router.get("/", perUser("chat-poll", 60), validate("query", messagesQuery), async (req, res) => {
    res.json(await chat.conversation(req.token, req.auth.id, req.query));
  });
  router.post("/", perUser("chat-send", 20), validate("body", messageBody), async (req, res) => {
    res.status(201).json({ message: await chat.send(req.auth, req.body.body) });
  });
  router.post("/read", perUser("chat-read", 30), async (req, res) => {
    await chat.markRead(req.auth.id);
    res.status(204).end();
  });
  return router;
}

/** Mounted at /v1/admin/chat behind requireSuperAdmin. */
export function createAdminChatRouter({ chat }) {
  const router = Router();
  router.get("/threads", validate("query", threadsQuery), async (req, res) => {
    res.json({ threads: await chat.threads(req.query) });
  });
  router.get(
    "/threads/:userId",
    validate("params", userParams),
    validate("query", messagesQuery),
    async (req, res) => {
      res.json(await chat.threadMessages(req.params.userId, req.query));
    },
  );
  router.post(
    "/threads/:userId/messages",
    perUser("chat-admin-send", 60),
    validate("params", userParams),
    validate("body", messageBody),
    async (req, res) => {
      res
        .status(201)
        .json({ message: await chat.reply(req.auth.id, req.params.userId, req.body.body) });
    },
  );
  router.post("/threads/:userId/read", validate("params", userParams), async (req, res) => {
    await chat.adminMarkRead(req.params.userId);
    res.status(204).end();
  });
  router.patch(
    "/threads/:userId",
    validate("params", userParams),
    validate("body", statusBody),
    async (req, res) => {
      await chat.setStatus(req.params.userId, req.body.status);
      res.status(204).end();
    },
  );
  return router;
}
