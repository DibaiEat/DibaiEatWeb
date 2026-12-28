import { randomUUID } from "node:crypto";
import { notFound } from "../../common/errors/app-error.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { folderFor } from "../../common/images/folders.js";
import { compact } from "../../common/schemas.js";
import { recordAudit } from "../admin/audit.js";

const COLUMNS = "id, parent_id, name, slug, image_url, sort_order, is_active";

const toDto = (c) => ({
  id: c.id,
  parentId: c.parent_id,
  name: c.name,
  slug: c.slug,
  imageUrl: c.image_url,
  sortOrder: c.sort_order,
  isActive: c.is_active,
});

/** Global categories: read via RLS (active only for non-admins), written only by super admin. */
export function createCategoriesService({ admin, getUserClient, imagekit }) {
  return {
    /** Two-level tree: roots with their `children`. */
    async tree(token) {
      const { data, error } = await getUserClient(token)
        .from("categories")
        .select(COLUMNS)
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true })
        .limit(500);
      throwDbError(error);
      const all = (data ?? []).map(toDto);
      const roots = all.filter((c) => !c.parentId).map((c) => ({ ...c, children: [] }));
      const byId = new Map(roots.map((r) => [r.id, r]));
      for (const c of all.filter((c) => c.parentId)) byId.get(c.parentId)?.children.push(c);
      return roots;
    },

    async create(actorId, input) {
      const id = randomUUID();
      const image = input.imageFileId
        ? await imagekit.verifyImage(input.imageFileId, folderFor("category"))
        : null;
      await recordAudit(admin, {
        actorId,
        action: "category.created",
        targetType: "category",
        targetId: id,
        metadata: { slug: input.slug },
      });
      const { data, error } = await admin
        .from("categories")
        .insert({
          id,
          name: input.name,
          slug: input.slug,
          parent_id: input.parentId ?? null,
          sort_order: input.sortOrder ?? 0,
          image_url: image?.url ?? null,
          image_file_id: image?.fileId ?? null,
        })
        .select(COLUMNS)
        .single();
      throwDbError(error);
      return toDto(data);
    },

    async update(actorId, categoryId, input) {
      const patch = compact({
        name: input.name,
        sort_order: input.sortOrder,
        is_active: input.isActive,
      });
      if (input.imageFileId) {
        const image = await imagekit.verifyImage(input.imageFileId, folderFor("category"));
        patch.image_url = image.url;
        patch.image_file_id = image.fileId;
      }
      await recordAudit(admin, {
        actorId,
        action: "category.updated",
        targetType: "category",
        targetId: categoryId,
        metadata: { fields: Object.keys(patch) },
      });
      const { data, error } = await admin
        .from("categories")
        .update(patch)
        .eq("id", categoryId)
        .select(COLUMNS)
        .maybeSingle();
      throwDbError(error);
      if (!data) throw notFound("Category not found");
      return toDto(data);
    },
  };
}
