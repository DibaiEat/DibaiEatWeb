import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";

/** Three short strokes, as if something just landed. */
function Rays({ className = "", color = "#FFC21A" }) {
  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden="true"
      className={`pointer-events-none absolute ${className}`}
      stroke={color}
      strokeWidth="4.5"
      strokeLinecap="round"
    >
      <path d="M6 22 3 6M17 19l7-14M24 28l13-7" />
    </svg>
  );
}

const DOODLES = {
  pizza:
    "M6 52 34 8c14 4 24 14 27 28L6 52Zm28-44c-3-4 1-7 5-5 13 4 22 14 25 27 1 5-1 7-3 6M29 27a5 5 0 1 0 10 0 5 5 0 1 0-10 0M42 34a4 4 0 1 0 8 0 4 4 0 1 0-8 0M22 41a4 4 0 1 0 8 0 4 4 0 1 0-8 0",
  burger:
    "M8 30C8 16 19 9 32 9s24 7 24 21c0 2-1 3-3 3H11c-2 0-3-1-3-3ZM6 40c4 0 4 4 9 4s5-4 9-4 4 4 9 4 5-4 9-4 4 4 8 4 4-4 8-4M9 49h46v2c0 4-3 6-6 6H15c-3 0-6-2-6-6v-2ZM23 19h.1M33 16h.1M42 21h.1M31 24h.1",
  fries:
    "M12 28c7 6 33 6 40 0l-5 30c0 2-2 3-4 3H21c-2 0-4-1-4-3l-5-30ZM16 28 13 12l6-1 3 19M24 31 23 6h7v25M32 31l2-26 7 1-2 25M41 30l5-19 6 2-4 17M26 45c3 4 9 4 12 0",
};

