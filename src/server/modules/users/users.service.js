import { AppError, forbidden, notFound } from "../../common/errors/app-error.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { recordAudit } from "../admin/audit.js";

const COLUMNS = "full_name, phone, avatar_url, locale";

// Supabase has no permanent ban; ~100 years is the documented way to block an account.
const BAN_FOREVER = "876000h";
const MAX_EXPORT_ROWS = 1000;

const toDto = (row) => ({
  fullName: row.full_name,
  phone: row.phone,
  avatarUrl: row.avatar_url,
  locale: row.locale,
});

const rupees = (paise) => `₹${(paise / 100).toFixed(2)}`;
const conflict = (code, message) => new AppError(409, code, message);

/**
 * All profile queries run through a USER-scoped client, so RLS (not just our code) guarantees a
 * user can only ever read or change their own row.
 * @param {{ getUserClient: (token: string) => import("@supabase/supabase-js").SupabaseClient,
 *           admin: import("@supabase/supabase-js").SupabaseClient }} deps
 */
export function createUsersService({ getUserClient, admin }) {
  return {
    async getProfile(token, userId) {
      const { data, error } = await getUserClient(token)
        .from("profiles")
        .select(COLUMNS)
        .eq("id", userId)
        .maybeSingle();
      if (error) throw new Error(`profile query failed: ${error.code ?? "unknown"}`);
      if (!data) throw notFound("Profile not found");
      return toDto(data);
    },

    async updateProfile(token, userId, input) {
      // Explicit allowlist: only these columns can ever be written (mass-assignment defence).
      const patch = {};
      if (input.fullName !== undefined) patch.full_name = input.fullName;
      if (input.phone !== undefined) patch.phone = input.phone;
      if (input.locale !== undefined) patch.locale = input.locale;

      const { data, error } = await getUserClient(token)
        .from("profiles")
        .update(patch)
        .eq("id", userId)
        .select(COLUMNS)
        .maybeSingle();
      if (error) throw new Error(`profile update failed: ${error.code ?? "unknown"}`);
      if (!data) throw notFound("Profile not found");
      return toDto(data);
    },

    /**
     * Right of access: everything the app stores about the caller, as one JSON document. Every query
     * runs as the user (RLS), so it can only ever contain their own rows.
     */
    async exportData(token, user) {
      const client = getUserClient(token);
      // `ownerColumn` is filtered explicitly as well: RLS is the authority, this is the second lock.
      const own = async (table, columns, ownerColumn, order = "created_at") => {
        let request = client.from(table).select(columns);
        if (ownerColumn) request = request.eq(ownerColumn, user.id);
        const { data, error } = await request
          .order(order, { ascending: false })
          .limit(MAX_EXPORT_ROWS);
        throwDbError(error);
        return data ?? [];
      };
      const [profile, addresses, orders, wallet, reviews, subscriptions, favorites, chat] =
        await Promise.all([
          this.getProfile(token, user.id),
          own(
            "addresses",
            "label, contact_name, contact_phone, line1, line2, landmark, city, pincode",
            "user_id",
          ),
          own(
            "orders",
            "order_number, status, payment_method, payment_status, subtotal_paise, discount_paise, tax_paise, delivery_fee_paise, total_paise, delivery_address, customer_note, placed_at",
            "customer_id",
            "placed_at",
          ),
          own(
            "wallet_transactions",
            "kind, amount_paise, balance_after_paise, reason, note, created_at",
            "user_id",
          ),
          own("reviews", "target_type, rating, comment, created_at", "user_id"),
          own(
            "subscriptions",
            "weekdays, order_time, payment_method, status, created_at",
            "user_id",
          ),
          own("favorites", "restaurant_id, item_id, created_at", "user_id"),
          own("chat_messages", "sender_role, body, created_at"), // a customer can only read their own thread
        ]);
      return {
        exportedAt: new Date().toISOString(),
        account: { id: user.id, email: user.email ?? null, phone: user.phone ?? null },
        profile,
        addresses,
        orders,
        wallet,
        reviews,
        subscriptions,
        favorites,
        supportChat: chat,
      };
    },

    /**
     * Deletes the caller's account (store requirement). Personal data is erased; orders, payments
     * and the wallet ledger are kept for the books, without who they were for. Then the login is
     * scrambled, blocked and signed out everywhere. Customers only: staff and drivers are
     * offboarded by an admin. Safe to repeat (a retry after a network error finishes the job).
     */
    async deleteAccount(user, { forfeitWalletBalance }) {
      if (user.role !== "customer") {
        throw forbidden("Please ask DEat support to close this account.");
      }
      await recordAudit(admin, {
        actorId: user.id,
        action: "account.delete_requested",
        targetType: "user",
        targetId: user.id,
        metadata: { forfeitWalletBalance },
      });

      const { data: result, error } = await admin.rpc("delete_account", {
        p_user_id: user.id,
        p_forfeit_wallet: forfeitWalletBalance,
      });
      if (error) throw new Error(`delete_account failed: ${error.code ?? "unknown"}`);
      if (result === "OPEN_ORDERS") {
        throw conflict(
          "open_orders",
          "Please wait for your open orders to finish, or cancel them.",
        );
      }
      if (typeof result === "string" && result.startsWith("WALLET_BALANCE:")) {
        const amount = Number(result.split(":")[1]);
        throw conflict(
          "wallet_balance",
          `Your DEat wallet still has ${rupees(amount)}. Deleting your account forfeits it. Confirm to continue.`,
        );
      }
      if (result === "NOT_ALLOWED")
        throw forbidden("Please ask DEat support to close this account.");
      if (result === "NOT_FOUND") throw notFound("Account not found");
      if (result !== "OK") throw new Error("delete_account returned an unexpected result");

      // The data is gone. Now the login: scramble the email (so the address can sign up again as a
      // brand-new customer), block the account, then cut every session and linked identity.
      const { error: authError } = await admin.auth.admin.updateUserById(user.id, {
        email: `deleted-${user.id}@deleted.invalid`,
        email_confirm: true,
        user_metadata: {},
        ban_duration: BAN_FOREVER,
      });
      if (authError)
        throw new AppError(502, "upstream_error", "Could not finish closing the account");
      const { error: footprintError } = await admin.rpc("erase_auth_footprint", {
        p_user_id: user.id,
      });
      if (footprintError) {
        throw new AppError(502, "upstream_error", "Could not finish closing the account");
      }

      await recordAudit(admin, {
        actorId: user.id,
        action: "account.deleted",
        targetType: "user",
        targetId: user.id,
      });
    },
  };
}
