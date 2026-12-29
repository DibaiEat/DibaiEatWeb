import { useEffect, useRef, useState } from "react";
import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { Link } from "@/native/router";
import { foodEmoji } from "@/customer/lib/emoji";
import { foodImage } from "@/customer/lib/food-images";
import { Bit } from "./bits";
import { Table } from "./hero";
import { Badge, Band, SectionHead, Sparks, Waves } from "./section-head";
import { Facts } from "./sections";

const TILE_COLORS = [
  "from-[#F0453C] to-[#B80F14]",
  "from-[#FF9A4A] to-[#F2511E]",
  "from-[#FFD75E] to-[#FFAE0D]",
];
const TILE =
  "group relative block aspect-[5/6] rounded-[20px] shadow-lg shadow-black/15 transition-transform duration-300 hover:-translate-y-1.5 active:scale-95 md:aspect-[.96] md:rounded-[34px]";
const TILE_NAME =
  "absolute inset-x-1 bottom-1 flex min-h-[34px] items-center justify-center rounded-[16px] bg-[#FFF8EC] px-0.5 text-center text-[clamp(9.5px,3vw,11px)] font-extrabold leading-[13px] text-ink-900 md:inset-x-2 md:bottom-2 md:min-h-[clamp(40px,3.3vw,56px)] md:rounded-full md:text-[clamp(13px,1.1vw,18px)] md:leading-[1.15]";

/** Four in a row on a tablet, eight on a computer. */
const CELL = "md:w-[calc((100%-60px)/4)] md:shrink-0 md:snap-start lg:w-[calc((100%-140px)/8)]";

/** A coloured tile with the food on it; it wiggles when touched. */
function Tile({ name, imageUrl, index }) {
  const art = imageUrl ?? foodImage(name);
  return (
    <Link
      href={{ pathname: "/search", params: { q: name } }}
      className={`${TILE} bg-gradient-to-b ${TILE_COLORS[index % TILE_COLORS.length]}`}
    >
      <span className="absolute inset-x-0 bottom-[36%] top-[-20%] flex items-center justify-center md:bottom-[31%] md:top-[-4%]">
        {art ? (
          <img
            src={art}
            alt=""
            loading="lazy"
            className={`drop-shadow-[0_8px_8px_rgba(0,0,0,.28)] group-hover:animate-wiggle group-active:animate-wiggle ${imageUrl ? "h-[88%] w-[76%] rounded-full object-cover" : "h-full w-[88%] object-contain"}`}
          />
        ) : (
          <span className="text-[40px] leading-none group-hover:animate-wiggle md:text-[64px]">
            {foodEmoji(name)}
          </span>
        )}
      </span>
      <span className={TILE_NAME}>{name}</span>
    </Link>
  );
}

