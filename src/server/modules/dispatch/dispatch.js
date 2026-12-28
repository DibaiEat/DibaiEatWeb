/**
 * Dispatch: offers `ready` orders to the nearest free driver (see `dispatch_tick` in the
 * delivery migration, which does the work atomically in the database).
 *
 * `tick()` is safe to call from several places and several server instances at once: the SQL uses
 * row locks (`skip locked`) and unique indexes, so no order is offered twice at the same time.
 *
 * @param {{ admin: import("@supabase/supabase-js").SupabaseClient,
 *           settings: { get: () => Promise<{ dispatch: { radiusKm: number, offerSeconds: number, maxAttempts: number } }> },
 *           log?: { warn: Function, error: Function } }} deps
 */
export function createDispatcher({ admin, settings, log }) {
  let running = false;

  async function tick() {
    if (running) return 0; // never overlap runs inside one process
    running = true;
    try {
      const { dispatch } = await settings.get();
      const { data, error } = await admin.rpc("dispatch_tick", {
        p_radius_km: dispatch.radiusKm,
        p_offer_seconds: dispatch.offerSeconds,
        p_max_attempts: dispatch.maxAttempts,
      });
      if (error) throw new Error(`dispatch_tick failed: ${error.code ?? "unknown"}`);
      // Housekeeping on the same beat: cancel online orders that were never paid (stock, coupon
      // and any late payment are handled inside the database function).
      const { error: sweepError } = await admin.rpc("expire_unpaid_orders", { p_minutes: 20 });
      if (sweepError) log?.error({ code: sweepError.code }, "expire_unpaid_orders failed");
      return Number(data) || 0;
    } catch (err) {
      log?.error({ err: err.message }, "dispatch tick failed");
      return 0;
    } finally {
      running = false;
    }
  }

  return {
    tick,
    /** Fire-and-forget: used right after an order becomes ready, to cut the wait. */
    trigger() {
      void tick();
    },
    /** Starts the periodic loop (expires stale offers, retries orders that found no driver). */
    start(intervalMs = 5_000) {
      const timer = setInterval(tick, intervalMs);
      timer.unref?.();
      return () => clearInterval(timer);
    },
  };
}
