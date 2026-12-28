import { z } from "zod";
import { email } from "../../common/schemas.js";

const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);
const reason = z.string().trim().min(2).max(200);

export const offerParamsSchema = z.strictObject({ offerId: z.uuid() });
export const orderParamsSchema = z.strictObject({ orderId: z.uuid() });
export const userParamsSchema = z.strictObject({ userId: z.uuid() });

export const onlineSchema = z
  .strictObject({
    online: z.boolean(),
    latitude: latitude.optional(),
    longitude: longitude.optional(),
  })
  .refine((b) => !b.online || (b.latitude !== undefined && b.longitude !== undefined), {
    message: "Your current location is required to go online",
    path: ["latitude"],
  });

export const locationSchema = z.strictObject({ latitude, longitude });

// Rejecting needs a reason (the spec asks drivers to pick one).
export const respondSchema = z
  .strictObject({ accept: z.boolean(), reason: reason.optional() })
  .refine((b) => b.accept || b.reason, { message: "A reason is required", path: ["reason"] });

export const deliverSchema = z.strictObject({
  code: z.string().regex(/^\d{4}$/, "Enter the 4-digit code"),
});
export const releaseSchema = z.strictObject({ reason });

export const historyQuerySchema = z.strictObject({
  before: z.iso.datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

// ---- admin ----
export const createDriverSchema = z.strictObject({
  email,
  fullName: z.string().trim().min(1).max(100).optional(),
  vehicleType: z.enum(["bike", "scooter", "bicycle", "car"]),
  vehicleNumber: z.string().trim().min(3).max(20).optional(),
});
export const updateDriverSchema = z
  .strictObject({
    vehicleType: z.enum(["bike", "scooter", "bicycle", "car"]).optional(),
    vehicleNumber: z.string().trim().min(3).max(20).nullable().optional(),
  })
  .refine((b) => Object.keys(b).length > 0, { message: "Nothing to change" });
export const receiveCashSchema = z.strictObject({
  amountPaise: z.number().int().min(1).max(100_000_000),
  note: z.string().trim().min(1).max(200).optional(),
});
export const driverStatusSchema = z.strictObject({ status: z.enum(["approved", "suspended"]) });
