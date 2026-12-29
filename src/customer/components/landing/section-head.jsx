import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { Link } from "@/native/router";

/**
 * A headline with its key word in red on a yellow brush line. Which words are red is in "web.redWords",
 * a list for each language: the first one found in the text is used, and without one it is plain black.
 */
export function TwoTone({ text, italic = false, word: wanted }) {
  const t = useT();
  const word = [wanted, ...t("web.redWords").split(",")]
    .map((w) => w?.trim())
    .find((w) => w && text.includes(w));
  if (!word) return text;
  const at = text.indexOf(word);
  return (
    <>
      {text.slice(0, at)}
      <span
        className={`relative inline-block whitespace-nowrap text-brand-600 ${italic ? "italic [&:lang(hi)]:not-italic" : ""}`}
      >
        <svg
          viewBox="0 0 200 14"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="brush absolute -bottom-[.1em] left-0 -z-10 h-[.2em] w-full"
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
      {text.slice(at + word.length)}
    </>
  );
}

/** Three short strokes, as if something just landed. */
export function Sparks({ className = "", color = "#FFC21A" }) {
  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden="true"
      className={`sparks pointer-events-none absolute h-[.72em] w-[.72em] ${className}`}
      stroke={color}
      strokeWidth="5"
      strokeLinecap="round"
    >
      <path d="M6 22 3 6M17 19l7-14M24 28l13-7" />
    </svg>
  );
}

/** A small label over a headline. */
export function Badge({ icon, children }) {
  return (
    <p className="relative mb-3 flex w-fit items-center gap-2 rounded-full bg-[#FFE3CF] py-1.5 pl-3 pr-4 text-[13px] font-extrabold text-[#2A0F0A] shadow-sm md:mb-4 md:gap-2.5 md:py-2 md:pl-3.5 md:pr-5 md:text-[17px]">
      <Ionicons name={icon} size={20} color="#D8201C" />
      {children}
      <Sparks color="#D8201C" className="-right-7 -top-4 !h-6 !w-6 md:-right-9 md:!h-8 md:!w-8" />
    </p>
  );
}

/** `word`: the red word, when it is not one of the list. `italic`: the red word leans. `big`: the size of a banner. `lean`: all of it leans. `still`: something around it moves already. */
export function SectionHead({
  title,
  word,
  text,
  href,
  action,
  badge,
  badgeIcon,
  center = false,
  italic = false,
  big = false,
  lean = false,
  still = false,
  className = "",
}) {
  return (
    <div
      className={`${still ? "" : "rise"} show relative isolate ${center ? "text-center" : "flex items-end justify-between gap-3"} ${className}`}
    >
      <div className={center ? "" : "min-w-0"}>
        {badge ? (
          <div className={center ? "flex justify-center" : ""}>
            <Badge icon={badgeIcon}>{badge}</Badge>
          </div>
        ) : null}
        <h2
          className={`headline relative inline-block ${lean ? "italic [&:lang(hi)]:not-italic" : ""} ${big ? "text-[40px] italic md:text-[clamp(50px,5.7vw,104px)] [&:lang(hi)]:not-italic md:[&:lang(hi)]:text-[clamp(44px,4.7vw,86px)]" : "text-balance text-[29px] md:text-[clamp(38px,4vw,66px)]"}`}
        >
          <TwoTone text={title} italic={italic} word={word} />
          {/* sits at the end of the last line, also when the headline is two lines long */}
          <span className="relative inline-block h-[.7em] w-0">
            <Sparks className={big ? "left-[.22em] top-[.12em]" : "-top-[.3em] left-[.28em]"} />
          </span>
          {center ? <Sparks className="-left-[.8em] -top-[.35em] -scale-x-100" /> : null}
        </h2>
        {text ? (
          <p
            className={`text-[15px] leading-6 md:text-[19px] md:leading-7 ${center ? "text-balance mx-auto mt-3 max-w-2xl font-medium text-ink-500 md:mt-4" : "mt-2.5 max-w-xl text-ink-500 md:mt-5"}`}
          >
            {text}
          </p>
        ) : null}
      </div>
      {href ? (
        <Link
          href={href}
          className="mb-0.5 flex min-h-11 shrink-0 items-center rounded-full bg-cta px-5 text-[14px] font-extrabold text-white shadow-lg shadow-brand-600/30 transition-transform hover:scale-105 active:scale-95 md:mb-2 md:min-h-[52px] md:px-8 md:text-[17px]"
        >
          {action}
        </Link>
      ) : null}
    </div>
  );
}

const WAVE = "h-[230px] w-[62vw] md:h-[clamp(300px,31vw,560px)] md:w-[46vw]";
/** The small ones, for a corner. */
export const CORNER = "h-[150px] w-[44vw] md:h-[clamp(170px,15vw,280px)] md:w-[25vw]";

/** Red, orange and yellow waves that come in from the side of the screen, behind a section. */
export function Waves({ side = "right", className = "top-0", size = WAVE }) {
  return (
    <svg
      viewBox="0 0 640 420"
      preserveAspectRatio="none"
      aria-hidden="true"
      style={{ "--from": side === "right" ? "45%" : "-45%" }}
      className={`waves pointer-events-none absolute -z-10 ${size} ${side === "right" ? "right-0" : "left-0 -scale-x-100"} ${className}`}
    >
      <path
        fill="#FFD766"
        d="M640 0C560 6 520 74 420 84 300 96 210 150 262 226c44 64 138 26 196 84 46 46 104 92 182 110Z"
      />
      <path
        fill="#FF9A2E"
        d="M640 30C580 40 548 96 462 108c-104 14-168 52-128 108 38 52 116 24 168 72 42 40 80 72 138 88Z"
      />
      <path
        fill="#D8201C"
        d="M640 66c-46 10-68 56-136 68-84 14-130 38-100 78 30 38 92 20 136 58 34 30 58 48 100 60Z"
      />
    </svg>
  );
}

/**
 * Pieces of food that tumble down behind a section while the page scrolls. Decoration only.
 * `crumbs`: a list of [picture in public/food/bits, its place and width as classes].
 */
function Crumbs({ crumbs }) {
  return crumbs.map(([kind, place], i) => (
    <img
      key={kind}
      src={`/food/bits/${kind}.webp`}
      alt=""
      loading="lazy"
      className={`crumb pointer-events-none absolute -z-10 ${place}`}
      style={{ "--spin": i % 2 ? "-80deg" : "80deg" }}
    />
  ));
}

/** A part of the home page: full width, so the waves reach the edge of the screen. */
export function Band({ waves, wavesClass, wide = "wide", crumbs = [], children }) {
  return (
    <section className="show relative isolate overflow-clip pb-8 pt-9 md:pb-12 md:pt-[72px]">
      {waves ? <Waves side={waves} className={wavesClass} /> : null}
      <Crumbs crumbs={crumbs} />
      <div className={wide}>{children}</div>
    </section>
  );
}
