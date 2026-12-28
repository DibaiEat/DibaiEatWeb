import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { getAddresses, getMenu, getRestaurant, quoteOrder } from "@/customer/api/endpoints";
import { toOrderItems, useCart } from "@/customer/state/cart";
import { useLocation } from "@/customer/state/location";
import { activeAddress, defaultAddress } from "@/customer/lib/addresses";
import { etaRange } from "@/customer/lib/format";

/**
 * What the Cart and Checkout screens share: the saved addresses, the address in use, the server's price
 * for this cart (the numbers come from the database, not this device) and the coupon state.
 */
export function useCheckout() {
  const restaurant = useCart((s) => s.restaurant);
  const lines = useCart((s) => s.lines);
  const pickedId = useCart((s) => s.addressId);
  const coupon = useCart((s) => s.coupon);
  const setCoupon = useCart((s) => s.setCoupon);
  const [couponError, setCouponError] = useState(null);

  const addresses = useQuery({ queryKey: ["addresses"], queryFn: getAddresses });
  const list = addresses.data?.addresses ?? [];
  const coords = useLocation((s) => s.coords);
  const address = activeAddress(list, pickedId, coords) ?? defaultAddress(list);
  const addressId = address?.id ?? null;
  const items = useMemo(() => toOrderItems(lines), [lines]);
  const signature = `${restaurant?.id}|${addressId}|${JSON.stringify(items)}|${coupon}`;

  const quote = useQuery({
    queryKey: ["quote", signature],
    queryFn: () =>
      quoteOrder({
        restaurantId: restaurant.id,
        addressId,
        items,
        ...(coupon ? { couponCode: coupon } : {}),
      }),
    enabled: lines.length > 0 && Boolean(addressId),
    retry: false,
  });

  // A bad coupon is shown next to the coupon box and dropped, so the bill falls back to no discount.
  useEffect(() => {
    const e = quote.error;
    if (e?.code?.startsWith("coupon_")) {
      setCouponError(e.message);
      setCoupon(null);
    }
  }, [quote.error, setCoupon]);

  return {
    restaurant,
    lines,
    items,
    signature,
    addresses,
    list,
    addressId,
    address,
    quote,
    q: quote.data,
    coupon,
    couponError,
    setCouponError,
  };
}

/**
 * What the cart screens know about the restaurant and its dishes (pictures, MRPs, veg marks): read from
 * the restaurant and menu the customer just browsed (cached), never stored in the cart itself.
 */
export function useCartDetails(restaurantId, lines, quote) {
  const restaurant = useQuery({
    queryKey: ["restaurant", restaurantId],
    queryFn: () => getRestaurant(restaurantId),
    enabled: Boolean(restaurantId),
  });
  const menu = useQuery({
    queryKey: ["menu", restaurantId],
    queryFn: () => getMenu(restaurantId),
    enabled: Boolean(restaurantId),
  });
  const dishes = menu.data?.items ?? [];
  const dish = (itemId) => dishes.find((i) => i.id === itemId);
  const r = restaurant.data?.restaurant;

  // What the customer saves on the menu prices: MRP minus price, for dishes bought as listed.
  const menuSavings = lines.reduce((sum, l) => {
    const d = dish(l.itemId);
    if (!d || l.variantId || l.addons?.length) return sum;
    return Number.isFinite(d.mrpPaise) && d.mrpPaise > l.unitPricePaise
      ? sum + (d.mrpPaise - l.unitPricePaise) * l.quantity
      : sum;
  }, 0);
  const couponSavings = quote?.breakdown?.discount ?? 0;

  return {
    restaurant: r,
    dish,
    isPureVeg: dishes.length > 0 && dishes.filter((i) => i.isActive).every((i) => i.isVeg),
    eta: r ? etaRange(r.avgPrepMinutes, quote?.distanceKm) : null,
    savingsPaise: menuSavings + couponSavings,
  };
}