/** The kinds of food: two rows on a phone, on a big screen one row to slide with dots below it. */
function Tiles({ categories }) {
  const t = useT();
  const row = useRef(null);
  const [{ page, pages }, setView] = useState({ page: 0, pages: 1 });

  useEffect(() => {
    const el = row.current;
    const look = () => {
      const count = Math.max(1, Math.ceil((el.scrollWidth - 8) / el.clientWidth));
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
      const now = atEnd ? count - 1 : Math.round(el.scrollLeft / el.clientWidth);
      setView((v) => (v.page === now && v.pages === count ? v : { page: now, pages: count }));
    };
    look();
    const size = new ResizeObserver(look);
    size.observe(el);
    el.addEventListener("scroll", look, { passive: true });
    return () => {
      size.disconnect();
      el.removeEventListener("scroll", look);
    };
  }, [categories.length]);

  return (
    <div className="mt-11 md:mt-7">
      <ul
        ref={row}
        className="show grid grid-cols-4 gap-x-2.5 gap-y-8 px-4 md:flex md:snap-x md:snap-mandatory md:scroll-px-4 md:gap-5 md:overflow-x-auto md:overscroll-x-contain md:pb-6 md:pt-5 md:[scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {categories.slice(0, 15).map((c, i) => (
          // a phone shows two rows; the rest is one tap away behind "More"
          <li
            key={c.id}
            className={`grow-in ${i > 6 ? "max-md:hidden" : ""} ${CELL}`}
            style={{ "--i": i % 8 }}
          >
            <Tile name={c.name} imageUrl={c.imageUrl} index={i} />
          </li>
        ))}
        <li className={`grow-in ${CELL}`} style={{ "--i": 7 }}>
          <Link href="/search" className={`${TILE} bg-gradient-to-b from-[#7A1216] to-[#4A0A0D]`}>
            <span className="absolute inset-x-0 bottom-[34%] top-0 flex items-center justify-center text-white">
              <Ionicons
                name="add"
                size={46}
                className="transition-transform duration-300 group-hover:rotate-90"
              />
            </span>
            <span className={TILE_NAME}>{t("customer.more")}</span>
          </Link>
        </li>
      </ul>
      {pages > 1 ? (
        <div className="hidden justify-center md:flex">
          {Array.from({ length: pages }, (_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`${i + 1} / ${pages}`}
              aria-current={i === page ? "true" : undefined}
              onClick={() =>
                row.current.scrollTo({ left: i * row.current.clientWidth, behavior: "smooth" })
              }
              className="group flex h-11 items-center px-1.5"
            >
              <span
                className={`h-2 rounded-full transition-all duration-300 ${i === page ? "w-12 bg-cta" : "w-7 bg-black/15 group-hover:bg-black/30"}`}
              />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

const TABLE = { bg: "#F8BE7C", deep: "#E8943C" };

function Meal() {
  return (
    <div
      aria-hidden="true"
      className="show relative mx-auto mb-9 mt-5 aspect-[1.86] w-[88%] max-w-[420px] md:mb-[4vw] md:mt-0 md:w-[min(46vw,780px)] md:max-w-none"
    >
      <Table dish={TABLE} />
      <Sparks className="-left-[2%] top-0 !h-9 !w-9 -scale-x-100 md:!h-14 md:!w-14" />
      <Sparks color="#fff" className="-top-[2%] right-[2%] !h-9 !w-9 md:!h-14 md:!w-14" />
      <img
        src="/food/cola.webp"
        alt=""
        loading="lazy"
        className="drop absolute bottom-[7%] left-[7%] h-[88%] object-contain"
        style={{ "--i": 1, "--turn": "-24deg" }}
      />
      <img
        src="/food/fries.webp"
        alt=""
        loading="lazy"
        className="drop absolute bottom-[3%] right-[5%] h-[78%] object-contain"
        style={{ "--i": 2, "--turn": "28deg" }}
      />
      <img
        src="/food/big/burger-sm.webp"
        alt=""
        loading="lazy"
        className="drop absolute bottom-0 left-[23%] w-[50%]"
      />
      <span className="absolute -left-[7%] top-[52%] hidden w-[7%] animate-bob md:block">
        <Bit kind="onion" />
      </span>
      <span className="absolute -right-[3%] bottom-[2%] w-[7%] animate-bob [animation-delay:-1.4s]">
        <Bit kind="leaf" />
      </span>
    </div>
  );
}

const BUTTON =
  "flex min-h-[52px] items-center gap-2.5 rounded-full px-6 text-[15px] font-extrabold transition-transform hover:scale-[1.03] active:scale-95 md:min-h-[62px] md:px-9 md:text-[clamp(17px,1.35vw,21px)]";

/** "What are you craving?": a meal on a table, what DEat does, and the kinds of food to pick from. */
export function Craving({ categories, city }) {
  const t = useT();
  return (
    <Band wide="wide-list">
      <Waves
        className="top-[250px] md:top-0"
        size="h-[260px] w-[74vw] md:h-[clamp(360px,37vw,680px)] md:w-[54vw]"
      />
      <div className="px-4 md:flex md:items-center md:justify-between md:gap-6">
        <div className="rise show md:w-[44%]">
          {city ? <Badge icon="ribbon">{t("web.heroBadge", { city })}</Badge> : null}
          <SectionHead still italic big title={t("web.pickMood")} />
          <p className="mt-4 max-w-md text-[15px] leading-6 text-ink-500 md:mt-5 md:text-[clamp(17px,1.45vw,23px)] md:leading-[1.45]">
            {city ? t("web.cravingText", { city }) : t("customer.orderFromTheBestRestaurantsNear")}
          </p>
          <div className="mt-5 flex flex-wrap gap-3 md:mt-7 md:gap-5">
            <Link
              href="/restaurants"
              className={`${BUTTON} shine bg-gradient-to-b from-[#E8332B] to-[#C1121A] text-white shadow-lg shadow-brand-600/30`}
            >
              {t("customer.orderNow")}
            </Link>
            <Link href="/coupons" className={`${BUTTON} bg-white shadow-lg shadow-black/10`}>
              <Ionicons name="pricetag" size={22} color="#F2511E" />
              {t("web.exploreOffers")}
            </Link>
          </div>
        </div>
        <Meal />
      </div>
      <Facts />
      {categories.length > 0 ? <Tiles categories={categories} /> : null}
    </Band>
  );
}
