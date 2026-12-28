import { z } from "zod";

export const updateProfileSchema = z
  .strictObject({
    fullName: z.string().trim().min(1).max(100).optional(),
    // E.164 format, e.g. +919876543210. Must match the DB check constraint.
    phone: z
      .string()
      .regex(/^\+[1-9]\d{6,14}$/, "Use international format, e.g. +919876543210")
      .nullable()
      .optional(),
    locale: z
      .string()
      .regex(/^[a-z]{2}(-[A-Z]{2})?$/)
      .optional(),
  })
  .refine((o) => Object.keys(o).length > 0, { message: "No fields to update" });
