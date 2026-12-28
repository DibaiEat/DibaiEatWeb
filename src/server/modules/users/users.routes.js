import { Router } from "express";
import { z } from "zod";
import { requireRole } from "../../common/middleware/authenticate.js";
import { keyedLimiter } from "../../common/middleware/rate-limit.js";
import { validate } from "../../common/middleware/validate.js";
import { updateProfileSchema } from "./users.schemas.js";

const deleteAccountSchema = z.strictObject({
  // typed on purpose: a stray tap or a replayed request can never delete an account
  confirm: z.literal("DELETE"),
  forfeitWalletBalance: z.boolean().default(false),
});

const perUser = (name, max, windowMs) =>
  keyedLimiter({ max, windowMs, key: (req) => `${name}:${req.auth.id}` });

/** @param {{ users: ReturnType<typeof import("./users.service.js").createUsersService> }} deps */
export function createUsersRouter({ users }) {
  const router = Router();

  /** GET /v1/me - identity as resolved by the server (role from app_metadata) + own profile. */
  router.get("/", async (req, res) => {
    const { id, email, phone, role } = req.auth;
    const profile = await users.getProfile(req.token, id);
    res.json({ id, email, ...(phone ? { phone } : {}), role, profile });
  });

  /** PATCH /v1/me - update own profile (allowlisted fields only). */
  router.patch("/", validate("body", updateProfileSchema), async (req, res) => {
    const profile = await users.updateProfile(req.token, req.auth.id, req.body);
    res.json({ profile });
  });

  /** GET /v1/me/export - everything stored about the caller (right of access). */
  router.get(
    "/export",
    requireRole("customer"),
    perUser("me-export", 5, 60 * 60_000),
    async (req, res) => {
      res.json(await users.exportData(req.token, req.auth));
    },
  );

  /** POST /v1/me/delete-account - erase the caller's personal data and close the account. */
  router.post(
    "/delete-account",
    requireRole("customer"),
    perUser("me-delete", 5, 60 * 60_000),
    validate("body", deleteAccountSchema),
    async (req, res) => {
      await users.deleteAccount(req.auth, req.body);
      res.status(204).end();
    },
  );

  return router;
}
