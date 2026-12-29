"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { Link, router } from "@/native/router";
import { goSearch, Logo } from "@/customer/components/home-ui";
import { openLocationSheet } from "@/customer/components/location-sheet";
import { bigArt, FOOD_ART } from "@/customer/lib/food-images";
import { Bit } from "./bits";
import { Sparks } from "./section-head";

const LIGHT = {
  fg: "#fff",
  pop: "#FFC21A",
  brush: "#FF8A3C",
  glow: "rgb(255 255 255 / .2)",
  corner: "#FFB400",
  ctaBg: "#FFC21A",
  ctaFg: "#2A0F0A",
};
const DARK = {
  fg: "#2A0F0A",
  pop: "#C4120F",
  brush: "#F2511E",
  glow: "rgb(255 255 255 / .72)",
  corner: "#C4120F",
  ctaBg: "#2A0F0A",
  ctaFg: "#fff",
};

/** What the stage can serve. The whole stage takes the colour of the dish. */
const DISHES = [
  {
    key: "burger",
    word: "web.dishBurger",
    art: FOOD_ART.burger,
    match: /burger/i,
    bg: "#DB241F",
    deep: "#BC1511",
    ...LIGHT,
    bits: ["leaf", "onion", "cheese", "tomato"],
  },
  {
    key: "pizza",
    word: "web.dishPizza",
    art: FOOD_ART.pizza,
    match: /pizza/i,
    bg: "#0E6B3F",
    deep: "#0A5431",
    ...LIGHT,
    bits: ["capsicum", "cheese", "tomato", "onion"],
  },
  {
    key: "biryani",
    word: "web.dishBiryani",
    art: FOOD_ART.biryani,
    match: /biryani/i,
    bg: "#6B1A50",
    deep: "#52103C",
    ...LIGHT,
    steam: true,
    bits: ["mint", "chilli", "onion", "tomato"],
  },
  {
    key: "paneer",
    word: "web.dishPaneer",
    art: FOOD_ART.paneer,
    match: /paneer/i,
    bg: "#FFBE1F",
    deep: "#FFA408",
    ...DARK,
    steam: true,
    bits: ["paneer", "mint", "chilli", "onion"],
  },
];

/** Where the pieces fly to, in % of the dish box: x, y, size (% wide), depth (px it follows the mouse). */
const SPOTS = [
  { x: 4, y: 0, size: 16, depth: 26, turn: -14 },
  { x: 84, y: -3, size: 14, depth: 38, turn: 20 },
  { x: 88, y: 78, size: 17, depth: 54, turn: 8 },
  { x: -3, y: 72, size: 13, depth: 44, turn: 30 },
];

const POINTS = [
  { icon: "bicycle-outline", text: "web.pointFast" },
  { icon: "pricetag-outline", text: "web.pointOffers" },
  { icon: "shield-checkmark-outline", text: "web.pointSafe" },
];

/** The room behind a dish: its colour with light on the left, a wave on the floor and two coloured corners. */
function Room({ dish, className = "" }) {
  return (
    <span
      aria-hidden="true"
      className={`absolute inset-0 overflow-hidden ${className}`}
      style={{
        background: `radial-gradient(60% 75% at 24% 30%, ${dish.glow}, transparent), ${dish.bg}`,
      }}
    >
      <svg
        viewBox="0 0 100 40"
        preserveAspectRatio="none"
        className="absolute bottom-0 right-0 h-[38%] w-full md:h-[30%] md:w-[78%]"
      >
        <path fill={dish.deep} d="M0 40C27 38 30 9 56 5 74 2 86 8 100 5V40Z" />
      </svg>
      <span
        className="absolute -right-[10vw] -top-[13vw] aspect-square w-[25vw] rounded-full max-md:hidden"
        style={{ backgroundColor: dish.corner }}
      />
      <svg
        viewBox="0 0 100 30"
        preserveAspectRatio="none"
        className="absolute bottom-0 left-0 h-[7%] w-[56%] md:h-[10%] md:w-[24%]"
      >
        <path fill={dish.corner} d="M0 0C18 18 52 30 100 30H0Z" />
      </svg>
    </span>
  );
}

