import { notFound } from "../../common/errors/app-error.js";
import { fetchAll } from "../../common/db/fetch-all.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { folderFor } from "../../common/images/folders.js";
import { compact, csvSafe } from "../../common/schemas.js";
import { importRowSchema } from "./menu.schemas.js";
import { nutritionPatch, toNutrition } from "./nutrition.js";

const ITEM_COLUMNS =
  "id, restaurant_id, category_id, name, description, price_paise, mrp_paise, image_url, is_veg, is_available, is_active, stock_qty, low_stock_threshold, sort_order, rating_avg, rating_count";
const VARIANT_COLUMNS = "id, name, price_paise, is_default, is_available, sort_order";
const ADDON_COLUMNS = "id, name, price_paise, max_qty, is_available, sort_order";
const WITH_CHILDREN = `${ITEM_COLUMNS}, item_variants(${VARIANT_COLUMNS}), item_addons(${ADDON_COLUMNS})`;

const bySort = (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);

const toVariant = (v) => ({
  id: v.id,
  name: v.name,
  pricePaise: v.price_paise,
  isDefault: v.is_default,
  isAvailable: v.is_available,
  sortOrder: v.sort_order,
});
const toAddon = (a) => ({
  id: a.id,
  name: a.name,
  pricePaise: a.price_paise,
  maxQty: a.max_qty,
  isAvailable: a.is_available,
  sortOrder: a.sort_order,
});
const toItem = (i) => ({
  id: i.id,
  restaurantId: i.restaurant_id,
  categoryId: i.category_id,
  name: i.name,
  description: i.description,
  pricePaise: i.price_paise,
  mrpPaise: i.mrp_paise ?? null,
  imageUrl: i.image_url,
  isVeg: i.is_veg,
  isAvailable: i.is_available,
  isActive: i.is_active,
  stockQty: i.stock_qty,
  lowStockThreshold: i.low_stock_threshold,
  sortOrder: i.sort_order,
  rating: i.rating_avg === null || i.rating_avg === undefined ? null : Number(i.rating_avg),
  ratingCount: i.rating_count ?? 0,
  nutrition: toNutrition(i),
  variants: (i.item_variants ?? []).map(toVariant).sort(bySort),
  addons: (i.item_addons ?? []).map(toAddon).sort(bySort),
});

/**
 * Menu management. Every query runs through a USER-scoped client, so RLS
 * (`can_manage_restaurant`) is what actually allows or denies a write. `access.assertStaff`
 * only runs first where an external call (ImageKit) would otherwise happen before RLS.
 */
