import { randomInt } from "node:crypto";
import { AppError, badRequest, notFound } from "../../common/errors/app-error.js";
import { roleFromAppMetadata } from "../../common/middleware/authenticate.js";
import { UNPROVEN, secureBeforeRole } from "../../common/services/unproven-email.js";
import { recordAudit } from "./audit.js";

// ~100 years: Supabase has no permanent ban, this is the documented way to block an account.
const BAN_FOREVER = "876000h";

// Easy to read out on the phone: nothing that looks or sounds like something else.
const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789";
const readablePassword = () =>
  Array.from({ length: 3 }, () =>
    Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join(""),
  ).join("-");

const GETS_PASSWORD = ["vendor_owner", "store_manager", "driver"];

/** @param {{ admin: import("@supabase/supabase-js").SupabaseClient }} deps */
export function createAdminService({ admin }) {
  async function getTarget(id) {
    const { data, error } = await admin.auth.admin.getUserById(id);
    if (error || !data?.user) throw notFound("User not found");
    return data.user;
  }

  return {
    /**
     * Changes a user's role (stored in app_metadata, which users cannot edit).
     * Audited BEFORE the change. Self-changes are blocked so the last super admin can't be lost.
     */
    async setRole(actorId, targetId, role) {
      if (actorId === targetId) throw badRequest("You cannot change your own role");
      const target = await getTarget(targetId);
      const previous = roleFromAppMetadata(target.app_metadata) ?? "invalid";

      await recordAudit(admin, {
        actorId,
        action: "user.role_changed",
        targetType: "user",
        targetId,
        metadata: { from: previous, to: role },
      });

      const user = role === "customer" ? target : await secureBeforeRole(admin, target);
      const { error } = await admin.auth.admin.updateUserById(targetId, {
        app_metadata: { ...user.app_metadata, role },
      });
      if (error) throw new AppError(502, "upstream_error", "Could not update the user");
      return { id: targetId, role };
    },

    /**
     * Makes a password for a rider or somebody of a restaurant and returns it, this once. Audited BEFORE
     * the change, without the password. Every open session ends: whoever used the old one is out.
     */
    async makePassword(actorId, targetId) {
      const target = await getTarget(targetId);
      if (!GETS_PASSWORD.includes(target.app_metadata?.role)) {
        throw badRequest("Only riders and restaurant staff get a password here");
      }
      await recordAudit(admin, {
        actorId,
        action: "user.password_made",
        targetType: "user",
        targetId,
        metadata: {},
      });
      const password = readablePassword();
      const { error } = await admin.auth.admin.updateUserById(targetId, {
        password,
        app_metadata: { ...target.app_metadata, [UNPROVEN]: false }, // the admin knows who gets it
      });
      if (error) throw new AppError(502, "upstream_error", "Could not update the user");
      const { error: revokeError } = await admin.rpc("revoke_user_sessions", {
        p_user_id: targetId,
      });
      if (revokeError) throw new Error(`revoke sessions failed: ${revokeError.code ?? ""}`);
      return { id: targetId, password };
    },

    /** Blocks/unblocks an account (ban in Supabase Auth + profile flag). Audited first. */
    async setActive(actorId, targetId, active) {
      if (actorId === targetId) throw badRequest("You cannot change your own status");
      await getTarget(targetId);

      await recordAudit(admin, {
        actorId,
        action: active ? "user.activated" : "user.deactivated",
        targetType: "user",
        targetId,
      });

      const { error } = await admin.auth.admin.updateUserById(targetId, {
        ban_duration: active ? "none" : BAN_FOREVER,
      });
      if (error) throw new AppError(502, "upstream_error", "Could not update the user");

      if (!active) {
        // The ban stops new sign-ins; this also ends the sessions that are already open.
        const { error: revokeError } = await admin.rpc("revoke_user_sessions", {
          p_user_id: targetId,
        });
        if (revokeError) throw new Error(`revoke sessions failed: ${revokeError.code ?? ""}`);
      }

      const { error: profileError } = await admin
        .from("profiles")
        .update({ is_active: active })
        .eq("id", targetId);
      if (profileError) throw new Error(`profile flag update failed: ${profileError.code ?? ""}`);
      return { id: targetId, active };
    },
  };
}
