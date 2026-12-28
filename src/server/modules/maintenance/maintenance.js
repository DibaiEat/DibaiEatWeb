/**
 * Housekeeping that must happen regularly but is not urgent: the database function removes stale
 * data (closed chats older than a year, push tokens of devices not seen for 90 days, old
 * notifications and schedule history). Safe to run on several instances at once (it only deletes).
 *
 * `openAndClose` moves restaurants with opening hours at the minute they begin or end.
 *
 * @param {{ admin: import("@supabase/supabase-js").SupabaseClient,
 *           log?: { info?: Function, error: Function } }} deps
 */
export function createMaintenance({ admin, settings, log }) {
  let running = false;

  async function run() {
    if (running) return null;
    running = true;
    try {
      const { data, error } = await admin.rpc("purge_stale_data", {
        p_chat_days: 365,
        p_token_days: 90,
      });
      if (error) throw new Error(`purge failed: ${error.code ?? "unknown"}`);
      log?.info?.({ purged: data }, "retention purge finished");
      return data;
    } catch (err) {
      log?.error({ err: err.message }, "retention purge failed");
      return null;
    } finally {
      running = false;
    }
  }

  async function openAndClose() {
    try {
      const { timezone } = await settings.get();
      const { data, error } = await admin.rpc("apply_opening_hours", { p_timezone: timezone });
      if (error) throw new Error(`apply_opening_hours failed: ${error.code ?? "unknown"}`);
      return Number(data) || 0;
    } catch (err) {
      log?.error({ err: err.message }, "opening hours failed");
      return 0;
    }
  }

  return {
    run,
    openAndClose,
    /**
     * Purge: a minute after start-up, then every 6 hours. Opening hours: every 20 seconds.
     * Returns a stop function.
     */
    start(intervalMs = 6 * 60 * 60_000, hoursMs = 20_000) {
      const hours = setInterval(openAndClose, hoursMs);
      hours.unref?.();
      void openAndClose();
      const first = setTimeout(run, 60_000);
      const timer = setInterval(run, intervalMs);
      first.unref?.();
      timer.unref?.();
      return () => {
        clearTimeout(first);
        clearInterval(timer);
        clearInterval(hours);
      };
    },
  };
}
