/** Add to a `menu_items` select so `displayPrice` can see the sizes. */
export const PRICE_COLUMNS = "price_paise, mrp_paise, item_variants(price_paise, is_available)";

/**
 * The price to show on a card. A dish sold in sizes never costs its base price: it costs what the
 * cheapest size costs, and its MRP (which belongs to the base price) says nothing about the sizes.
 * @returns {{ pricePaise: number, mrpPaise: number | null, hasVariants: boolean, sellable: boolean }}
 *   `sellable` is false when the dish has sizes and none of them is available.
 */
export function displayPrice(row) {
  const variants = row.item_variants ?? [];
  if (variants.length === 0) {
    return {
      pricePaise: row.price_paise,
      mrpPaise: row.mrp_paise ?? null,
      hasVariants: false,
      sellable: true,
    };
  }
  const available = variants.filter((v) => v.is_available);
  return {
    pricePaise: Math.min(
      ...(available.length > 0 ? available : variants).map((v) => v.price_paise),
    ),
    mrpPaise: null,
    hasVariants: true,
    sellable: available.length > 0,
  };
}
