import { createHmac, randomUUID } from "node:crypto";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createRazorpay } from "../../src/server/infra/razorpay/razorpay.js";
import { fakeDb } from "./fake-db.js";
import { SETTINGS_ROWS, as, buildTestApp } from "./helpers.js";

const SECRET = "whsec_test_secret_123";
const sign = (body, secret = SECRET) => createHmac("sha256", secret).update(body).digest("hex");

function makeRazorpay(fetchImpl = vi.fn()) {
  return createRazorpay({
    keyId: "rzp_test_key",
    keySecret: "key_secret_value",
    webhookSecret: SECRET,
    fetchImpl,
  });
}

describe("Razorpay client: payment links", () => {
  const params = {
    amountPaise: 23500,
    currency: "INR",
    referenceId: randomUUID(),
    description: "DEat order DE0001001",
    expiresAtSeconds: 1_900_000_000,
  };
  const okFetch = (body, ok = true) =>
    vi.fn(async () => ({ ok, status: ok ? 200 : 400, json: async () => body }));

  it("sends the customer back to this website after paying, only when its address is known", async () => {
    const sent = async (siteUrl) => {
      const fetchImpl = okFetch({ id: "plink_1", short_url: "https://rzp.io/i/x" });
      await createRazorpay({
        keyId: "k",
        keySecret: "s",
        webhookSecret: "w",
        siteUrl,
        fetchImpl,
      }).createPaymentLink({ ...params, returnPath: "/order/1" });
      return JSON.parse(fetchImpl.mock.calls[0][1].body);
    };
    expect(await sent("https://deat.example.com")).toMatchObject({
      callback_url: "https://deat.example.com/order/1",
      callback_method: "get",
    });
    expect(await sent(undefined)).not.toHaveProperty("callback_url");
  });

  it("creates a link with the server-side amount and basic auth, and returns only id + https url", async () => {
    const fetchImpl = okFetch({
      id: "plink_1",
      short_url: "https://rzp.io/i/abc123",
      status: "created",
    });
    const link = await makeRazorpay(fetchImpl).createPaymentLink(params);
    expect(link).toEqual({ id: "plink_1", shortUrl: "https://rzp.io/i/abc123" });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.razorpay.com/v1/payment_links");
    expect(init.headers.Authorization).toBe(
      `Basic ${Buffer.from("rzp_test_key:key_secret_value").toString("base64")}`,
    );
    expect(JSON.parse(init.body)).toMatchObject({
      amount: 23500,
      currency: "INR",
      accept_partial: false,
      reference_id: params.referenceId,
      expire_by: 1_900_000_000,
    });
  });

  it("refuses links that are not https on a Razorpay domain (no phishing redirect)", async () => {
    for (const short_url of [
      "http://rzp.io/i/x",
      "https://evil.example/pay",
      "https://rzp.io.evil.example/x",
      "javascript:alert(1)",
      "not a url",
      undefined,
    ]) {
      await expect(
        makeRazorpay(okFetch({ id: "plink_1", short_url })).createPaymentLink(params),
      ).rejects.toMatchObject({ status: 502 });
    }
    await expect(
      makeRazorpay(okFetch({ short_url: "https://rzp.io/i/x" })).createPaymentLink(params),
    ).rejects.toMatchObject({ status: 502 });
  });

  it("maps upstream errors, bad JSON and network failures to a safe 502", async () => {
    await expect(
      makeRazorpay(okFetch({ error: { description: "secret details" } }, false)).createPaymentLink(
        params,
      ),
    ).rejects.toMatchObject({ status: 502 });
    const badJson = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => {
        throw new Error("x");
      },
    }));
    await expect(makeRazorpay(badJson).createPaymentLink(params)).rejects.toMatchObject({
      status: 502,
    });
    const down = vi.fn(async () => {
      throw new Error("ECONNRESET with keys");
    });
    const err = await makeRazorpay(down)
      .createPaymentLink(params)
      .catch((e) => e);
    expect(err.status).toBe(502);
    expect(err.message).not.toMatch(/ECONNRESET|keys/);
  });
});

