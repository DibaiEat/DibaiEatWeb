"use client";

import NextLink from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef } from "react";

/**
 * Navigation for the screens. The three parts of the website live under their own address ("" for the
 * shop, "/vendor", "/driver"); a screen only ever says "/orders" and lands in its own part.
 */
const Base = createContext("");
const nav = { next: null, base: "", steps: 0 };

export function toHref(target, base = nav.base) {
  const { pathname, params } = typeof target === "string" ? { pathname: target } : target;
  const rest = { ...params };
  const path = pathname.replace(/\[(\w+)\]/g, (_m, name) => {
    const value = rest[name];
    delete rest[name];
    return encodeURIComponent(String(value));
  });
  const query = new URLSearchParams(
    Object.entries(rest)
      .filter(([, v]) => v !== undefined && v !== null)
      .map(([k, v]) => [k, String(v)]),
  ).toString();
  const full = path === "/" ? base || "/" : `${base}${path}`;
  return query ? `${full}${full.includes("?") ? "&" : "?"}${query}` : full;
}

export const router = {
  push: (to) => nav.next?.push(toHref(to)),
  replace: (to) => nav.next?.replace(toHref(to)),
  back: () => nav.next?.back(),
  /** Whether Back stays on this website (a page opened from a link elsewhere has nothing behind it). */
  canGoBack: () => nav.steps > 0,
};

const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Put once in each part's layout. */
export function NavProvider({ base = "", children }) {
  const next = useRouter();
  const pathname = usePathname();
  const last = useRef(null);
  useBrowserLayoutEffect(() => {
    nav.next = next;
    nav.base = base;
  }, [next, base]);
  useEffect(() => {
    if (last.current !== null && last.current !== pathname) nav.steps += 1;
    last.current = pathname;
  }, [pathname]);
  return <Base.Provider value={base}>{children}</Base.Provider>;
}

/** The address inside this part of the website: "/vendor/orders" is "/orders". */
export function usePath() {
  const base = useContext(Base);
  const pathname = usePathname() ?? "/";
  return pathname.slice(base.length) || "/";
}

export function useLocalSearchParams() {
  const params = useParams();
  const query = useSearchParams();
  return useMemo(
    () => ({ ...Object.fromEntries(query?.entries() ?? []), ...params }),
    [params, query],
  );
}

/** A web page is "in front" while it is shown, so this runs on opening and cleans up on leaving. */
export function useFocusEffect(effect) {
  useEffect(() => effect(), [effect]);
}

/** A real link (can be opened in a new tab, seen by search engines) with this part's address. */
export function Link({ href, ...props }) {
  const base = useContext(Base);
  return <NextLink href={toHref(href, base)} {...props} />;
}
