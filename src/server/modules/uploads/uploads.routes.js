import { Router } from "express";
import { forbidden } from "../../common/errors/app-error.js";
import { folderFor, IMAGE_PURPOSES } from "../../common/images/folders.js";
import { keyedLimiter } from "../../common/middleware/rate-limit.js";
import { requireStaff } from "../../common/middleware/roles.js";
import { validate } from "../../common/middleware/validate.js";
import { MAX_IMAGE_BYTES, UPLOAD_TRANSFORMATION } from "../../infra/imagekit/imagekit.js";
import { signUploadSchema } from "./uploads.schemas.js";

/**
 * @param {{
 *   imagekit: ReturnType<typeof import("../../infra/imagekit/imagekit.js").createImageKit>,
 *   access: ReturnType<typeof import("../../common/services/restaurant-access.js").createRestaurantAccess>
 * }} deps
 */
export function createUploadsRouter({ imagekit, access }) {
  const router = Router();

  /**
   * POST /v1/uploads/auth - short-lived signed params for ONE upload. The caller must be allowed
   * to manage the target restaurant (or be super admin for categories/banners). After uploading,
   * the client sends only the returned `fileId` to the API, which verifies the file itself.
   */
  router.post(
    "/auth",
    requireStaff,
    keyedLimiter({ max: 100, key: (req) => `upload:${req.auth.id}` }),
    validate("body", signUploadSchema),
    async (req, res) => {
      const { purpose, restaurantId } = req.body;
      if (IMAGE_PURPOSES[purpose].scope === "admin") {
        if (req.auth.role !== "super_admin") throw forbidden();
      } else {
        await access.assertStaff(req.auth, restaurantId);
      }
      res.json({
        ...imagekit.authParams(),
        folder: folderFor(purpose, restaurantId).replace(/\/$/, ""),
        useUniqueFileName: true,
        transformation: UPLOAD_TRANSFORMATION,
        maxBytes: MAX_IMAGE_BYTES,
        allowedTypes: ["image/jpeg", "image/png", "image/webp"],
      });
    },
  );

  return router;
}
