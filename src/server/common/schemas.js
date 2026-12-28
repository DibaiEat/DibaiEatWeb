import { z } from "zod";

/** Integer money in paise, 0 to 1 lakh rupees. */
export const paise = z.number().int().min(0).max(10_000_000);

/** ImageKit fileId (24 hex chars). The server turns it into a verified URL. */
export const imageFileId = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid image id");

export const uuid = z.uuid();

export const slug = z
  .string()
  .max(80)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens");

export const phoneE164 = z.string().regex(/^\+[1-9]\d{6,14}$/, "Use international format");

export const email = z.string().trim().toLowerCase().max(254).pipe(z.email());

/**
 * Text that cannot be interpreted as a spreadsheet formula when exported to Excel/CSV
 * (cells starting with = + - @ or control chars). Blocks CSV/formula injection at the source.
 */
export const safeText = (min, max) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((s) => !/^[=+\-@\t\r]/.test(s), "Text cannot start with = + - @");

/** Prefixes dangerous cells so spreadsheets show them as plain text (defence in depth on export). */
export function csvSafe(value) {
  if (typeof value !== "string") return value;
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

/** Removes keys whose value is `undefined` (so partial updates only touch provided fields). */
export function compact(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}