/** A faint line drawing of food. */
function Doodle({ name, className }) {
  return (
    <svg
      viewBox="0 0 68 66"
      aria-hidden="true"
      className={`pointer-events-none absolute -z-10 text-[#FBD9C8] ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={DOODLES[name]} />
    </svg>
  );
}

/** The title with one word in yellow and a brush line under another (or the same) one. */
function Title({ text, gold, line }) {
  const t = useT();
  const words = t("web.redWords").split(",");
  const yellow = [gold, ...words].map((w) => w?.trim()).find((w) => w && text.includes(w));
  const under = line && text.includes(line) ? line : yellow;
  const cuts = [...new Set([yellow, under])]
    .filter(Boolean)
    .map((word) => [text.indexOf(word), word])
    .sort((a, b) => a[0] - b[0]);
  const parts = [];
  let at = 0;
  for (const [start, word] of cuts) {
    if (start < at) continue;
    parts.push(
      text.slice(at, start),
      <span
        key={word}
        className={`relative inline-block whitespace-nowrap ${word === yellow ? "text-[#FFC93C]" : ""}`}
      >
        {word}
        {word === yellow ? (
          <Rays className="-right-[.95em] -top-[.42em] hidden h-[.85em] w-[.85em] lg:block lg:[&:lang(hi)]:hidden" />
        ) : null}
        {word === under ? (
          <svg
            viewBox="0 0 200 14"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="absolute -bottom-[.16em] left-0 h-[.17em] w-[112%]"
          >
            <path
              d="M3 10C60 4 130 2 197 4c-50 1-96 4-130 7"
              fill="none"
              stroke="#FFC21A"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ) : null}
      </span>,
    );
    at = start + word.length;
  }
  return [...parts, text.slice(at)];
}

const RED = (
  <radialGradient id="auth-red" cx=".5" cy=".66" r=".78">
    <stop stopColor="#F3231F" />
    <stop offset=".45" stopColor="#D3151A" />
    <stop offset="1" stopColor="#93040F" />
  </radialGradient>
);

/** The red side with its wavy edge: on the left of a computer, on top of a phone. */
function Backdrop() {
  return (
    <>
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute inset-y-0 left-0 -z-10 hidden h-full w-[58%] lg:block"
      >
        <defs>{RED}</defs>
        <path
          fill="url(#auth-red)"
          d="M0 0H1000C930 50 922 150 934 260C950 410 915 610 822 800C785 875 752 935 690 1000H0Z"
        />
        <path
          fill="#FF5A3C"
          fillOpacity=".22"
          d="M0 800C90 760 170 775 250 850c50 48 90 90 130 150H0Z"
        />
        <path fill="#F59A12" d="M0 0H262C215 26 150 18 104 48 64 74 48 104 0 110Z" />
        <path fill="#FFC93C" d="M0 0H240C185 16 126 6 88 32 60 52 42 74 0 72Z" />
      </svg>
      <svg
        viewBox="0 0 390 260"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute inset-x-0 top-0 -z-10 h-full w-full lg:hidden"
      >
        <defs>
          <radialGradient id="auth-red-top" cx=".72" cy=".6" r=".8">
            <stop stopColor="#F3231F" />
            <stop offset=".5" stopColor="#D3151A" />
            <stop offset="1" stopColor="#A3070F" />
          </radialGradient>
        </defs>
        <path fill="#FFC93C" d="M0 0H390V226C320 276 250 226 165 240 95 252 40 262 0 226Z" />
        <path
          fill="url(#auth-red-top)"
          d="M0 0H390V212C320 264 250 214 165 228 95 240 40 250 0 214Z"
        />
      </svg>
    </>
  );
}

/**
 * The sign-in pages: the food on a red side with a wavy edge, and the form on a white card beside it
 * (under it on a phone).
 * @param {{ image: string, title: string, gold?: string, line?: string, points?: [string, string][],
 *           children: import("react").ReactNode }} props `gold`: the yellow word of the title, `line`: the
 *           underlined one, `points`: [icon, text] of the small labels under it
 */
export function AuthSplit({ image, title, gold, line, points = [], children }) {
  return (
    <div className="relative isolate grid w-full flex-1 grid-rows-[auto_1fr] overflow-hidden bg-[#FFF5E9] lg:min-h-[680px] lg:grid-cols-[55fr_45fr] lg:grid-rows-1">
      <div className="relative isolate flex h-[250px] items-start gap-2 pl-[var(--gutter)] pr-3 pt-7 md:h-[320px] md:pt-10 lg:static lg:h-auto lg:flex-col lg:gap-0 lg:pb-7 lg:pr-[7vw] lg:pt-[clamp(36px,3.6vw,72px)]">
        <Backdrop />
        <p className="headline lean relative w-[56%] text-[25px] text-white md:text-[42px] lg:w-auto lg:text-balance lg:text-[clamp(38px,3.9vw,74px)] [&:lang(hi)]:text-[22px] md:[&:lang(hi)]:text-[36px] lg:[&:lang(hi)]:text-[clamp(34px,3.3vw,62px)]">
          <Title text={title} gold={gold} line={line} />
        </p>
        {points.length ? (
          <ul className="mt-[clamp(18px,1.9vw,34px)] hidden flex-wrap gap-[clamp(8px,1vw,18px)] lg:flex">
            {points.map(([icon, label]) => (
              <li
                key={label}
                className="flex items-center gap-2 whitespace-nowrap rounded-full border border-white/25 bg-white/10 px-[clamp(11px,1.1vw,22px)] py-[clamp(8px,.75vw,14px)] text-[clamp(12.5px,1.05vw,19px)] font-bold text-white"
              >
                <Ionicons name={icon} size={20} color="#FFC93C" />
                {label}
              </li>
            ))}
          </ul>
        ) : null}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-9 right-3 h-[172px] w-[43%] max-w-[360px] md:bottom-14 md:h-[236px] lg:relative lg:bottom-auto lg:right-auto lg:mt-4 lg:h-auto lg:min-h-[300px] lg:w-[min(100%,700px)] lg:max-w-none lg:flex-1"
        >
          <svg
            viewBox="0 0 400 82"
            className="absolute inset-x-0 bottom-0 w-full drop-shadow-[0_16px_18px_rgba(70,0,0,.3)]"
          >
            <path fill="#E99B06" d="M2 34v16c0 17 89 31 198 31s198-14 198-31V34Z" />
            <ellipse cx="200" cy="34" rx="198" ry="32" fill="#FFCB3D" />
            <ellipse cx="200" cy="37" rx="140" ry="20" fill="#B46A00" fillOpacity=".28" />
          </svg>
          <div className="absolute inset-0 px-[7%] pb-[9%]">
            {/* eslint-disable-next-line @next/next/no-img-element -- small local picture */}
            <img
              src={image}
              alt=""
              className="auth-dish h-full w-full object-contain object-bottom"
            />
          </div>
          <Rays
            color="#fff"
            className="left-[4%] top-[14%] hidden h-[clamp(36px,3.6vw,64px)] w-[clamp(36px,3.6vw,64px)] -scale-x-100 lg:block"
          />
        </div>
      </div>
      <div className="relative z-10 -mt-7 flex flex-col px-3 pb-10 md:-mt-10 lg:mt-0 lg:items-center lg:justify-center lg:px-[3vw] lg:py-12">
        <Doodle
          name="pizza"
          className="right-[2.5%] top-3 hidden w-[clamp(48px,3.9vw,96px)] lg:block"
        />
        {children}
      </div>
      <svg
        viewBox="0 0 480 170"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 -z-10 h-[110px] w-[70%] lg:h-[clamp(110px,10.5vw,200px)] lg:w-[29%]"
      >
        <path fill="#FFD766" d="M0 170C50 92 130 46 220 56c100 12 160 30 260-56v170Z" />
        <path fill="#FFB31A" d="M250 170C260 90 330 96 380 72 430 48 440 14 480 0v170Z" />
        <path fill="#D8201C" d="M96 170c44-74 118-86 194-70 80 18 130-10 190-46v116Z" />
      </svg>
    </div>
  );
}

/** The white card with the form. */
export function AuthCard({ children }) {
  return (
    <div className="relative isolate mx-auto w-full max-w-lg rounded-[30px] bg-white px-4 pb-8 pt-7 shadow-[0_24px_60px_rgba(130,50,0,.16)] md:px-10 md:pt-9 lg:max-w-[min(100%,600px)] lg:rounded-[36px] lg:px-[clamp(28px,2.8vw,52px)] lg:py-[clamp(30px,2.8vw,52px)]">
      {children}
      <Doodle name="burger" className="bottom-4 left-4 w-14 md:bottom-5 md:left-6 md:w-[76px]" />
      <Doodle name="fries" className="bottom-4 right-4 w-12 md:bottom-6 md:right-6 md:w-16" />
    </div>
  );
}

/** The headline of the card. */
export function AuthTitle({ children }) {
  return (
    <h1 className="headline relative mx-auto w-fit max-w-[88%] text-center text-[34px] text-[#2A0F0A] md:text-[clamp(38px,3.5vw,58px)]">
      {children}
      <Rays className="-right-[.85em] -top-[.45em] h-[.8em] w-[.8em]" />
    </h1>
  );
}
