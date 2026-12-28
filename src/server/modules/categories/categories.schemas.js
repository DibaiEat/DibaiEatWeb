import { z } from "zod";
import { imageFileId, safeText, slug } from "../../common/schemas.js";

export const categoryParamsSchema = z.strictObject({ categoryId: z.uuid() });

const fields = {
  name: safeText(2, 60),
  slug,
  parentId: z.uuid().nullable(),
  sortOrder: z.number().int().min(0).max(10_000),
  isActive: z.boolean(),
  imageFileId,
};

export const createCategorySchema = z.strictObject({
  name: fields.name,
  slug: fields.slug,
  parentId: fields.parentId.optional(),
  sortOrder: fields.sortOrder.optional(),
  imageFileId: fields.imageFileId.optional(),
});

export const updateCategorySchema = z
  .strictObject({
    name: fields.name,
    sortOrder: fields.sortOrder,
    isActive: fields.isActive,
    imageFileId: fields.imageFileId,
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, { message: "No fields to update" });
