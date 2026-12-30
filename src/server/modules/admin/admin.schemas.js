import { ROLES } from "#shared";
import { z } from "zod";

export const userIdParamsSchema = z.strictObject({ id: z.uuid() });
export const setRoleSchema = z.strictObject({ role: z.enum(ROLES) });
export const noBodySchema = z.strictObject({});
export const setStatusSchema = z.strictObject({ active: z.boolean() });
