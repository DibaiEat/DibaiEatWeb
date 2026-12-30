import { randomBytes } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { isUnproven } from "../../common/services/unproven-email.js";
import { AppError, notFound } from "../../common/errors/app-error.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { requireRole } from "../../common/middleware/authenticate.js";
import { keyedLimiter } from "../../common/middleware/rate-limit.js";
import { validate } from "../../common/middleware/validate.js";
import { phoneE164 } from "../../common/schemas.js";
import { recordAudit } from "../admin/audit.js";

const cuisine = z.string().trim().min(2).max(30);

/** What an applicant may send. The owner (user id) and status are never taken from the request. */
const applySchema = z.strictObject({
  name: z.string().trim().min(2).max(100),
  cuisines: z.array(cuisine).min(1).max(10),
  addressLine: z.string().trim().min(5).max(250),
  city: z.string().trim().min(2).max(100),
  pincode: z
    .string()
    .trim()
    .regex(/^[0-9]{6}$/, "Enter a 6 digit pincode")
    .optional(),
  phone: phoneE164,
  fssaiNumber: z
    .string()
    .trim()
    .regex(/^[0-9]{14}$/, "FSSAI number has 14 digits")
    .optional(),
  gstNumber: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[0-9A-Z]{15}$/, "GST number has 15 characters")
    .optional(),
});
const idParams = z.strictObject({ id: z.uuid() });
const listQuery = z.strictObject({
  status: z.enum(["pending", "approved", "rejected"]).default("pending"),
});
const approveSchema = z.strictObject({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
const rejectSchema = z.strictObject({ note: z.string().trim().min(2).max(500) });

const COLUMNS =
  "id, user_id, name, cuisines, address_line, city, pincode, phone, fssai_number, gst_number, status, review_note, reviewed_at, restaurant_id, created_at";

const toDto = (r) => ({
  id: r.id,
  name: r.name,
  cuisines: r.cuisines,
  addressLine: r.address_line,
  city: r.city,
  pincode: r.pincode,
  phone: r.phone,
  fssaiNumber: r.fssai_number,
  gstNumber: r.gst_number,
  status: r.status,
  reviewNote: r.review_note,
  reviewedAt: r.reviewed_at,
  restaurantId: r.restaurant_id,
  createdAt: r.created_at,
});

const slugFrom = (name) => {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${base || "restaurant"}-${randomBytes(2).toString("hex")}`;
};

/**
 * Restaurant partner sign-up. People apply from the partner app; only a super admin can approve,
 * which creates the restaurant and makes the applicant its owner. Everything here runs with the
 * service role after the role checks in the routers, because clients have no access to the table.
 */
export function createApplicationsService({ admin, restaurants }) {
  return {
    async apply(userId, input) {
      const { data, error } = await admin
        .from("restaurant_applications")
        .insert({
          user_id: userId,
          name: input.name,
          cuisines: input.cuisines,
          address_line: input.addressLine,
          city: input.city,
          pincode: input.pincode ?? null,
          phone: input.phone,
          fssai_number: input.fssaiNumber ?? null,
          gst_number: input.gstNumber ?? null,
        })
        .select(COLUMNS)
        .single();
      if (error?.code === "23505") {
        throw new AppError(409, "conflict", "You already have an application under review.");
      }
      throwDbError(error);
      return toDto(data);
    },

    /** The person's most recent application (or null). */
    async mine(userId) {
      const { data, error } = await admin
        .from("restaurant_applications")
        .select(COLUMNS)
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(1);
      throwDbError(error);
      return data?.[0] ? toDto(data[0]) : null;
    },

    async adminList(status) {
      const { data, error } = await admin
        .from("restaurant_applications")
        .select(COLUMNS)
        .eq("status", status)
        .order("created_at", { ascending: status === "pending" })
        .limit(100);
      throwDbError(error);
      return Promise.all(
        (data ?? []).map(async (r) => {
          const { data: u } = await admin.auth.admin.getUserById(r.user_id);
          return {
            ...toDto(r),
            applicantEmail: u?.user?.email ?? null,
            emailChecked: !isUnproven(u?.user), // false: nobody has shown that the address is theirs
          };
        }),
      );
    },

    async adminApprove(actorId, id, { latitude, longitude }) {
      // Claim the application first, so two admins can never approve it twice.
      const { data: claimed, error } = await admin
        .from("restaurant_applications")
        .update({ status: "approved", reviewed_by: actorId, reviewed_at: new Date().toISOString() })
        .eq("id", id)
        .eq("status", "pending")
        .select(COLUMNS)
        .maybeSingle();
      throwDbError(error);
      if (!claimed) {
        const { data: exists } = await admin
          .from("restaurant_applications")
          .select("id")
          .eq("id", id)
          .maybeSingle();
        if (!exists) throw notFound("Application not found");
        throw new AppError(409, "conflict", "This application was already reviewed.");
      }

      const revert = () =>
        admin
          .from("restaurant_applications")
          .update({ status: "pending", reviewed_by: null, reviewed_at: null })
          .eq("id", id);
      try {
        const { data: u, error: userError } = await admin.auth.admin.getUserById(claimed.user_id);
        if (userError || !u?.user?.email)
          throw new AppError(502, "upstream_error", "Could not load the applicant");
        const details = {
          ownerEmail: u.user.email.toLowerCase(),
          name: claimed.name,
          slug: slugFrom(claimed.name),
          phone: claimed.phone,
          addressLine: claimed.address_line,
          city: claimed.city,
          latitude,
          longitude,
          cuisines: claimed.cuisines,
        };
        const created = await restaurants.adminCreate(actorId, details, { applied: true });
        await recordAudit(admin, {
          actorId,
          action: "restaurant_application.approved",
          targetType: "restaurant_application",
          targetId: id,
          metadata: { restaurantId: created.id },
        });
        const { error: linkError } = await admin
          .from("restaurant_applications")
          .update({ restaurant_id: created.id })
          .eq("id", id);
        throwDbError(linkError);
        return { id, status: "approved", restaurantId: created.id };
      } catch (e) {
        await revert();
        throw e;
      }
    },

    async adminReject(actorId, id, note) {
      await recordAudit(admin, {
        actorId,
        action: "restaurant_application.rejected",
        targetType: "restaurant_application",
        targetId: id,
        metadata: {},
      });
      const { data, error } = await admin
        .from("restaurant_applications")
        .update({
          status: "rejected",
          review_note: note,
          reviewed_by: actorId,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", id)
        .eq("status", "pending")
        .select("id")
        .maybeSingle();
      throwDbError(error);
      if (!data)
        throw new AppError(
          409,
          "conflict",
          "This application was already reviewed or does not exist.",
        );
      return { id, status: "rejected" };
    },
  };
}

/** Mounted at /v1/restaurant-applications: a signed-in customer (or an owner opening another shop). */
export function createApplicationsRouter({ applications }) {
  const router = Router();
  const applicant = requireRole("customer", "vendor_owner");

  router.post(
    "/",
    applicant,
    keyedLimiter({
      max: 5,
      windowMs: 60 * 60_000,
      key: (req) => `restaurant-apply:${req.auth.id}`,
    }),
    validate("body", applySchema),
    async (req, res) => {
      res.status(201).json({ application: await applications.apply(req.auth.id, req.body) });
    },
  );
  router.get("/mine", applicant, async (req, res) => {
    res.json({ application: await applications.mine(req.auth.id) });
  });
  return router;
}

/** Mounted at /v1/admin/restaurant-applications behind requireSuperAdmin. */
export function createAdminApplicationsRouter({ applications }) {
  const router = Router();
  router.get("/", validate("query", listQuery), async (req, res) => {
    res.json({ applications: await applications.adminList(req.query.status) });
  });
  router.post(
    "/:id/approve",
    validate("params", idParams),
    validate("body", approveSchema),
    async (req, res) => {
      res.json(await applications.adminApprove(req.auth.id, req.params.id, req.body));
    },
  );
  router.post(
    "/:id/reject",
    validate("params", idParams),
    validate("body", rejectSchema),
    async (req, res) => {
      res.json(await applications.adminReject(req.auth.id, req.params.id, req.body.note));
    },
  );
  return router;
}
