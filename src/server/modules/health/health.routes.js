import { Router } from "express";

const READY_TIMEOUT_MS = 3_000;

/**
 * - GET /health        liveness: the process is up (used by the host to restart a hung process)
 * - GET /health/ready  readiness: the database answers (used by the load balancer to stop sending
 *                      traffic to an instance that lost its database). Says nothing about WHY.
 * @param {{ admin?: import("@supabase/supabase-js").SupabaseClient }} [deps]
 */
export function createHealthRouter({ admin } = {}) {
  const router = Router();

  router.get("/", (_req, res) => {
    res.json({ status: "ok", service: "deat-api" });
  });

  router.get("/ready", async (_req, res) => {
    if (!admin) return res.json({ status: "ready" });
    let timer;
    try {
      const check = admin.from("app_settings").select("key").limit(1);
      const timeout = new Promise((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), READY_TIMEOUT_MS);
      });
      const { error } = await Promise.race([check, timeout]);
      if (error) throw new Error("database error");
      res.json({ status: "ready" });
    } catch {
      res.status(503).json({ status: "unavailable" });
    } finally {
      clearTimeout(timer);
    }
  });

  return router;
}
