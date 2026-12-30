import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { provisionStaffUser } from "../../src/server/common/services/provision-user.js";
import { parseEnv } from "../../src/server/config/env.js";
import { createOrderMails } from "../../src/server/modules/mail/order-mails.js";
import { IDS, as, buildTestApp } from "./helpers.js";

const GOOD = "neela-hathi-47"; // secret-scan:allow (a made-up test value)
const session = { access_token: "at", refresh_token: "rt-0123456789", expires_at: 1_900_000_000 };
const UNPROVEN = { provider: "email", email_unproven: true };

const passwordClient = (meta = UNPROVEN) => ({
  auth: {
    signInWithPassword: vi.fn(async ({ email, password }) =>
      password === GOOD
        ? { data: { session, user: { id: "u1", email, app_metadata: meta } }, error: null }
        : { data: {}, error: { status: 400, message: "Invalid login" } },
    ),
  },
});
const post = (app, path, body) =>
  request(app)
    .post(`/v1/auth/${path}`)
    .set("x-client", "web")
    .send({ email: "New@Example.com", app: "customer", password: GOOD, ...body });

describe("customers sign up and sign in with email + password", () => {
  it("opens an account and signs in, with the refresh token only in the cookie", async () => {
    const { app, calls, mailer } = buildTestApp({ authClient: passwordClient() });
    const res = await post(app, "sign-up");
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: "new@example.com", role: "customer" });
    expect(res.body).not.toHaveProperty("refreshToken");
    expect(JSON.stringify(res.body)).not.toContain(GOOD);
    expect(res.headers["set-cookie"][0]).toContain("HttpOnly");
    expect(calls.created).toEqual([
      {
        email: "new@example.com",
        password: GOOD,
        email_confirm: true,
        app_metadata: { email_unproven: true },
      },
    ]);
    expect(mailer.send).not.toHaveBeenCalled();
    expect((await post(app, "password")).status).toBe(200);
  });

  it("never touches an address that already has an account", async () => {
    const authClient = passwordClient();
    const { app, admin, calls } = buildTestApp({ authClient });
    admin.auth.admin.createUser.mockResolvedValue({
      data: {},
      error: { status: 422, code: "email_exists" },
    });
    const res = await post(app, "sign-up");
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("email_taken");
    expect(calls.updateUser).toEqual([]);
    expect(authClient.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("refuses passwords that are short, too long or easy to guess, and other apps", async () => {
    const bad = [
      ["short12", 400],
      ["x".repeat(73), 400],
      ["ह".repeat(30), 400],
      ["aaaaaaaaaa", 400],
      ["12345678", 400],
      ["87654321", 400],
      ["Password123", 400],
      ["new@example.com", 400],
    ];
    for (const [password, status] of bad) {
      const { app, calls } = buildTestApp({ authClient: passwordClient() });
      expect((await post(app, "sign-up", { password })).status, password).toBe(status);
      expect(calls.created).toEqual([]);
    }
    const { app, calls } = buildTestApp({ authClient: passwordClient() });
    for (const name of ["vendor", "driver", "admin"]) {
      expect((await post(app, "sign-up", { app: name })).status).toBe(400);
    }
    expect((await post(app, "sign-up", { role: "super_admin" })).status).toBe(400);
    expect(calls.created).toEqual([]);
  });

  it("keeps staff out of the customer site, and locks an email after 5 wrong passwords", async () => {
    const staff = buildTestApp({ authClient: passwordClient({ role: "vendor_owner" }) });
    expect((await post(staff.app, "password")).status).toBe(403);

    const { app } = buildTestApp({ authClient: passwordClient() });
    for (let i = 0; i < 5; i += 1) {
      expect((await post(app, "password", { password: `wrong${i}` })).status).toBe(401);
    }
    expect((await post(app, "password")).status).toBe(429);
  });

  it("limits how often one address can be tried at sign-up", async () => {
    const { app } = buildTestApp({ authClient: passwordClient() });
    for (let i = 0; i < 5; i += 1) await post(app, "sign-up");
    expect((await post(app, "sign-up")).status).toBe(429);
  });

  it("says 'unavailable' when Supabase is down", async () => {
    const { app, admin } = buildTestApp({ authClient: passwordClient() });
    admin.auth.admin.createUser.mockResolvedValue({ data: {}, error: { status: 500 } });
    expect((await post(app, "sign-up")).status).toBe(503);
  });

  it("is switched off by CUSTOMER_SIGN_IN=code; the admin password stays", async () => {
    const off = { env: { CUSTOMER_SIGN_IN: "code" } };
    const { app, calls } = buildTestApp({ ...off, authClient: passwordClient() });
    expect((await post(app, "sign-up")).status).toBe(403);
    expect((await post(app, "password")).status).toBe(403);
    expect(calls.created).toEqual([]);
    const desk = buildTestApp({ ...off, authClient: passwordClient({ role: "super_admin" }) });
    expect((await post(desk.app, "password", { app: "admin" })).status).toBe(200);
  });
});

describe("an address nobody has proven", () => {
  const verify = (app) =>
    request(app)
      .post("/v1/auth/otp/verify")
      .send({ email: "c@example.com", app: "customer", token: "123456" });

  it("goes to the person who proves it: the stranger's password and sessions end", async () => {
    const { app, calls } = buildTestApp({ appMetadata: UNPROVEN });
    expect((await verify(app)).status).toBe(200);
    expect(calls.updateUser).toHaveLength(1);
    const { id, attrs } = calls.updateUser[0];
    expect(id).toBe(IDS.customer);
    expect(attrs.password.length).toBeGreaterThan(40);
    expect(attrs.app_metadata).toEqual({ provider: "email", email_unproven: false });
    expect(calls.signOut).toEqual([{ token: "at", scope: "others" }]);
  });

  it("gives no session when the old password could not be ended", async () => {
    const { app, admin, calls } = buildTestApp({ appMetadata: UNPROVEN });
    admin.auth.admin.updateUserById.mockResolvedValue({ error: { status: 500 } });
    expect((await verify(app)).status).toBe(503);
    expect(calls.signOut).toEqual([{ token: "at", scope: "local" }]);
  });

  it("leaves other accounts alone", async () => {
    const { app, calls } = buildTestApp();
    expect((await verify(app)).status).toBe(200);
    expect(calls.updateUser).toEqual([]);
  });

  const accountAdmin = () => {
    const steps = [];
    return {
      steps,
      rpc: vi.fn(async (fn) => {
        steps.push(fn);
        return {
          data: fn === "find_user_by_email" ? [{ id: "u1", role: null }] : null,
          error: null,
        };
      }),
      auth: {
        admin: {
          getUserById: async () => ({
            data: { user: { id: "u1", email: "a@example.com", app_metadata: UNPROVEN } },
            error: null,
          }),
          updateUserById: vi.fn(async (_id, attrs) => {
            steps.push(attrs.password ? "new password" : `role ${attrs.app_metadata.role}`);
            return { error: null };
          }),
        },
      },
    };
  };

  it("gets a staff role only after the old password and sessions are gone", async () => {
    for (const role of ["vendor_owner", "store_manager", "driver"]) {
      const admin = accountAdmin();
      await provisionStaffUser(admin, "a@example.com", role);
      expect(admin.steps).toEqual([
        "find_user_by_email",
        "new password",
        "revoke_user_sessions",
        `role ${role}`,
      ]);
    }
  });

  it("is secured as well when the super admin changes the role", async () => {
    const { app, calls, admin } = buildTestApp({
      targetUser: { id: IDS.target, email: "t@example.com", app_metadata: UNPROVEN },
    });
    admin.rpc = vi.fn(async () => ({ data: null, error: null }));
    const res = await request(app)
      .put(`/v1/admin/users/${IDS.target}/role`)
      .set(as("admin-token"))
      .send({ role: "driver" });
    expect(res.status).toBe(200);
    expect(calls.updateUser.map(({ attrs }) => Object.keys(attrs))).toEqual([
      ["password", "app_metadata"],
      ["app_metadata"],
    ]);
    expect(calls.updateUser[1].attrs.app_metadata).toMatchObject({
      role: "driver",
      email_unproven: false,
    });
  });

  it("is sent no order mail", async () => {
    const admin = accountAdmin();
    const order = { id: "o1", customer_id: "u1" };
    const chain = {
      select: () => chain,
      eq: () => chain,
      maybeSingle: async () => ({ data: order }),
    };
    admin.from = () => chain;
    const mailer = { send: vi.fn(async () => ({ ok: true })) };
    await createOrderMails({ admin, mailer }).send([
      { user_id: "u1", target_app: "customer", data: { orderId: "o1", status: "delivered" } },
    ]);
    expect(mailer.send).not.toHaveBeenCalled();
  });
});

describe("CUSTOMER_SIGN_IN", () => {
  it("tells the website which form to show", async () => {
    for (const [value, expected] of [
      [undefined, true],
      ["password", true],
      ["code", false],
    ]) {
      const { app } = buildTestApp({ env: { CUSTOMER_SIGN_IN: value } });
      const res = await request(app).get("/v1/public/config");
      expect(res.body.passwordSignIn).toBe(expected);
    }
  });

  it("accepts only the two known words", () => {
    expect(() => parseEnv({ CUSTOMER_SIGN_IN: "both" })).toThrow(/CUSTOMER_SIGN_IN/);
    expect(() => parseEnv({ CUSTOMER_SIGN_IN: "code" })).not.toThrow(/CUSTOMER_SIGN_IN/);
  });
});
