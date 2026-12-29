"use client";

import { createContext, useContext, useEffect } from "react";
import { useT } from "@/core/i18n";
import { Splash, Wordmark } from "@/core/partner-ui";
import { allowSound } from "@/native/chime";
import { Ionicons } from "@/native/icons";
import { Link, router, usePath } from "@/native/router";

const Session = createContext({ status: "loading", splash: {} });

/** Around every page that needs an account: sends a visitor to the sign-in page (and back afterwards). */
export function SignedInOnly({ children }) {
  const { status, splash } = useContext(Session);
  const path = usePath();
  useEffect(() => {
    if (status === "signedOut")
      router.replace({
        pathname: "/login",
        params: path === "/" ? {} : { next: path + window.location.search },
      });
  }, [status, path]);
  return status === "signedIn" ? children : <Splash {...splash} />;
}

/**
 * The frame of the restaurant and the rider panel: tabs at the bottom of a phone, a menu on the left of
 * a big screen. Before signing in there is only the page itself.
 * `more`: groups of further pages, shown below the tabs in the menu on the left. `foot`: what stands at its end.
 */
export function PartnerShell({
  tabs,
  more = [],
  foot = null,
  badges = {},
  status,
  splash,
  title,
  children,
}) {
  const t = useT();
  const path = usePath();

  useEffect(() => allowSound(), []);

  if (status !== "signedIn")
    return (
      <Session.Provider value={{ status, splash }}>
        <main className="mx-auto flex min-h-dvh w-full flex-col">{children}</main>
      </Session.Provider>
    );

  const onTab = tabs.some((tab) => tab.path === path);
  const badge = (tab, className) =>
    badges[tab.path] > 0 ? (
      <span
        className={`flex h-5 min-w-[20px] items-center justify-center rounded-full bg-brand-600 px-1 text-[11px] font-bold text-white ${className}`}
      >
        {badges[tab.path]}
      </span>
    ) : null;

  return (
    <Session.Provider value={{ status, splash }}>
      <div className="flex min-h-dvh bg-surface">
        <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col overflow-y-auto border-r [scrollbar-width:none] border-ink-100 bg-white p-4 md:flex">
          <Link href="/" className="px-2 py-2">
            <Wordmark size={24} />
          </Link>
          <p className="px-2 pb-5 text-[12px] font-bold text-ink-500">{title}</p>
          <nav className="flex flex-col gap-1">
            {tabs.map((tab) => {
              const on = tab.path === path;
              return (
                <Link
                  key={tab.path}
                  href={tab.path}
                  aria-current={on ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-2xl px-3 py-3 text-[15px] font-bold ${on ? "bg-cta text-white shadow-[0_8px_18px_rgba(216,32,28,.28)]" : "text-ink-700 hover:bg-brand-50"}`}
                >
                  <Ionicons name={on ? tab.icon : `${tab.icon}-outline`} size={22} />
                  {t(tab.label)}
                  {badge(tab, on ? "ml-auto !bg-white !text-brand-600" : "ml-auto")}
                </Link>
              );
            })}
          </nav>
          {more.map((group) => (
            <nav key={group.label} aria-label={t(group.label)} className="mt-4 flex flex-col">
              <p className="px-3 pb-1 text-[12px] font-bold text-ink-500">{t(group.label)}</p>
              {group.links.map((link) => {
                const on = link.path === path;
                return (
                  <Link
                    key={link.path}
                    href={link.path}
                    aria-current={on ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-2xl px-3 py-2 text-[14px] font-semibold ${on ? "bg-cta text-white" : "text-ink-700 hover:bg-brand-50"}`}
                  >
                    <Ionicons name={on ? link.icon : `${link.icon}-outline`} size={20} />
                    {t(link.label)}
                  </Link>
                );
              })}
            </nav>
          ))}
          {foot ? <div className="mt-auto pt-5">{foot}</div> : null}
        </aside>
        <main
          className={`mx-auto flex w-full min-w-0 max-w-4xl flex-1 flex-col has-[.wide-page]:max-w-[1480px] ${onTab ? "pb-[calc(72px+env(safe-area-inset-bottom))]" : "pb-[env(safe-area-inset-bottom)]"} md:px-4 md:pb-8 md:pt-4 xl:px-8`}
        >
          {children}
        </main>
        {onTab ? (
          <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-ink-100 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
            <ul className="flex">
              {tabs.map((tab) => {
                const on = tab.path === path;
                return (
                  <li key={tab.path} className="flex-1">
                    <Link
                      href={tab.path}
                      aria-current={on ? "page" : undefined}
                      className={`relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-bold ${on ? "text-[#D9430F]" : "text-ink-500"}`}
                    >
                      <Ionicons name={on ? tab.icon : `${tab.icon}-outline`} size={25} />
                      {t(tab.label)}
                      {badge(tab, "absolute left-[calc(50%+6px)] top-1.5")}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        ) : null}
      </div>
    </Session.Provider>
  );
}
