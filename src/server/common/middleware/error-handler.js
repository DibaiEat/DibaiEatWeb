import { ZodError } from "zod";
import { AppError } from "../errors/app-error.js";

export function notFoundHandler(_req, res) {
  res.status(404).json({ error: { code: "not_found", message: "Not found" } });
}

/** Central error handler: never leaks stack traces or internal messages. */
export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: "validation_error",
        message: "Invalid request",
        issues: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      },
    });
  }
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message } });
  }
  // Malformed JSON / oversized body from the body parser.
  if (err?.status === 400 || err?.status === 413) {
    return res
      .status(err.status)
      .json({ error: { code: "bad_request", message: "Invalid request body" } });
  }
  req.log?.error({ err }, "unhandled error");
  // Unexpected failures only (never 4xx): reported without the request itself, see monitoring.js
  try {
    req.app?.locals?.monitor?.capture(err, { requestId: req.id, route: req.route?.path });
  } catch {
    /* monitoring must never turn one error into two */
  }
  return res
    .status(500)
    .json({ error: { code: "internal_error", message: "Something went wrong" } });
}
