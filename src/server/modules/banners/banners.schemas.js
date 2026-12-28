import { z } from "zod";
import { imageFileId, safeText } from "../../common/schemas.js";

export const bannerParamsSchema = z.strictObject({ bannerId: z.uuid() });

const when = z.iso.datetime({ offset: true });

const base = {
  title: safeText(1, 80),
  linkType: z.enum(["none", "restaurant", "category"]),
  linkId: z.uuid().nullable(),
  sortOrder: z.number().int().min(0).max(10_000),
  startsAt: when.nullable(),
  endsAt: when.nullable(),
  isActive: z.boolean(),
  // Optional offer words; null clears one. Plain text only (safeText strips control characters).
  badge: safeText(1, 40).nullable(),
  headline: safeText(1, 40).nullable(),
  subtitle: safeText(1, 80).nullable(),
  ctaLabel: safeText(1, 20).nullable(),
};

const linkRule = (v, ctx) => {
  if (v.linkType && v.linkType !== "none" && !v.linkId) {
    ctx.addIssue({ code: "custom", path: ["linkId"], message: "linkId is required" });
  }
  if (v.startsAt && v.endsAt && new Date(v.endsAt) <= new Date(v.startsAt)) {
    ctx.addIssue({ code: "custom", path: ["endsAt"], message: "endsAt must be after startsAt" });
  }
};

export const createBannerSchema = z
  .strictObject({
    title: base.title,
    imageFileId,
    linkType: base.linkType.default("none"),
    linkId: base.linkId.optional(),
    sortOrder: base.sortOrder.optional(),
    startsAt: base.startsAt.optional(),
    endsAt: base.endsAt.optional(),
    badge: base.badge.optional(),
    headline: base.headline.optional(),
    subtitle: base.subtitle.optional(),
    ctaLabel: base.ctaLabel.optional(),
  })
  .superRefine(linkRule);

export const updateBannerSchema = z
  .strictObject({ ...base, imageFileId })
  .partial()
  .superRefine(linkRule)
  .refine((o) => Object.keys(o).length > 0, { message: "No fields to update" });
