import { Router } from "express";
import { strictLimiter } from "../../common/middleware/rate-limit.js";
import { validate } from "../../common/middleware/validate.js";
import {
  noBodySchema,
  setRoleSchema,
  setStatusSchema,
  userIdParamsSchema,
} from "./admin.schemas.js";

/**
 * Mounted behind requireAuth + requireRole("super_admin") in app.js.
 * @param {{ admins: ReturnType<typeof import("./admin.service.js").createAdminService> }} deps
 */
export function createAdminRouter({ admins }) {
  const router = Router();

  router.put(
    "/users/:id/role",
    validate("params", userIdParamsSchema),
    validate("body", setRoleSchema),
    async (req, res) => {
      res.json(await admins.setRole(req.auth.id, req.params.id, req.body.role));
    },
  );

  router.put(
    "/users/:id/status",
    validate("params", userIdParamsSchema),
    validate("body", setStatusSchema),
    async (req, res) => {
      res.json(await admins.setActive(req.auth.id, req.params.id, req.body.active));
    },
  );

  router.post(
    "/users/:id/password",
    strictLimiter(60),
    validate("params", userIdParamsSchema),
    validate("body", noBodySchema),
    async (req, res) => {
      res.json(await admins.makePassword(req.auth.id, req.params.id));
    },
  );

  return router;
}
