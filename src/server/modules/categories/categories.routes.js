import { Router } from "express";
import { validate } from "../../common/middleware/validate.js";
import {
  categoryParamsSchema,
  createCategorySchema,
  updateCategorySchema,
} from "./categories.schemas.js";

/** Mounted at /v1/categories (any signed-in user). */
export function createCategoriesRouter({ categories }) {
  const router = Router();
  router.get("/", async (req, res) => {
    res.json({ categories: await categories.tree(req.token) });
  });
  return router;
}

/** Mounted at /v1/admin/categories behind requireSuperAdmin. */
export function createAdminCategoriesRouter({ categories }) {
  const router = Router();

  router.post("/", validate("body", createCategorySchema), async (req, res) => {
    res.status(201).json({ category: await categories.create(req.auth.id, req.body) });
  });

  router.patch(
    "/:categoryId",
    validate("params", categoryParamsSchema),
    validate("body", updateCategorySchema),
    async (req, res) => {
      res.json({
        category: await categories.update(req.auth.id, req.params.categoryId, req.body),
      });
    },
  );

  return router;
}
