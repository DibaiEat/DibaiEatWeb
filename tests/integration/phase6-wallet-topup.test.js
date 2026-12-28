import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { fakeDb } from "./fake-db.js";
import { SETTINGS_ROWS, buildTestApp, IDS } from "./helpers.js";

const as = (token) => ({ Authorization: `Bearer ${token}` });
const PAY_ID = "c4000000-0000-4000-8000-000000000001";
const razorpay = () => ({
  createPaymentLink: vi.fn(async () => ({ id: "plink_top", shortUrl: "https://rzp.io/i/top" })),
  verifyWebhook: vi.fn(),
});

/** Service-role fake DB: no earlier unpaid link unless `existing` is given. */
const adminDbFor = (existing = null) =>
  fakeDb((s) => {
    if (s.table === "app_settings") return { data: SETTINGS_ROWS, error: null };
    if (s.table === "payments" && s.op === "select") return { data: existing, error: null };
    return { data: null, error: null };
  });

describe("wallet top-up", () => {
  it("offers amounts and says whether online payment is available", async () => {
    const off = buildTestApp({ userDb: fakeDb(), adminDb: adminDbFor() });
    const a = await request(off.app).get("/v1/wallet/topup-options").set(as("customer-token"));
    expect(a.status).toBe(200);
    expect(a.body).toMatchObject({ enabled: false, minPaise: 5000, maxPaise: 1000000 });
    expect(a.body.presetsPaise).toContain(50000);

    const on = buildTestApp({ userDb: fakeDb(), adminDb: adminDbFor(), razorpay: razorpay() });
    const b = await request(on.app).get("/v1/wallet/topup-options").set(as("customer-token"));
    expect(b.body.enabled).toBe(true);
  });

  it("creates a pay link for the asked amount, owned by the signed-in customer", async () => {
    const rz = razorpay();
    const adminDb = adminDbFor();
    const { app } = buildTestApp({ userDb: fakeDb(), adminDb, razorpay: rz });
    const res = await request(app)
      .post("/v1/wallet/topups")
      .set(as("customer-token"))
      .send({ amountPaise: 50000 });
    expect(res.status).toBe(201);
    expect(res.body.topup).toMatchObject({ url: "https://rzp.io/i/top", amountPaise: 50000 });
    expect(rz.createPaymentLink.mock.calls[0][0]).toMatchObject({
      amountPaise: 50000,
      currency: "INR",
      description: "DEat wallet top-up",
    });
    const insert = adminDb.log.find((s) => s.table === "payments" && s.op === "insert");
    expect(insert.payload).toMatchObject({
      purpose: "topup",
      order_id: null,
      user_id: IDS.customer,
      amount_paise: 50000,
      provider_ref: "plink_top",
    });
  });

  it("reuses an unpaid link of the same amount instead of creating another", async () => {
    const rz = razorpay();
    const existing = {
      id: PAY_ID,
      short_url: "https://rzp.io/i/old",
      expires_at: "2099-01-01T00:00:00Z",
    };
    const { app } = buildTestApp({ userDb: fakeDb(), adminDb: adminDbFor(existing), razorpay: rz });
    const res = await request(app)
      .post("/v1/wallet/topups")
      .set(as("customer-token"))
      .send({ amountPaise: 50000 });
    expect(res.status).toBe(201);
    expect(res.body.topup.url).toBe("https://rzp.io/i/old");
    expect(rz.createPaymentLink).not.toHaveBeenCalled();
  });

  it("refuses bad amounts, extra fields, other roles and a missing token", async () => {
    const { app } = buildTestApp({ userDb: fakeDb(), adminDb: adminDbFor(), razorpay: razorpay() });
    const post = (body, token = "customer-token") =>
      request(app).post("/v1/wallet/topups").set(as(token)).send(body);
    expect((await post({ amountPaise: 4999 })).status).toBe(400); // under Rs 50
    expect((await post({ amountPaise: 1000001 })).status).toBe(400); // over Rs 10,000
    expect((await post({ amountPaise: 100.5 })).status).toBe(400);
    expect((await post({ amountPaise: "5000" })).status).toBe(400);
    expect((await post({ amountPaise: 5000, userId: IDS.admin })).status).toBe(400);
    expect((await post({ amountPaise: 5000 }, "driver-token")).status).toBe(403);
    expect((await request(app).post("/v1/wallet/topups").send({ amountPaise: 5000 })).status).toBe(
      401,
    );
  });

  it("says online payment is unavailable when Razorpay is not configured", async () => {
    const { app } = buildTestApp({ userDb: fakeDb(), adminDb: adminDbFor() });
    const res = await request(app)
      .post("/v1/wallet/topups")
      .set(as("customer-token"))
      .send({ amountPaise: 50000 });
    expect(res.status).toBe(503);
  });

  it("reads one top-up of the caller (own rows only) with the balance", async () => {
    const db = fakeDb((s) => {
      if (s.table === "payments")
        return {
          data: {
            id: PAY_ID,
            status: "paid",
            amount_paise: 50000,
            paid_at: "2026-12-18T10:00:00Z",
            expires_at: "2026-12-18T10:18:00Z",
            purpose: "topup",
          },
          error: null,
        };
      return { data: { balance_paise: 75000 }, error: null };
    });
    const { app } = buildTestApp({ userDb: db, adminDb: adminDbFor() });
    const res = await request(app).get(`/v1/wallet/topups/${PAY_ID}`).set(as("customer-token"));
    expect(res.status).toBe(200);
    expect(res.body.topup).toMatchObject({
      status: "paid",
      amountPaise: 50000,
      balancePaise: 75000,
    });
    expect(db.log[0].filters).toEqual(
      expect.arrayContaining([
        ["user_id", IDS.customer],
        ["purpose", "topup"],
      ]),
    );

    const missing = buildTestApp({ userDb: fakeDb(() => ({ data: null, error: null })) });
    expect(
      (await request(missing.app).get(`/v1/wallet/topups/${PAY_ID}`).set(as("customer-token")))
        .status,
    ).toBe(404);
    expect(
      (await request(missing.app).get("/v1/wallet/topups/not-a-uuid").set(as("customer-token")))
        .status,
    ).toBe(400);
  });
});
