import { foodImage } from "@/customer/lib/food-images";
import { useT } from "@/core/i18n";
import { Image, Text } from "@/native";
import { Ionicons } from "@/native/icons";
import { BRAND } from "@/vendor/components/vendor-ui";
import { formatMoney } from "@/vendor/lib/format";

export * from "@/core/dash";

/**
 * The picture of a dish: its photo, else the drawing that customers see for it, else an icon.
 * `className` gives the size; `width` is about how wide it is shown, for choosing the photo's size.
 */
export function DishPhoto({ dish, className = "h-12 w-12 rounded-xl", width = 56 }) {
  const art = dish?.imageUrl ? null : foodImage(dish?.name, { veg: dish?.isVeg });
  return (
    <div className={`relative shrink-0 overflow-hidden bg-[#FFF3DC] ${className}`}>
      {dish?.imageUrl || art ? (
        <Image
          source={{ uri: dish.imageUrl ?? art }}
          style={{ width, minWidth: "100%", maxWidth: "100%", height: "100%" }}
          resizeMode={art ? "contain" : "cover"}
          className={art ? "p-[7%]" : ""}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-[#D9430F]">
          <Ionicons name="fast-food-outline" size={24} color={BRAND} />
        </span>
      )}
    </div>
  );
}

/** The dishes of a report, best first, each with its picture from the menu. */
export function BestSellers({ items = [], menuItems = [], limit = 5 }) {
  const t = useT();
  const byName = new Map(menuItems.map((m) => [m.name, m]));
  if (items.length === 0)
    return <Text className="py-6 text-center text-ink-500">{t("partner.noSalesYet")}</Text>;
  const most = Math.max(...items.map((i) => i.quantity));
  return (
    <ol className="flex flex-col gap-3.5">
      {items.slice(0, limit).map((i, n) => (
        <li key={i.name} className="flex items-center gap-3">
          <DishPhoto dish={byName.get(i.name) ?? { name: i.name }} />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 text-[15px] font-extrabold leading-snug text-ink-900">
                {i.name}
                {n === 0 ? (
                  <Ionicons
                    name="trophy"
                    size={15}
                    color="#E99B06"
                    style={{ display: "inline-block", marginLeft: 6, verticalAlign: "-2px" }}
                  />
                ) : null}
              </p>
              <p className="shrink-0 text-[14px] font-bold text-ink-900">
                {formatMoney(i.totalPaise)}
              </p>
            </div>
            <div className="mt-1 flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-100">
                <div
                  className="h-full rounded-full bg-[#F28C28]"
                  style={{ width: `${Math.max(4, (i.quantity / most) * 100)}%` }}
                />
              </div>
              <p className="shrink-0 text-[12px] text-ink-500">
                {t("partner.soldCount", { count: i.quantity })}
              </p>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** A search field like the ones on the customer pages, without the space a form field has below it. */
export function SearchBox({ value, onChange, label }) {
  return (
    <label className="flex h-12 w-full items-center gap-2.5 rounded-full border border-ink-100 bg-white px-4 text-ink-500 focus-within:border-brand-300">
      <Ionicons name="search-outline" size={20} />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={label}
        aria-label={label}
        maxLength={60}
        className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-ink-900 outline-none placeholder:text-ink-500 lg:text-[15px]"
      />
    </label>
  );
}
