"use client";

import { DIETS, NUTRIENTS } from "#shared";
import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";

const ICONS = {
  high_protein: "barbell-outline",
  low_calorie: "flame-outline",
  low_carb: "leaf-outline",
  low_fat: "water-outline",
};
const UNIT = Object.fromEntries(NUTRIENTS.map((n) => [n.key, n.unit]));

/** The limit behind a filter, in words: "20 g or more". */
export function dietLimit(t, diet) {
  const { nutrient, min, max } = DIETS[diet];
  return min === undefined
    ? t("web.upTo", { amount: `${max} ${UNIT[nutrient]}` })
    : t("web.orMore", { amount: `${min} ${UNIT[nutrient]}` });
}

/** "High protein", "Low calorie"...: one at a time; a second tap switches it off. */
export function DietChips({ value, onChange, className = "" }) {
  const t = useT();
  return (
    <div className={className}>
      <div
        role="group"
        aria-label={t("web.nutritionFilter")}
        className="grid grid-cols-2 gap-2 md:grid-cols-4"
      >
        {Object.keys(DIETS).map((diet) => {
          const on = value === diet;
          return (
            <button
              key={diet}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? null : diet)}
              className={`flex min-h-[52px] items-center gap-2.5 rounded-2xl border px-3 py-2 text-left transition-colors ${
                on
                  ? "border-green-600 bg-green-50"
                  : "border-ink-100 bg-white hover:border-green-600"
              }`}
            >
              <Ionicons name={ICONS[diet]} size={20} color="#2E9E4F" />
              <span className="min-w-0">
                <span className="block text-[13.5px] font-extrabold leading-[18px] text-ink-900">
                  {t(`web.diet_${diet}`)}
                </span>
                <span className="block text-[12px] leading-4 text-ink-700">
                  {dietLimit(t, diet)}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const stated = (nutrition) =>
  nutrition ? NUTRIENTS.filter(({ key }) => typeof nutrition[key] === "number") : [];

/** One line for a dish in a list: "320 kcal · 24 g protein". */
export function NutritionLine({ nutrition, className = "" }) {
  const t = useT();
  const parts = stated(nutrition)
    .slice(0, 2)
    .map(({ key, unit }) =>
      key === "calories"
        ? `${nutrition[key]} ${unit}`
        : `${nutrition[key]} ${unit} ${t(`web.nutrient_${key}`).toLowerCase()}`,
    );
  if (parts.length === 0) return null;
  return (
    <p className={`text-[13.5px] font-semibold leading-[18px] text-green-800 ${className}`}>
      {parts.join(" \u00b7 ")}
    </p>
  );
}

/** Everything the restaurant stated about one serving. */
export function NutritionBox({ nutrition }) {
  const t = useT();
  const rows = stated(nutrition);
  if (rows.length === 0) return null;
  return (
    <section className="mt-4 rounded-2xl bg-green-50 p-4">
      <h3 className="text-[15px] font-extrabold text-ink-900">{t("web.nutritionTitle")}</h3>
      <dl className="mt-2 grid grid-cols-2 gap-2 min-[420px]:grid-cols-4">
        {rows.map(({ key, unit }) => (
          <div key={key} className="flex flex-col-reverse rounded-xl bg-white px-3 py-2">
            <dt className="text-[12px] text-ink-700">{t(`web.nutrient_${key}`)}</dt>
            <dd className="text-[16px] font-extrabold text-ink-900">
              {nutrition[key]} <span className="text-[12px] font-semibold">{unit}</span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[12px] text-ink-700">{t("web.nutritionNote")}</p>
    </section>
  );
}
