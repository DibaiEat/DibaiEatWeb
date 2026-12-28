import { z } from "zod";
import { phoneE164 } from "../../common/schemas.js";

export const addressParamsSchema = z.strictObject({ addressId: z.uuid() });

const fields = {
  label: z.enum(["home", "work", "college", "other"]),
  contactName: z.string().trim().min(1).max(100),
  contactPhone: phoneE164,
  line1: z.string().trim().min(5).max(200),
  line2: z.string().trim().max(200).nullable(),
  landmark: z.string().trim().max(100).nullable(),
  city: z.string().trim().min(2).max(100),
  pincode: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9 -]{3,10}$/, "Invalid pincode"),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  isDefault: z.boolean(),
};

export const createAddressSchema = z.strictObject({
  contactName: fields.contactName,
  contactPhone: fields.contactPhone,
  line1: fields.line1,
  city: fields.city,
  pincode: fields.pincode,
  latitude: fields.latitude,
  longitude: fields.longitude,
  label: fields.label.optional(),
  line2: fields.line2.optional(),
  landmark: fields.landmark.optional(),
  isDefault: fields.isDefault.optional(),
});

export const updateAddressSchema = z
  .strictObject(fields)
  .partial()
  .refine((o) => Object.keys(o).length > 0, { message: "No fields to update" });
