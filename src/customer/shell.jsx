"use client";

import { useEffect, useState } from "react";
import { useI18n, useT } from "@/core/i18n";
import { Providers } from "@/core/providers";
import { Ionicons } from "@/native/icons";
import { Link, router, usePath } from "@/native/router";
import { PageWaves } from "@/core/stand";
import { ACCOUNT, AccountMenu } from "@/customer/components/account-menu";
import { Logo } from "@/customer/components/home-ui";
import { LocationSheet, openLocationSheet } from "@/customer/components/location-sheet";
import { client, loginHref, queryClient } from "@/customer/lib/api";
import { useNoticeToasts } from "@/customer/lib/notices";
import { HOME_TOWN } from "@/customer/lib/town";
import { useDeliveryArea, useTown } from "@/customer/lib/use-delivery-area";
import { useAuth } from "@/customer/state/auth";
import { selectCount, useCart } from "@/customer/state/cart";
import { useLocation } from "@/customer/state/location";

/** Pages with a button of their own at the bottom, or a single task: no tab bar there. */
const FOCUSED =
  /^\/(restaurant|cart|checkout|login|verify|support|schedule|rate|wallet-add|addresses\/new)(\/|$)/;
const WIDE = /^\/(search|restaurants|restaurant|coupons)(\/|$)/;

/** The cart and the checkout: two columns on a computer. */
const ORDERING = /^\/(cart|checkout)(\/|$)/;
const RESTAURANT = /^\/restaurant(\/|$)/;
const SIGN_IN = /^\/(login|verify)(\/|$)/;

const TABS = [
  { path: "/", label: "tabs.home", icon: "home" },
  { path: "/search", label: "tabs.search", icon: "search" },
  { path: "/cart" },
  { path: "/orders", label: "tabs.orders", icon: "receipt" },
  { path: "/profile", label: "tabs.profile", icon: "person" },
];

