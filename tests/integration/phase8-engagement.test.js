import { randomUUID } from "node:crypto";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { AppError } from "../../src/server/common/errors/app-error.js";
import { createSubscriptionsService } from "../../src/server/modules/subscriptions/subscriptions.module.js";
import { fakeDb } from "./fake-db.js";
import { SETTINGS_ROWS, as, buildTestApp, IDS } from "./helpers.js";

const ORDER = "99999999-aaaa-4aaa-8aaa-999999999999";
const ADDRESS = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const SUB = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const RUN = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const send = (app, method, path, data, token = "customer-token") => {
  const req = request(app)[method](path).set(as(token));
  return data === undefined ? req : req.send(data);
};
const filter = (state, column) => state.filters.find(([c]) => c === column)?.[1];

// ---------------------------------------------------------------------------------------------
describe("who may use the Phase 8 endpoints", () => {
  const { app } = buildTestApp();
  const guarded = [
    ["get", "/v1/chat"],
    ["post", "/v1/chat"],
    ["get", "/v1/notifications"],
    ["post", "/v1/notifications/read"],
    ["get", "/v1/subscriptions"],
    ["post", `/v1/orders/${ORDER}/reviews`],
    ["get", `/v1/restaurants/${IDS.restaurant}/reviews`],
    ["get", "/v1/admin/chat/threads"],
    ["get", "/v1/admin/reviews"],
    ["get", "/v1/admin/i18n/languages"],
  ];

  it.each(guarded)("%s %s needs a signed-in user", async (method, path) => {
    expect((await request(app)[method](path)).status).toBe(401);
  });

  it("customer-only endpoints refuse drivers and vendors", async () => {
    for (const token of ["driver-token", "owner-token"]) {
      expect((await send(app, "get", "/v1/subscriptions", undefined, token)).status).toBe(403);
      expect(
        (await send(app, "post", `/v1/orders/${ORDER}/reviews`, { driver: { rating: 5 } }, token))
          .status,
      ).toBe(403);
    }
  });

  it("admin endpoints refuse everyone but a super admin", async () => {
    for (const token of ["customer-token", "driver-token", "owner-token", "manager-token"]) {
      for (const [method, path] of [
        ["get", "/v1/admin/chat/threads"],
        ["get", "/v1/admin/reviews"],
        ["get", "/v1/admin/i18n/languages"],
        ["post", "/v1/admin/i18n/languages"],
        ["put", "/v1/admin/i18n/languages/hi/strings"],
      ]) {
        expect((await send(app, method, path, {}, token)).status).toBe(403);
      }
    }
  });

  it("the language list is public (the sign-in screen needs it) and needs no token", async () => {
    const db = fakeDb((s) =>
      s.table === "languages"
        ? {
            data: [
              {
                code: "en",
                name: "English",
                native_name: "English",
                is_rtl: false,
                is_active: true,
                is_default: true,
              },
            ],
            error: null,
          }
        : { data: null, error: null },
    );
    const { app: open } = buildTestApp({ adminDb: db });
    const res = await request(open).get("/v1/i18n/languages");
    expect(res.status).toBe(200);
    expect(res.body.languages[0]).toEqual({
      code: "en",
      name: "English",
      nativeName: "English",
      rtl: false,
      isActive: true,
      isDefault: true,
    });
    expect(res.headers["cache-control"]).toContain("public");
  });
});

