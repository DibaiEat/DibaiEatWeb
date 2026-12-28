/**
 * Writes an audit record. Throws on failure so privileged actions FAIL CLOSED:
 * if we cannot record it, we do not do it.
 * @param {import("@supabase/supabase-js").SupabaseClient} admin
 * @param {{ actorId: string, action: string, targetType: string, targetId?: string,
 *           metadata?: Record<string, unknown> }} entry
 */
export async function recordAudit(admin, { actorId, action, targetType, targetId, metadata }) {
  const { error } = await admin.from("audit_log").insert({
    actor_id: actorId,
    action,
    target_type: targetType,
    target_id: targetId ?? null,
    metadata: metadata ?? {},
  });
  if (error) throw new Error(`audit write failed: ${error.code ?? "unknown"}`);
}
