import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { localStore } from "@/customer/lib/local-store";

/**
 * Cart = WHAT the customer wants (item ids, option ids, quantities). Prices stored here are for
 * display only; the server recomputes every amount from the database when quoting/placing.
 */
const lineKey = (l) =>
  [
    l.itemId,
    l.variantId ?? "",
    (l.addons ?? [])
      .map((a) => `${a.addonId}x${a.quantity}`)
      .sort()
      .join(","),
    l.note ?? "",
  ].join("|");

const EMPTY = { restaurant: null, lines: [], addressId: null, note: "", coupon: null };

/** Only a cart that has the shape this version of the app writes is restored; anything else is dropped. */
export function readSavedCart(saved) {
  const text = (v) => typeof v === "string" && v.length > 0;
  const okLine = (l) =>
    text(l?.key) &&
    text(l.itemId) &&
    text(l.name) &&
    Number.isInteger(l.quantity) &&
    l.quantity > 0 &&
    l.quantity <= 50 &&
    Number.isFinite(l.unitPricePaise) &&
    (l.addons === undefined || Array.isArray(l.addons));
  if (!text(saved?.restaurant?.id) || !Array.isArray(saved.lines) || !saved.lines.every(okLine))
    return EMPTY;
  if (saved.lines.length === 0) return EMPTY;
  return {
    restaurant: { id: saved.restaurant.id, name: String(saved.restaurant.name ?? "") },
    lines: saved.lines,
    addressId: text(saved.addressId) ? saved.addressId : null,
    note: typeof saved.note === "string" ? saved.note.slice(0, 300) : "",
    coupon: text(saved.coupon) ? saved.coupon : null,
  };
}

/** The cart is kept on the device, so closing the app does not lose it. Signing out empties it. */
export const useCart = create(
  persist(
    (set, get) => ({
      // restaurant: { id, name }; addressId, note and coupon are what the customer picked on the Cart and
      // Checkout screens (the server re-checks all of it).
      ...EMPTY,

      setAddress: (addressId) => set({ addressId }),
      setNote: (note) => set({ note }),
      setCoupon: (coupon) => set({ coupon }),

      /** Returns false when the cart holds another restaurant's items (caller must confirm). */
      add(restaurant, line) {
        const { restaurant: current, lines } = get();
        if (current && current.id !== restaurant.id && lines.length > 0) return false;
        const key = lineKey(line);
        const existing = lines.find((l) => l.key === key);
        set({
          restaurant,
          lines: existing
            ? lines.map((l) =>
                l.key === key ? { ...l, quantity: Math.min(50, l.quantity + line.quantity) } : l,
              )
            : [...lines, { ...line, key }],
        });
        return true;
      },

      replaceWith(restaurant, line) {
        set({ restaurant, lines: [{ ...line, key: lineKey(line) }], coupon: null });
      },

      setQuantity(key, quantity) {
        const q = Math.max(0, Math.min(50, quantity));
        const lines = get()
          .lines.map((l) => (l.key === key ? { ...l, quantity: q } : l))
          .filter((l) => l.quantity > 0);
        set({
          lines,
          restaurant: lines.length ? get().restaurant : null,
          ...(lines.length ? {} : { note: "", coupon: null }),
        });
      },

      clear: () => set({ restaurant: null, lines: [], note: "", coupon: null }),
      /** Sign-out: the next person on this phone starts with nothing. */
      reset: () => set(EMPTY),
    }),
    {
      name: "deat.cart",
      version: 1,
      storage: createJSONStorage(() => localStore),
      partialize: ({ restaurant, lines, addressId, note, coupon }) => ({
        restaurant,
        lines,
        addressId,
        note,
        coupon,
      }),
      merge: (saved, current) => ({ ...current, ...readSavedCart(saved) }),
    },
  ),
);

export const selectCount = (s) => s.lines.reduce((n, l) => n + l.quantity, 0);
export const selectDisplayTotal = (s) =>
  s.lines.reduce((sum, l) => sum + l.unitPricePaise * l.quantity, 0);

/** The request body items: ids and quantities only. */
export const toOrderItems = (lines) =>
  lines.map((l) => ({
    itemId: l.itemId,
    ...(l.variantId ? { variantId: l.variantId } : {}),
    quantity: l.quantity,
    ...(l.addons?.length
      ? { addons: l.addons.map((a) => ({ addonId: a.addonId, quantity: a.quantity })) }
      : {}),
    ...(l.note ? { note: l.note } : {}),
  }));
