"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { Link } from "@/native/router";
import { foodImage } from "@/customer/lib/food-images";
import { formatMoney } from "@/customer/lib/format";
import { selectDisplayTotal, useCart } from "@/customer/state/cart";

const step =
  "flex h-9 w-8 items-center justify-center rounded-full text-brand-600 hover:bg-brand-50 active:scale-90";

/** The cart beside the menu on a computer. A phone has the bar at the bottom instead. */
export function CartPanel() {
  const t = useT();
  const lines = useCart((s) => s.lines);
  const restaurant = useCart((s) => s.restaurant);
  const total = useCart(selectDisplayTotal);
  const setQuantity = useCart((s) => s.setQuantity);
  return (
    <section
      aria-label={t("customer.yourCart")}
      className="rounded-[28px] bg-white p-5 shadow-[0_10px_34px_rgba(120,40,10,.09)]"
    >
      <h2 className="text-[23px] font-extrabold text-ink-900">{t("customer.yourCart")}</h2>
      {lines.length === 0 ? (
        <div className="pb-3 pt-5 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- small local picture */}
          <img src="/art/bag.webp" alt="" className="mx-auto h-28 w-28 object-contain" />
          <p className="mt-4 text-[15.5px] text-ink-700">{t("web.cartHint")}</p>
        </div>
      ) : (
        <>
          <p className="text-[14.5px] text-ink-700">{restaurant?.name}</p>
          <ul className="mt-3 max-h-[42dvh] divide-y divide-ink-100 overflow-y-auto">
            {lines.map((line) => {
              const art = foodImage(line.name);
              return (
                <li key={line.key} className="flex animate-pop items-center gap-3 py-3">
                  {/* eslint-disable-next-line @next/next/no-img-element -- small local picture */}
                  {art ? <img src={art} alt="" className="h-11 w-12 object-contain" /> : null}
                  <div className="min-w-0 flex-1">
                    <p className="text-[15.5px] font-extrabold leading-[18px] text-ink-900">
                      {line.name}
                    </p>
                    {line.variantName ? (
                      <p className="text-[13.5px] text-ink-700">{line.variantName}</p>
                    ) : null}
                    <p className="text-[15px] font-bold text-ink-700">
                      {formatMoney(line.unitPricePaise * line.quantity)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center rounded-full border border-brand-200">
                    <button
                      type="button"
                      className={step}
                      aria-label={t("customer.removeOneLabel", { label: line.name })}
                      onClick={() => setQuantity(line.key, line.quantity - 1)}
                    >
                      <Ionicons name="remove" size={16} />
                    </button>
                    <span
                      key={line.quantity}
                      className="min-w-[18px] animate-pop text-center text-[15.5px] font-extrabold"
                    >
                      {line.quantity}
                    </span>
                    <button
                      type="button"
                      className={step}
                      aria-label={t("customer.addOneMoreLabel", { label: line.name })}
                      onClick={() => setQuantity(line.key, line.quantity + 1)}
                    >
                      <Ionicons name="add" size={16} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <Link
            href="/cart"
            className="mt-3 flex items-center justify-between rounded-full bg-cta px-6 py-4 text-[17.5px] font-extrabold text-white shadow-[0_12px_24px_rgba(216,32,28,.28)] transition-transform hover:-translate-y-0.5 active:scale-95"
          >
            <span>{t("customer.viewCart2")}</span>
            <span>{formatMoney(total)}</span>
          </Link>
        </>
      )}
    </section>
  );
}
