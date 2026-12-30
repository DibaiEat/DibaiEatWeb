import { randomUUID } from "node:crypto";
import { AppError, badRequest, notFound } from "../../common/errors/app-error.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { folderFor } from "../../common/images/folders.js";
import { provisionStaffUser, releaseManager } from "../../common/services/provision-user.js";
import { compact } from "../../common/schemas.js";
import { recordAudit } from "../admin/audit.js";

export const RESTAURANT_COLUMNS =
  "id, name, slug, description, phone, address_line, city, latitude, longitude, logo_url, cover_url, cuisines, min_order_paise, avg_prep_minutes, is_open, opening_hours, status, rating_avg, rating_count";
const COLUMNS = RESTAURANT_COLUMNS;

export const toRestaurantDto = (r) => ({
  id: r.id,
  name: r.name,
  slug: r.slug,
  description: r.description,
  phone: r.phone,
  addressLine: r.address_line,
  city: r.city,
  latitude: r.latitude,
  longitude: r.longitude,
  logoUrl: r.logo_url,
  coverUrl: r.cover_url,
  cuisines: r.cuisines,
  minOrderPaise: r.min_order_paise,
  avgPrepMinutes: r.avg_prep_minutes,
  isOpen: r.is_open,
  openingHours: r.opening_hours ?? null,
  status: r.status,
  rating: r.rating_avg === null || r.rating_avg === undefined ? null : Number(r.rating_avg),
  ratingCount: r.rating_count ?? 0,
});

/**
 * Reads and staff edits go through a USER-scoped client (RLS is the authority). Creating a
 * restaurant, changing its status and managing staff are server-only and use the service role
 * after explicit authorization checks, each with an audit record written first.
 */
