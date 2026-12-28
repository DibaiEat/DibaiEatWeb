import { randomUUID } from "node:crypto";
import { notFound } from "../../common/errors/app-error.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { folderFor } from "../../common/images/folders.js";
import { compact } from "../../common/schemas.js";
import { recordAudit } from "../admin/audit.js";

const COLUMNS =
  "id, title, image_url, link_type, link_id, sort_order, starts_at, ends_at, is_active, badge, headline, subtitle, cta_label";

const toDto = (b) => ({
  id: b.id,
  title: b.title,
  imageUrl: b.image_url,
  linkType: b.link_type,
  linkId: b.link_id,
  sortOrder: b.sort_order,
  startsAt: b.starts_at,
  endsAt: b.ends_at,
  isActive: b.is_active,
  badge: b.badge,
  headline: b.headline,
  subtitle: b.subtitle,
  ctaLabel: b.cta_label,
});

/** Banners: RLS limits non-admins to active, in-window banners. Writes are super-admin only. */
export function createBannersService({ admin, getUserClient, imagekit }) {
  return {
    async list(token) {
      const { data, error } = await getUserClient(token)
        .from("banners")
        .select(COLUMNS)
        .order("sort_order", { ascending: true })
        .limit(50);
      throwDbError(error);
      return (data ?? []).map(toDto);
    },

    async create(actorId, input) {
      const id = randomUUID();
      const image = await imagekit.verifyImage(input.imageFileId, folderFor("banner"));
      await recordAudit(admin, {
        actorId,
        action: "banner.created",
        targetType: "banner",
        targetId: id,
      });
      const { data, error } = await admin
        .from("banners")
        .insert({
          id,
          title: input.title,
          image_url: image.url,
          image_file_id: image.fileId,
          link_type: input.linkType,
          link_id: input.linkType === "none" ? null : (input.linkId ?? null),
          sort_order: input.sortOrder ?? 0,
          starts_at: input.startsAt ?? null,
          ends_at: input.endsAt ?? null,
          badge: input.badge ?? null,
          headline: input.headline ?? null,
          subtitle: input.subtitle ?? null,
          cta_label: input.ctaLabel ?? null,
        })
        .select(COLUMNS)
        .single();
      throwDbError(error);
      return toDto(data);
    },

    async update(actorId, bannerId, input) {
      const patch = compact({
        title: input.title,
        link_type: input.linkType,
        link_id: input.linkType === "none" ? null : input.linkId,
        sort_order: input.sortOrder,
        starts_at: input.startsAt,
        ends_at: input.endsAt,
        is_active: input.isActive,
        badge: input.badge,
        headline: input.headline,
        subtitle: input.subtitle,
        cta_label: input.ctaLabel,
      });
      if (input.imageFileId) {
        const image = await imagekit.verifyImage(input.imageFileId, folderFor("banner"));
        patch.image_url = image.url;
        patch.image_file_id = image.fileId;
      }
      await recordAudit(admin, {
        actorId,
        action: "banner.updated",
        targetType: "banner",
        targetId: bannerId,
        metadata: { fields: Object.keys(patch) },
      });
      const { data, error } = await admin
        .from("banners")
        .update(patch)
        .eq("id", bannerId)
        .select(COLUMNS)
        .maybeSingle();
      throwDbError(error);
      if (!data) throw notFound("Banner not found");
      return toDto(data);
    },

    async remove(actorId, bannerId) {
      await recordAudit(admin, {
        actorId,
        action: "banner.deleted",
        targetType: "banner",
        targetId: bannerId,
      });
      const { error } = await admin.from("banners").delete().eq("id", bannerId);
      throwDbError(error);
    },
  };
}
