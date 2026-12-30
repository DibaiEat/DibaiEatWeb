import { randomBytes } from "node:crypto";

/**
 * Somebody who signs up with an email and a password has not shown that the address is theirs: no mail
 * is sent. Such an account carries this mark in `app_metadata`, which only the server can write. It may
 * order food, and nothing else may trust its address.
 */
export const UNPROVEN = "email_unproven";

export const isUnproven = (user) => user?.app_metadata?.[UNPROVEN] === true;

/**
 * What to change on the account once its address is proven or is trusted with a role: whoever chose the
 * old password may be a stranger, so it stops working. End the open sessions as well.
 */
export const takeOver = (user) => ({
  password: randomBytes(32).toString("base64url"),
  app_metadata: { ...user.app_metadata, [UNPROVEN]: false },
});

/**
 * Before an account gets a staff role: without this, a stranger who signed up with somebody else's
 * address would be let into the restaurant, driver or admin pages. The person
 * then signs in with a code, or with a password that the super admin makes.
 * @param {import("@supabase/supabase-js").SupabaseClient} admin
 * @returns the user, with up-to-date `app_metadata`
 */
export async function secureBeforeRole(admin, user) {
  if (!isUnproven(user)) return user;
  const change = takeOver(user);
  const { error } = await admin.auth.admin.updateUserById(user.id, change);
  if (error) throw new Error(`could not secure the account: ${error.status ?? "unknown"}`);
  const { error: revokeError } = await admin.rpc("revoke_user_sessions", { p_user_id: user.id });
  if (revokeError) throw new Error(`revoke sessions failed: ${revokeError.code ?? "unknown"}`);
  return { ...user, app_metadata: change.app_metadata };
}
