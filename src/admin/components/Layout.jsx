import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "@/admin/router";
import { useAttention } from "../lib/attention.js";
import { useAuth } from "../state/auth.jsx";
import { useScope } from "../state/scope.jsx";
import { PanelLogo } from "./brand.jsx";
import { Icon } from "./icons.jsx";
import NotificationBell from "./NotificationBell.jsx";
import QuickSearch from "./QuickSearch.jsx";
import { Select } from "./ui.jsx";

const ALL = ["super_admin", "vendor_owner", "store_manager"];
const OWNER = ["super_admin", "vendor_owner"];
const ADMIN = ["super_admin"];

/** The menu, grouped by what people come here to do. A group with no visible link is not shown. */
const GROUPS = [
  { title: null, links: [{ to: "/", label: "Dashboard", icon: "home", roles: OWNER }] },
  {
    title: "Operations",
    links: [
      { to: "/orders", label: "Orders", icon: "orders", roles: ALL, badge: "orders" },
      { to: "/pos", label: "Counter sale", icon: "pos", roles: ALL },
      { to: "/drivers", label: "Riders", icon: "scooter", roles: ADMIN },
      { to: "/payouts", label: "Payouts", icon: "wallet", roles: ADMIN },
      { to: "/support", label: "Support chat", icon: "chat", roles: ADMIN, badge: "support" },
    ],
  },
  {
    title: "Catalog",
    links: [
      { to: "/menu", label: "Menu & stock", icon: "menu", roles: ALL },
      { to: "/restaurants", label: "Restaurants", icon: "store", roles: ADMIN },
      { to: "/applications", label: "Applications", icon: "users", roles: ADMIN },
      { to: "/catalog", label: "Categories & banners", icon: "layers", roles: ADMIN },
      { to: "/coupons", label: "Coupons", icon: "ticket", roles: ADMIN },
    ],
  },
  {
    title: "Customers",
    links: [
      { to: "/reviews", label: "Reviews", icon: "star", roles: ADMIN },
      { to: "/broadcast", label: "Push broadcast", icon: "megaphone", roles: ADMIN },
      { to: "/customers", label: "Customers", icon: "users", roles: ADMIN },
      { to: "/languages", label: "Languages", icon: "globe", roles: ADMIN },
    ],
  },
  {
    title: "System",
    links: [{ to: "/settings", label: "Settings", icon: "settings", roles: ADMIN }],
  },
];

/** The four pages at the bottom of a phone; "More" opens the whole menu. */
const PHONE_TABS = {
  super_admin: [
    { to: "/", label: "Home", icon: "home" },
    { to: "/orders", label: "Orders", icon: "orders", badge: "orders" },
    { to: "/restaurants", label: "Restaurants", icon: "store" },
    { to: "/support", label: "Support", icon: "chat", badge: "support" },
  ],
  vendor_owner: [
    { to: "/", label: "Home", icon: "home" },
    { to: "/orders", label: "Orders", icon: "orders", badge: "orders" },
    { to: "/pos", label: "Counter sale", icon: "pos" },
    { to: "/menu", label: "Menu", icon: "menu" },
  ],
  store_manager: [
    { to: "/orders", label: "Orders", icon: "orders", badge: "orders" },
    { to: "/pos", label: "Counter sale", icon: "pos" },
    { to: "/menu", label: "Menu", icon: "menu" },
  ],
};

const linkClass = ({ isActive }) =>
  `group flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-bold transition max-md:py-3 ${
    isActive
      ? "bg-brand-600 text-white shadow-[0_8px_18px_rgba(216,32,28,.28)]"
      : "text-muted hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-bg"
  }`;

const tabClass = ({ isActive }) =>
  `relative flex h-16 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${
    isActive ? "text-[#D9430F] dark:text-brand-600" : "text-muted"
  }`;