describe("Razorpay client: asking about a link", () => {
  const answer = (body, ok = true) => vi.fn(async () => ({ ok, json: async () => body }));

  it("reads the link's state with our key, and the payment only when money was captured", async () => {
    const fetchImpl = answer({
      id: "plink_1",
      reference_id: "r",
      status: "paid",
      currency: "INR",
      amount_paid: 500,
      payments: [
        { payment_id: "pay_no", status: "failed" },
        { payment_id: "pay_yes", status: "captured" },
      ],
    });
    expect(await makeRazorpay(fetchImpl).fetchPaymentLink("plink_1")).toEqual({
      id: "plink_1",
      referenceId: "r",
      status: "paid",
      currency: "INR",
      amountPaid: 500,
      paymentId: "pay_yes",
    });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.razorpay.com/v1/payment_links/plink_1");
    expect(init.headers.Authorization).toMatch(/^Basic /);
    // a strange id can never reach another address
    await makeRazorpay(fetchImpl).fetchPaymentLink("../orders?x=1");
    expect(fetchImpl.mock.calls[1][0]).toBe(
      "https://api.razorpay.com/v1/payment_links/..%2Forders%3Fx%3D1",
    );
    for (const payments of [null, [], undefined, {}]) {
      const link = await makeRazorpay(answer({ id: "x", payments })).fetchPaymentLink("x");
      expect(link.paymentId).toBeNull();
    }
  });

  it("turns refusals and network failures into a safe 502; cancelling never throws", async () => {
    const down = vi.fn(async () => {
      throw new Error("ECONNRESET with keys");
    });
    for (const fetchImpl of [down, answer({ error: "secret" }, false)]) {
      const err = await makeRazorpay(fetchImpl)
        .fetchPaymentLink("plink_1")
        .catch((e) => e);
      expect(err.status).toBe(502);
      expect(err.message).not.toMatch(/keys|secret/);
      expect(await makeRazorpay(fetchImpl).cancelPaymentLink("plink_1")).toBe(false);
    }
    const ok = answer({});
    expect(await makeRazorpay(ok).cancelPaymentLink("plink_1")).toBe(true);
    expect(ok.mock.calls[0][0]).toBe("https://api.razorpay.com/v1/payment_links/plink_1/cancel");
    expect(ok.mock.calls[0][1].method).toBe("POST");
  });
});

describe("Razorpay webhook signature check", () => {
  const rz = makeRazorpay();
  const body = Buffer.from('{"event":"payment_link.paid"}');
  it("accepts only the exact HMAC of the exact bytes", () => {
    expect(rz.verifyWebhook(body, sign(body))).toBe(true);
    expect(rz.verifyWebhook(Buffer.from('{"event":"payment_link.paid" }'), sign(body))).toBe(false);
    expect(rz.verifyWebhook(body, sign(body, "another-secret"))).toBe(false);
    expect(rz.verifyWebhook(body, "")).toBe(false);
    expect(rz.verifyWebhook(body, "abc")).toBe(false); // different length: must not throw
    expect(rz.verifyWebhook(body, undefined)).toBe(false);
    expect(rz.verifyWebhook(body.toString(), sign(body))).toBe(false); // must be the raw Buffer
  });
});

const PAY_ID = "c3000000-0000-4000-8000-000000000001";
const LINK_ID = "plink_abc123";

const paidEvent = (over = {}) => ({
  event: "payment_link.paid",
  payload: {
    payment_link: {
      entity: {
        id: LINK_ID,
        reference_id: PAY_ID,
        amount_paid: 23500,
        status: "paid",
        ...over.link,
      },
    },
    payment: { entity: { id: "pay_XYZ", amount: 23500, status: "captured", ...over.payment } },
  },
});

const STORED = {
  id: PAY_ID,
  status: "created",
  provider_ref: LINK_ID,
  created_at: new Date().toISOString(),
};

/** What Razorpay itself says about the link when our server asks (GET /payment_links/:id). */
const linkAtRazorpay = (over = {}) => ({
  id: LINK_ID,
  reference_id: PAY_ID,
  status: "paid",
  currency: "INR",
  amount: 23500,
  amount_paid: 23500,
  payments: [{ payment_id: "pay_XYZ", amount: 23500, status: "captured" }],
  ...over,
});
const razorpaySays = (over) =>
  makeRazorpay(vi.fn(async () => ({ ok: true, json: async () => linkAtRazorpay(over) })));

/** Service-role fake DB for webhook processing. */
function webhookDb({ dedupe = null, stored = STORED } = {}) {
  return fakeDb((s) => {
    if (s.table === "app_settings") return { data: SETTINGS_ROWS, error: null };
    if (s.table === "payment_events" && s.op === "insert") return { data: null, error: dedupe };
    if (s.table === "payments" && s.op === "select")
      return { data: s.single ? stored : stored ? [stored] : [], error: null };
    return { data: null, error: null };
  });
}