export function createMenuService({ getUserClient, imagekit, access, nutrition }) {
  /** The columns for `input.nutrition`, or nothing when it was not sent. */
  async function nutritionOf(input) {
    if (input.nutrition === undefined) return {};
    await nutrition.assertEnabled();
    return nutritionPatch(input.nutrition);
  }

  async function requireItem(client, restaurantId, itemId) {
    const { data, error } = await client
      .from("menu_items")
      .select("id")
      .eq("id", itemId)
      .eq("restaurant_id", restaurantId)
      .maybeSingle();
    throwDbError(error);
    if (!data) throw notFound("Item not found");
  }

  async function resolveImage(fileId, restaurantId) {
    return imagekit.verifyImage(fileId, folderFor("menu_item", restaurantId));
  }

  return {
    /** Full menu with variants + add-ons. RLS: customers see active items of active restaurants only. */
    async listMenu(token, restaurantId) {
      const { data, error } = await getUserClient(token)
        .from("menu_items")
        .select(await nutrition.columns(WITH_CHILDREN))
        .eq("restaurant_id", restaurantId)
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true })
        .limit(1000);
      throwDbError(error);
      return (data ?? []).map(toItem);
    },

    async createItem(token, user, restaurantId, input) {
      await access.assertStaff(user, restaurantId);
      const stated = await nutritionOf(input);
      const image = input.imageFileId ? await resolveImage(input.imageFileId, restaurantId) : null;
      const { data, error } = await getUserClient(token)
        .from("menu_items")
        .insert({
          restaurant_id: restaurantId,
          category_id: input.categoryId ?? null,
          name: input.name,
          description: input.description ?? null,
          price_paise: input.pricePaise,
          mrp_paise: input.mrpPaise ?? null,
          is_veg: input.isVeg ?? true,
          is_available: input.isAvailable ?? true,
          stock_qty: input.stockQty ?? null,
          low_stock_threshold: input.lowStockThreshold ?? null,
          sort_order: input.sortOrder ?? 0,
          image_url: image?.url ?? null,
          image_file_id: image?.fileId ?? null,
          ...stated,
        })
        .select(await nutrition.columns(ITEM_COLUMNS))
        .single();
      throwDbError(error);
      return toItem(data);
    },

    async updateItem(token, user, restaurantId, itemId, input) {
      await access.assertStaff(user, restaurantId);
      const patch = compact({
        category_id: input.categoryId,
        name: input.name,
        description: input.description,
        price_paise: input.pricePaise,
        mrp_paise: input.mrpPaise,
        is_veg: input.isVeg,
        is_available: input.isAvailable,
        is_active: input.isActive,
        stock_qty: input.stockQty,
        low_stock_threshold: input.lowStockThreshold,
        sort_order: input.sortOrder,
      });
      Object.assign(patch, await nutritionOf(input));
      if (input.imageFileId) {
        const image = await resolveImage(input.imageFileId, restaurantId);
        patch.image_url = image.url;
        patch.image_file_id = image.fileId;
      }
      const { data, error } = await getUserClient(token)
        .from("menu_items")
        .update(patch)
        .eq("id", itemId)
        .eq("restaurant_id", restaurantId)
        .select(await nutrition.columns(ITEM_COLUMNS))
        .maybeSingle();
      throwDbError(error);
      if (!data) throw notFound("Item not found");
      return toItem(data);
    },

    /** Soft delete: keeps history for past orders. */
    async deleteItem(token, restaurantId, itemId) {
      const { data, error } = await getUserClient(token)
        .from("menu_items")
        .update({ is_active: false })
        .eq("id", itemId)
        .eq("restaurant_id", restaurantId)
        .select("id")
        .maybeSingle();
      throwDbError(error);
      if (!data) throw notFound("Item not found");
    },

    // ---- variants -------------------------------------------------------------------------
    async createVariant(token, restaurantId, itemId, input) {
      const client = getUserClient(token);
      await requireItem(client, restaurantId, itemId);
      if (input.isDefault) await clearDefault(client, itemId);
      const { data, error } = await client
        .from("item_variants")
        .insert({
          item_id: itemId,
          name: input.name,
          price_paise: input.pricePaise,
          is_default: input.isDefault ?? false,
          is_available: input.isAvailable ?? true,
          sort_order: input.sortOrder ?? 0,
        })
        .select(VARIANT_COLUMNS)
        .single();
      throwDbError(error);
      return toVariant(data);
    },

    async updateVariant(token, restaurantId, itemId, variantId, input) {
      const client = getUserClient(token);
      await requireItem(client, restaurantId, itemId);
      if (input.isDefault) await clearDefault(client, itemId);
      const { data, error } = await client
        .from("item_variants")
        .update(
          compact({
            name: input.name,
            price_paise: input.pricePaise,
            is_default: input.isDefault,
            is_available: input.isAvailable,
            sort_order: input.sortOrder,
          }),
        )
        .eq("id", variantId)
        .eq("item_id", itemId)
        .select(VARIANT_COLUMNS)
        .maybeSingle();
      throwDbError(error);
      if (!data) throw notFound("Variant not found");
      return toVariant(data);
    },

    async deleteVariant(token, restaurantId, itemId, variantId) {
      const client = getUserClient(token);
      await requireItem(client, restaurantId, itemId);
      const { data, error } = await client
        .from("item_variants")
        .delete()
        .eq("id", variantId)
        .eq("item_id", itemId)
        .select("id")
        .maybeSingle();
      throwDbError(error);
      if (!data) throw notFound("Variant not found");
    },

    // ---- add-ons (extra ingredients) -------------------------------------------------------
    async createAddon(token, restaurantId, itemId, input) {
      const client = getUserClient(token);
      await requireItem(client, restaurantId, itemId);
      const { data, error } = await client
        .from("item_addons")
        .insert({
          item_id: itemId,
          name: input.name,
          price_paise: input.pricePaise,
          max_qty: input.maxQty ?? 1,
          is_available: input.isAvailable ?? true,
          sort_order: input.sortOrder ?? 0,
        })
        .select(ADDON_COLUMNS)
        .single();
      throwDbError(error);
      return toAddon(data);
    },

    async updateAddon(token, restaurantId, itemId, addonId, input) {
      const client = getUserClient(token);
      await requireItem(client, restaurantId, itemId);
      const { data, error } = await client
        .from("item_addons")
        .update(
          compact({
            name: input.name,
            price_paise: input.pricePaise,
            max_qty: input.maxQty,
            is_available: input.isAvailable,
            sort_order: input.sortOrder,
          }),
        )
        .eq("id", addonId)
        .eq("item_id", itemId)
        .select(ADDON_COLUMNS)
        .maybeSingle();
      throwDbError(error);
      if (!data) throw notFound("Add-on not found");
      return toAddon(data);
    },

    async deleteAddon(token, restaurantId, itemId, addonId) {
      const client = getUserClient(token);
      await requireItem(client, restaurantId, itemId);
      const { data, error } = await client
        .from("item_addons")
        .delete()
        .eq("id", addonId)
        .eq("item_id", itemId)
        .select("id")
        .maybeSingle();
      throwDbError(error);
      if (!data) throw notFound("Add-on not found");
    },

    // ---- bulk import / export --------------------------------------------------------------
    /**
     * Rows are validated one by one: bad rows are reported, good rows are inserted in a single
     * statement. Formula-looking text (= + - @) is rejected by the schema.
     */
    async importItems(token, user, restaurantId, rawRows) {
      await access.assertStaff(user, restaurantId);
      const client = getUserClient(token);

      const { data: cats, error: catError } = await client
        .from("categories")
        .select("id, name")
        .limit(500);
      throwDbError(catError);
      const categoryByName = new Map((cats ?? []).map((c) => [c.name.toLowerCase(), c.id]));

      const existing = await fetchAll(() =>
        client
          .from("menu_items")
          .select("name")
          .eq("restaurant_id", restaurantId)
          .eq("is_active", true)
          .order("id"),
      );
      const withNutrition = await nutrition.enabled();
      const seen = new Set(existing.map((e) => e.name.toLowerCase()));

      const errors = [];
      const valid = [];
      rawRows.forEach((raw, index) => {
        const row = index + 1;
        const parsed = importRowSchema.safeParse(raw);
        if (!parsed.success) {
          const message = parsed.error.issues
            .map((i) => `${i.path.join(".") || "row"}: ${i.message}`)
            .join("; ");
          errors.push({ row, error: message });
          return;
        }
        const r = parsed.data;
        if (r.nutrition && !withNutrition) {
          errors.push({ row, error: "Nutrition is not available yet" });
          return;
        }
        const key = r.name.toLowerCase();
        if (seen.has(key)) {
          errors.push({ row, error: "Duplicate item name" });
          return;
        }
        let categoryId = null;
        if (r.category) {
          categoryId = categoryByName.get(r.category.toLowerCase()) ?? null;
          if (!categoryId) {
            errors.push({ row, error: "Unknown category" });
            return;
          }
        }
        seen.add(key);
        valid.push({
          restaurant_id: restaurantId,
          category_id: categoryId,
          name: r.name,
          description: r.description ?? null,
          price_paise: r.pricePaise,
          is_veg: r.isVeg ?? true,
          is_available: r.isAvailable ?? true,
          stock_qty: r.stockQty ?? null,
          // every row of one insert needs the same columns
          ...(withNutrition ? nutritionPatch(r.nutrition) : {}),
        });
      });

      if (valid.length > 0) {
        const { error } = await client.from("menu_items").insert(valid);
        throwDbError(error);
      }
      return { created: valid.length, errors };
    },

    /** Rows for an Excel/CSV export. Text cells are neutralized against formula injection. */
    async exportItems(token, user, restaurantId) {
      await access.assertStaff(user, restaurantId);
      const columns = await nutrition.columns(
        "name, description, price_paise, is_veg, is_available, stock_qty, categories(name)",
      );
      const data = await fetchAll(() =>
        getUserClient(token)
          .from("menu_items")
          .select(columns)
          .eq("restaurant_id", restaurantId)
          .eq("is_active", true)
          .order("name", { ascending: true })
          .order("id"),
      );
      return data.map((i) => ({
        name: csvSafe(i.name),
        description: csvSafe(i.description),
        category: csvSafe(i.categories?.name ?? null),
        pricePaise: i.price_paise,
        isVeg: i.is_veg,
        isAvailable: i.is_available,
        stockQty: i.stock_qty,
        nutrition: toNutrition(i),
      }));
    },
  };

  async function clearDefault(client, itemId) {
    const { error } = await client
      .from("item_variants")
      .update({ is_default: false })
      .eq("item_id", itemId)
      .eq("is_default", true);
    throwDbError(error);
  }
}
