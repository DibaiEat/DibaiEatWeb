import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { Link } from "@/native/router";
import { MAIN_ROADS, MAP_HEIGHT, MAP_WIDTH, onMap, STREETS } from "@/customer/lib/dibai-map";
import { HOUSES, TREES } from "@/customer/lib/dibai-decor";
import { coverArt } from "@/customer/lib/food-images";
import { spreadPins } from "@/customer/lib/spread-pins";
import { HOME_TOWN } from "@/customer/lib/town";
import { useTown } from "@/customer/lib/use-delivery-area";
import { CORNER, SectionHead, Waves } from "./section-head";

const PHONE_PINS = 6;

/** Whether a pin had to leave its place (a few px do not count): then only its line shows the place. */
const moved = (view, spots, n) =>
  Boolean(view.pins[n]) &&
  Math.hypot(view.pins[n].x - spots[n].x, view.pins[n].y - spots[n].y) * view.zoom > 5;

const POINTS = [
  { icon: "storefront", text: "web.pointLocal" },
  { icon: "location", text: "web.factTrack" },
  { icon: "flash", text: "web.pointFast" },
];

/** Trees and houses between the streets, drawn once and used many times. */
function Decor() {
  return (
    <>
      <symbol id="town-tree" viewBox="0 0 60 78">
        <ellipse cx="31" cy="72" rx="17" ry="5" fill="#000" fillOpacity=".08" />
        <path d="M27 45h7l2 28H25Z" fill="#9A6236" />
        <circle cx="30" cy="22" r="19" fill="#79BE2B" />
        <circle cx="16" cy="35" r="14" fill="#69AE22" />
        <circle cx="44" cy="35" r="14" fill="#5FA31C" />
        <circle cx="25" cy="17" r="10" fill="#94D444" />
      </symbol>
      <symbol id="town-house" viewBox="0 0 70 60">
        <path d="M35 4 66 18 35 32 4 18Z" fill="#FBF7F3" />
        <path d="M4 18 35 32V58L4 43Z" fill="#E9E0D8" />
        <path d="M66 18 35 32V58L66 43Z" fill="#DDD2C8" />
      </symbol>
      {HOUSES.map(([x, y]) => (
        <use key={`h${x}-${y}`} href="#town-house" x={x - 42} y={y - 36} width="84" height="72" />
      ))}
      {TREES.map(([x, y]) => (
        <use key={`t${x}-${y}`} href="#town-tree" x={x - 42} y={y - 62} width="84" height="109" />
      ))}
    </>
  );
}

