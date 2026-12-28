import { Router } from "express";
import { validate } from "../../common/middleware/validate.js";
import { bannerParamsSchema, createBannerSchema, updateBannerSchema } from "./banners.schemas.js";

/** Mounted at /v1/banners (any signed-in user). */
export function createBannersRouter({ banners }) {
  const router = Router();
  router.get("/", async (req, res) => {
    res.json({ banners: await banners.list(req.token) });
  });
  return router;
}

/** Mounted at /v1/admin/banners behind requireSuperAdmin. */
export function createAdminBannersRouter({ banners }) {
  const router = Router();

  router.post("/", validate("body", createBannerSchema), async (req, res) => {
    res.status(201).json({ banner: await banners.create(req.auth.id, req.body) });
  });

  router.patch(
    "/:bannerId",
    validate("params", bannerParamsSchema),
    validate("body", updateBannerSchema),
    async (req, res) => {
      res.json({ banner: await banners.update(req.auth.id, req.params.bannerId, req.body) });
    },
  );

  router.delete("/:bannerId", validate("params", bannerParamsSchema), async (req, res) => {
    await banners.remove(req.auth.id, req.params.bannerId);
    res.status(204).end();
  });

  return router;
}
