import { getApi } from "@/server/bootstrap";

/** Express reads the raw request itself (the payment webhook needs the exact bytes to check them). */
export const config = { api: { bodyParser: false, externalResolver: true } };

// Next.js adds these helpers to the plain Node objects; they would hide Express's own versions.
const REQUEST_EXTRAS = ["query", "cookies", "body", "preview", "previewData", "draftMode"];
const RESPONSE_EXTRAS = [
  "status",
  "send",
  "json",
  "redirect",
  "revalidate",
  "setDraftMode",
  "setPreviewData",
  "clearPreviewData",
];

/** The whole API: /api/v1/... and /api/health are the Express routes /v1/... and /health. */
export default async function handler(req, res) {
  let api;
  try {
    api = await getApi();
  } catch (err) {
    // Only names of settings are in this message, never values; the visitor sees neither.
    console.error("[api] could not start:", err.message);
    res.status(503).json({ error: { code: "unavailable", message: "Service unavailable" } });
    return;
  }
  for (const key of REQUEST_EXTRAS) delete req[key];
  for (const key of RESPONSE_EXTRAS) delete res[key];
  req.url = req.url.replace(/^\/api(?=\/|\?|$)/, "") || "/";
  api(req, res);
}
