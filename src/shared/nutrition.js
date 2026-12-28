/** What a restaurant may state about one serving of a dish. `key` is the API name, `column` the table's. */
export const NUTRIENTS = Object.freeze([
  { key: "calories", column: "calories_kcal", unit: "kcal", max: 5000, whole: true },
  { key: "protein", column: "protein_g", unit: "g", max: 500 },
  { key: "carbs", column: "carbs_g", unit: "g", max: 500 },
  { key: "fat", column: "fat_g", unit: "g", max: 500 },
]);

/** The nutrition filters. Each limit is shown to the customer, per serving. */
export const DIETS = Object.freeze({
  high_protein: { nutrient: "protein", min: 20 },
  low_calorie: { nutrient: "calories", max: 300 },
  low_carb: { nutrient: "carbs", max: 20 },
  low_fat: { nutrient: "fat", max: 10 },
});
export const DIET_KEYS = Object.freeze(Object.keys(DIETS));

/** Whether a dish fits. One whose restaurant stated nothing never does. */
export function fitsDiet(nutrition, diet) {
  const { nutrient, min = 0, max = Infinity } = DIETS[diet];
  const value = nutrition?.[nutrient];
  return typeof value === "number" && value >= min && value <= max;
}

/**
 * Reads what somebody typed ("", "12", "12.5", "12,5") for one nutrient.
 * @returns {number | null | undefined} null = left empty, undefined = not a usable number
 */
export function parseNutrient({ max, whole }, text) {
  const typed = String(text ?? "")
    .trim()
    .replace(",", ".");
  if (typed === "") return null;
  if (!(whole ? /^\d{1,4}$/ : /^\d{1,3}(\.\d)?$/).test(typed)) return undefined;
  const value = Number(typed);
  return value <= max ? value : undefined;
}