/** The round table the dish stands on, in the colour of the room. */
export function Table({ dish }) {
  return (
    <svg
      viewBox="0 0 400 96"
      aria-hidden="true"
      className="absolute inset-x-[1%] -bottom-[13%] w-[98%] drop-shadow-[0_18px_22px_rgba(0,0,0,.22)]"
    >
      <path fill={dish.deep} d="M4 38v20c0 20 88 36 196 36s196-16 196-36V38Z" />
      <path fill="#000" fillOpacity=".1" d="M4 38v20c0 20 88 36 196 36s196-16 196-36V38Z" />
      <ellipse cx="200" cy="38" rx="196" ry="36" fill={dish.bg} />
      <ellipse cx="200" cy="38" rx="196" ry="36" fill="#fff" fillOpacity=".32" />
      <ellipse cx="200" cy="41" rx="138" ry="22" fill="#000" fillOpacity=".2" />
    </svg>
  );
}

/** Only dishes that somebody nearby really sells (all of them when the list says nothing). */
function menuOf(categories) {
  const found = DISHES.map((d) => ({
    ...d,
    search: categories.find((c) => d.match.test(c.name))?.name,
  })).filter((d) => d.search);
  return found.length ? found : DISHES;
}

/** The dish's name. English letters land one after the other; Hindi letters join up, so the word moves whole. */
function Word({ text, color, brush }) {
  const letters = /^[\x20-\x7e]+$/.test(text) ? [...text] : [text];
  return (
    <span className="relative inline-block whitespace-nowrap" style={{ color }}>
      <svg
        viewBox="0 0 200 16"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute -bottom-[.06em] left-[12%] -z-10 h-[.16em] w-[88%] animate-fade [animation-delay:500ms] [animation-fill-mode:backwards]"
      >
        <path fill={brush} d="M0 14C50 2 130-2 198 6c3 0 3 4-1 4C130 5 60 8 0 14Z" />
      </svg>
      {letters.map((letter, i) => (
        <span
          key={i}
          className="inline-block animate-land"
          style={{ animationDelay: `${120 + i * 45}ms` }}
        >
          {letter}
        </span>
      ))}
    </span>
  );
}

function RoundLink({ icon, label, href, count = 0, dot = false }) {
  return (
    <Link
      href={href}
      aria-label={count ? `${label}, ${count}` : label}
      className="relative ml-2 flex h-11 w-11 items-center justify-center rounded-full bg-white text-ink-900 shadow-md shadow-black/10 active:scale-90"
    >
      <Ionicons name={icon} size={23} />
      {count > 0 ? (
        <span
          key={count}
          className="absolute -right-1 -top-1 min-w-[20px] animate-pop rounded-full bg-cta px-1 text-center text-[11px] font-bold leading-5 text-white"
        >
          {count > 99 ? "99+" : count}
        </span>
      ) : dot ? (
        <span className="absolute right-2 top-2 h-3 w-3 rounded-full bg-cta ring-2 ring-white" />
      ) : null}
    </Link>
  );
}

/**
 * The stage at the top of the home page. One dish at a time rolls in, floods the page with its colour and
 * throws its ingredients around; the button always orders what is on stage. It changes by itself (the
 * ring around the small picture shows when), by tapping a small picture or by swiping, and can be paused.
 * All movement is CSS: with "reduce motion" switched on it simply stands still.
 */