/** Scrolls a menu (never the page) so the link of the page you are on is not hidden outside it. */
function useActiveLinkInView(pathname) {
  const ref = useRef(null);
  useEffect(() => {
    const nav = ref.current;
    if (!nav) return undefined;
    const show = () => {
      const link = nav.querySelector('[aria-current="page"]');
      if (!link) return;
      const box = nav.getBoundingClientRect();
      const at = link.getBoundingClientRect();
      if (at.left < box.left || at.right > box.right)
        nav.scrollLeft += at.left - box.left - (box.width - at.width) / 2;
      if (at.top < box.top || at.bottom > box.bottom)
        nav.scrollTop += at.top - box.top - (box.height - at.height) / 2;
    };
    // The observer also runs once at the start, and again when the menu changes size (a turned phone).
    const observer = new ResizeObserver(show);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [pathname]);
  return ref;
}

export default function Layout({ children }) {
  const { pathname } = useLocation();
  const sideNav = useActiveLinkInView(pathname);
  const [open, setOpen] = useState(false); // the menu on a phone
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  const { user, logout } = useAuth();
  const scope = useScope();
  const groups = GROUPS.map((g) => ({
    ...g,
    links: g.links.filter((l) => l.roles.includes(user.role)),
  })).filter((g) => g.links.length > 0);
  const flat = groups.flatMap((g) => g.links);
  const initial = (user.email ?? "?")[0].toUpperCase();
  const hasRestaurants = scope.restaurants.length > 0;
  // The restaurant picker is only there on the pages that follow it.
  const needsRestaurant =
    hasRestaurants && (user.role !== "super_admin" || ["/pos", "/menu"].includes(pathname));
  const tabs = PHONE_TABS[user.role] ?? [];
  const onTab = tabs.some((l) => l.to === pathname);

  const a = useAttention();
  const badges = {
    orders: (a?.newOrders ?? 0) + (a?.awaitingDriver ?? 0),
    support: a?.openSupport ?? 0,
  };
  const waiting = [
    {
      key: "new",
      n: a?.newOrders,
      text: (n) => `${n} new ${n === 1 ? "order is" : "orders are"} waiting`,
      to: "/orders",
      icon: "orders",
    },
    {
      key: "driver",
      n: a?.awaitingDriver,
      text: (n) => `${n} ${n === 1 ? "delivery needs" : "deliveries need"} a rider`,
      to: "/orders",
      icon: "truck",
    },
    {
      key: "chat",
      n: a?.openSupport,
      text: (n) => `${n} support ${n === 1 ? "chat is" : "chats are"} waiting for a reply`,
      to: "/support",
      icon: "chat",
    },
    {
      key: "stock",
      n: a?.lowStock,
      text: (n) => `${n} ${n === 1 ? "dish is" : "dishes are"} running low`,
      to: "/menu",
      icon: "menu",
    },
  ]
    .filter((w) => w.n > 0)
    .map((w) => ({ key: w.key, text: w.text(w.n), to: w.to, icon: w.icon }));

  const more = (className) => (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-expanded={open}
      aria-controls="admin-menu"
      className={className}
    >
      <Icon name="list" className="h-6 w-6" />
      <span>More</span>
    </button>
  );

  return (
    <div className="flex min-h-screen">
      {open ? (
        <button
          type="button"
          aria-label="Close menu"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
        />
      ) : null}
      <aside
        id="admin-menu"
        className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-72 shrink-0 flex-col border-r border-line bg-card transition-[transform,visibility] duration-200 md:visible md:sticky md:top-0 md:z-auto md:w-64 md:translate-x-0 ${
          open ? "translate-x-0" : "invisible -translate-x-full"
        }`}
      >
        <div className="flex items-start justify-between px-5 pb-4 pt-5">
          <div>
            <PanelLogo />
            <p className="mt-1.5 text-xs font-bold text-muted">Admin</p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
            className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-muted md:hidden"
          >
            <Icon name="x" className="h-5 w-5" />
          </button>
        </div>

        <nav
          ref={sideNav}
          className="flex-1 space-y-4 overflow-y-auto px-3 pb-4 pt-1 [scrollbar-width:none]"
          aria-label="Main"
        >
          {groups.map((g) => (
            <div key={g.title ?? "top"}>
              {g.title ? (
                <div className="mb-1 px-3 text-xs font-bold text-faint">{g.title}</div>
              ) : null}
              <div className="space-y-0.5">
                {g.links.map((l) => (
                  <NavLink key={l.to} to={l.to} end={l.to === "/"} className={linkClass}>
                    <Icon name={l.icon} className="h-5 w-5 shrink-0" />
                    {l.label}
                    {l.badge && badges[l.badge] > 0 ? (
                      <span className="ml-auto min-w-6 rounded-full bg-brand-600 px-2 py-0.5 text-center text-xs font-bold text-white group-aria-[current=page]:bg-white group-aria-[current=page]:text-[#D8201C]">
                        {badges[l.badge] > 99 ? "99+" : badges[l.badge]}
                        <span className="sr-only"> waiting</span>
                      </span>
                    ) : null}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3">
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-bg p-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">
              {initial}
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-sm font-bold text-ink">{user.email}</div>
              <div className="text-xs capitalize text-faint">{user.role.replace("_", " ")}</div>
            </div>
            <button
              type="button"
              onClick={logout}
              aria-label="Log out"
              title="Log out"
              className="rounded-full p-2 text-muted hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-card"
            >
              <Icon name="logout" className="h-[18px] w-[18px]" />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-card px-4 py-2 md:hidden">
          <div className="flex-1">
            <PanelLogo size={22} />
          </div>
          <QuickSearch links={flat} />
          <NotificationBell items={waiting} />
        </header>

        <div
          className={`mx-auto flex w-full max-w-[1480px] items-center gap-3 px-4 pt-3 md:px-8 md:pt-5 ${
            needsRestaurant ? "" : "max-md:hidden"
          }`}
        >
          {needsRestaurant ? (
            <label className="flex min-w-0 items-center gap-2.5 max-md:flex-1">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-card">
                <Icon name="store" />
              </span>
              <span className="sr-only">Working on</span>
              <Select
                className="font-bold md:!w-80"
                value={scope.current?.id ?? ""}
                onChange={(e) => scope.setCurrentId(e.target.value)}
              >
                {scope.restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </Select>
            </label>
          ) : null}
          <div className="ml-auto hidden items-center gap-2.5 md:flex">
            <QuickSearch links={flat} wide />
            <NotificationBell items={waiting} />
          </div>
        </div>

        <main
          className={`mx-auto w-full max-w-[1480px] flex-1 px-4 pt-4 md:px-8 md:pb-12 md:pt-3 ${
            onTab ? "max-md:pb-[calc(88px+env(safe-area-inset-bottom))]" : "max-md:pb-[88px]"
          }`}
        >
          {children}
        </main>

        <nav
          aria-label="Shortcuts"
          className={`fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:hidden ${
            onTab ? "" : "hidden"
          }`}
        >
          <ul className="flex">
            {tabs.map((l) => (
              <li key={l.to} className="min-w-0 flex-1">
                <NavLink to={l.to} end={l.to === "/"} className={tabClass}>
                  <Icon name={l.icon} className="h-6 w-6" />
                  {l.label}
                  {l.badge && badges[l.badge] > 0 ? (
                    <span className="absolute left-[calc(50%+5px)] top-1.5 min-w-5 rounded-full bg-brand-600 px-1 text-center text-[11px] font-bold leading-5 text-white">
                      {badges[l.badge] > 99 ? "99+" : badges[l.badge]}
                      <span className="sr-only"> waiting</span>
                    </span>
                  ) : null}
                </NavLink>
              </li>
            ))}
            <li className="min-w-0 flex-1">{more(tabClass({ isActive: false }))}</li>
          </ul>
        </nav>
        {/* on the other pages of a phone: a round button for the menu */}
        {onTab ? null : (
          <div className="fixed bottom-[max(16px,env(safe-area-inset-bottom))] left-4 z-30 md:hidden">
            {more(
              "flex h-14 w-14 items-center justify-center rounded-full bg-title text-white shadow-lg dark:bg-brand-600 [&>span]:sr-only",
            )}
          </div>
        )}
      </div>
    </div>
  );
}
