import { createClient } from "@supabase/supabase-js";
import { roleFromAppMetadata } from "../../common/middleware/authenticate.js";

const STATELESS = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

/**
 * Service-role client: BYPASSES RLS. Use only inside server code, only for privileged operations,
 * and always scope queries explicitly. Never expose it or its key to clients.
 */
export function createAdminClient(env) {
  return createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: STATELESS });
}

/**
 * Factory for a fresh, stateless auth client (publishable key) per call, so no session is ever
 * shared between requests.
 */
export function createAuthClientFactory(env) {
  return () => createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, { auth: STATELESS });
}

/**
 * Factory for a client that acts AS the signed-in user: queries go through RLS, so even a bug in
 * our code cannot read another user's rows.
 */
export function createUserClientFactory(env) {
  return (token) =>
    createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
      auth: STATELESS,
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
}

/**
 * Verifies the JWT with Supabase Auth (so revoked/deleted/banned users are rejected too) and reads
 * the role fresh from app_metadata.
 * @returns {import("../../common/middleware/authenticate.js").TokenVerifier}
 */
export function createSupabaseTokenVerifier(admin) {
  return async (token) => {
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data?.user) return null;
    // A blocked user’s access token stays valid until it expires; refuse it right away.
    const bannedUntil = data.user.banned_until;
    if (bannedUntil && new Date(bannedUntil).getTime() > Date.now()) return null;
    const role = roleFromAppMetadata(data.user.app_metadata);
    if (!role) return null;
    return {
      id: data.user.id,
      email: data.user.email || undefined,
      phone: data.user.phone ? `+${data.user.phone.replace(/^\+/, "")}` : undefined,
      role,
    };
  };
}
