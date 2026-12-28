import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/server/app.js";
import { createPhoneSignInCheck } from "../../src/server/infra/supabase/sign-in-methods.js";
import { fitsDiet, NUTRIENTS, parseNutrient } from "../../src/shared/nutrition.js";
import { fakeDb } from "./fake-db.js";
import { as, buildTestApp, fakeImagekit, IDS, SETTINGS_ROWS, verifyToken } from "./helpers.js";

const PHONE = "+919876543210";
const session = { access_token: "at", refresh_token: "rt-0123456789", expires_at: 1_900_000_000 };

/** The app with sign-in by SMS switched on (or not). */
function smsApp({ on = true, signInWithOtp, role } = {}) {
  const adminDb = fakeDb((s) =>
    s.table === "app_settings" ? { data: SETTINGS_ROWS, error: null } : { data: [], error: null },
  );
  const authClient = {
    auth: {
      signInWithOtp: vi.fn(signInWithOtp ?? (async () => ({ data: {}, error: null }))),
      verifyOtp: vi.fn(async ({ phone, token }) =>
        token === "123456"
          ? {
              data: {
                session,
                user: {
                  id: IDS.customer,
                  email: "",
                  phone: phone.slice(1),
                  app_metadata: role ? { role } : {},
                },
              },
              error: null,
            }
          : { data: { session: null, user: null }, error: { status: 403 } },
      ),
    },
  };
  const signOut = vi.fn(async () => ({ error: null }));
  const app = createApp({
    env: { NODE_ENV: "test", TRUST_PROXY: 0, CORS_ORIGINS: [] },
    verifyToken,
    imagekit: fakeImagekit(),
    phoneSignIn: async () => on,
    supabase: {
      admin: { from: adminDb.from, rpc: adminDb.rpc, auth: { admin: { signOut } } },
      getAuthClient: () => authClient,
      getUserClient: () => adminDb,
    },
  });
  return { app, authClient, adminDb, signOut };
}
const ask = (app, body) => request(app).post("/v1/auth/otp/request").send(body);
const verify = (app, body) =>
  request(app)
    .post("/v1/auth/otp/verify")
    .send({ phone: PHONE, app: "customer", token: "123456", ...body });

