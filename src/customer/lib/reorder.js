import { getMenu, getOrder } from "@/customer/api/endpoints";

/**
 * Turns a past order back into cart lines using TODAY's menu: a dish that is gone, sold out or whose
 * size / extra no longer exists is left out (and counted), and prices are today's. The server prices
 * the cart again at checkout anyway.
 */
export async function buildReorder(queryClient, orderId) {
  const { order } = await queryClient.fetchQuery({
    queryKey: ["order", orderId],
    queryFn: () => getOrder(orderId),
    staleTime: 60_000,
  });
  const menu = await queryClient.fetchQuery({
    queryKey: ["menu", order.restaurantId],
    queryFn: () => getMenu(order.restaurantId),
    staleTime: 30_000,
  });
  const dishes = menu.items ?? [];
  const lines = [];
  let skipped = 0;
  for (const i of order.items ?? []) {
    const dish = dishes.find((d) => d.id === i.itemId);
    if (!dish || !dish.isActive || !dish.isAvailable || dish.stockQty === 0) {
      skipped += 1;
      continue;
    }
    let variant = null;
    if (i.variantName) {
      variant = (dish.variants ?? []).find((v) => v.name === i.variantName && v.isAvailable);
      if (!variant) {
        skipped += 1;
        continue;
      }
    } else if ((dish.variants ?? []).length > 0) {
      skipped += 1; // a size must be chosen now; let the customer pick it from the menu
      continue;
    }
    const addons = [];
    let missing = false;
    for (const a of i.addons ?? []) {
      const found = (dish.addons ?? []).find((x) => x.name === a.name && x.isAvailable);
      if (!found) {
        missing = true;
        break;
      }
      addons.push({
        addonId: found.id,
        name: found.name,
        quantity: a.qty ?? 1,
        pricePaise: found.pricePaise,
      });
    }
    if (missing) {
      skipped += 1;
      continue;
    }
    lines.push({
      itemId: dish.id,
      name: dish.name,
      variantId: variant?.id ?? null,
      variantName: variant?.name ?? null,
      addons,
      note: i.note ?? null,
      quantity: i.quantity,
      unitPricePaise:
        (variant?.pricePaise ?? dish.pricePaise) +
        addons.reduce((sum, a) => sum + a.pricePaise * a.quantity, 0),
    });
  }
  return {
    restaurant: { id: order.restaurantId, name: order.restaurant?.name ?? "" },
    lines,
    skipped,
  };
}