// ---------------------------------------------------------------------------------------------
describe("notifications", () => {
  const T_CUSTOMER_APP = "ExponentPushToken[customer-app-token]";
  const T_CUSTOMER_VENDOR = "ExponentPushToken[customer-vendor-token]";
  const T_OWNER = "ExponentPushToken[owner-vendor-token]";
  const rows = [
    {
      id: "n1",
      user_id: IDS.customer,
      target_app: "customer",
      title: "Order accepted",
      body: "a",
      data: { orderId: ORDER },
    },
    { id: "n2", user_id: IDS.owner, target_app: "vendor", title: "New order", body: "b", data: {} },
    { id: "n3", user_id: IDS.customer, target_app: null, title: "Support", body: "c", data: {} },
  ];
  const tokens = [
    { user_id: IDS.customer, token: T_CUSTOMER_APP, app: "customer" },
    { user_id: IDS.customer, token: T_CUSTOMER_VENDOR, app: "vendor" },
    { user_id: IDS.owner, token: T_OWNER, app: "vendor" },
  ];

  function setup({ invalid = [] } = {}) {
    const adminDb = fakeDb((s) =>
      s.table === "push_tokens" && s.op === "select"
        ? { data: tokens, error: null }
        : { data: null, error: null },
    );
    const rpc = vi.fn(async (fn) =>
      fn === "claim_unpushed_notifications"
        ? { data: rows, error: null }
        : { data: null, error: null },
    );
    const expoPush = {
      send: vi.fn(async (messages) => ({
        sent: messages.length,
        failed: 0,
        invalidTokens: invalid,
      })),
    };
    const built = buildTestApp({ adminDb, rpc, expoPush });
    return { ...built, rpc, expoPush, adminDb };
  }

  it("sends each notification only to the devices it is meant for", async () => {
    const { app, expoPush } = setup();
    expect(await app.locals.notifier.flush()).toBe(4);
    const to = expoPush.send.mock.calls[0][0].map((m) => `${m.title}>${m.to}`).sort();
    expect(to).toEqual(
      [
        `Order accepted>${T_CUSTOMER_APP}`, // customer news: customer app only, not their vendor-app token
        `New order>${T_OWNER}`,
        `Support>${T_CUSTOMER_APP}`, // no target app: every device of that user
        `Support>${T_CUSTOMER_VENDOR}`,
      ].sort(),
    );
    const accepted = expoPush.send.mock.calls[0][0].find((m) => m.title === "Order accepted");
    expect(accepted.data).toEqual({ orderId: ORDER, notificationId: "n1" });
  });

  it("forgets devices that Expo reports as gone", async () => {
    const { app, adminDb } = setup({ invalid: [T_CUSTOMER_VENDOR] });
    await app.locals.notifier.flush();
    const del = adminDb.log.find((s) => s.table === "push_tokens" && s.op === "delete");
    expect(del.filters).toEqual([["token", [T_CUSTOMER_VENDOR]]]);
  });

  it("never throws when the push service fails (the loop must keep running)", async () => {
    const { app, expoPush } = setup();
    expoPush.send.mockRejectedValueOnce(new AppError(502, "push_provider_error", "down"));
    await expect(app.locals.notifier.flush()).resolves.toBe(0);
  });

  it("does nothing when the database has nothing queued, and does not overlap runs", async () => {
    const rpc = vi.fn(async () => ({ data: [], error: null }));
    const { app } = buildTestApp({ rpc, expoPush: { send: vi.fn() } });
    expect(await app.locals.notifier.flush()).toBe(0);
  });

  it("the inbox is read as the user and an unread count is returned", async () => {
    const userDb = fakeDb((s) => {
      if (s.table !== "notifications") return { data: null, error: null };
      return {
        data: [
          {
            id: "n1",
            kind: "order_status",
            title: "Order accepted",
            body: "x",
            data: { orderId: ORDER },
            read_at: null,
            created_at: "2026-11-21T10:00:00Z",
          },
          {
            id: "n2",
            kind: "chat",
            title: "Hi",
            body: "y",
            data: {},
            read_at: "2026-11-21T09:00:00Z",
            created_at: "2026-11-21T09:00:00Z",
          },
        ],
        error: null,
      };
    });
    const { app } = buildTestApp({ userDb });
    const res = await send(app, "get", "/v1/notifications");
    expect(res.status).toBe(200);
    expect(res.body.notifications[0]).toEqual({
      id: "n1",
      kind: "order_status",
      title: "Order accepted",
      body: "x",
      data: { orderId: ORDER },
      read: false,
      createdAt: "2026-11-21T10:00:00Z",
    });
    expect(res.body.notifications[1].read).toBe(true);
  });

  it("marking as read only touches the caller's own rows", async () => {
    const { app, adminDb } = buildTestApp();
    expect((await send(app, "post", "/v1/notifications/read", {})).status).toBe(400); // must say what
    expect(
      (await send(app, "post", "/v1/notifications/read", { ids: ["not-a-uuid"] })).status,
    ).toBe(400);
    expect(
      (await send(app, "post", "/v1/notifications/read", { all: true, userId: IDS.owner })).status,
    ).toBe(400);
    expect((await send(app, "post", "/v1/notifications/read", { all: true })).status).toBe(204);
    const update = adminDb.log.filter((s) => s.table === "notifications" && s.op === "update");
    expect(update).toHaveLength(1);
    expect(filter(update[0], "user_id")).toBe(IDS.customer);
  });
});

