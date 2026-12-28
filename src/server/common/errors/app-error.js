/** Errors safe to show to clients. Anything else becomes a generic 500. */
export class AppError extends Error {
  /**
   * @param {number} status HTTP status
   * @param {string} code stable machine-readable code
   * @param {string} message safe, human-readable message
   */
  constructor(status, code, message) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
  }
}

export const badRequest = (msg = "Invalid request") => new AppError(400, "bad_request", msg);
export const unauthorized = (msg = "Authentication required") =>
  new AppError(401, "unauthorized", msg);
export const forbidden = (msg = "Not allowed") => new AppError(403, "forbidden", msg);
export const notFound = (msg = "Not found") => new AppError(404, "not_found", msg);
