import { AppError, badRequest, forbidden } from "./app-error.js";

/**
 * Converts a PostgREST/Postgres error into a safe client error and throws it.
 * Raw database messages are never forwarded (they can leak schema details).
 * @param {{ code?: string } | null | undefined} error
 */
export function throwDbError(error) {
  if (!error) return;
  switch (error.code) {
    case "42501": // insufficient_privilege / RLS violation
      throw forbidden();
    case "23505": // unique_violation
      throw new AppError(409, "conflict", "This already exists");
    case "23503": // foreign_key_violation
      throw badRequest("Referenced record does not exist");
    case "23514": // check_violation
    case "23502": // not_null_violation
    case "22P02": // invalid_text_representation
    case "22001": // string_data_right_truncation
      throw badRequest("Invalid value");
    default:
      throw new Error(`database error: ${error.code ?? "unknown"}`);
  }
}
