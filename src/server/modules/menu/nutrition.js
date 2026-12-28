import { NUTRIENTS } from "#shared";
import { z } from "zod";
import { AppError } from "../../common/errors/app-error.js";

const COLUMNS = NUTRIENTS.map((n) => n.column).join(", ");
const RETRY_MS = 60_000;

/** Everything optional: a restaurant states what it knows. null (or all empty) = nothing stated. */
export const nutritionSchema = z
  .strictObject(
    Object.fromEntries(
      NUTRIENTS.map(({ key, max, whole }) => {
        const number = z.number().min(0).max(max);
        return [key, (whole ? number.int() : number.multipleOf(0.1)).nullable().optional()];
      }),
    ),
  )
  .nullable();

/** @returns {{ calories, protein, carbs, fat } | null} null when nothing is stated */
export function toNutrition(row) {
  const entries = NUTRIENTS.map(({ key, column }) => [
    key,
    row[column] === null || row[column] === undefined ? null : Number(row[column]),
  ]);
  return entries.some(([, value]) => value !== null) ? Object.fromEntries(entries) : null;
}

/** The columns to write. The form sends all of them, so one that is missing is one that was emptied. */
export const nutritionPatch = (nutrition) =>
  Object.fromEntries(NUTRIENTS.map(({ key, column }) => [column, nutrition?.[key] ?? null]));

/**
 * The nutrition columns are newer than the rest of the menu. Until the migration has run, menus must
 * keep working without them, so ask the database once whether it has them.
 */
export function createNutritionSupport({ admin }) {
  let ready = false;
  let asking = null;
  let nextTry = 0;

  async function enabled() {
    if (ready) return true;
    if (asking) return asking;
    if (Date.now() < nextTry) return false;
    asking = (async () => {
      try {
        const { error } = await admin.from("menu_items").select(COLUMNS).limit(1);
        ready = !error;
      } catch {
        ready = false;
      }
      nextTry = Date.now() + RETRY_MS;
      return ready;
    })();
    try {
      return await asking;
    } finally {
      asking = null;
    }
  }

  return {
    enabled,
    /** Whether any dish states something yet: a filter that never finds a dish only disappoints. */
    async stated() {
      if (!(await enabled())) return false;
      const { data, error } = await admin
        .from("menu_items")
        .select("id")
        .eq("is_active", true)
        .or(NUTRIENTS.map((n) => `${n.column}.not.is.null`).join(","))
        .limit(1);
      return !error && (data ?? []).length > 0;
    },
    /** Adds the columns to a select when the database has them. */
    columns: async (base) => ((await enabled()) ? `${base}, ${COLUMNS}` : base),
    async assertEnabled() {
      if (!(await enabled())) {
        throw new AppError(503, "nutrition_unavailable", "Nutrition is not available yet");
      }
    },
  };
}
