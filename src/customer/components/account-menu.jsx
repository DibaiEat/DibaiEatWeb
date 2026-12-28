"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { Link } from "@/native/router";
import { useAuth } from "@/customer/state/auth";

/** The pages that belong to a person. On a computer they share one menu on the left. */
export const ACCOUNT =
  /^\/(profile|orders|order|addresses|favorites|wallet|wallet-add|payment-methods|subscriptions|notifications|support|language|delete-account)(\/|$)/;

const LINKS = [
  ["/orders", "bag-handle", "customer.myOrders", /^\/orders?(\/|$)/],
  ["/favorites", "heart", "customer.favouriteRestaurants"],
  ["/addresses", "location", "customer.savedAddresses"],
  ["/wallet", "wallet", "customer.deatWallet", /^\/wallet/],
  ["/payment-methods", "card", "customer.paymentMethods"],
  ["/subscriptions", "repeat", "customer.scheduledOrders"],
  ["/notifications", "notifications", "notifications.title"],
  ["/support", "headset", "customer.helpSupport"],
  ["/language", "language", "profile.language"],
  ["/profile", "person", "customer.myAccount"],
];

export function AccountMenu({ path }) {
  const t = useT();
  const { user } = useAuth();
  return (
    <aside className="hidden pl-4 lg:block">
      <div className="sticky top-[104px] mb-6 mt-5 rounded-[28px] bg-white p-3 shadow-[0_10px_34px_rgba(120,40,10,.09)]">
        <div className="flex items-center gap-3 px-3 pb-4 pt-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-cta text-[20px] font-extrabold text-white">
            {user?.email?.[0]?.toUpperCase() ?? <Ionicons name="person" size={22} />}
          </span>
          <span className="min-w-0">
            <span className="block text-[17px] font-extrabold text-ink-900">
              {t("customer.myAccount")}
            </span>
            <span className="block truncate text-[13px] text-ink-500">
              {user?.email ?? user?.phone}
            </span>
          </span>
        </div>
        <nav aria-label={t("customer.myAccount")} className="flex flex-col gap-1">
          {LINKS.map(([to, icon, label, match]) => {
            const on = match ? match.test(path) : path.startsWith(to);
            return (
              <Link
                key={to}
                href={to}
                aria-current={on ? "page" : undefined}
                className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-[15px] font-bold transition-colors ${on ? "bg-cta text-white shadow-[0_8px_18px_rgba(216,32,28,.28)]" : "text-ink-700 hover:bg-brand-50"}`}
              >
                <Ionicons name={on ? icon : `${icon}-outline`} size={21} />
                {t(label)}
              </Link>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}