describe("sign-in with a mobile number", () => {
  it("sends the code by SMS", async () => {
    const { app, authClient } = smsApp();
    expect((await ask(app, { phone: PHONE, app: "customer" })).status).toBe(202);
    expect(authClient.auth.signInWithOtp).toHaveBeenCalledWith({
      phone: PHONE,
      options: { shouldCreateUser: true },
    });
  });

  it("sends nothing while SMS is off, and says so", async () => {
    const { app, authClient } = smsApp({ on: false });
    const res = await ask(app, { phone: PHONE, app: "customer" });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("sms_unavailable");
    expect(authClient.auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it("tells the person when the SMS could not be sent", async () => {
    const { app } = smsApp({ signInWithOtp: async () => ({ error: { status: 422 } }) });
    expect((await ask(app, { phone: PHONE, app: "customer" })).status).toBe(503);
  });

  it("takes only Indian mobile numbers, only for customers, and never both kinds", async () => {
    const { app, authClient } = smsApp();
    for (const body of [
      { phone: "+14155550100", app: "customer" },
      { phone: "+911234567890", app: "customer" },
      { phone: "9876543210", app: "customer" },
      { phone: PHONE, app: "vendor" },
      { phone: PHONE, app: "driver" },
      { phone: PHONE, app: "admin" },
      { phone: PHONE, email: "a@b.co", app: "customer" },
      { app: "customer" },
    ]) {
      expect((await ask(app, body)).status, JSON.stringify(body)).toBe(400);
    }
    expect(authClient.auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it("limits how many codes one number gets (every SMS costs money)", async () => {
    const { app, authClient } = smsApp();
    const statuses = [];
    for (let i = 0; i < 6; i++) {
      statuses.push((await ask(app, { phone: PHONE, app: "customer" })).status);
    }
    expect(statuses).toEqual([202, 202, 202, 202, 202, 429]);
    expect(authClient.auth.signInWithOtp).toHaveBeenCalledTimes(5);
  });

  it("signs in and keeps the proven number as contact number, unless there is one", async () => {
    const { app, authClient, adminDb } = smsApp();
    const res = await verify(app);
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({
      id: IDS.customer,
      email: null,
      phone: PHONE,
      role: "customer",
    });
    expect(authClient.auth.verifyOtp).toHaveBeenCalledWith({
      phone: PHONE,
      token: "123456",
      type: "sms",
    });
    const saved = adminDb.log.find((s) => s.table === "profiles" && s.op === "update");
    expect(saved.payload).toEqual({ phone: PHONE });
    expect(saved.filters).toEqual([
      ["id", IDS.customer],
      ["phone is", null],
    ]);
  });

  it("locks a number after five wrong codes", async () => {
    const { app } = smsApp();
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await verify(app, { token: "000000" })).status);
    expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
  });

  it("does not let a driver account into the customer website", async () => {
    const { app, signOut, adminDb } = smsApp({ role: "driver" });
    expect((await verify(app)).status).toBe(403);
    expect(signOut).toHaveBeenCalled();
    expect(adminDb.log.some((s) => s.op === "update")).toBe(false);
  });

  it("asks Supabase whether SMS is on, and remembers the answer", async () => {
    let time = 0;
    let answer = { ok: true, json: async () => ({ external: { phone: true } }) };
    const fetchImpl = vi.fn(async () => {
      if (answer instanceof Error) throw answer;
      return answer;
    });
    const check = createPhoneSignInCheck({
      url: "https://x.example",
      key: "public",
      fetchImpl,
      now: () => time,
    });
    expect(await Promise.all([check(), check()])).toEqual([true, true]);
    expect(await check()).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    time += 6 * 60_000;
    answer = new Error("offline");
    expect(await check()).toBe(true); // an outage does not hide the button
    time += 60_000;
    answer = { ok: true, json: async () => ({ external: { phone: false } }) };
    expect(await check()).toBe(false);
  });
});

const NUTRITION = { calories: 320, protein: 24.5, carbs: null, fat: null };
const COLUMNS = { calories_kcal: 320, protein_g: "24.5", carbs_g: null, fat_g: null };
const row = (extra) => ({
  id: IDS.item,
  restaurant_id: IDS.restaurant,
  name: "Paneer Bowl",
  price_paise: 20000,
  is_veg: true,
  is_available: true,
  is_active: true,
  restaurants: { id: IDS.restaurant, name: "R", status: "active", is_open: true },
  ...extra,
});
const missing = { data: null, error: { code: "42703" } };
/** `hasColumns: false` is a database on which the migration has not run yet. */
function menuApp({ hasColumns = true } = {}) {
  const adminDb = fakeDb((s) => {
    if (s.table === "app_settings") return { data: SETTINGS_ROWS, error: null };
    if (s.table === "restaurant_staff") return { data: { staff_role: "owner" }, error: null };
    if (s.table === "menu_items")
      return hasColumns ? { data: [row(COLUMNS)], error: null } : missing;
    return { data: [], error: null };
  });
  const userDb = fakeDb((s) =>
    s.table === "menu_items" && s.op !== "select"
      ? { data: row({ ...COLUMNS, ...s.payload }), error: null }
      : { data: s.table === "menu_items" ? [row(COLUMNS)] : [], error: null },
  );
  return buildTestApp({ adminDb, userDb });
}
const items = `/v1/restaurants/${IDS.restaurant}/items`;

describe("nutrition", () => {
  it("is stored as the restaurant stated it", async () => {
    const { app, userDb } = menuApp();
    const res = await request(app)
      .patch(`${items}/${IDS.item}`)
      .set(as("owner-token"))
      .send({ nutrition: NUTRITION });
    expect(res.status).toBe(200);
    expect(userDb.log.find((s) => s.op === "update").payload).toEqual({
      calories_kcal: 320,
      protein_g: 24.5,
      carbs_g: null,
      fat_g: null,
    });
  });

  it("is left alone when a change does not mention it", async () => {
    const { app, userDb } = menuApp();
    await request(app)
      .patch(`${items}/${IDS.item}`)
      .set(as("owner-token"))
      .send({ isAvailable: false });
    expect(userDb.log.find((s) => s.op === "update").payload).toEqual({ is_available: false });
  });

  it("refuses impossible numbers and unknown nutrients", async () => {
    const { app } = menuApp();
    for (const nutrition of [
      { calories: -1 },
      { calories: 9000 },
      { calories: 1.5 },
      { protein: 501 },
      { protein: "20" },
      { sugar: 5 },
    ]) {
      const res = await request(app)
        .patch(`${items}/${IDS.item}`)
        .set(as("owner-token"))
        .send({ nutrition });
      expect(res.status, JSON.stringify(nutrition)).toBe(400);
    }
  });

  it("filters dishes in the search, with or without a word", async () => {
    const { app, adminDb } = menuApp();
    const res = await request(app).get("/v1/public/search?diet=high_protein");
    expect(res.status).toBe(200);
    expect(res.body.items[0].nutrition).toEqual(NUTRITION);
    expect(res.body.restaurants).toEqual([]);
    expect(
      adminDb.log.some((s) => s.filters.some(([c, v]) => c === "protein_g>=" && v === 20)),
    ).toBe(true);
    expect((await request(app).get("/v1/public/search?diet=low_calorie&q=bowl")).status).toBe(200);
    const last = adminDb.log.findLast((s) => s.filters.some(([c]) => c === "calories_kcal<="));
    expect(last.filters).toContainEqual(["is_active", true]);
    expect((await request(app).get("/v1/public/search?diet=keto")).status).toBe(400);
    expect((await request(app).get("/v1/public/search")).status).toBe(400);
  });

  it("leaves menus and search working on a database without the columns", async () => {
    const { app, userDb } = menuApp({ hasColumns: false });
    const config = await request(app).get("/v1/public/config");
    expect(config.body).toMatchObject({ nutrition: false, nutritionSearch: false });
    const menu = await request(app)
      .get(`/v1/restaurants/${IDS.restaurant}/menu`)
      .set(as("customer-token"));
    expect(menu.status).toBe(200);
    expect((await request(app).get("/v1/public/search?diet=low_fat")).body.items).toEqual([]);
    const save = await request(app)
      .patch(`${items}/${IDS.item}`)
      .set(as("owner-token"))
      .send({ nutrition: NUTRITION });
    expect(save.status).toBe(503);
    expect(userDb.log.some((s) => s.op === "update")).toBe(false);
  });

  it("never counts a dish without numbers as fitting", () => {
    expect(fitsDiet(null, "low_calorie")).toBe(false);
    expect(fitsDiet({ calories: null }, "low_calorie")).toBe(false);
    expect(fitsDiet({ calories: 300 }, "low_calorie")).toBe(true);
    expect(fitsDiet({ protein: 19.9 }, "high_protein")).toBe(false);
  });

  it("reads typed numbers", () => {
    const [calories, protein] = NUTRIENTS;
    expect(parseNutrient(calories, " ")).toBe(null);
    expect(parseNutrient(calories, "320")).toBe(320);
    expect(parseNutrient(calories, "5001")).toBe(undefined);
    expect(parseNutrient(calories, "3.5")).toBe(undefined);
    expect(parseNutrient(protein, "12,5")).toBe(12.5);
    expect(parseNutrient(protein, "a lot")).toBe(undefined);
  });
});
