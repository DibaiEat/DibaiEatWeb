import { validHours } from "#shared";
import { z } from "zod";
import { email, imageFileId, paise, phoneE164, slug } from "../../common/schemas.js";

const cuisines = z.array(z.string().trim().min(2).max(30)).max(10);
const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);

export const restaurantParamsSchema = z.strictObject({ restaurantId: z.uuid() });
export const staffParamsSchema = z.strictObject({ restaurantId: z.uuid(), userId: z.uuid() });

/** Super admin onboards a restaurant and its owner in one step. */
export const createRestaurantSchema = z.strictObject({
  ownerEmail: email,
  name: z.string().trim().min(2).max(100),
  slug,
  description: z.string().trim().max(1000).optional(),
  phone: phoneE164.optional(),
  addressLine: z.string().trim().min(5).max(250),
  city: z.string().trim().min(2).max(100),
  latitude,
  longitude,
  cuisines: cuisines.optional(),
  minOrderPaise: paise.optional(),
  avgPrepMinutes: z.number().int().min(1).max(240).optional(),
});

/** What staff may edit. status/slug are server-only; there is no way to send them here. */
export const updateRestaurantSchema = z
  .strictObject({
    name: z.string().trim().min(2).max(100),
    description: z.string().trim().max(1000).nullable(),
    phone: phoneE164.nullable(),
    addressLine: z.string().trim().min(5).max(250),
    city: z.string().trim().min(2).max(100),
    latitude,
    longitude,
    cuisines,
    minOrderPaise: paise,
    avgPrepMinutes: z.number().int().min(1).max(240),
    isOpen: z.boolean(),
    // 7 days, Sunday first; null = no fixed hours, opened and closed by hand
    openingHours: z
      .array(z.union([z.null(), z.tuple([z.string(), z.string()])]))
      .length(7)
      .refine(validHours, { message: "Times must look like 09:00" })
      .nullable(),
    logoFileId: imageFileId,
    coverFileId: imageFileId,
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, { message: "No fields to update" });

export const setRestaurantStatusSchema = z.strictObject({
  status: z.enum(["pending", "active", "suspended"]),
});

export const addStaffSchema = z.strictObject({ email });