function post(app, rawBody, headers = {}) {
  const body = typeof rawBody === "string" ? rawBody : JSON.stringify(rawBody);
  const req = request(app).post("/v1/webhooks/razorpay").set("Content-Type", "application/json");
  for (const [k, v] of Object.entries(headers)) if (v !== undefined) req.set(k, v);
  return req.send(body);
}
const signed = (rawBody) => {
  const body = typeof rawBody === "string" ? rawBody : JSON.stringify(rawBody);
  return {
    "x-razorpay-signature": sign(Buffer.from(body)),
    "x-razorpay-event-id": `evt_${randomUUID()}`,
  };
};

describe("POST /v1/webhooks/razorpay", () => {
  it("confirms a payment: verified, deduplicated, then mark_payment_paid with the amount from Razorpay", async () => {
    const adminDb = webhookDb();
    const rpc = vi.fn(async () => ({ data: "PAID", error: null }));
    const { app } = buildTestApp({ adminDb, rpc, razorpay: razorpaySays() });
    const event = paidEvent();
    const res = await post(app, event, signed(event));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("mark_payment_paid", {
      p_payment_id: PAY_ID,
      p_provider_payment_id: "pay_XYZ",
      p_amount: 23500,
    });
    // the event was recorded for replay protection, and our payment was found by its link
    expect(adminDb.log[0]).toMatchObject({ table: "payment_events", op: "insert" });
    expect(adminDb.log[1].filters).toEqual([["provider_ref", LINK_ID]]);
  });

  it("does not believe the event: a signed 'paid' counts only when Razorpay's own record agrees", async () => {
    const run = async (atRazorpay) => {
      const rpc = vi.fn(async () => ({ data: "PAID", error: null }));
      const adminDb = webhookDb();
      const { app } = buildTestApp({ adminDb, rpc, razorpay: razorpaySays(atRazorpay) });
      const event = paidEvent();
      const res = await post(app, event, signed(event));
      return { status: res.status, called: rpc.mock.calls.length };
    };
    // unpaid, half paid or not captured: Razorpay is asked to call again, nothing is booked
    expect(await run({ status: "created", payments: null })).toEqual({ status: 503, called: 0 });
    expect(await run({ status: "partially_paid" })).toEqual({ status: 503, called: 0 });
    expect(await run({ payments: [{ payment_id: "p", status: "authorized" }] })).toEqual({
      status: 503,
      called: 0,
    });
    // another payment's link, another currency, an unusable amount: never booked
    expect(await run({ reference_id: randomUUID() })).toEqual({ status: 200, called: 0 });
    expect(await run({ id: "plink_other" })).toEqual({ status: 200, called: 0 });
    expect(await run({ currency: "USD" })).toEqual({ status: 200, called: 0 });
    for (const amount_paid of [-5, 0, 12.5, "23500", null]) {
      expect(await run({ amount_paid })).toEqual({ status: 200, called: 0 });
    }
  });

  it("books the amount Razorpay received, not the one written in the event", async () => {
    const rpc = vi.fn(async () => ({ data: "AMOUNT_MISMATCH", error: null }));
    const { app } = buildTestApp({
      adminDb: webhookDb(),
      rpc,
      razorpay: razorpaySays({ amount_paid: 100 }),
    });
    const event = paidEvent();
    await post(app, event, signed(event));
    expect(rpc.mock.calls[0][1].p_amount).toBe(100); // the database refuses it: not the order's amount
  });

  it("rejects missing, wrong and tampered signatures without touching anything", async () => {
    const adminDb = webhookDb();
    const rpc = vi.fn();
    const { app } = buildTestApp({ adminDb, rpc, razorpay: makeRazorpay() });
    const event = paidEvent();
    const good = signed(event);
    expect((await post(app, event, { "x-razorpay-event-id": "e1" })).status).toBe(400); // no signature
    expect(
      (await post(app, event, { ...good, "x-razorpay-signature": "0".repeat(64) })).status,
    ).toBe(400);
    expect((await post(app, event, { ...good, "x-razorpay-signature": "short" })).status).toBe(400);
    // valid signature of ANOTHER body (attacker replays a captured header with a new amount)
    const forged = paidEvent({ payment: { amount: 1 } });
    expect((await post(app, forged, good)).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
    expect(adminDb.log).toHaveLength(0);
  });

  it("is idempotent: a replayed event id does nothing", async () => {
    const adminDb = webhookDb({ dedupe: { code: "23505" } });
    const rpc = vi.fn();
    const { app } = buildTestApp({ adminDb, rpc, razorpay: makeRazorpay() });
    const event = paidEvent();
    const res = await post(app, event, signed(event));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ duplicate: true });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("ignores events that are not about a payment of this website", async () => {
    const run = async (event, db = webhookDb()) => {
      const rpc = vi.fn(async () => ({ data: "PAID", error: null }));
      const { app } = buildTestApp({ adminDb: db, rpc, razorpay: razorpaySays() });
      const res = await post(app, event, signed(event));
      return { status: res.status, called: rpc.mock.calls.length };
    };
    const nothing = { status: 200, called: 0 };
    expect(await run(paidEvent(), webhookDb({ stored: null }))).toEqual(nothing); // unknown link
    expect(await run(paidEvent({ link: { id: 5 } }))).toEqual(nothing);
    expect(await run(paidEvent(), webhookDb({ stored: { ...STORED, status: "paid" } }))).toEqual(
      nothing,
    );
    expect(await run({ event: "payment.failed", payload: {} })).toEqual(nothing);
    expect(await run({ event: "refund.created" })).toEqual(nothing);
  });

  it("lets Razorpay retry when processing fails (event forgotten, 500 returned)", async () => {
    const adminDb = webhookDb();
    const rpc = vi.fn(async () => ({
      data: null,
      error: { code: "XX000", message: "relation secret" },
    }));
    const { app } = buildTestApp({ adminDb, rpc, razorpay: razorpaySays() });
    const event = paidEvent();
    const res = await post(app, event, signed(event));
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toMatch(/relation|secret/);
    expect(adminDb.log.some((s) => s.table === "payment_events" && s.op === "delete")).toBe(true);
  });

  it("marks expired links as expired", async () => {
    const adminDb = webhookDb();
    const { app } = buildTestApp({
      adminDb,
      razorpay: razorpaySays({ status: "expired", payments: null }),
    });
    const event = {
      event: "payment_link.expired",
      payload: { payment_link: { entity: { id: LINK_ID } } },
    };
    expect((await post(app, event, signed(event))).status).toBe(200);
    const update = adminDb.log.find((s) => s.table === "payments" && s.op === "update");
    expect(update.payload).toEqual({ status: "expired" });
    expect(update.filters).toEqual(
      expect.arrayContaining([
        ["id", PAY_ID],
        ["status", "created"],
      ]),
    );
  });

  it("rejects garbage bodies, oversized bodies and works without any login", async () => {
    const { app } = buildTestApp({ adminDb: webhookDb(), razorpay: makeRazorpay() });
    const garbage = "{not json";
    expect((await post(app, garbage, signed(garbage))).status).toBe(400);
    const huge = JSON.stringify({ event: "x", pad: "a".repeat(200_000) });
    expect((await post(app, huge, signed(huge))).status).toBe(413);
  });

  it("does not exist when Razorpay is not configured", async () => {
    const { app } = buildTestApp({ adminDb: webhookDb() });
    const event = paidEvent();
    expect((await post(app, event, signed(event))).status).toBe(404);
  });
});

describe("a payment whose webhook never arrives", () => {
  const ORDER_ID = "d1000000-0000-4000-8000-000000000001";
  const orderRow = (over = {}) => ({
    id: ORDER_ID,
    order_number: "DE0001001",
    status: "placed",
    payment_method: "razorpay",
    payment_status: "pending",
    total_paise: 23500,
    placed_at: "2026-12-28T10:00:00Z",
    order_items: [],
    order_status_history: [],
    ...over,
  });

  /** The customer's order turns "paid" as soon as mark_payment_paid has run, like in the database. */
  function shop({ says, stored = STORED, down = false } = {}) {
    let paid = false;
    let cancelled = false;
    const rpc = vi.fn(async (name) => {
      if (name === "mark_payment_paid") paid = true;
      if (name === "transition_order") cancelled = true;
      return { data: "PAID", error: null };
    });
    const fetchImpl = vi.fn(async (url, init) => {
      if (down) throw new Error("no network");
      if (url.endsWith("/cancel")) return { ok: true, json: async () => ({}) };
      if (init.method === "POST")
        return {
          ok: true,
          json: async () => ({ id: "plink_new", short_url: "https://rzp.io/i/n" }),
        };
      return { ok: true, json: async () => linkAtRazorpay(says) };
    });
    const userDb = fakeDb((s) => {
      if (s.table === "orders")
        return {
          data: orderRow({
            ...(paid ? { payment_status: "paid" } : {}),
            ...(cancelled ? { status: "cancelled" } : {}),
          }),
          error: null,
        };
      return { data: null, error: null };
    });
    const adminDb = webhookDb({ stored });
    const built = buildTestApp({ userDb, adminDb, rpc, razorpay: makeRazorpay(fetchImpl) });
    const names = () => rpc.mock.calls.map((c) => c[0]);
    return { ...built, rpc, names, fetchImpl, adminDb };
  }
  const UNPAID = { status: "created", payments: null, amount_paid: 0 };

  it("is found when the customer comes back to the order", async () => {
    const { app, names } = shop();
    const res = await request(app).get(`/v1/orders/${ORDER_ID}`).set(as("customer-token"));
    expect(res.status).toBe(200);
    expect(res.body.order.paymentStatus).toBe("paid");
    expect(names()).toEqual(["mark_payment_paid"]);
  });

  it("a waiting page asks Razorpay now and then, not on every refresh, and works when it is down", async () => {
    const waiting = shop({ says: UNPAID });
    for (let i = 0; i < 4; i++) {
      const res = await request(waiting.app)
        .get(`/v1/orders/${ORDER_ID}`)
        .set(as("customer-token"));
      expect(res.body.order.paymentStatus).toBe("pending");
    }
    expect(waiting.fetchImpl).toHaveBeenCalledTimes(1);
    expect(waiting.names()).toEqual([]);

    const offline = shop({ down: true });
    const res = await request(offline.app).get(`/v1/orders/${ORDER_ID}`).set(as("customer-token"));
    expect(res.status).toBe(200);
    expect(res.body.order.paymentStatus).toBe("pending");
  });

  it("'Pay now' never asks for the money twice", async () => {
    const { app, fetchImpl } = shop();
    const res = await request(app)
      .post(`/v1/orders/${ORDER_ID}/pay`)
      .set(as("customer-token"))
      .send({});
    expect(res.status).toBe(200);
    expect(res.body.order.paymentStatus).toBe("paid");
    expect(fetchImpl.mock.calls.every(([, init]) => init.method !== "POST")).toBe(true); // no new link
  });

  it("cancelling an unpaid order also closes its pay page", async () => {
    const { app, fetchImpl, names } = shop({ says: UNPAID });
    const res = await request(app)
      .post(`/v1/orders/${ORDER_ID}/cancel`)
      .set(as("customer-token"))
      .send({});
    expect(res.status).toBe(200);
    expect(names()).toEqual(["transition_order"]);
    expect(fetchImpl.mock.calls.at(-1)[0]).toMatch(new RegExp(`/${LINK_ID}/cancel$`));
  });

  it("is found by the background round, also after the order was cancelled as unpaid", async () => {
    for (const status of ["created", "expired"]) {
      const { app, names, adminDb } = shop({ stored: { ...STORED, status } });
      expect(await app.locals.payments.sweep()).toBe(1);
      expect(names()).toEqual(["mark_payment_paid"]);
      const query = adminDb.log.find((s) => s.table === "payments");
      expect(query.filters[0]).toEqual(["status", ["created", "expired"]]);
      expect(await app.locals.payments.sweep()).toBe(0); // settled: not asked again
      expect(names()).toHaveLength(1);
    }
  });

  it("a round survives Razorpay being down, and does nothing without Razorpay", async () => {
    const { app, names } = shop({ down: true });
    expect(await app.locals.payments.sweep()).toBe(0);
    expect(names()).toEqual([]);
    const off = buildTestApp({ adminDb: webhookDb() });
    expect(await off.app.locals.payments.sweep()).toBe(0);
    off.app.locals.payments.start()();
  });

  it("nobody can look up another customer's top-up", async () => {
    const { app, fetchImpl } = shop(); // the customer's own (RLS) view finds nothing
    const res = await request(app).get(`/v1/wallet/topups/${PAY_ID}`).set(as("customer-token"));
    expect(res.status).toBe(404);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