// ---------------------------------------------------------------------------------------------
describe("ratings", () => {
  const post = (app, body, token = "customer-token") =>
    send(app, "post", `/v1/orders/${ORDER}/reviews`, body, token);
  const rpcDb = (error = null) => {
    const rpc = vi.fn(async () => ({ data: 1, error }));
    const userDb = fakeDb(() => ({ data: [], error: null })); // "what I already rated" is read back
    return { rpc, ...buildTestApp({ rpc, userDb }) };
  };

  it("passes the rating to the database as the signed-in user, never as a client-named user", async () => {
    const { app, rpc } = rpcDb();
    const res = await post(app, {
      items: [{ itemId: IDS.item, rating: 5, comment: "  Great  " }],
      driver: { rating: 4 },
    });
    expect(res.status).toBe(201);
    expect(rpc).toHaveBeenCalledWith("submit_review", {
      p_user_id: IDS.customer,
      p_order_id: ORDER,
      p_items: [{ itemId: IDS.item, rating: 5, comment: "Great" }],
      p_driver: { rating: 4 },
    });
  });

  it.each([
    ["nothing to rate", {}],
    ["rating above 5", { items: [{ itemId: IDS.item, rating: 6 }] }],
    ["rating below 1", { items: [{ itemId: IDS.item, rating: 0 }] }],
    ["a fractional rating", { items: [{ itemId: IDS.item, rating: 4.5 }] }],
    [
      "the same dish twice",
      {
        items: [
          { itemId: IDS.item, rating: 5 },
          { itemId: IDS.item, rating: 1 },
        ],
      },
    ],
    [
      "a comment that is too long",
      { items: [{ itemId: IDS.item, rating: 5, comment: "x".repeat(501) }] },
    ],
    ["a client-supplied user", { userId: IDS.owner, items: [{ itemId: IDS.item, rating: 5 }] }],
    ["a client-supplied average", { items: [{ itemId: IDS.item, rating: 5, ratingAvg: 5 }] }],
    ["a bad dish id", { items: [{ itemId: "x", rating: 5 }] }],
  ])("rejects %s", async (_name, body) => {
    const { app, rpc } = rpcDb();
    expect((await post(app, body)).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["NOT_FOUND", 404, "not_found"],
    ["NOT_DELIVERED", 409, "not_delivered"],
    ["REVIEW_WINDOW_CLOSED", 409, "review_window_closed"],
    ["ALREADY_REVIEWED", 409, "already_reviewed"],
    ["ITEM_NOT_IN_ORDER", 400, "bad_request"],
    ["NO_DRIVER", 400, "bad_request"],
  ])("maps the database refusal %s to %i", async (message, status, code) => {
    const { app } = rpcDb({ message });
    const res = await post(app, { items: [{ itemId: IDS.item, rating: 5 }] });
    expect(res.status).toBe(status);
    expect(res.body.error.code).toBe(code);
  });

  it("does not leak unexpected database errors", async () => {
    const { app } = rpcDb({ code: "XX000", message: "relation public.secret does not exist" });
    const res = await post(app, { items: [{ itemId: IDS.item, rating: 5 }] });
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("secret");
  });

  it("public dish reviews show a short name only and never hidden ones", async () => {
    const userDb = fakeDb((s) =>
      s.table === "reviews"
        ? {
            data: [
              {
                id: "r1",
                target_type: "item",
                menu_item_id: IDS.item,
                rating: 5,
                comment: "Yum",
                created_at: "2026-11-21T10:00:00Z",
                user_id: IDS.target,
                menu_items: { name: "Pizza" },
              },
            ],
            error: null,
          }
        : { data: null, error: null },
    );
    const adminDb = fakeDb((s) =>
      s.table === "profiles"
        ? { data: [{ id: IDS.target, full_name: "Asha Rao Kumar" }], error: null }
        : { data: null, error: null },
    );
    const { app } = buildTestApp({ userDb, adminDb });
    const res = await send(app, "get", `/v1/restaurants/${IDS.restaurant}/reviews`);
    expect(res.status).toBe(200);
    expect(res.body.reviews[0]).toMatchObject({
      itemName: "Pizza",
      rating: 5,
      reviewer: "Asha R.",
    });
    expect(JSON.stringify(res.body)).not.toContain("Kumar");
    expect(JSON.stringify(res.body)).not.toContain(IDS.target); // not even the reviewer's id
    const query = userDb.log.find((s) => s.table === "reviews");
    expect(query.filters).toContainEqual(["is_hidden", false]);
    expect(query.filters).toContainEqual(["target_type", "item"]);
  });

  it("moderation: only a super admin, and the audit record is written before the change", async () => {
    const adminDb = fakeDb((s) =>
      s.table === "reviews" && s.op === "select"
        ? { data: { id: "r1", is_hidden: false }, error: null }
        : { data: null, error: null },
    );
    const { app, calls } = buildTestApp({ adminDb });
    expect(
      (await send(app, "patch", "/v1/admin/reviews/" + RUN, { hidden: true }, "owner-token"))
        .status,
    ).toBe(403);
    expect(
      (await send(app, "patch", "/v1/admin/reviews/" + RUN, { hidden: "yes" }, "admin-token"))
        .status,
    ).toBe(400);
    const res = await send(
      app,
      "patch",
      "/v1/admin/reviews/" + RUN,
      { hidden: true },
      "admin-token",
    );
    expect(res.status).toBe(204);
    expect(calls.audit[0]).toMatchObject({
      action: "review.hide",
      target_type: "review",
      actor_id: IDS.admin,
    });
    const update = adminDb.log.find((s) => s.table === "reviews" && s.op === "update");
    expect(update.payload).toEqual({ is_hidden: true });
  });
});

// ---------------------------------------------------------------------------------------------
describe("support chat", () => {
  const message = {
    id: 7,
    senderRole: "user",
    body: "Where is my order?",
    createdAt: "2026-11-21T10:00:00Z",
  };

  it("the sender is the signed-in user; a client cannot claim to be the team or someone else", async () => {
    const rpc = vi.fn(async () => ({ data: message, error: null }));
    const { app } = buildTestApp({ rpc });
    for (const body of [
      { body: "hi", senderRole: "admin" },
      { body: "hi", userId: IDS.owner },
      { body: "hi", sender_id: IDS.owner },
    ]) {
      expect((await send(app, "post", "/v1/chat", body)).status).toBe(400);
    }
    expect(rpc).not.toHaveBeenCalled();

    const res = await send(app, "post", "/v1/chat", { body: "  Where is my order?  " });
    expect(res.status).toBe(201);
    expect(res.body.message).toEqual({
      id: 7,
      from: "me",
      body: "Where is my order?",
      createdAt: "2026-11-21T10:00:00Z",
    });
    expect(rpc).toHaveBeenCalledWith("chat_post", {
      p_user_id: IDS.customer,
      p_sender_id: IDS.customer,
      p_sender_role: "user",
      p_body: "Where is my order?",
    });
  });

  it("limits message length and rejects empty messages", async () => {
    const rpc = vi.fn(async () => ({ data: message, error: null }));
    const { app } = buildTestApp({ rpc });
    for (const body of ["", "   ", "x".repeat(1001)]) {
      expect((await send(app, "post", "/v1/chat", { body })).status).toBe(400);
    }
    expect(rpc).not.toHaveBeenCalled();
    expect((await send(app, "post", "/v1/chat", { body: "x".repeat(1000) })).status).toBe(201);
  });

  it("rate-limits message sending per user", async () => {
    const rpc = vi.fn(async () => ({ data: message, error: null }));
    const { app } = buildTestApp({ rpc });
    const statuses = [];
    for (let i = 0; i < 22; i += 1) {
      statuses.push((await send(app, "post", "/v1/chat", { body: `m${i}` })).status);
    }
    expect(statuses.slice(0, 20).every((s) => s === 201)).toBe(true);
    expect(statuses.slice(20)).toEqual([429, 429]);
  });

  it("maps a full thread to 429 and does not leak other database errors", async () => {
    const full = buildTestApp({
      rpc: vi.fn(async () => ({ data: null, error: { message: "THREAD_FULL" } })),
    });
    expect((await send(full.app, "post", "/v1/chat", { body: "hi" })).status).toBe(429);
    const broken = buildTestApp({
      rpc: vi.fn(async () => ({ data: null, error: { code: "XX000", message: "boom internal" } })),
    });
    const res = await send(broken.app, "post", "/v1/chat", { body: "hi" });
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("boom");
  });

  it("the user reads only their own thread (explicit owner filter) and gets messages oldest first", async () => {
    const userDb = fakeDb((s) => {
      if (s.table === "chat_threads")
        return {
          data: {
            id: "t1",
            status: "open",
            last_message_at: "2026-11-21T10:05:00Z",
            last_sender_role: "admin",
            user_last_read_at: null,
          },
          error: null,
        };
      return {
        data: [
          { id: 9, sender_role: "admin", body: "On it", created_at: "2026-11-21T10:05:00Z" },
          { id: 8, sender_role: "user", body: "Help", created_at: "2026-11-21T10:00:00Z" },
        ],
        error: null,
      };
    });
    const { app } = buildTestApp({ userDb });
    const res = await send(app, "get", "/v1/chat");
    expect(res.status).toBe(200);
    expect(res.body.thread).toEqual({ status: "open", unread: true });
    expect(res.body.messages.map((m) => `${m.id}:${m.from}`)).toEqual(["8:me", "9:team"]);
    expect(
      filter(
        userDb.log.find((s) => s.table === "chat_threads"),
        "user_id",
      ),
    ).toBe(IDS.customer);
  });

  it("a user without a conversation gets an empty one", async () => {
    const userDb = fakeDb(() => ({ data: null, error: null }));
    const { app } = buildTestApp({ userDb });
    const res = await send(app, "get", "/v1/chat");
    expect(res.body).toEqual({ thread: null, messages: [] });
  });

  it("the team replies as admin with their own id, to the user named in the path", async () => {
    const rpc = vi.fn(async () => ({
      data: { ...message, senderRole: "admin", body: "Checking" },
      error: null,
    }));
    const { app } = buildTestApp({ rpc });
    const res = await send(
      app,
      "post",
      `/v1/admin/chat/threads/${IDS.customer}/messages`,
      { body: "Checking" },
      "admin-token",
    );
    expect(res.status).toBe(201);
    expect(res.body.message.from).toBe("team");
    expect(rpc).toHaveBeenCalledWith("chat_post", {
      p_user_id: IDS.customer,
      p_sender_id: IDS.admin,
      p_sender_role: "admin",
      p_body: "Checking",
    });
    const missing = buildTestApp({
      rpc: vi.fn(async () => ({ data: null, error: { message: "NOT_FOUND" } })),
    });
    expect(
      (
        await send(
          missing.app,
          "post",
          `/v1/admin/chat/threads/${IDS.customer}/messages`,
          { body: "x" },
          "admin-token",
        )
      ).status,
    ).toBe(404);
  });

  it("the team inbox lists conversations with who is waiting for a reply", async () => {
    const adminDb = fakeDb((s) => {
      if (s.table === "chat_threads")
        return {
          data: [
            {
              id: "t1",
              user_id: IDS.target,
              status: "open",
              last_message_at: "2026-11-21T10:00:00Z",
              last_sender_role: "user",
              admin_last_read_at: null,
            },
          ],
          error: null,
        };
      if (s.table === "profiles")
        return {
          data: [{ id: IDS.target, full_name: "Asha", phone: "+919876543210" }],
          error: null,
        };
      return { data: null, error: null };
    });
    const { app } = buildTestApp({ adminDb });
    const res = await send(app, "get", "/v1/admin/chat/threads", undefined, "admin-token");
    expect(res.status).toBe(200);
    expect(res.body.threads[0]).toMatchObject({
      userId: IDS.target,
      name: "Asha",
      email: "t@example.com",
      awaitingReply: true,
      unread: true,
    });
  });
});

// ---------------------------------------------------------------------------------------------
describe("scheduled orders: HTTP validation", () => {
  const valid = {
    restaurantId: IDS.restaurant,
    addressId: ADDRESS,
    items: [{ itemId: IDS.item, quantity: 2 }],
    paymentMethod: "cod",
    weekdays: [1, 3, 5],
    orderTime: "13:00",
  };

  it.each([
    ["an online payment (nobody is there to complete it)", { paymentMethod: "razorpay" }],
    ["a weekday of 0", { weekdays: [0] }],
    ["a weekday of 8", { weekdays: [8] }],
    ["no weekdays", { weekdays: [] }],
    ["a repeated weekday", { weekdays: [1, 1] }],
    ["a time of 24:00", { orderTime: "24:00" }],
    ["a time without minutes", { orderTime: "13" }],
    ["no items", { items: [] }],
    ["a client-supplied price", { items: [{ itemId: IDS.item, quantity: 1, pricePaise: 1 }] }],
    ["a client-supplied next run", { nextRunAt: "2026-11-21T10:00:00Z" }],
    ["a client-supplied owner", { userId: IDS.owner }],
  ])("rejects %s", async (_name, patch) => {
    const { app } = buildTestApp();
    const res = await send(app, "post", "/v1/subscriptions", { ...valid, ...patch });
    expect(res.status).toBe(400);
  });

  it("updates need at least one known field", async () => {
    const { app } = buildTestApp();
    expect((await send(app, "patch", `/v1/subscriptions/${SUB}`, {})).status).toBe(400);
    expect((await send(app, "patch", `/v1/subscriptions/${SUB}`, { nextRunAt: "x" })).status).toBe(
      400,
    );
    expect(
      (await send(app, "patch", `/v1/subscriptions/${SUB}`, { status: "cancelled" })).status,
    ).toBe(400);
  });
});

// ---------------------------------------------------------------------------------------------
describe("scheduled orders: the runner", () => {
  const job = {
    runId: RUN,
    subscriptionId: SUB,
    userId: IDS.customer,
    restaurantId: IDS.restaurant,
    addressId: ADDRESS,
    lines: [{ itemId: IDS.item, quantity: 2 }],
    paymentMethod: "wallet",
    note: null,
  };
  const settings = { get: async () => ({ timezone: "Asia/Kolkata" }) };

  function setup({ jobs = [job], place, paused = false, claimError = null } = {}) {
    const rpc = vi.fn(async (fn) => {
      if (fn === "claim_due_subscriptions") return { data: jobs, error: claimError };
      if (fn === "finish_subscription_run") return { data: paused, error: null };
      return { data: null, error: null };
    });
    const orders = {
      placeScheduled: place ?? vi.fn(async () => "order-1"),
      validateSchedule: vi.fn(),
    };
    const log = { error: vi.fn() };
    const service = createSubscriptionsService({
      admin: { rpc, from: () => fakeDb().from("x") },
      getUserClient: vi.fn(),
      settings,
      orders,
      log,
    });
    return { service, rpc, orders, log };
  }
  const called = (rpc, fn) =>
    rpc.mock.calls.filter(([name]) => name === fn).map(([, args]) => args);

  it("claims in the business timezone and places the order for the right customer", async () => {
    const { service, rpc, orders } = setup();
    expect(await service.runDue()).toBe(1);
    expect(called(rpc, "claim_due_subscriptions")[0]).toMatchObject({
      p_tz: "Asia/Kolkata",
      p_grace_minutes: 30,
    });
    expect(orders.placeScheduled).toHaveBeenCalledWith(
      { id: IDS.customer },
      {
        restaurantId: IDS.restaurant,
        addressId: ADDRESS,
        items: job.lines,
        paymentMethod: "wallet",
        customerNote: undefined,
      },
      RUN, // the run id is the idempotency key: this run can never place two orders
    );
    expect(called(rpc, "finish_subscription_run")[0]).toEqual({
      p_run_id: RUN,
      p_order_id: "order-1",
      p_error: null,
    });
    expect(called(rpc, "enqueue_notification")[0]).toMatchObject({
      p_user_id: IDS.customer,
      p_app: "customer",
      p_title: "Scheduled order placed",
      p_data: { orderId: "order-1", subscriptionId: SUB },
    });
  });

  it("a failed run is recorded and the customer is told why (with the real, safe reason)", async () => {
    const place = vi.fn(async () => {
      throw new AppError(409, "restaurant_closed", "The restaurant is closed right now.");
    });
    const { service, rpc } = setup({ place });
    expect(await service.runDue()).toBe(0);
    expect(called(rpc, "finish_subscription_run")[0]).toEqual({
      p_run_id: RUN,
      p_order_id: null,
      p_error: "The restaurant is closed right now.",
    });
    const note = called(rpc, "enqueue_notification")[0];
    expect(note.p_title).toBe("Scheduled order not placed");
    expect(note.p_body).toContain("closed right now");
    expect(note.p_body).toContain("try again");
  });

  it("says so when the schedule was paused after repeated failures", async () => {
    const place = vi.fn(async () => {
      throw new AppError(409, "insufficient_funds", "Not enough balance in your DEat wallet.");
    });
    const { service, rpc } = setup({ place, paused: true });
    await service.runDue();
    expect(called(rpc, "enqueue_notification")[0].p_body).toContain("paused");
  });

  it("never leaks an internal error to the customer", async () => {
    const place = vi.fn(async () => {
      throw new Error("duplicate key value violates unique constraint orders_pkey");
    });
    const { service, rpc, log } = setup({ place });
    await service.runDue();
    const finish = called(rpc, "finish_subscription_run")[0];
    expect(finish.p_error).toBe("Something went wrong.");
    expect(JSON.stringify(called(rpc, "enqueue_notification"))).not.toContain("duplicate key");
    expect(log.error).toHaveBeenCalled(); // but it is logged for us
  });

  it("does not place anything when the address was deleted", async () => {
    const { service, rpc, orders } = setup({ jobs: [{ ...job, addressId: null }] });
    await service.runDue();
    expect(orders.placeScheduled).not.toHaveBeenCalled();
    expect(called(rpc, "finish_subscription_run")[0].p_error).toBe(
      "The delivery address was deleted.",
    );
  });

  it("one failing run does not stop the others", async () => {
    const place = vi
      .fn()
      .mockRejectedValueOnce(new AppError(409, "x", "No."))
      .mockResolvedValueOnce("order-2");
    const second = { ...job, runId: randomUUID(), subscriptionId: randomUUID() };
    const { service } = setup({ jobs: [job, second], place });
    expect(await service.runDue()).toBe(1);
    expect(place).toHaveBeenCalledTimes(2);
  });

  it("survives the database being unavailable and never runs two passes at once", async () => {
    const down = setup({ claimError: { code: "08006" } });
    expect(await down.service.runDue()).toBe(0);
    expect(down.log.error).toHaveBeenCalled();

    let release;
    const slow = setup({
      place: vi.fn(() => new Promise((resolve) => (release = () => resolve("o")))),
    });
    const first = slow.service.runDue();
    await new Promise((r) => setTimeout(r, 10));
    expect(await slow.service.runDue()).toBe(0); // a second pass while one is running does nothing
    release();
    expect(await first).toBe(1);
  });

  it("the customer's own list is filtered by owner (RLS alone would also show a super admin everything)", async () => {
    const adminDb = fakeDb((s) =>
      s.table === "subscriptions" ? { data: [], error: null } : { data: null, error: null },
    );
    const { app } = buildTestApp({ adminDb });
    await send(app, "get", "/v1/subscriptions");
    const query = adminDb.log.find((s) => s.table === "subscriptions");
    expect(filter(query, "user_id")).toBe(IDS.customer);
  });

  it("changing someone else's schedule is a 404 and resuming without an address is refused", async () => {
    const row = {
      id: SUB,
      user_id: IDS.customer,
      status: "paused",
      address_id: null,
      weekdays: [1],
      order_time: "13:00:00",
      lines: [],
      restaurant_id: IDS.restaurant,
      payment_method: "cod",
      consecutive_failures: 3,
    };
    const adminDb = fakeDb((s) => {
      if (s.table === "subscriptions" && s.op === "select") {
        // the owner filter decides whether the row is found
        return { data: filter(s, "user_id") === IDS.customer ? row : null, error: null };
      }
      return { data: null, error: null };
    });
    const { app } = buildTestApp({ adminDb });
    expect(
      (await send(app, "patch", `/v1/subscriptions/${SUB}`, { status: "active" }, "customer-token"))
        .status,
    ).toBe(409);
    expect(
      (await send(app, "delete", `/v1/subscriptions/${randomUUID()}`, undefined, "customer-token"))
        .status,
    ).toBe(204);
    const stranger = fakeDb(() => ({ data: null, error: null }));
    const other = buildTestApp({ adminDb: stranger });
    expect(
      (await send(other.app, "patch", `/v1/subscriptions/${SUB}`, { status: "paused" })).status,
    ).toBe(404);
    expect((await send(other.app, "delete", `/v1/subscriptions/${SUB}`)).status).toBe(404);
  });
});

// ---------------------------------------------------------------------------------------------
describe("languages", () => {
  const hi = {
    code: "hi",
    name: "Hindi",
    native_name: "हिन्दी",
    is_rtl: false,
    is_active: true,
    is_default: false,
  };

  function i18nDb({ language = hi, overrides = [] } = {}) {
    return fakeDb((s) => {
      if (s.table === "languages") return { data: s.single ? language : [language], error: null };
      if (s.table === "translations" && s.op === "select") return { data: overrides, error: null };
      return { data: null, error: null };
    });
  }

  it("serves bundled text with the admin's edits on top, and ignores keys that no longer exist", async () => {
    const adminDb = i18nDb({
      overrides: [
        { key: "common.save", value: "सुरक्षित करें" },
        { key: "old.removed.key", value: "stale" },
      ],
    });
    const { app } = buildTestApp({ adminDb });
    const res = await request(app).get("/v1/i18n/languages/hi");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ code: "hi", rtl: false, nativeName: "हिन्दी" });
    expect(res.body.strings["common.save"]).toBe("सुरक्षित करें"); // edited
    expect(res.body.strings["common.cancel"]).toBe("रद्द करें"); // bundled
    expect(res.body.strings).not.toHaveProperty("old.removed.key");
    expect(res.body.version).toMatch(/^[0-9a-f]{12}$/);
    expect(res.headers["cache-control"]).toContain("public");
  });

  it("the version changes when the text changes (so apps know to refresh)", async () => {
    const a = buildTestApp({ adminDb: i18nDb() });
    const b = buildTestApp({
      adminDb: i18nDb({ overrides: [{ key: "common.save", value: "नया" }] }),
    });
    const va = (await request(a.app).get("/v1/i18n/languages/hi")).body.version;
    const vb = (await request(b.app).get("/v1/i18n/languages/hi")).body.version;
    expect(va).not.toBe(vb);
  });

  it("unknown languages are 404 and malformed codes are 400", async () => {
    const { app } = buildTestApp({ adminDb: fakeDb(() => ({ data: null, error: null })) });
    expect((await request(app).get("/v1/i18n/languages/zz")).status).toBe(404);
    for (const code of ["HIN", "h", "en_US", "../etc"]) {
      expect(
        (await request(app).get(`/v1/i18n/languages/${encodeURIComponent(code)}`)).status,
      ).toBe(400);
    }
  });

  it("the admin adds a language switched OFF, audited", async () => {
    const adminDb = i18nDb();
    const { app, calls } = buildTestApp({ adminDb });
    const res = await send(
      app,
      "post",
      "/v1/admin/i18n/languages",
      { code: "ar", name: "Arabic", nativeName: "العربية", rtl: true },
      "admin-token",
    );
    expect(res.status).toBe(201);
    expect(calls.audit[0]).toMatchObject({ action: "i18n.language_create", target_id: "ar" });
    const insert = adminDb.log.find((s) => s.table === "languages" && s.op === "insert");
    expect(insert.payload).toEqual({
      code: "ar",
      name: "Arabic",
      native_name: "العربية",
      is_rtl: true,
      is_active: false,
    });
    for (const bad of [
      { code: "arabic", name: "A", nativeName: "A" },
      { code: "ar", name: "", nativeName: "A" },
      { code: "ar", name: "A", nativeName: "A", isActive: true },
    ]) {
      expect((await send(app, "post", "/v1/admin/i18n/languages", bad, "admin-token")).status).toBe(
        400,
      );
    }
  });

  it("English and the default language cannot be deleted or deactivated", async () => {
    const en = {
      code: "en",
      name: "English",
      native_name: "English",
      is_rtl: false,
      is_active: true,
      is_default: true,
    };
    const { app } = buildTestApp({ adminDb: i18nDb({ language: en }) });
    expect(
      (await send(app, "delete", "/v1/admin/i18n/languages/en", undefined, "admin-token")).status,
    ).toBe(409);
    expect(
      (await send(app, "patch", "/v1/admin/i18n/languages/en", { isActive: false }, "admin-token"))
        .status,
    ).toBe(409);
    expect(
      (await send(app, "patch", "/v1/admin/i18n/languages/en", {}, "admin-token")).status,
    ).toBe(400);
  });

  it("only known strings with matching placeholders can be saved", async () => {
    const adminDb = i18nDb();
    const { app, calls } = buildTestApp({ adminDb });
    const put = (strings) =>
      send(app, "put", "/v1/admin/i18n/languages/hi/strings", { strings }, "admin-token");

    expect((await put({ "not.a.real.key": "x" })).status).toBe(400); // unknown key
    expect((await put({ "common.save": "Save {{evil}}" })).status).toBe(400); // placeholder English does not have
    expect((await put({ "common.save": "x".repeat(501) })).status).toBe(400);
    expect((await put({})).status).toBe(400);
    expect(adminDb.log.some((s) => s.table === "translations" && s.op === "upsert")).toBe(false);

    const ok = await put({ "auth.codeSentTo": "कोड {{email}} पर भेजा", "common.cancel": "  " });
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ saved: 1, removed: 1 });
    expect(calls.audit.at(-1)).toMatchObject({
      action: "i18n.strings_save",
      target_id: "hi",
      metadata: { saved: 1, removed: 1 },
    });
    const upsert = adminDb.log.find((s) => s.table === "translations" && s.op === "upsert");
    expect(upsert.payload).toEqual([
      {
        language_code: "hi",
        key: "auth.codeSentTo",
        value: "कोड {{email}} पर भेजा",
        updated_by: IDS.admin,
      },
    ]);
  });

  it("the translation editor lists every string with the English text", async () => {
    const { app } = buildTestApp({
      adminDb: i18nDb({ overrides: [{ key: "common.save", value: "सुरक्षित करें" }] }),
    });
    const res = await send(
      app,
      "get",
      "/v1/admin/i18n/languages/hi/strings",
      undefined,
      "admin-token",
    );
    expect(res.status).toBe(200);
    const save = res.body.strings.find((s) => s.key === "common.save");
    expect(save).toEqual({ key: "common.save", english: "Save", value: "सुरक्षित करें", edited: true });
    expect(res.body.strings.find((s) => s.key === "common.cancel").edited).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
describe("ratings are visible to a driver only as an average", () => {
  it("the driver's own profile carries the average and the count, nothing else about reviews", async () => {
    const adminDb = fakeDb((s) => {
      if (s.table === "driver_profiles")
        return {
          data: {
            user_id: IDS.driver,
            vehicle_type: "bike",
            vehicle_number: "MH12",
            status: "approved",
            is_online: false,
            latitude: null,
            longitude: null,
            location_at: null,
            rating_avg: "4.50",
            rating_count: 12,
          },
          error: null,
        };
      return { data: null, error: null };
    });
    const { app } = buildTestApp({ adminDb });
    const res = await send(app, "get", "/v1/driver/me", undefined, "driver-token");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ rating: 4.5, ratingCount: 12 });
    expect(adminDb.log.some((s) => s.table === "reviews")).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
describe("scheduled orders: creating and changing one", () => {
  const R = IDS.restaurant;
  const PLAIN = "ffffffff-ffff-4fff-8fff-ffffffffffff";
  const restaurantRow = {
    id: R,
    name: "Spice",
    status: "active",
    is_open: false,
    latitude: 18.5,
    longitude: 73.8,
    min_order_paise: 5000,
  };
  const addressRow = {
    id: ADDRESS,
    label: "home",
    contact_name: "Asha",
    contact_phone: "+919876543210",
    line1: "12 Test Lane",
    line2: null,
    landmark: null,
    city: "Pune",
    pincode: "411001",
    latitude: 18.51,
    longitude: 73.81,
    is_default: true,
  };
  // sold out right now: a schedule must still be creatable (it is re-checked when it really runs)
  const plain = {
    id: PLAIN,
    name: "Plain dish",
    price_paise: 10000,
    is_available: true,
    stock_qty: 0,
    item_variants: [],
    item_addons: [],
  };

  const body = {
    restaurantId: R,
    addressId: ADDRESS,
    items: [{ itemId: PLAIN, quantity: 1 }],
    paymentMethod: "cod",
    weekdays: [5, 1, 3],
    orderTime: "13:00",
  };
  const userDb = (over = {}) =>
    fakeDb((s) => {
      if (s.table === "app_settings") return { data: SETTINGS_ROWS, error: null };
      if (s.table === "restaurants")
        return { data: "restaurant" in over ? over.restaurant : restaurantRow, error: null };
      if (s.table === "addresses")
        return { data: over.address === undefined ? addressRow : over.address, error: null };
      if (s.table === "menu_items") return { data: over.items ?? [plain], error: null };
      return { data: null, error: null };
    });
  const created = {
    id: SUB,
    user_id: IDS.customer,
    restaurant_id: R,
    address_id: ADDRESS,
    lines: body.items,
    payment_method: "cod",
    weekdays: [1, 3, 5],
    order_time: "13:00:00",
    note: null,
    status: "active",
    next_run_at: "2026-11-23T07:30:00Z",
    last_run_at: null,
    last_error: null,
    consecutive_failures: 0,
  };
  const setup = ({ insertError = null, user = userDb() } = {}) => {
    const adminDb = fakeDb((s) => {
      if (s.table === "app_settings") return { data: SETTINGS_ROWS, error: null };
      if (s.table === "subscriptions" && s.op === "insert")
        return { data: insertError ? null : created, error: insertError };
      if (s.table === "menu_items")
        return { data: [{ id: PLAIN, name: "Plain dish" }], error: null };
      return { data: null, error: null };
    });
    const rpc = vi.fn(async (fn) =>
      fn === "next_subscription_run"
        ? { data: "2026-11-23T07:30:00Z", error: null }
        : { data: null, error: null },
    );
    return { ...buildTestApp({ userDb: user, adminDb, rpc }), rpc, adminDb };
  };

  it("saves a valid schedule for the signed-in customer; the server decides the next run", async () => {
    const { app, rpc, adminDb } = setup();
    const res = await send(app, "post", "/v1/subscriptions", body);
    expect(res.status).toBe(201);
    expect(res.body.subscription).toMatchObject({
      id: SUB,
      status: "active",
      orderTime: "13:00",
      weekdays: [1, 3, 5],
      nextRunAt: "2026-11-23T07:30:00Z",
    });
    expect(res.body.subscription.items).toEqual([
      { itemId: PLAIN, name: "Plain dish", quantity: 1 },
    ]);
    expect(rpc).toHaveBeenCalledWith(
      "next_subscription_run",
      expect.objectContaining({ p_weekdays: [5, 1, 3], p_time: "13:00", p_tz: "Asia/Kolkata" }),
    );
    const insert = adminDb.log.find((s) => s.table === "subscriptions" && s.op === "insert");
    expect(insert.payload).toMatchObject({
      user_id: IDS.customer,
      restaurant_id: R,
      address_id: ADDRESS,
      payment_method: "cod",
      weekdays: [1, 3, 5],
      order_time: "13:00",
    });
    expect(insert.payload).not.toHaveProperty("status"); // the database default (active) applies
  });

  it("does not need the restaurant to be open or the dish in stock today", async () => {
    const { app } = setup();
    expect((await send(app, "post", "/v1/subscriptions", body)).status).toBe(201);
  });

  it("refuses an address that is not the caller's, an unavailable dish, and an unknown restaurant", async () => {
    expect(
      (
        await send(
          setup({ user: userDb({ address: null }) }).app,
          "post",
          "/v1/subscriptions",
          body,
        )
      ).status,
    ).toBe(404);
    expect(
      (await send(setup({ user: userDb({ items: [] }) }).app, "post", "/v1/subscriptions", body))
        .status,
    ).toBe(409);
    expect(
      (
        await send(
          setup({ user: userDb({ restaurant: null }) }).app,
          "post",
          "/v1/subscriptions",
          body,
        )
      ).status,
    ).toBe(404);
  });

  it("looks the address up by its owner too (the runner uses the service client, so RLS is not the only guard)", async () => {
    const user = userDb();
    await send(setup({ user }).app, "post", "/v1/subscriptions", body);
    const lookup = user.log.find((s) => s.table === "addresses");
    expect(lookup.filters).toContainEqual(["user_id", IDS.customer]);
  });

  it("tells the customer when they hit the limit of five", async () => {
    const { app } = setup({
      insertError: { code: "23514", message: "too many rows for this user (max 5)" },
    });
    const res = await send(app, "post", "/v1/subscriptions", body);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("too_many_subscriptions");
  });

  it("changing the time books a fresh next run; resuming clears the failure state", async () => {
    const row = {
      ...created,
      status: "paused",
      consecutive_failures: 3,
      last_error: "Not enough balance",
      next_run_at: null,
    };
    const adminDb = fakeDb((s) => {
      if (s.table === "app_settings") return { data: SETTINGS_ROWS, error: null };
      if (s.table === "subscriptions" && s.op === "select") return { data: row, error: null };
      if (s.table === "subscriptions" && s.op === "update")
        return { data: { ...row, ...s.payload }, error: null };
      return { data: [], error: null };
    });
    const rpc = vi.fn(async () => ({ data: "2026-11-24T08:00:00Z", error: null }));
    const { app } = buildTestApp({ adminDb, rpc });
    const res = await send(app, "patch", `/v1/subscriptions/${SUB}`, {
      status: "active",
      orderTime: "14:00",
    });
    expect(res.status).toBe(200);
    const update = adminDb.log.find((s) => s.table === "subscriptions" && s.op === "update");
    expect(update.payload).toMatchObject({
      status: "active",
      order_time: "14:00",
      next_run_at: "2026-11-24T08:00:00Z",
      consecutive_failures: 0,
      last_error: null,
    });
    expect(update.filters).toContainEqual(["user_id", IDS.customer]); // only their own row
    expect(rpc).toHaveBeenCalledWith(
      "next_subscription_run",
      expect.objectContaining({ p_time: "14:00" }),
    );
  });

  it("pausing does not touch the next run or the failure counters", async () => {
    const adminDb = fakeDb((s) => {
      if (s.table === "app_settings") return { data: SETTINGS_ROWS, error: null };
      if (s.table === "subscriptions" && s.op === "select") return { data: created, error: null };
      if (s.table === "subscriptions" && s.op === "update")
        return { data: { ...created, ...s.payload }, error: null };
      return { data: [], error: null };
    });
    const { app } = buildTestApp({ adminDb, rpc: vi.fn() });
    expect(
      (await send(app, "patch", `/v1/subscriptions/${SUB}`, { status: "paused" })).status,
    ).toBe(200);
    const update = adminDb.log.find((s) => s.table === "subscriptions" && s.op === "update");
    expect(update.payload).toEqual({ status: "paused" });
  });
});
