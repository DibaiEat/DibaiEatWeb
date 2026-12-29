import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/server/app.js";
import { parseEnv } from "../../src/server/config/env.js";
import { createBrevo } from "../../src/server/infra/brevo/brevo.js";
import { orderMail } from "../../src/server/modules/mail/templates.js";
import { fakeDb } from "./fake-db.js";
import { fakeImagekit, IDS, SETTINGS_ROWS, verifyToken } from "./helpers.js";

const ORDER = {
  id: "0d0d0d0d-0d0d-4d0d-8d0d-0d0d0d0d0d0d",
  order_number: "1001",
  customer_id: IDS.customer,
  subtotal_paise: 20000,
  discount_paise: 1000,
  delivery_fee_paise: 2500,
  tax_paise: 950,
  total_paise: 22450,
  restaurants: { name: "Burger <b>House</b>" },
  order_items: [
    { name: "Veg Burger", variant_name: "Large", quantity: 2, line_total_paise: 20000 },
  ],
};

function setup({ sent = { ok: true }, users = [], rows = [], emails, order = ORDER } = {}) {
  const mailer = sent ? { send: vi.fn(async () => sent) } : undefined;
  const signInWithOtp = vi.fn(async () => ({ data: {}, error: null }));
  const generateLink = vi.fn(async () => ({
    data: { properties: { email_otp: "482913" } },
    error: null,
  }));
  const db = fakeDb((s) => {
    if (s.table === "app_settings") return { data: SETTINGS_ROWS, error: null };
    if (s.table === "orders") return { data: order, error: null };
    return { data: [], error: null };
  });
  const rpc = vi.fn(async (fn) => ({
    data: { find_user_by_email: users, claim_unpushed_notifications: rows }[fn] ?? null,
    error: null,
  }));
  const address = emails ?? { [IDS.customer]: "c@example.com", [IDS.owner]: "o@example.com" };
  const getUserById = vi.fn(async (id) => ({ data: { user: { id, email: address[id] } } }));
  const app = createApp({
    env: {
      NODE_ENV: "test",
      TRUST_PROXY: 0,
      CORS_ORIGINS: [],
      SITE_URL: "https://deat.example",
    },
    verifyToken,
    imagekit: fakeImagekit(),
    mailer,
    expoPush: { send: vi.fn(async (m) => ({ sent: m.length, failed: 0, invalidTokens: [] })) },
    supabase: {
      admin: { from: db.from, rpc, auth: { admin: { generateLink, getUserById } } },
      getAuthClient: () => ({ auth: { signInWithOtp } }),
      getUserClient: () => db,
    },
  });
  const ask = (email, appId = "customer") =>
    request(app).post("/v1/auth/otp/request").send({ email, app: appId });
  return { app, mailer, signInWithOtp, generateLink, ask };
}