function CartBadge({ count, className }) {
  if (!count) return null;
  return (
    <span
      className={`absolute flex h-[22px] min-w-[22px] items-center justify-center rounded-full border-2 border-white bg-cta px-1 text-[10px] font-bold text-white ${className}`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

/** The bar at the bottom of the phone: five things, always in the same place. */
function TabBar({ path }) {
  const t = useT();
  const count = useCart(selectCount);
  return (
    <nav aria-label={t("customer.menu")} className="fixed inset-x-0 bottom-0 z-40 md:hidden">
      {/* the hump around the cart button, behind the bar */}
      <span className="absolute left-1/2 top-[-20px] h-[82px] w-[82px] -translate-x-1/2 rounded-full bg-white shadow-[0_-6px_16px_rgba(27,27,31,.08)]" />
      <ul className="relative flex rounded-t-[28px] bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(27,27,31,.08)]">
        {TABS.map((tab) => {
          const on = tab.path === path;
          if (tab.path === "/cart")
            return (
              <li key="cart" className="relative flex-1">
                <Link
                  href="/cart"
                  data-cart=""
                  aria-label={count ? t("customer.cartCountItems", { count }) : t("customer.cart")}
                  className="absolute left-1/2 top-[-11px] flex h-16 w-16 -translate-x-1/2 items-center justify-center rounded-full border-4 border-[#FFC21A] bg-cta text-white shadow-lg shadow-brand-600/30 transition-transform active:scale-90"
                >
                  <Ionicons name="cart" size={26} />
                  <CartBadge key={count} count={count} className="-right-2 -top-2 animate-pop" />
                </Link>
              </li>
            );
          return (
            <li key={tab.path} className="flex-1">
              <Link
                href={tab.path}
                aria-current={on ? "page" : undefined}
                className={`flex h-[66px] flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${on ? "text-brand-600" : "text-ink-500"}`}
              >
                <span
                  className={`flex h-8 w-[52px] items-center justify-center rounded-full ${on ? "animate-pop bg-cta text-white shadow-md shadow-brand-600/30" : ""}`}
                >
                  <Ionicons name={on ? tab.icon : `${tab.icon}-outline`} size={on ? 20 : 23} />
                </span>
                {t(tab.label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

const LINKS = [
  {
    path: "/restaurants",
    also: /^\/restaurant\//,
    label: "customer.restaurants",
    icon: "storefront",
  },
  { path: "/coupons", label: "customer.offers2", icon: "pricetag" },
  { path: "/orders", also: /^\/order\//, label: "tabs.orders", icon: "receipt" },
];

/** A page of the header: the open one is red, on the yellow brush line of the headlines. */
function TopLink({ link, path }) {
  const t = useT();
  const on = path === link.path || Boolean(link.also?.test(path));
  return (
    <Link
      href={link.path}
      aria-current={on ? "page" : undefined}
      className={`group relative flex h-12 items-center gap-2 rounded-full px-1.5 text-[14px] font-extrabold transition-colors lg:px-2.5 lg:text-[15px] xl:px-3.5 ${on ? "text-brand-600" : "text-ink-900 hover:text-brand-600"}`}
    >
      <Ionicons
        name={on ? link.icon : `${link.icon}-outline`}
        size={19}
        className="hidden transition-transform duration-200 group-hover:-rotate-12 group-hover:scale-110 xl:block"
      />
      {t(link.label)}
      <svg
        viewBox="0 0 200 14"
        preserveAspectRatio="none"
        aria-hidden="true"
        className={`absolute inset-x-2 bottom-1 h-[7px] w-[calc(100%-16px)] origin-left transition-transform duration-300 ${on ? "" : "scale-x-0 group-hover:scale-x-100"}`}
      >
        <path
          d="M3 9C46 3 128 2 197 5c-46 0-92 2-128 6"
          fill="none"
          stroke="#FFC21A"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </Link>
  );
}

/** The header of the site on a tablet or computer. The page runs on behind its round corners. */
function TopBar({ path }) {
  const t = useT();
  const count = useCart(selectCount);
  const { status, user } = useAuth();
  const { areaLabel, pincode } = useDeliveryArea();
  const [q, setQ] = useState("");
  return (
    <header className="sticky top-0 z-40 hidden rounded-b-[32px] bg-white shadow-[0_10px_30px_rgba(120,40,10,.12)] md:block">
      <div className="wide flex h-[84px] items-center gap-2 lg:gap-4 xl:gap-6">
        <Link
          href="/"
          aria-label={t("customer.goHome")}
          className="shrink-0 transition-transform duration-200 hover:scale-105"
        >
          <Logo />
        </Link>
        <button
          type="button"
          onClick={openLocationSheet}
          aria-label={`${t("customer.changeDeliveryAddress")}: ${areaLabel}`}
          className="group flex max-w-[250px] items-center gap-1.5 rounded-full bg-[#FFF1DC] py-1.5 pl-1.5 pr-2 lg:shrink-0 lg:gap-2.5 lg:pr-4 max-lg:min-w-0 text-left transition-colors hover:bg-[#FFE6BF]"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cta text-white shadow-md lg:h-10 lg:w-10 shadow-brand-600/30 transition-transform group-hover:-translate-y-0.5">
            <Ionicons name="location" size={20} />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[11px] font-semibold leading-4 text-ink-700 max-lg:hidden">
              {t("customer.deliverTo")}
            </span>
            <span className="block truncate text-[13.5px] font-extrabold leading-5 lg:text-[14px] text-ink-900">
              {areaLabel} <span className="max-lg:hidden">{pincode}</span>
            </span>
          </span>
          <Ionicons name="chevron-down" size={15} className="shrink-0" />
        </button>
        <form
          role="search"
          className="hidden min-w-0 flex-1 items-center rounded-full border-2 border-[#F6E4CF] bg-surface p-1 pl-5 transition-colors focus-within:border-[#FFC21A] focus-within:bg-white min-[1180px]:flex"
          onSubmit={(e) => {
            e.preventDefault();
            router.push({ pathname: "/search", params: q.trim() ? { q: q.trim() } : {} });
          }}
        >
          <input
            type="search"
            value={q}
            maxLength={60}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("customer.searchRestaurantsDishesOrCuisines")}
            aria-label={t("customer.searchRestaurantsDishesOrCuisines")}
            className="h-10 w-full min-w-0 text-ellipsis bg-transparent pr-3 text-[15px] font-medium outline-none"
          />
          <button
            type="submit"
            aria-label={t("tabs.search")}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cta text-white transition-transform hover:scale-110 active:scale-90"
          >
            <Ionicons name="search" size={19} />
          </button>
        </form>
        <nav className="ml-auto flex shrink-0 items-center gap-1">
          <Link
            href="/search"
            aria-label={t("tabs.search")}
            className="flex h-12 w-10 items-center justify-center rounded-full hover:bg-brand-50 lg:w-12 min-[1180px]:hidden"
          >
            <Ionicons name="search" size={22} />
          </Link>
          {LINKS.map((link) => (
            <TopLink key={link.path} link={link} path={path} />
          ))}
          <Link
            href="/cart"
            data-cart=""
            aria-label={count ? t("customer.cartCountItems", { count }) : t("customer.cart")}
            className="relative ml-1 flex h-12 w-12 lg:ml-2 items-center justify-center rounded-full bg-[#FFC21A] text-[#2A0F0A] shadow-md shadow-[#FFC21A]/40 transition-transform hover:scale-110 active:scale-90"
          >
            <Ionicons name="cart" size={23} />
            <CartBadge key={count} count={count} className="-right-1.5 -top-1.5 animate-pop" />
          </Link>
          {status === "signedOut" ? (
            <Link
              href={loginHref(path)}
              className="ml-2 flex h-12 items-center gap-2 whitespace-nowrap rounded-full bg-cta px-4 text-[14px] lg:ml-2.5 lg:px-5 lg:text-[15px] font-extrabold text-white shadow-lg shadow-brand-600/30 transition-transform hover:scale-105 active:scale-95 xl:px-6"
            >
              <Ionicons name="person" size={18} className="max-lg:hidden" />
              {t("web.signIn")}
            </Link>
          ) : (
            <Link
              href="/profile"
              aria-label={t("tabs.profile")}
              className="ml-2.5 flex h-12 w-12 items-center justify-center rounded-full bg-cta text-[18px] font-black text-white ring-[3px] ring-inset ring-[#FFC21A] transition-transform hover:scale-110 active:scale-90"
            >
              {user?.email?.[0]?.toUpperCase() ?? <Ionicons name="person" size={20} />}
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}

function Footer() {
  const t = useT();
  const town = useTown();
  const { code, languages } = useI18n();
  const current = languages.find((l) => l.code === code);
  const link = "py-1.5 text-[14px] text-white/75 hover:text-white";
  return (
    <footer className="bg-ink-900 text-white">
      <div className="wide grid grid-cols-2 gap-x-6 gap-y-8 py-10 md:grid-cols-4 md:py-14">
        <div className="col-span-2">
          <p className="text-[24px] font-black italic leading-none">
            DEAT <span className="text-brand-500">DibaiEat</span>
          </p>
          <p className="mt-3 max-w-xs text-[14px] leading-6 text-white/75">
            {t("customer.foodYouLoveDeliveredFast")}
            <br />
            {t("web.townPlace", { city: town, pincode: HOME_TOWN.pincode })}
          </p>
          <Link
            href="/language"
            className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/25 px-4 py-2 text-[13px] font-bold hover:bg-white/10"
          >
            <Ionicons name="language" size={16} /> {current?.nativeName ?? t("profile.language")}
          </Link>
        </div>
        <div className="flex flex-col">
          <p className="mb-1.5 font-extrabold">{t("web.partners")}</p>
          <a className={link} href="/vendor">
            {t("web.restaurantPartner")}
          </a>
          <a className={link} href="/driver">
            {t("web.deliveryPartner")}
          </a>
        </div>
        <div className="flex flex-col">
          <p className="mb-1.5 font-extrabold">{t("web.help")}</p>
          <Link className={link} href="/support">
            {t("customer.helpSupport")}
          </Link>
          <Link className={link} href="/privacy">
            {t("legal.privacy")}
          </Link>
          <Link className={link} href="/terms">
            {t("legal.terms")}
          </Link>
        </div>
      </div>
    </footer>
  );
}

function Frame({ children }) {
  const path = usePath();
  useNoticeToasts();
  const initPlace = useLocation((s) => s.init);
  useEffect(() => {
    initPlace();
  }, [initPlace]);

  const signedIn = useAuth((s) => s.status === "signedIn");

  const focused = FOCUSED.test(path);
  const account = signedIn && ACCOUNT.test(path);
  const width =
    path === "/" || SIGN_IN.test(path)
      ? ""
      : WIDE.test(path) || account
        ? "wide-list"
        : ORDERING.test(path)
          ? "max-w-[1240px]"
          : "max-w-[1080px]";
  return (
    <div className="site flex min-h-dvh flex-col bg-surface">
      <TopBar path={path} />
      <div
        className={`relative isolate flex flex-1 flex-col overflow-clip md:-mt-8 ${path === "/" ? "" : "md:pt-8"}`}
      >
        {path === "/" || SIGN_IN.test(path) || RESTAURANT.test(path) ? null : <PageWaves />}
        <main
          className={`mx-auto flex w-full flex-1 flex-col ${width} ${focused ? "" : `pb-[calc(80px+env(safe-area-inset-bottom))] ${path === "/" ? "md:pb-10" : "md:pb-16"}`}`}
        >
          {account ? (
            <div className="flex flex-1 flex-col lg:grid lg:grid-cols-[288px_minmax(0,1fr)] lg:gap-2">
              <AccountMenu path={path} />
              <div className="flex min-w-0 flex-1 flex-col">{children}</div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
      {focused ? null : (
        <div className="hidden md:block">
          <Footer />
        </div>
      )}
      {focused ? null : <TabBar path={path} />}
      <LocationSheet />
    </div>
  );
}

export function CustomerShell({ children }) {
  return (
    <Providers client={client} queryClient={queryClient} useAuth={useAuth}>
      <Frame>{children}</Frame>
    </Providers>
  );
}
