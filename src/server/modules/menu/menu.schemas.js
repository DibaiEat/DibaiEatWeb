import { z } from "zod";
import { imageFileId, paise, safeText } from "../../common/schemas.js";
import { nutritionSchema } from "./nutrition.js";

export const MAX_IMPORT_ROWS = 300;

export const menuParamsSchema = z.strictObject({ restaurantId: z.uuid() });
export const itemParamsSchema = z.strictObject({ restaurantId: z.uuid(), itemId: z.uuid() });
export const variantParamsSchema = z.strictObject({
  restaurantId: z.uuid(),
  itemId: z.uuid(),
  variantId: z.uuid(),
});
export const addonParamsSchema = z.strictObject({
  restaurantId: z.uuid(),
  itemId: z.uuid(),
  addonId: z.uuid(),
});

const stock = z.number().int().min(0).max(100_000);
const sortOrder = z.number().int().min(0).max(10_000);
const nonEmpty = (obj) => Object.keys(obj).length > 0;

// Allowlisted fields only: restaurantId / id can never be set by a client.
const itemFields = {
  name: safeText(2, 120),
  description: safeText(1, 1000).nullable(),
  categoryId: z.uuid().nullable(),
  pricePaise: paise,
  mrpPaise: paise.nullable(), // the crossed-out "original" price (display only), null = none
  isVeg: z.boolean(),
  isAvailable: z.boolean(),
  isActive: z.boolean(),
  stockQty: stock.nullable(), // null = unlimited
  lowStockThreshold: stock.nullable(),
  sortOrder,
  imageFileId,
  nutrition: nutritionSchema,
};

export const createItemSchema = z.strictObject({
  name: itemFields.name,
  pricePaise: itemFields.pricePaise,
  mrpPaise: itemFields.mrpPaise.optional(),
  description: itemFields.description.optional(),
  categoryId: itemFields.categoryId.optional(),
  isVeg: itemFields.isVeg.optional(),
  isAvailable: itemFields.isAvailable.optional(),
  stockQty: itemFields.stockQty.optional(),
  lowStockThreshold: itemFields.lowStockThreshold.optional(),
  sortOrder: itemFields.sortOrder.optional(),
  imageFileId: itemFields.imageFileId.optional(),
  nutrition: itemFields.nutrition.optional(),
});

export const updateItemSchema = z
  .strictObject(itemFields)
  .partial()
  .refine(nonEmpty, { message: "No fields to update" });

const variantFields = {
  name: safeText(1, 60),
  pricePaise: paise,
  isDefault: z.boolean(),
  isAvailable: z.boolean(),
  sortOrder,
};
export const createVariantSchema = z.strictObject({
  name: variantFields.name,
  pricePaise: variantFields.pricePaise,
  isDefault: variantFields.isDefault.optional(),
  isAvailable: variantFields.isAvailable.optional(),
  sortOrder: variantFields.sortOrder.optional(),
});
export const updateVariantSchema = z
  .strictObject(variantFields)
  .partial()
  .refine(nonEmpty, { message: "No fields to update" });

const addonFields = {
  name: safeText(1, 60),
  pricePaise: paise,
  maxQty: z.number().int().min(1).max(10),
  isAvailable: z.boolean(),
  sortOrder,
};
export const createAddonSchema = z.strictObject({
  name: addonFields.name,
  pricePaise: addonFields.pricePaise,
  maxQty: addonFields.maxQty.optional(),
  isAvailable: addonFields.isAvailable.optional(),
  sortOrder: addonFields.sortOrder.optional(),
});
export const updateAddonSchema = z
  .strictObject(addonFields)
  .partial()
  .refine(nonEmpty, { message: "No fields to update" });

/** Bulk import: the admin UI parses the Excel file in the browser and sends JSON rows. */
export const importBodySchema = z.strictObject({
  rows: z.array(z.unknown()).min(1).max(MAX_IMPORT_ROWS),
});

export const importRowSchema = z.strictObject({
  name: itemFields.name,
  pricePaise: itemFields.pricePaise,
  description: safeText(1, 1000).optional(),
  category: safeText(2, 60).optional(),
  isVeg: z.boolean().optional(),
  isAvailable: z.boolean().optional(),
  stockQty: stock.nullable().optional(),
  nutrition: nutritionSchema.optional(),
});
