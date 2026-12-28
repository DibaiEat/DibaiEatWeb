import { createHash, timingSafeEqual } from "node:crypto";
import { runJobsOnce } from "@/server/jobs";

const digest = (text) => createHash("sha256").update(text).digest();

/**
 * For serverless hosting only: one round of the background jobs, called by the host's scheduler with
 * "Authorization: Bearer <CRON_SECRET>". Without a CRON_SECRET (16+ characters) it does not exist.
 */
export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET ?? "";
  if (secret.length < 16) return res.status(404).json({ error: { code: "not_found" } });
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: { code: "method_not_allowed" } });
  }
  const given = req.headers.authorization ?? "";
  if (!timingSafeEqual(digest(given), digest(`Bearer ${secret}`))) {
    return res.status(401).json({ error: { code: "unauthorized" } });
  }
  try {
    await runJobsOnce();
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error("[cron] failed:", err.message);
    return res.status(503).json({ error: { code: "unavailable" } });
  }
}
