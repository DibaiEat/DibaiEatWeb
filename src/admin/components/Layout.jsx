import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "@/admin/router";
import { api } from "../lib/api.js";
import { useAuth } from "../state/auth.jsx";
import { useScope } from "../state/scope.jsx";
import { Corner } from "@/core/stand";
import { Logo } from "./brand.jsx";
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
      { to: "/pos", label: "POS", icon: "pos", roles: ALL },
      { to: "/drivers", label: "Drivers", icon: "truck", roles: ADMIN },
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

const linkClass = ({ isActive }) =>
  `group flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-bold transition ${
    isActive
      ? "bg-brand-600 text-white shadow-[0_8px_18px_rgba(216,32,28,.28)]"
      : "text-muted hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-bg"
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
  // On a phone the restaurant picker only takes room on the pages that follow it.
  const needsRestaurant =
    hasRestaurants && (user.role !== "super_admin" || ["/pos", "/menu"].includes(pathname));

  // What is waiting for a person (real counts from the API, refreshed every 30 seconds).
  const restaurantId = scope.current?.id ?? null;
  const attention = useQuery({
    queryKey: ["attention", user.role, restaurantId],
    queryFn: () =>
      user.role === "super_admin"
        ? api.get("/v1/admin/attention")
        : api.get(`/v1/restaurants/${restaurantId}/attention`),
    enabled: user.role === "super_admin" || Boolean(restaurantId),
    refetchInterval: 30_000,
  });
  const a = attention.data?.attention;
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
      text: (n) => `${n} ${n === 1 ? "delivery needs" : "deliveries need"} a driver`,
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
        <div className="px-5 pb-4 pt-5">
          <Logo />
          <p className="mt-1 text-xs font-bold text-faint">Admin</p>
        </div>

        <nav
          ref={sideNav}
          className="flex-1 space-y-5 overflow-y-auto px-3 pb-4 pt-1"
          aria-label="Main"
        >
          {groups.map((g) => (
            <div key={g.title ?? "top"}>
              {g.title ? (
                <div className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-faint">
                  {g.title}
                </div>
              ) : null}
              <div className="space-y-0.5">
                {g.links.map((l) => (
                  <NavLink key={l.to} to={l.to} end={l.to === "/"} className={linkClass}>
                    <Icon name={l.icon} className="h-[18px] w-[18px] shrink-0" />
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
          <div className="flex items-center gap-3 rounded-3xl bg-bg p-2.5">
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
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-card px-3 py-2 md:hidden">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            aria-expanded={open}
            aria-controls="admin-menu"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-ink active:bg-bg"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
          <span className="lean flex-1 truncate text-lg font-extrabold text-title">
            {flat.find((l) => l.to === pathname)?.label ?? "DEat Admin"}
          </span>
          <QuickSearch links={flat} />
          <NotificationBell items={waiting} />
        </header>

        <div
          className={`flex items-center justify-between gap-3 border-b border-line bg-card px-4 py-2.5 md:px-6 ${
            needsRestaurant ? "" : "max-md:hidden"
          }`}
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {hasRestaurants ? (
              <>
                <span className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-faint">
                  <Icon name="store" className="h-4 w-4" />{" "}
                  <span className="max-sm:sr-only">Working on</span>
                </span>
                <div className="w-72 min-w-0">
                  <Select
                    aria-label="Restaurant"
                    value={scope.current?.id ?? ""}
                    onChange={(e) => scope.setCurrentId(e.target.value)}
                  >
                    {scope.restaurants.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </Select>
                </div>
              </>
            ) : null}
          </div>
          <div className="hidden items-center gap-2.5 md:flex">
            <QuickSearch links={flat} />
            <NotificationBell items={waiting} />
            <span
              title={user.email}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white shadow-sm"
            >
              {initial}
            </span>
          </div>
        </div>

        <div className="relative flex-1">
          {/* the waves of the shop, behind the page */}
          <Corner className="right-0 top-0 !block h-[130px] w-[40vw] md:h-[clamp(150px,14vw,250px)] md:w-[clamp(180px,19vw,350px)]" />
          <Corner className="bottom-0 left-0 h-[clamp(90px,8vw,150px)] w-[clamp(140px,14vw,260px)] rotate-180" />
          <main className="mx-auto max-w-7xl p-4 md:px-8 md:pb-24 md:pt-4">{children}</main>
        </div>
      </div>
    </div>
  );
}
