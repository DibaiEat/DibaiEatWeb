import request from "supertest";
import { describe, expect, it } from "vitest";
import { fakeDb } from "./fake-db.js";
import { as, buildTestApp, IDS, SETTINGS_ROWS } from "./helpers.js";

const row = (over = {}) => ({
  id: "c5000000-0000-4000-8000-000000000001",
  code: "DEAT100",
  description: null,
  discount_type: "flat",
  value: 10000,
  max_discount_paise: null,
  min_order_paise: 39900,
  restaurant_id: null,
  starts_at: null,
  ends_at: null,
  usage_limit: null,
  per_user_limit: 1,
  used_count: 0,
  is_active: true,
  is_public: true,
  restaurants: null,
  ...over,
});

const adminDbFor = (coupons, redemptions = []) =>
  fakeDb((s) => {
    if (s.table === "app_settings") return { data: SETTINGS_ROWS, error: null };
    if (s.table === "coupons") return { data: coupons, error: null };
    if (s.table === "coupon_redemptions") return { data: redemptions, error: null };
    return { data: null, error: null };
  });

const list = (app, query = "", token = "customer-token") =>
  request(app).get(`/v1/coupons${query}`).set(as(token));

describe("GET /v1/coupons (public coupons)", () => {
  it("asks the database for active PUBLIC coupons only and shows no internal fields", async () => {
    const db = adminDbFor([row()]);
    const { app } = buildTestApp({ userDb: fakeDb(), adminDb: db });
    const res = await list(app);
    expect(res.status).toBe(200);
    const q = db.log.find((s) => s.table === "coupons");
    expect(q.filters).toEqual(
      expect.arrayContaining([
        ["is_active", true],
        ["is_public", true],
      ]),
    );
    expect(res.body.coupons).toEqual([
      {
        code: "DEAT100",
        description: null,
        discountType: "flat",
        value: 10000,
        maxDiscountPaise: null,
        minOrderPaise: 39900,
        restaurant: null,
        endsAt: null,
      },
    ]);
  });

  it("leaves out coupons that are not started, ended, used up, used by this customer, or for another restaurant", async () => {
    const past = "2020-01-01T00:00:00Z";
    const future = "2099-01-01T00:00:00Z";
    const mk = (code, over) => row({ id: `c5000000-0000-4000-8000-${code}`, code, ...over });
    const rows = [
      mk("000000000010", { code: "OKAY" }),
      mk("000000000011", { code: "NOTYET", starts_at: future }),
      mk("000000000012", { code: "ENDED", ends_at: past }),
      mk("000000000013", { code: "USEDUP", usage_limit: 5, used_count: 5 }),
      mk("000000000014", { code: "MINE", per_user_limit: 1 }),
      mk("000000000015", { code: "OTHERRESTO", restaurant_id: IDS.otherRestaurant }),
      mk("000000000016", { code: "THISRESTO", restaurant_id: IDS.restaurant }),
    ];
    const redemptions = [{ coupon_id: rows[4].id }];
    const { app } = buildTestApp({ userDb: fakeDb(), adminDb: adminDbFor(rows, redemptions) });
    const res = await list(app, `?restaurantId=${IDS.restaurant}`);
    expect(res.body.coupons.map((c) => c.code).sort()).toEqual(["OKAY", "THISRESTO"]);
  });

  it("is for signed-in customers only and checks its query", async () => {
    const { app } = buildTestApp({ userDb: fakeDb(), adminDb: adminDbFor([]) });
    expect((await request(app).get("/v1/coupons")).status).toBe(401);
    expect((await list(app, "", "driver-token")).status).toBe(403);
    expect((await list(app, "?restaurantId=nope")).status).toBe(400);
    expect((await list(app, "?foo=bar")).status).toBe(400);
  });
});
