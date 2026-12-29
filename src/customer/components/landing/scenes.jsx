import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { Link } from "@/native/router";
import { bigArt, FOOD_ART, foodImage } from "@/customer/lib/food-images";
import { useTown } from "@/customer/lib/use-delivery-area";
import { Sparks } from "./section-head";

/** A ribbon with the kitchens and dishes of the restaurants nearby. Decoration only. */
export function Ribbon({ names }) {
  if (names.length < 3) return null;
  // Enough repeats to fill a wide screen; the second half is the same, so the loop has no seam.
  const row = Array.from({ length: Math.ceil(16 / names.length) }, () => names).flat();
  return (
    <div aria-hidden="true" className="wide relative z-10 mt-4 md:mt-8">
      <div className="overflow-clip rounded-full border-[3px] border-white bg-gradient-to-b from-[#FFF3D2] to-[#FFE2A6] py-1.5 shadow-lg shadow-[#F2A200]/20 md:py-2.5">
        <div className="flex w-max animate-marquee">
          {[...row, ...row].map((name, i) => (
            <span
              key={i}
              className="flex items-center gap-2.5 whitespace-nowrap border-l border-[#E9B45A]/60 px-5 text-[15px] font-extrabold leading-9 md:gap-4 md:px-8 md:text-[clamp(18px,1.5vw,25px)] md:leading-[52px]"
            >
              {foodImage(name) ? (
                <img
                  src={foodImage(name)}
                  alt=""
                  loading="lazy"
                  className="h-9 w-9 object-contain md:h-14 md:w-14"
                />
              ) : null}
              {name}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

const LINE = {
  fill: "none",
  stroke: "#FF7A5C",
  strokeWidth: 4,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": "true",
};

/** A burger, fries and a drink in thin lines, and yellow ribbons that come in from the sides. */
function HungryScenery() {
  return (
    <>
      <svg
        viewBox="0 0 110 90"
        {...LINE}
        className="absolute left-[7vw] top-[27%] -z-10 hidden w-[7.6vw] -rotate-[14deg] animate-hover lg:block"
      >
        <path d="M8 38C8 16 30 6 55 6s47 10 47 32ZM6 48c8 8 16 8 24 0 8 8 16 8 25 0 8 8 16 8 25 0 8 8 16 8 24 0M8 62h94M10 70h90c0 10-8 14-16 14H26c-8 0-16-4-16-14ZM38 20l3 3M56 15l3 3M74 22l3 3" />
      </svg>
      <svg
        viewBox="0 0 100 124"
        {...LINE}
        className="absolute right-[6.5vw] top-[24%] -z-10 hidden w-[5.8vw] rotate-[14deg] animate-hover [animation-delay:-1.4s] lg:block"
      >
        <path d="M10 48c10 12 70 12 80 0L80 118H20ZM18 52V22h12v34M30 40V8h12v50M42 34V14h13v44M55 26V6h13v52M68 36V18h13v36" />
      </svg>
      <svg
        viewBox="0 0 80 110"
        {...LINE}
        className="absolute right-[15.5vw] top-[46%] -z-10 hidden w-[4vw] rotate-[8deg] animate-hover [animation-delay:-.7s] lg:block"
      >
        <path d="M10 36h60v10H10ZM15 46l7 58h36l7-58M19 66h42M40 36l5-24 18-6" />
      </svg>
      <svg
        viewBox="0 0 300 210"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute left-0 top-0 -z-10 h-[44px] w-[19vw] md:h-[12%] md:w-[9vw]"
      >
        <path fill="#FFC21A" d="M0 0H300C190 20 170 90 110 140 70 176 30 190 0 210Z" />
      </svg>
      <svg
        viewBox="0 0 430 140"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute bottom-[8%] left-0 -z-10 h-[90px] w-[46vw] md:h-[17%] md:w-[26vw]"
      >
        <path
          fill="#FFC21A"
          d="M0 6C90-8 160 30 230 74 300 118 360 132 430 130 350 146 270 138 200 112 130 86 70 74 0 78Z"
        />
      </svg>
      <svg
        viewBox="0 0 470 180"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute bottom-[10%] right-0 -z-10 h-[110px] w-[46vw] md:h-[21%] md:w-[28vw]"
      >
        <path
          fill="#FFC21A"
          d="M0 156C80 116 170 136 260 120 350 104 390 30 470 0V82C400 110 380 164 280 170 180 176 80 140 0 156Z"
        />
      </svg>
    </>
  );
}

/** The end of the page: one last invitation. */
export function HungryBand() {
  const t = useT();
  const town = useTown();
  const title = t("web.stillHungry", { city: town });
  const word = t("web.hungryWord");
  const [before, after] = title.includes(word) ? title.split(word) : [title, ""];
  return (
    <section className="relative isolate -mb-[calc(80px+env(safe-area-inset-bottom))] mt-10 overflow-clip bg-[radial-gradient(90%_90%_at_50%_70%,#E8161C,#B4060C)] px-4 pb-[calc(104px+env(safe-area-inset-bottom))] pt-14 text-center text-white md:-mb-10 md:mt-[72px] md:pb-[2.4vw] md:pt-[clamp(44px,5vw,96px)]">
      <span
        aria-hidden="true"
        className="sunrays absolute left-1/2 top-[72%] -z-20 aspect-square w-[260vw] opacity-[.08] [translate:-50%_-50%] md:w-[150vw]"
      />
      <HungryScenery />
      <h2 className="rise show headline relative isolate mx-auto w-fit max-w-[10ch] text-[clamp(46px,14vw,66px)] italic md:max-w-none md:text-[clamp(64px,6.7vw,128px)] [&:lang(hi)]:not-italic">
        <Sparks className="-left-[.3em] -top-[.34em] -scale-x-100 md:-left-[.62em]" />
        <Sparks className="-right-[.3em] -top-[.34em] md:-right-[.62em]" />
        {before}
        {title === before ? null : (
          <span className="relative inline-block whitespace-nowrap text-[#FFCB1F]">
            <svg
              viewBox="0 0 200 14"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="brush absolute -bottom-[.12em] left-0 -z-10 h-[.2em] w-full"
            >
              <path
                d="M3 9C46 3 128 2 197 5c-46 0-92 2-128 6"
                pathLength="1"
                fill="none"
                stroke="#FFC21A"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            {word}
          </span>
        )}
        {after}
      </h2>
      <p className="rise mx-auto mt-5 max-w-[320px] text-balance text-[16px] font-semibold leading-6 md:mt-[clamp(20px,1.9vw,36px)] md:max-w-none md:text-[clamp(19px,1.75vw,32px)] md:leading-[1.3]">
        {t("web.hungryText", { city: town })}
      </p>
      <Link
        href="/restaurants"
        className="shine relative z-10 mt-6 inline-flex h-[58px] items-center gap-3 rounded-full bg-gradient-to-b from-[#FFE01F] to-[#FFC400] px-8 text-[18px] font-extrabold text-ink-900 shadow-xl shadow-black/30 transition-transform hover:scale-105 active:scale-95 md:mt-[clamp(22px,2.2vw,40px)] md:h-[clamp(62px,4.8vw,84px)] md:gap-4 md:px-[clamp(36px,3.6vw,64px)] md:text-[clamp(20px,1.8vw,31px)]"
      >
        <Ionicons name="restaurant" size={28} color="#1B1B1F" />
        {t("customer.browseRestaurants")}
      </Link>
      <div className="plate show relative mx-auto mt-7 w-[min(340px,88%)] md:mt-[1.8vw] md:w-[min(60vw,1080px)]">
        <span
          aria-hidden="true"
          className="absolute inset-x-[2%] -bottom-[2%] -z-10 h-[13%] rounded-[50%] bg-black/45 blur-xl"
        />
        <img
          src={FOOD_ART.fries}
          alt=""
          loading="lazy"
          style={{ "--x": "-55%" }}
          className="spread absolute bottom-[8%] right-[1%] w-[37%] rotate-[7deg] md:right-[3%] md:w-[29%]"
        />
        <img
          src={FOOD_ART.samosa}
          alt=""
          loading="lazy"
          style={{ "--x": "55%" }}
          className="spread absolute bottom-[5%] left-0 w-[42%] md:w-[36%]"
        />
        <Sparks className="left-[22%] top-[2%] !h-8 !w-8 -scale-x-100 max-md:hidden md:!h-[4vw] md:!w-[4vw]" />
        <img
          {...bigArt("burger")}
          alt=""
          loading="lazy"
          className="relative mx-auto w-[56%] md:w-[46%]"
        />
      </div>
    </section>
  );
}
