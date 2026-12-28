import { z } from "zod";
import { IMAGE_PURPOSES } from "../../common/images/folders.js";

export const signUploadSchema = z
  .strictObject({
    purpose: z.enum(Object.keys(IMAGE_PURPOSES)),
    restaurantId: z.uuid().optional(),
  })
  .superRefine((v, ctx) => {
    const scope = IMAGE_PURPOSES[v.purpose].scope;
    if (scope === "restaurant" && !v.restaurantId) {
      ctx.addIssue({ code: "custom", path: ["restaurantId"], message: "restaurantId is required" });
    }
    if (scope === "admin" && v.restaurantId) {
      ctx.addIssue({
        code: "custom",
        path: ["restaurantId"],
        message: "Not allowed for this purpose",
      });
    }
  });
