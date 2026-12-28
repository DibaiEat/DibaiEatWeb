import { throwDbError } from "../errors/db-error.js";

/** Supabase never returns more rows than this in one answer, whatever `.limit()` asks for. */
export const PAGE_ROWS = 1000;

/**
 * Reads every row of a query, page by page, for totals and exports that must not stop silently at the
 * row limit. The query needs a stable order (end it with a unique column) and is built again per page.
 * @param {() => any} build returns a fresh, ordered Supabase query
 * @param {number} [max] safety stop, so one request can never read without end
 */
export async function fetchAll(build, max = 20_000) {
  const rows = [];
  while (rows.length < max) {
    const { data, error } = await build().range(rows.length, rows.length + PAGE_ROWS - 1);
    throwDbError(error);
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE_ROWS) break;
  }
  return rows;
}