describe("sign-in codes through our own mailer", () => {
  it("mails the code Supabase made; the answer never contains it", async () => {
    const { ask, mailer, signInWithOtp, generateLink } = setup();
    const res = await ask("New@Example.com");
    expect(res.status).toBe(202);
    expect(res.body).toEqual({ ok: true });
    expect(generateLink).toHaveBeenCalledWith({ type: "magiclink", email: "new@example.com" });
    const mail = mailer.send.mock.calls[0][0];
    expect(mail.to).toBe("new@example.com");
    expect(mail.html).toContain("482913");
    expect(mail.text).toContain("482913");
    expect(mail.subject).not.toContain("482913");
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("says that the mail could not be sent, and never lets Supabase write to anybody", async () => {
    for (const reason of ["no_credits", "account_not_activated"]) {
      const { ask, signInWithOtp } = setup({ sent: { ok: false, reason } });
      const res = await ask("a@example.com");
      expect(res.status).toBe(503);
      expect(res.body.error.code).toBe("mail_unavailable");
      expect(JSON.stringify(res.body)).not.toContain(reason);
      expect(signInWithOtp).not.toHaveBeenCalled();
    }
    const { ask, generateLink, signInWithOtp } = setup();
    generateLink.mockResolvedValue({ data: null, error: { status: 422 } });
    expect((await ask("a@example.com")).body.error.code).toBe("mail_unavailable");
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("without a mailer every address gets the same answer", async () => {
    const { ask, generateLink, signInWithOtp } = setup({ sent: null });
    for (const appId of ["customer", "driver"]) {
      const res = await ask("a@example.com", appId);
      expect(res.body.error.code).toBe("mail_unavailable");
    }
    expect(generateLink).not.toHaveBeenCalled();
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("a failed mail on the driver site does not reveal that the account exists", async () => {
    const { ask } = setup({ sent: { ok: false, reason: "http_500" }, users: [{ id: IDS.driver }] });
    const known = await ask("d@example.com", "driver");
    expect(known.status).toBe(202);
    expect(known.body).toEqual({ ok: true });
  });

  it("opens no account for an unknown address on the driver and admin sites, and does not say so", async () => {
    for (const appId of ["driver", "admin"]) {
      const { ask, mailer, generateLink, signInWithOtp } = setup();
      const res = await ask("stranger@example.com", appId);
      expect(res.status).toBe(202);
      expect(res.body).toEqual({ ok: true });
      expect(generateLink).not.toHaveBeenCalled();
      expect(mailer.send).not.toHaveBeenCalled();
      expect(signInWithOtp).not.toHaveBeenCalled();
    }
    const known = setup({ users: [{ id: IDS.driver, role: "driver" }] });
    await known.ask("d@example.com", "driver");
    expect(known.mailer.send).toHaveBeenCalledTimes(1);
  });
});

describe("order mails", () => {
  const row = (user_id, target_app, status) => ({
    id: `${target_app}-${status}`,
    user_id,
    target_app,
    title: "t",
    body: "b",
    data: { orderId: ORDER.id, status },
  });

  it("mails the restaurant a new order and the customer the confirmation, and skips the small steps", async () => {
    const { app, mailer } = setup({
      rows: [
        row(IDS.owner, "vendor", "placed"),
        row(IDS.customer, "customer", "accepted"),
        row(IDS.customer, "customer", "preparing"),
        row(IDS.driver, "driver", "cancelled"),
      ],
    });
    await app.locals.notifier.flush();
    const mails = mailer.send.mock.calls.map(([m]) => m);
    expect(mails.map((m) => m.to).sort()).toEqual(["c@example.com", "o@example.com"]);
    const customer = mails.find((m) => m.to === "c@example.com");
    expect(customer.html).toContain(`https://deat.example/order/${ORDER.id}`);
    expect(customer.html).toContain("₹224.50");
    expect(customer.keep).toBeGreaterThan(0); // leaves mails for sign-in codes
    expect(mails.find((m) => m.to === "o@example.com").html).toContain(`/vendor/order/${ORDER.id}`);
  });

  it("never shows a bill to anybody but the person who ordered", async () => {
    const { app, mailer } = setup({ rows: [row(IDS.target, "customer", "accepted")] });
    await app.locals.notifier.flush();
    expect(mailer.send).not.toHaveBeenCalled();
  });

  it("skips people without an address and deleted accounts, and survives a failing mailer", async () => {
    const gone = setup({
      rows: [row(IDS.customer, "customer", "accepted")],
      emails: { [IDS.customer]: "deleted-1@deleted.invalid" },
    });
    await gone.app.locals.notifier.flush();
    expect(gone.mailer.send).not.toHaveBeenCalled();
    const broken = setup({ rows: [row(IDS.customer, "customer", "accepted")] });
    broken.mailer.send.mockRejectedValue(new Error("down"));
    await expect(broken.app.locals.notifier.flush()).resolves.toBe(0);
  });

  it("escapes names, which restaurants choose themselves", () => {
    const { html } = orderMail("customer", "accepted", ORDER, undefined);
    expect(html).toContain("Burger &lt;b&gt;House&lt;/b&gt;");
    expect(html).not.toContain("<b>House");
  });
});

describe("Brevo", () => {
  const mail = { to: "x@example.com", subject: "s", html: "<p>h</p>", text: "t" };
  const account = (credits) => ({
    ok: true,
    json: async () => ({ plan: [{ type: "free", creditsType: "sendLimit", credits }] }),
  });
  const brevo = (fetchImpl) =>
    createBrevo({ apiKey: "k", senderEmail: "s@example.com", senderName: "DEat", fetchImpl });

  it("sends one mail", async () => {
    const fetchImpl = vi.fn(async (url) =>
      url.endsWith("/account") ? account(250) : { ok: true, status: 201 },
    );
    expect(await brevo(fetchImpl).send(mail)).toEqual({ ok: true });
    const [url, options] = fetchImpl.mock.calls[1];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(JSON.parse(options.body)).toMatchObject({
      sender: { email: "s@example.com", name: "DEat" },
      to: [{ email: "x@example.com" }],
    });
  });

  it("keeps the last mails of the day for codes", async () => {
    const fetchImpl = vi.fn(async (url) =>
      url.endsWith("/account") ? account(60) : { ok: true, status: 201 },
    );
    const b = brevo(fetchImpl);
    expect(await b.send({ ...mail, keep: 60 })).toEqual({ ok: false, reason: "no_credits" });
    expect(await b.send(mail)).toEqual({ ok: true });
  });

  it("reports a refusal or an outage without throwing", async () => {
    expect(await brevo(async () => ({ ok: false, status: 401 })).send(mail)).toEqual({
      ok: false,
      reason: "http_401",
    });
    const down = async () => {
      throw new Error("offline");
    };
    expect(await brevo(down).send(mail)).toEqual({ ok: false, reason: "unreachable" });
  });

  it("says when Brevo does not know the server's address, or has not activated the account", async () => {
    const refuse = (message, status) => async () =>
      new Response(JSON.stringify({ message }), { status });
    const send = (message, status = 401) =>
      createBrevo({
        apiKey: "k",
        senderEmail: "s@example.com",
        senderName: "DEat",
        fetchImpl: refuse(message, status),
      }).send({ to: "a@example.com", subject: "s", html: "h", text: "t" });
    expect(await send("We have detected you are using an unrecognised IP address 1.2.3.4")).toEqual({
      ok: false,
      reason: "ip_not_authorised",
    });
    expect(await send("Key not found")).toEqual({ ok: false, reason: "http_401" });
    const inactive = "Unable to send email. Your SMTP account is not yet activated.";
    expect(await send(inactive, 403)).toEqual({ ok: false, reason: "account_not_activated" });
    expect(await send("Forbidden", 403)).toEqual({ ok: false, reason: "http_403" });
  });

  it("needs a sender with its key, and stays off while the key is missing", () => {
    const base = {
      SUPABASE_URL: "https://x.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "p".repeat(20),
      SUPABASE_SECRET_KEY: "s".repeat(20),
      IMAGEKIT_URL_ENDPOINT: "https://ik.imagekit.io/x",
      IMAGEKIT_PUBLIC_KEY: "public",
      IMAGEKIT_PRIVATE_KEY: "private",
    };
    expect(() => parseEnv({ ...base, BREVO_API_KEY: "k".repeat(30) })).toThrow(
      /BREVO_SENDER_EMAIL/,
    );
    expect(parseEnv({ ...base, BREVO_SENDER_EMAIL: "s@example.com" }).BREVO_API_KEY).toBe(
      undefined,
    );
    const env = parseEnv({
      ...base,
      BREVO_API_KEY: "k".repeat(30),
      BREVO_SENDER_EMAIL: "s@example.com",
    });
    expect(env.BREVO_SENDER_NAME).toBe("DEat");
    // pasted into a dashboard with quotes and a line break
    const messy = parseEnv({
      ...base,
      BREVO_API_KEY: `"${"k".repeat(30)}"\n`,
      BREVO_SENDER_EMAIL: " 's@example.com' ",
    });
    expect(messy.BREVO_API_KEY).toBe("k".repeat(30));
    expect(messy.BREVO_SENDER_EMAIL).toBe("s@example.com");
  });
});