export function Hero({
  categories,
  city,
  pincode,
  areaLabel,
  cartCount,
  unread,
  filtersOn,
  onFilter,
  onMenu,
}) {
  const t = useT();
  const menu = menuOf(categories);
  const [{ now, before }, setStage] = useState({ now: DISHES.length - 1, before: null });
  const [paused, setPaused] = useState(false);
  const [away, setAway] = useState(false);
  const [q, setQ] = useState("");
  const stage = useRef(null);
  const touch = useRef(null);

  const index = now % menu.length;
  const dish = menu[index];
  const last = before === null ? null : menu[before % menu.length];
  const show = (i) => setStage((s) => (i === s.now ? s : { now: i, before: s.now }));
  const step = (by) => show((index + by + menu.length) % menu.length);
  const order = () => (dish.search ? goSearch(dish.search) : router.push("/restaurants"));

  // Nothing moves while the stage is scrolled away: a phone's battery is worth more than that.
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => setAway(!e.isIntersecting), {
      threshold: 0.15,
    });
    watch.observe(stage.current);
    return () => watch.disconnect();
  }, []);

  // The next dish is fetched while this one is on, so it never rolls in half loaded.
  const next = menu[(index + 1) % menu.length].key;
  useEffect(() => {
    const timer = setTimeout(() => Object.assign(new window.Image(), bigArt(next)), 1500);
    return () => clearTimeout(timer);
  }, [next]);

  const follow = (e) => {
    if (e.pointerType !== "mouse") return;
    const box = stage.current.getBoundingClientRect();
    stage.current.style.setProperty("--px", ((e.clientX - box.left) / box.width - 0.5).toFixed(3));
    stage.current.style.setProperty("--py", ((e.clientY - box.top) / box.height - 0.5).toFixed(3));
  };

  const word = t(dish.word);
  return (
    <section
      ref={stage}
      onPointerMove={follow}
      onTouchStart={(e) => (touch.current = [e.touches[0].clientX, e.touches[0].clientY])}
      onTouchEnd={(e) => {
        if (!touch.current) return;
        const x = e.changedTouches[0].clientX - touch.current[0];
        const y = e.changedTouches[0].clientY - touch.current[1];
        touch.current = null;
        if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y) * 1.5) step(x < 0 ? 1 : -1);
      }}
      data-still={away || undefined}
      className="stage relative isolate h-[610px] overflow-clip transition-colors duration-500 md:h-[clamp(540px,min(calc(100dvh-52px),80vw),932px)]"
      style={{ backgroundColor: (last ?? dish).bg, color: dish.fg }}
    >
      <h1 className="sr-only">
        {t("customer.deliciousFood")} {t("customer.atYour")} {t("customer.doorstep")}
      </h1>

      {/* ---- the room of the new dish floods out from behind it, over the one before ---- */}
      {last ? <Room dish={last} className="-z-30" /> : null}
      <Room
        key={`room${dish.key}`}
        dish={dish}
        className={`-z-20 ${last ? "animate-flood" : ""}`}
      />

      {/* ---- phone: menu, logo, bell and cart (a big screen has them in the bar above) ---- */}
      <div className="flex items-center justify-between px-3 pt-2 md:hidden">
        <div className="flex items-center">
          <button
            type="button"
            onClick={onMenu}
            aria-label={t("customer.menu")}
            className="mr-2 flex h-11 w-11 items-center justify-center rounded-full bg-white text-ink-900 shadow-md shadow-black/10 active:scale-90"
          >
            <Ionicons name="menu" size={25} />
          </button>
          <Logo mono />
        </div>
        <div className="flex">
          <RoundLink
            icon="notifications-outline"
            label={t("profile.notifications")}
            href="/notifications"
            dot={unread > 0}
          />
          <RoundLink
            icon="cart-outline"
            label={t("customer.cart")}
            href="/cart"
            count={cartCount}
          />
        </div>
      </div>

      <div className="wide h-full max-md:!px-0 md:relative">
        <div className="stage-words relative z-10 px-4 md:flex md:h-full md:w-1/2 md:flex-col lg:w-[56%] md:justify-center md:px-0 md:pb-[104px] md:pt-8">
          <button
            type="button"
            onClick={openLocationSheet}
            aria-label={`${t("customer.changeDeliveryAddress")}: ${areaLabel}`}
            className="mt-2 inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full bg-black/45 py-1.5 pl-3 pr-3.5 text-left text-[14px] font-bold text-white active:scale-95 md:hidden"
          >
            <Ionicons name="location" size={19} />
            <span className="truncate">
              {areaLabel} {pincode}
            </span>
            <Ionicons name="chevron-down" size={15} />
          </button>

          {city ? (
            <p className="relative mb-4 hidden w-fit items-center gap-2.5 rounded-full bg-white/75 py-2 pl-3 pr-5 text-[15px] font-bold text-[#2A0F0A] shadow-lg shadow-black/10 md:flex lg:text-[17px]">
              <Ionicons name="flame" size={24} color="#F2511E" />
              {t("web.heroBadge", { city })}
              <Sparks color={dish.pop} className="-right-9 -top-6 !h-8 !w-8" />
            </p>
          ) : null}

          <p
            aria-hidden="true"
            className="headline isolate mt-4 text-[clamp(36px,11vw,46px)] italic md:mt-0 md:text-[clamp(52px,min(7.1vw,14.5dvh),132px)] [&:lang(hi)]:not-italic md:[&:lang(hi)]:text-[clamp(44px,min(6vw,11dvh),112px)]"
          >
            {t("web.moodBefore")}{" "}
            <Word key={dish.key} text={word} color={dish.pop} brush={dish.brush} />
            <span className="block">
              {city ? t("web.moodAfterCity", { city }) : t("web.moodAfter")}
            </span>
          </p>
          <p className="mt-2 max-w-[270px] text-[14px] font-medium leading-5 md:mt-4 md:max-w-lg md:text-[clamp(17px,1.5vw,25px)] md:leading-[1.5]">
            {city ? t("web.heroLine", { city }) : t("customer.orderFromTheBestRestaurantsNear")}
          </p>

          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              goSearch(q.trim());
            }}
            className="mt-5 hidden max-w-[660px] items-center rounded-full bg-white p-1.5 text-ink-900 shadow-2xl shadow-black/20 focus-within:ring-4 focus-within:ring-white/50 md:flex"
          >
            <Ionicons name="search" size={22} color="#D8201C" className="ml-4" />
            <input
              type="search"
              value={q}
              maxLength={60}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("customer.searchRestaurantsDishesOrCuisines")}
              aria-label={t("customer.searchRestaurantsDishesOrCuisines")}
              className="mx-3 h-[52px] min-w-0 flex-1 bg-transparent text-[15px] font-medium outline-none"
            />
            <button
              type="button"
              onClick={onFilter}
              aria-label={t(filtersOn ? "customer.filtersOn" : "customer.filters")}
              className={`mr-1.5 flex h-12 w-12 items-center justify-center rounded-full ${filtersOn ? "bg-brand-500 text-white" : "bg-brand-50 text-brand-500"}`}
            >
              <Ionicons name="options" size={22} />
            </button>
            <button
              type="submit"
              className="h-[52px] rounded-full bg-cta px-8 text-[16px] font-extrabold text-white transition-transform hover:scale-105 active:scale-95"
            >
              {t("tabs.search")}
            </button>
          </form>

          <ul className="mt-4 hidden items-center gap-3 md:flex lg:gap-5">
            {POINTS.map((p, i) => (
              <li
                key={p.text}
                className={`flex items-center gap-2 text-[14px] font-bold lg:text-[16px] ${i ? "border-l border-black/15 pl-3 lg:pl-5" : ""}`}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/80 text-brand-600">
                  <Ionicons name={p.icon} size={21} />
                </span>
                {t(p.text)}
              </li>
            ))}
          </ul>
        </div>

        {/* ---- the dish and what flies around it ---- */}
        <div className="pointer-events-none absolute right-[4px] top-[238px] w-[min(290px,74vw)] md:bottom-[clamp(140px,21dvh,190px)] md:right-[clamp(30px,4.5vw,90px)] md:top-auto md:w-[min(41vw,740px,78dvh)]">
          <Table dish={dish} />
          <Sparks color="#fff" className="right-[14%] top-[2%] hidden !h-14 !w-14 md:block" />
          <div className="stage-dish">
            <div className="follow tilt relative aspect-[1.16] [--depth:-22px] [container-type:inline-size]">
              {last ? (
                <img
                  key={`out${before}-${now}`}
                  {...bigArt(last.key)}
                  alt=""
                  className="absolute inset-0 h-full w-full animate-roll-out object-contain object-bottom"
                />
              ) : null}
              <div key={dish.key} className="absolute inset-0 animate-roll-in">
                <img
                  {...bigArt(dish.key)}
                  alt=""
                  fetchPriority="high"
                  className="h-full w-full animate-bob object-contain object-bottom"
                />
              </div>
              {dish.steam ? (
                <span
                  key={`steam${dish.key}`}
                  className="absolute inset-x-[25%] bottom-[66%] flex h-[42%] justify-around"
                >
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      className="h-full w-[14%] animate-steam rounded-full bg-white/70 opacity-0 blur-md"
                      style={{ animationDelay: `${900 + i * 700}ms` }}
                    />
                  ))}
                </span>
              ) : null}
              {SPOTS.map((s, i) => (
                <span
                  key={`${dish.key}${i}`}
                  // on a phone the first piece stays under the words
                  className={`absolute ${i === 0 ? "max-md:translate-y-[70%]" : ""}`}
                  style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.size}%` }}
                >
                  <span
                    className="block animate-burst"
                    style={{
                      "--fx": `${48 - s.x}cqw`,
                      "--fy": `${(46 - s.y) * 0.86}cqw`,
                      animationDelay: `${220 + i * 50}ms`,
                    }}
                  >
                    <span className="follow block" style={{ "--depth": `${s.depth}px` }}>
                      <span
                        className="block animate-hover"
                        style={{ animationDelay: `${-i * 0.9}s` }}
                      >
                        <Bit kind={dish.bits[i]} style={{ rotate: `${s.turn}deg` }} />
                      </span>
                    </span>
                  </span>
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* ---- order it, or pick another one ---- */}
        <div className="absolute inset-x-4 bottom-[52px] z-10 flex items-center justify-between gap-2 max-[350px]:flex-col max-[350px]:items-start max-[350px]:gap-1.5 md:inset-x-[var(--gutter)] md:bottom-7 md:gap-6">
          <button
            type="button"
            onClick={order}
            className="shine flex h-[54px] shrink-0 items-center gap-2.5 rounded-full px-5 text-[16px] font-extrabold shadow-xl shadow-black/25 ring-2 ring-[#FFD25E]/80 transition-[transform,background-color,color] duration-300 hover:scale-105 active:scale-95 max-[400px]:px-4 max-[400px]:text-[15px] md:h-[64px] md:gap-4 md:px-7 md:text-[20px]"
            style={{ backgroundColor: dish.ctaBg, color: dish.ctaFg }}
          >
            <svg
              viewBox="0 0 32 24"
              aria-hidden="true"
              className="h-6 w-8 max-md:hidden md:h-7 md:w-9"
              fill={dish.ctaFg === "#fff" ? "#FFC21A" : "#C4120F"}
            >
              <path d="M16 2a2.300 2.300 0 0 1 2.100 3.200C24 6.200 28 11 28 17H4C4 11 8 6.200 13.900 5.200A2.300 2.300 0 0 1 16 2ZM2 19h28v1a2.500 2.500 0 0 1-2.500 2.500h-23A2.500 2.500 0 0 1 2 20Z" />
            </svg>
            {t("web.orderDish", { dish: word })}
            <Ionicons name="chevron-forward" size={20} className="max-md:hidden" />
          </button>
          <div className="flex items-center gap-1 md:gap-2.5">
            {menu.map((d, i) => (
              <button
                key={d.key}
                type="button"
                onClick={() => show(i)}
                aria-label={t(d.word)}
                aria-pressed={i === index}
                className={`relative flex h-11 w-10 items-center justify-center overflow-hidden rounded-xl transition-[background-color,color,transform] duration-300 active:scale-95 md:h-[62px] md:w-auto md:gap-2.5 md:rounded-2xl md:pl-2.5 md:pr-5 ${i === index ? "bg-white text-ink-900 shadow-xl shadow-black/15" : "border border-white/40 bg-white/20 hover:bg-white/35"}`}
              >
                <img src={d.art} alt="" className="h-8 w-8 object-contain md:h-11 md:w-11" />
                <span className="hidden text-[15px] font-bold first-letter:uppercase lg:block">
                  {t(d.word)}
                </span>
                {i === index ? (
                  <span
                    key={now}
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[3px] origin-left scale-x-0 bg-cta motion-safe:animate-fill md:h-1"
                    style={{ animationPlayState: paused || away ? "paused" : "running" }}
                    onAnimationEnd={() => step(1)}
                  />
                ) : null}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPaused(!paused)}
              aria-label={t(paused ? "web.play" : "web.pause")}
              className="flex h-11 w-8 items-center justify-center opacity-80 hover:opacity-100 motion-reduce:hidden"
            >
              <Ionicons name={paused ? "play" : "pause"} size={17} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
