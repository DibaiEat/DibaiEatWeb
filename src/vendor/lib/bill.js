/** The bill of a counter sale while it is put together. The server decides the real prices and the tax. */
const keyOf = (l) =>
  `${l.itemId}|${l.variantId ?? ""}|${l.addons
    .map((a) => a.id)
    .sort()
    .join(",")}`;

export const MAX_QTY = 50;

/** Adds one of a dish; the same dish with the same size and extras goes on the same line. */
export function addLine(lines, item, variant = null, addons = []) {
  const line = {
    itemId: item.id,
    name: item.name,
    variantId: variant?.id ?? null,
    variantName: variant?.name ?? null,
    addons,
    unitPaise:
      (variant?.pricePaise ?? item.pricePaise) + addons.reduce((s, a) => s + a.pricePaise, 0),
    quantity: 1,
  };
  const key = keyOf(line);
  return lines.some((l) => keyOf(l) === key)
    ? lines.map((l) =>
        keyOf(l) === key ? { ...l, quantity: Math.min(MAX_QTY, l.quantity + 1) } : l,
      )
    : [...lines, line];
}

export const setQuantity = (lines, index, quantity) =>
  lines.map((l, i) => (i === index ? { ...l, quantity } : l)).filter((l) => l.quantity > 0);

export function billTotals(lines, taxRateBps = 0) {
  const subtotal = lines.reduce((s, l) => s + l.unitPaise * l.quantity, 0);
  const tax = Math.floor((subtotal * taxRateBps + 5000) / 10000);
  return { subtotal, tax, total: subtotal + tax };
}

/** What can be sold right now. */
export const isSellable = (item) =>
  item.isActive &&
  item.isAvailable &&
  item.stockQty !== 0 &&
  (!item.variants?.length || item.variants.some((v) => v.isAvailable));

export const saleBody = (lines, paymentMethod, customerName = "") => ({
  paymentMethod,
  ...(customerName.trim() ? { customerName: customerName.trim() } : {}),
  items: lines.map((l) => ({
    itemId: l.itemId,
    quantity: l.quantity,
    ...(l.variantId ? { variantId: l.variantId } : {}),
    ...(l.addons.length ? { addons: l.addons.map((a) => ({ addonId: a.id, quantity: 1 })) } : {}),
  })),
});