/** The real streets of the town, with the restaurants of this page where they really are. */
export function TownMap({ restaurants }) {
  const t = useT();
  const town = useTown();
  const pins = restaurants
    .map((r) => ({ ...r, at: onMap(r.latitude, r.longitude) }))
    .filter((r) => r.at)
    .slice(0, 10);
  if (pins.length === 0) return null;
  // Shops stand wall to wall on Railway Road, so the names move apart and a line leads to the place.
  // Worked out for a phone and for a big screen: `box` is the room for the pins, `label` one of them.
  const spots = pins.map((p) => p.at);
  const width = (least, letter) => pins.map((p) => least + letter * p.name.length);
  const phone = spreadPins(spots.slice(0, PHONE_PINS), {
    box: [165, 260],
    label: [width(60, 6), 54],
    zoom: 0.62,
  });
  const big = spreadPins(spots, { box: [620, 430], label: [width(86, 9), 74], zoom: 1.15 });

  return (
    <section className="town relative isolate overflow-clip bg-[#FFF8EC] text-ink-900">
      <div
        className="town-map absolute"
        style={{
          "--w": MAP_WIDTH,
          "--h": MAP_HEIGHT,
          "--sz": phone.zoom,
          "--sx": phone.middle.x,
          "--sy": phone.middle.y,
          "--bz": big.zoom,
          "--bx": big.middle.x,
          "--by": big.middle.y,
        }}
      >
        <svg
          viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
          aria-hidden="true"
          className="h-full w-full"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={STREETS} stroke="#EADFD3" strokeWidth="34" />
          <path d={STREETS} stroke="#fff" strokeWidth="26" />
          <path d={MAIN_ROADS} stroke="#F2A200" strokeWidth="58" />
          <path d={MAIN_ROADS} stroke="#FFC21A" strokeWidth="46" />
          <path d={MAIN_ROADS} stroke="#fff" strokeWidth="5" strokeDasharray="34 40" />
          <path d={STREETS} className="traffic" stroke="#FFB400" strokeWidth="8" />
          <path d={MAIN_ROADS} className="traffic" stroke="#D8201C" strokeWidth="13" />
          <Decor />
          {/* `up`: px from the point of a pin to the middle of its picture */}
          {[
            { ...phone, up: 30 },
            { ...big, up: 41 },
          ].map((view, i) => (
            <g
              key={i}
              className={i ? "hidden xl:block" : "xl:hidden"}
              stroke="#D8201C"
              strokeWidth={2 / view.zoom}
            >
              {spots.slice(0, view.pins.length).map((p, n) => (
                <g key={n}>
                  {moved(view, spots, n) ? (
                    <path
                      d={`M${p.x} ${p.y}L${view.pins[n].x} ${view.pins[n].y - view.up / view.zoom}`}
                    />
                  ) : null}
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={11 / view.zoom}
                    fill="#FFB400"
                    fillOpacity=".35"
                    stroke="none"
                  />
                  <circle cx={p.x} cy={p.y} r={5 / view.zoom} fill="#D8201C" stroke="#fff" />
                </g>
              ))}
            </g>
          ))}
        </svg>
        {pins.map((r, n) => (
          <Link
            key={r.id}
            href={`/restaurant/${r.id}`}
            className={`town-pin group absolute ${n < PHONE_PINS ? "flex" : "hidden xl:flex"} items-center whitespace-nowrap hover:z-10 focus-visible:z-10`}
            style={{
              "--px": phone.pins[n]?.x,
              "--py": phone.pins[n]?.y,
              "--qx": big.pins[n].x,
              "--qy": big.pins[n].y,
            }}
          >
            <span className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-[3px] border-white bg-[#FFC21A] shadow-md shadow-black/25 transition-transform duration-300 group-hover:scale-125 xl:h-[54px] xl:w-[54px]">
              {/* the point of the pin */}
              <svg
                viewBox="0 0 24 14"
                aria-hidden="true"
                className={`absolute -bottom-[13px] left-1/2 -z-10 w-5 -translate-x-1/2 xl:-bottom-[17px] xl:w-7 ${moved(phone, spots, n) ? "max-xl:hidden" : ""} ${moved(big, spots, n) ? "xl:hidden" : ""}`}
              >
                <path d="M1 0h22L12 14Z" fill="#D8201C" />
              </svg>
              {coverArt(r).image ? (
                <img
                  src={coverArt(r).image}
                  alt=""
                  loading="lazy"
                  className="h-[80%] w-[80%] object-contain"
                />
              ) : (
                <Ionicons name="restaurant" size={18} color="#1B1B1F" />
              )}
            </span>
            <span className="-ml-4 rounded-full bg-white py-1 pl-5 pr-3 text-[11px] font-extrabold leading-4 shadow-md shadow-black/15 transition-colors group-hover:bg-cta group-hover:text-white xl:-ml-5 xl:py-2 xl:pl-7 xl:pr-5 xl:text-[16px] xl:leading-5">
              {r.name}
            </span>
          </Link>
        ))}
      </div>

      {/* the map fades into the page at the top and the bottom, and behind the words */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(#FFF8EC,transparent_14%,transparent_88%,#FFF8EC)] lg:bg-[linear-gradient(#FFF8EC,transparent_7%,transparent_90%,#FFF8EC)]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(#FFF8EC_24%,transparent_42%)] lg:bg-[linear-gradient(90deg,#FFF8EC_24%,transparent_46%)]"
      />
      <Waves side="left" className="-bottom-24 !z-0 max-md:hidden" size={CORNER} />
      <div className="town-words wide pointer-events-none relative flex h-full flex-col pt-8 lg:justify-center lg:pt-0">
        <p className="rise flex w-fit items-center gap-2 rounded-full border border-[#FFC9A8] bg-white/85 px-3.5 py-1.5 text-[13px] font-bold md:text-[17px] lg:px-5 lg:py-2.5">
          <Ionicons name="location" size={20} color="#D8201C" />
          {t("web.townPlace", { city: town, pincode: HOME_TOWN.pincode })}
        </p>
        <SectionHead
          big
          italic
          word={town}
          title={t("web.townTitle", { city: town })}
          className="mt-4 md:max-w-[min(44%,560px)] lg:mt-6"
        />
        <p className="rise mt-3 max-w-[340px] text-balance text-[15px] leading-6 text-ink-500 md:max-w-[560px] md:text-[clamp(17px,1.35vw,22px)] md:leading-[1.5] lg:mt-5 lg:max-w-[410px]">
          {t("web.townText")}
        </p>
        <ul className="mt-6 hidden max-w-[540px] items-center gap-5 lg:flex">
          {POINTS.map((p, i) => (
            <li
              key={p.text}
              className={`flex items-center gap-2.5 text-[15px] font-bold leading-[19px] ${i ? "border-l border-brand-600/25 pl-5" : ""}`}
            >
              <Ionicons name={p.icon} size={28} color="#D8201C" className="shrink-0" />
              {t(p.text)}
            </li>
          ))}
        </ul>
        <Link
          href="/restaurants"
          className="pointer-events-auto flex min-h-[52px] w-max items-center whitespace-nowrap rounded-full bg-gradient-to-b from-[#E8332B] to-[#C1121A] px-8 text-[16px] font-extrabold text-white shadow-lg shadow-brand-600/30 transition-transform hover:scale-[1.03] active:scale-95 max-lg:absolute max-lg:bottom-11 max-lg:left-1/2 max-lg:-translate-x-1/2 lg:mt-7 lg:min-h-[66px] lg:px-12 lg:text-[21px]"
        >
          {t("web.exploreRestaurants")}
        </Link>
      </div>
      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
        className="absolute bottom-3 left-[var(--gutter)] z-10 text-[11px] text-ink-500 hover:text-ink-900"
      >
        © OpenStreetMap contributors
      </a>
    </section>
  );
}