export function createRestaurantsService({ admin, getUserClient, imagekit, access }) {
  return {
    async listMine(token, user) {
      const client = getUserClient(token);
      if (user.role === "super_admin") {
        const { data, error } = await client
          .from("restaurants")
          .select(COLUMNS)
          .order("created_at", { ascending: false })
          .limit(200);
        throwDbError(error);
        return (data ?? []).map(toRestaurantDto);
      }
      const { data, error } = await client
        .from("restaurant_staff")
        .select(`staff_role, restaurants(${COLUMNS})`)
        .eq("user_id", user.id);
      throwDbError(error);
      return (data ?? [])
        .filter((row) => row.restaurants)
        .map((row) => ({ ...toRestaurantDto(row.restaurants), staffRole: row.staff_role }));
    },

    async get(token, restaurantId) {
      const { data, error } = await getUserClient(token)
        .from("restaurants")
        .select(COLUMNS)
        .eq("id", restaurantId)
        .maybeSingle();
      throwDbError(error);
      if (!data) throw notFound("Restaurant not found");
      return toRestaurantDto(data);
    },

    async update(token, user, restaurantId, input) {
      await access.assertStaff(user, restaurantId); // before any image call
      const patch = compact({
        name: input.name,
        description: input.description,
        phone: input.phone,
        address_line: input.addressLine,
        city: input.city,
        latitude: input.latitude,
        longitude: input.longitude,
        cuisines: input.cuisines,
        min_order_paise: input.minOrderPaise,
        avg_prep_minutes: input.avgPrepMinutes,
        is_open: input.isOpen,
        opening_hours: input.openingHours,
      });
      if (input.logoFileId) {
        const img = await imagekit.verifyImage(
          input.logoFileId,
          folderFor("restaurant_logo", restaurantId),
        );
        patch.logo_url = img.url;
        patch.logo_file_id = img.fileId;
      }
      if (input.coverFileId) {
        const img = await imagekit.verifyImage(
          input.coverFileId,
          folderFor("restaurant_cover", restaurantId),
        );
        patch.cover_url = img.url;
        patch.cover_file_id = img.fileId;
      }

      const { data, error } = await getUserClient(token)
        .from("restaurants")
        .update(patch)
        .eq("id", restaurantId)
        .select(COLUMNS)
        .maybeSingle();
      throwDbError(error);
      if (!data) throw notFound("Restaurant not found");
      return toRestaurantDto(data);
    },

    /** Super admin: onboard a restaurant + its owner (audited first, compensated on failure). */
    async adminCreate(actorId, input, { applied = false } = {}) {
      const owner = await provisionStaffUser(admin, input.ownerEmail, "vendor_owner", { applied });
      const id = randomUUID();

      await recordAudit(admin, {
        actorId,
        action: "restaurant.created",
        targetType: "restaurant",
        targetId: id,
        metadata: { slug: input.slug, ownerId: owner.userId },
      });

      const { error } = await admin.from("restaurants").insert({
        id,
        name: input.name,
        slug: input.slug,
        description: input.description ?? null,
        phone: input.phone ?? null,
        address_line: input.addressLine,
        city: input.city,
        latitude: input.latitude,
        longitude: input.longitude,
        cuisines: input.cuisines ?? [],
        min_order_paise: input.minOrderPaise ?? 0,
        avg_prep_minutes: input.avgPrepMinutes ?? 20,
      });
      throwDbError(error);

      const { error: staffError } = await admin
        .from("restaurant_staff")
        .insert({ restaurant_id: id, user_id: owner.userId, staff_role: "vendor_owner" });
      if (staffError) {
        await admin.from("restaurants").delete().eq("id", id); // compensate
        throwDbError(staffError);
      }
      return { id, ownerId: owner.userId, status: "pending" };
    },

    async adminSetStatus(actorId, restaurantId, status) {
      const { data, error } = await admin
        .from("restaurants")
        .select("id, status")
        .eq("id", restaurantId)
        .maybeSingle();
      throwDbError(error);
      if (!data) throw notFound("Restaurant not found");

      await recordAudit(admin, {
        actorId,
        action: "restaurant.status_changed",
        targetType: "restaurant",
        targetId: restaurantId,
        metadata: { from: data.status, to: status },
      });
      const { error: updateError } = await admin
        .from("restaurants")
        .update({ status })
        .eq("id", restaurantId);
      throwDbError(updateError);
      return { id: restaurantId, status };
    },

    async listStaff(user, restaurantId) {
      await access.assertStaff(user, restaurantId);
      const { data, error } = await admin
        .from("restaurant_staff")
        .select("user_id, staff_role, created_at")
        .eq("restaurant_id", restaurantId);
      throwDbError(error);
      const rows = data ?? [];
      const names = new Map();
      if (rows.length > 0) {
        const { data: profiles } = await admin
          .from("profiles")
          .select("id, full_name")
          .in(
            "id",
            rows.map((r) => r.user_id),
          );
        for (const p of profiles ?? []) names.set(p.id, p.full_name);
      }
      // Emails tell two managers apart before one is removed. Only the owner (who typed them in) and
      // a super admin get them; a manager does not see the others' addresses.
      const emails = new Map();
      const seesEmails =
        user.role === "super_admin" ||
        rows.some((r) => r.user_id === user.id && r.staff_role === "vendor_owner");
      if (seesEmails) {
        await Promise.all(
          rows.map(async (r) => {
            const { data: found } = await admin.auth.admin.getUserById(r.user_id);
            emails.set(r.user_id, found?.user?.email ?? null);
          }),
        );
      }
      return rows.map((r) => ({
        userId: r.user_id,
        staffRole: r.staff_role,
        fullName: names.get(r.user_id) ?? null,
        email: emails.get(r.user_id) ?? null,
        createdAt: r.created_at,
      }));
    },

    /** Owner (or super admin) adds a store manager by email. */
    async addStaff(user, restaurantId, email) {
      await access.assertOwner(user, restaurantId);
      const person = await provisionStaffUser(admin, email, "store_manager");

      await recordAudit(admin, {
        actorId: user.id,
        action: "restaurant.staff_added",
        targetType: "restaurant",
        targetId: restaurantId,
        metadata: { userId: person.userId, staffRole: "store_manager" },
      });
      const { error } = await admin.from("restaurant_staff").insert({
        restaurant_id: restaurantId,
        user_id: person.userId,
        staff_role: "store_manager",
      });
      throwDbError(error);
      return { userId: person.userId, staffRole: "store_manager" };
    },

    async removeStaff(user, restaurantId, userId) {
      await access.assertOwner(user, restaurantId);
      const { data, error } = await admin
        .from("restaurant_staff")
        .select("staff_role")
        .eq("restaurant_id", restaurantId)
        .eq("user_id", userId)
        .maybeSingle();
      throwDbError(error);
      if (!data) throw notFound("Staff member not found");
      if (data.staff_role === "vendor_owner") throw badRequest("The owner cannot be removed");

      await recordAudit(admin, {
        actorId: user.id,
        action: "restaurant.staff_removed",
        targetType: "restaurant",
        targetId: restaurantId,
        metadata: { userId },
      });
      const { error: deleteError } = await admin
        .from("restaurant_staff")
        .delete()
        .eq("restaurant_id", restaurantId)
        .eq("user_id", userId);
      if (deleteError)
        throw new AppError(500, "internal_error", "Could not remove the staff member");
      await releaseManager(admin, userId);
    },
  };
}
