import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { Link } from "@/native/router";
import { useTown } from "@/customer/lib/use-delivery-area";
import { Band, CORNER, SectionHead, Sparks, TwoTone, Waves } from "./section-head";

// The parts of the home page that explain DEat. Every line here is something the app really does:
// no invented ratings, numbers or discounts.

const FACTS = [
  { icon: "cash-outline", title: "web.factCash", text: "web.factCashText" },
  { icon: "navigate-outline", title: "web.factTrack", text: "web.factTrackText" },
  { icon: "keypad-outline", title: "web.factCode", text: "web.factCodeText" },
  { icon: "chatbubbles-outline", title: "web.factHelp", text: "web.factHelpText" },
];

/** What DEat really does, in one strip. */
export function Facts() {
  const t = useT();
  return (
    <ul className="show mx-4 mt-2 grid grid-cols-2 gap-x-3 gap-y-4 rounded-[26px] border border-white bg-[#FFEFE8] p-4 shadow-lg shadow-brand-600/[.07] md:mt-6 md:gap-y-6 md:rounded-[44px] md:px-[2.4vw] md:py-6 lg:grid-cols-4">
      {FACTS.map((f, i) => (
        <li
          key={f.title}
          className={`flex items-center gap-2.5 md:gap-4 ${i ? "lg:border-l lg:border-brand-600/20 lg:pl-[2vw]" : ""}`}
        >
          <Ionicons
            name={f.icon}
            size={30}
            color="#D8201C"
            className="stamp shrink-0 max-md:!h-6 max-md:!w-6"
            style={{ "--i": i }}
          />
          <span className="min-w-0">
            <span className="block text-[13px] font-extrabold leading-[17px] md:text-[clamp(15px,1.2vw,20px)] md:leading-6">
              {t(f.title)}
            </span>
            <span className="mt-0.5 hidden text-[14px] leading-5 text-ink-500 md:block md:text-[clamp(13px,1vw,16px)]">
              {t(f.text)}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

const STEPS = [
  {
    art: "/art/choose.webp",
    title: "web.how1",
    text: "web.how1Text",
    card: "border-[#FFDC85] bg-[#FFF6DD]",
    floor: "#FFC21A",
    badge: "bg-[#FFC21A] text-ink-900",
    hill: "M0 30C16 14 34 26 52 48 68 66 84 44 100 40V100H0Z",
  },
  {
    art: "/art/cook.webp",
    title: "web.how2",
    text: "web.how2Text",
    card: "border-[#FFB7AE] bg-[#FFE1DD]",
    floor: "#EF4038",
    badge: "bg-cta text-white",
    hill: "M0 46C24 18 62 14 100 44V100H0Z",
  },
  {
    art: "/art/deliver.webp",
    title: "web.how3",
    text: "web.how3Text",
    card: "border-[#FFDC85] bg-[#FFF6DD]",
    floor: "#FFC21A",
    badge: "bg-[#FFC21A] text-ink-900",
    hill: "M0 58C22 44 38 72 58 48 74 28 86 14 100 20V100H0Z",
  },
];

/** A burger and a slice of pizza in thin lines, beside the headline. */
function Doodles() {
  const line = {
    fill: "none",
    stroke: "#FFD3B5",
    strokeWidth: 4,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true",
  };
  return (
    <>
      <svg
        {...line}
        viewBox="0 0 110 90"
        className="absolute left-[8vw] top-[150px] -z-10 hidden w-[7.5vw] -rotate-12 lg:block"
      >
        <path d="M8 38C8 16 30 6 55 6s47 10 47 32ZM6 48c8 8 16 8 24 0 8 8 16 8 25 0 8 8 16 8 25 0 8 8 16 8 24 0M8 62h94M10 70h90c0 10-8 14-16 14H26c-8 0-16-4-16-14ZM38 20l3 3M56 15l3 3M74 22l3 3" />
      </svg>
      <svg
        {...line}
        viewBox="0 0 110 90"
        className="absolute right-[7vw] top-[130px] -z-10 hidden w-[8.5vw] rotate-6 lg:block"
      >
        <path d="M6 82 62 10c20 4 36 20 42 44L6 82ZM62 10c4-6 12-6 18-2 14 8 24 24 26 38 0 6-2 8-2 8" />
        <circle cx="62" cy="36" r="8" />
        <circle cx="76" cy="52" r="7" />
        <circle cx="46" cy="58" r="7" />
      </svg>
    </>
  );
}

/** Three cards in a row, joined by a dashed line (one below the other on a phone). */
export function HowItWorks() {
  const t = useT();
  return (
    <Band
      crumbs={[
        ["leaf", "-left-3 top-[46%] w-12 md:left-[1%] md:w-[5.5vw]"],
        ["tomato", "-right-3 top-[62%] w-11 md:right-[1%] md:w-[5vw]"],
      ]}
    >
      <Waves side="left" size={CORNER} className="top-0 max-md:-top-10 max-md:!w-[30vw]" />
      <Doodles />
      <SectionHead
        center
        badge={t("web.howBadge")}
        badgeIcon="restaurant"
        title={t("web.howTitle")}
        text={t("web.howText")}
      />
      <ol className="stagger mt-12 grid gap-11 md:mt-20 md:grid-cols-3 md:gap-[clamp(28px,3.6vw,66px)] lg:px-[3vw]">
        {STEPS.map((s, i) => (
          <li key={s.title} className="show relative">
            {i < STEPS.length - 1 ? (
              <svg
                viewBox="0 0 80 40"
                fill="none"
                aria-hidden="true"
                className="absolute left-full top-[46%] hidden w-[clamp(28px,3.6vw,66px)] md:block"
              >
                <path
                  className="dashes"
                  d="M4 34C18 2 62 2 76 34"
                  stroke="#D8201C"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeDasharray="7 8"
                />
              </svg>
            ) : null}
            <span
              className={`stamp corner absolute left-1/2 top-0 z-10 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-4 border-white text-[24px] font-extrabold shadow-lg shadow-black/15 md:h-[84px] md:w-[84px] md:border-[7px] md:text-[38px] ${s.badge}`}
            >
              {i + 1}
            </span>
            <div
              className={`group relative isolate flex h-full items-center overflow-hidden rounded-[30px] border-2 pl-5 pt-5 shadow-xl shadow-[#F2A200]/10 md:flex-col md:rounded-[48px] md:border-[3px] md:px-6 md:pt-14 md:text-center ${s.card}`}
            >
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 -z-10 h-[24%] w-full md:h-[36%]"
              >
                <path fill={s.floor} d={s.hill} />
              </svg>
              <div className="flex-1 pb-6 md:flex-none md:pb-0">
                <h3 className="headline text-balance text-[23px] md:text-[clamp(24px,2.25vw,40px)]">
                  {t(s.title)}
                </h3>
                <p className="mt-2 text-[14px] font-medium leading-5 text-ink-700 md:mx-auto md:mt-3.5 md:max-w-[330px] md:text-[clamp(16px,1.25vw,21px)] md:leading-[1.4]">
                  {t(s.text)}
                </p>
              </div>
              <div className="relative flex h-[176px] w-[46%] shrink-0 items-end justify-center self-end md:mt-auto md:h-[clamp(240px,23vw,390px)] md:w-full md:pt-5">
                <Sparks
                  color={i === 1 ? "#EF4038" : "#FFC21A"}
                  className={`hidden !h-9 !w-9 md:block lg:!h-12 lg:!w-12 ${i ? "right-[6%] top-[9%]" : "left-[8%] top-[9%] -scale-x-100"}`}
                />
                <img
                  src={s.art}
                  alt=""
                  loading="lazy"
                  className="hop relative max-h-full max-w-[96%] origin-bottom object-contain transition-transform duration-500 group-hover:scale-105"
                />
              </div>
            </div>
          </li>
        ))}
      </ol>
    </Band>
  );
}

const CARD_TITLE =
  "text-[20px] font-extrabold leading-6 tracking-[-.02em] md:text-[clamp(26px,2.4vw,40px)] md:leading-[1.12]";
const CARD_TEXT =
  "mt-1.5 text-[14px] leading-5 md:mt-3.5 md:text-[clamp(16px,1.2vw,19px)] md:leading-[1.5]";
const CARD_LINK =
  "mt-4 inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full px-5 text-[14px] font-extrabold transition-transform hover:scale-[1.03] active:scale-95 md:mt-8 md:min-h-[52px] md:px-[clamp(20px,1.9vw,30px)] md:text-[16px]";

/** Words on the left, a picture on the right that stands on a coloured hill. */
function Card({
  art,
  icon,
  title,
  text,
  textClass = "text-ink-700",
  hill,
  sparks,
  tile,
  href,
  action,
  button,
  className = "",
}) {
  return (
    <div
      className={`show group relative isolate flex min-h-[210px] flex-col items-start justify-center overflow-hidden rounded-[28px] p-5 pr-[42%] shadow-xl shadow-[#C98A1B]/[.12] md:min-h-[clamp(300px,23.5vw,400px)] md:rounded-[44px] md:py-[clamp(20px,1.8vw,32px)] md:pl-[clamp(28px,3.3vw,60px)] md:pr-[46%] ${className}`}
    >
      <svg
        viewBox="0 0 780 375"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute inset-0 -z-10 h-full w-full"
      >
        <path
          fill={hill}
          d="M300 375C316 290 400 236 500 232 590 228 600 120 680 70 720 46 750 42 780 40V375Z"
        />
      </svg>
      <span
        className={`stamp flex h-10 w-[52px] items-center justify-center rounded-full shadow-md shadow-black/[.07] md:h-[clamp(44px,3.4vw,58px)] md:w-[clamp(60px,4.6vw,80px)] ${tile}`}
      >
        <Ionicons name={icon} size={30} color="#D8201C" className="max-md:!h-6 max-md:!w-6" />
      </span>
      <h3 className={`mt-3 text-balance ${CARD_TITLE} md:mt-[clamp(10px,1.1vw,20px)]`}>{title}</h3>
      <p className={`${CARD_TEXT} ${textClass}`}>{text}</p>
      <Link href={href} className={`${CARD_LINK} md:!mt-[clamp(16px,1.8vw,30px)] ${button}`}>
        {action}
      </Link>
      <Sparks
        color={sparks}
        className="right-[3%] top-[6%] !h-7 !w-7 md:right-[3.5%] md:top-[7%] md:!h-[clamp(36px,3.4vw,58px)] md:!w-[clamp(36px,3.4vw,58px)]"
      />
      <img
        src={art}
        alt=""
        loading="lazy"
        className="swing absolute bottom-[6%] right-[2.5%] max-h-[70%] w-[38%] max-w-[370px] object-contain object-bottom transition-transform duration-500 group-hover:-rotate-3 group-hover:scale-105 md:right-[4%] md:max-h-[82%] md:w-[39%]"
      />
    </div>
  );
}

/** Paying, scheduling, language and coupons, in four equal cards. */
export function Everyday() {
  const t = useT();
  return (
    <Band
      crumbs={[
        ["cheese", "-right-3 top-[24%] w-11 md:right-[1%] md:w-[5vw]"],
        ["chilli", "-left-3 top-[60%] w-11 md:left-[1%] md:w-[4.5vw]"],
      ]}
    >
      <Waves side="left" size={CORNER} className="top-0 max-md:-top-10 max-md:!w-[30vw]" />
      <SectionHead center lean title={t("web.everydayTitle")} />
      <div className="stagger mt-7 grid gap-4 md:mt-11 md:grid-cols-2 md:gap-[clamp(20px,1.9vw,34px)]">
        <Card
          art="/art/wallet.webp"
          icon="wallet-outline"
          title={t("web.payTitle")}
          text={t("web.payText")}
          href="/wallet"
          action={t("web.payButton")}
          hill="#FFD152"
          sparks="#FF7A1A"
          tile="bg-[#FFF8EC]"
          button="bg-cta text-white shadow-lg shadow-brand-600/25"
          className="bg-gradient-to-br from-[#FFE9A9] to-[#FFF0C4]"
        />
        <Card
          art="/art/calendar.webp"
          icon="calendar-outline"
          title={t("web.repeatTitle")}
          text={t("web.repeatText")}
          href="/subscriptions"
          action={t("web.repeatButton")}
          hill="#FFC4C4"
          sparks="#FF7A1A"
          tile="bg-[#FFF1E8]"
          button="bg-white text-brand-600 shadow-lg shadow-brand-600/15"
          className="bg-gradient-to-br from-[#FFD9D9] to-[#FFE8E6]"
        />
        <Card
          art="/art/languages.webp"
          icon="globe-outline"
          title={
            <>
              <span className="text-brand-600">हिंदी</span> / English
            </>
          }
          text={t("web.languageText")}
          href="/language"
          action={t("web.languageButton")}
          hill="#FFF3DD"
          sparks="#FFC21A"
          tile="bg-[#FFF1DD]"
          button="border-2 border-brand-600 bg-white text-brand-600"
          className="bg-white"
        />
        <Card
          art="/art/ticket.webp"
          icon="pricetag-outline"
          title={t("customer.haveACouponCode")}
          text={t("web.couponText")}
          textClass="text-white/95"
          href="/coupons"
          action={t("customer.seeCoupons")}
          hill="#E43A33"
          sparks="#FFE27A"
          tile="bg-[#FFE3CF]"
          button="bg-[#FFC21A] text-ink-900"
          className="bg-gradient-to-br from-[#DE2620] to-[#BE1016] text-white"
        />
      </div>
    </Band>
  );
}

/** The logo of DEat in white, drawn on the bag of the rider. */
function BagLogo() {
  return (
    <svg viewBox="0 0 900 886" aria-hidden="true" className="absolute inset-0 h-full w-full">
      <g fill="#fff" transform="translate(92 640) skewY(1)">
        <path d="M-40-6a41 41 0 0 1 82 0ZM-49 1H51V9H-49ZM-6-57H8V-44H-6Z" />
        <text y="58" x="1" textAnchor="middle" fontSize="54" fontWeight="900" fontStyle="italic">
          DEAT
        </text>
      </g>
    </svg>
  );
}

/** One way to work with DEat: words on the left, a person who stands on the edge of the card on the right. */
function Partner({ icon, tag, title, text, href, action, className, hill, children }) {
  const town = useTown();
  // the name of the town is red, with its question mark when they stand together
  const word = title.includes(`${town}?`) ? `${town}?` : town;
  // the restaurant part of the site has its own layout: a normal link
  const To = href.startsWith("/vendor") ? "a" : Link;
  return (
    <div
      className={`show group relative isolate flex min-h-[340px] flex-col items-start overflow-hidden rounded-[28px] p-5 shadow-xl shadow-[#C98A1B]/[.14] md:min-h-[clamp(330px,28.5vw,490px)] md:justify-center md:rounded-[44px] md:p-[clamp(26px,2.4vw,44px)] md:pr-[51%] ${className}`}
    >
      <svg
        viewBox="0 0 880 495"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute inset-0 -z-20 h-full w-full"
      >
        <path
          fill={hill}
          d="M270 495C300 440 420 450 426 340 430 220 500 180 580 176 700 168 700 20 880 0V495Z"
        />
      </svg>
      {children}
      <p className="flex items-center gap-2 rounded-full bg-cta py-1.5 pl-3 pr-4 text-[13px] font-extrabold text-white shadow-md shadow-brand-600/25 md:gap-3 md:py-[clamp(8px,.75vw,13px)] md:pl-4 md:pr-6 md:text-[clamp(14px,1.2vw,21px)]">
        <Ionicons name={icon} size={26} color="#fff" className="max-md:!h-5 max-md:!w-5" />
        {tag}
      </p>
      <h3 className="headline mt-3.5 max-w-[88%] text-balance text-[25px] md:mt-[clamp(14px,1.7vw,30px)] md:max-w-none md:text-[clamp(28px,2.5vw,46px)]">
        <TwoTone text={title} word={word} />
      </h3>
      <p className={`${CARD_TEXT} max-md:max-w-[56%]`}>{text}</p>
      <To
        href={href}
        className={`${CARD_LINK} bg-cta text-white shadow-lg shadow-brand-600/30 md:!mt-[clamp(18px,2vw,34px)] md:!min-h-[clamp(52px,4.2vw,72px)] md:!px-[clamp(24px,2.3vw,42px)] md:!text-[clamp(16px,1.3vw,23px)]`}
      >
        {action}
      </To>
    </div>
  );
}

export function Partners() {
  const t = useT();
  const town = useTown();
  return (
    <Band>
      <Waves side="left" size={CORNER} className="top-0 max-md:-top-10 max-md:!w-[30vw]" />
      <Waves side="right" size={CORNER} className="top-0 max-md:hidden" />
      <SectionHead
        center
        badge={t("web.partnersBadge")}
        badgeIcon="people"
        title={t("web.partnersTitle")}
        text={t("web.partnersText", { city: town })}
      />
      <div className="mt-7 grid gap-5 md:mt-12 md:gap-[clamp(20px,2vw,36px)] lg:grid-cols-2">
        <Partner
          icon="storefront"
          tag={t("web.ownerTag")}
          title={t("web.ownerTitle", { city: town })}
          text={t("web.ownerText")}
          href="/vendor/register"
          action={t("web.restaurantPartner")}
          hill="#FFC928"
          className="rise bg-gradient-to-br from-[#FFE18A] to-[#FFF0C2]"
        >
          <img
            src="/art/shop.webp"
            alt=""
            loading="lazy"
            className="swing absolute -z-10 opacity-90 max-md:hidden md:-right-[2%] md:bottom-[13%] md:w-[36%]"
          />
          <img
            src="/art/owner.webp"
            alt=""
            loading="lazy"
            className="hop absolute bottom-0 right-0 -z-10 max-h-[74%] w-[52%] origin-bottom object-contain object-bottom transition-transform duration-500 group-hover:scale-105 md:right-[10%] md:max-h-[96%] md:w-[43%]"
          />
          <img
            src="/art/cloche.webp"
            alt=""
            loading="lazy"
            className="hop absolute -bottom-[3%] right-[41%] -z-10 w-[24%] transition-transform duration-500 group-hover:-translate-y-2 group-hover:-rotate-6 max-md:hidden md:right-[45%] md:w-[19%]"
          />
          <Sparks className="right-[46%] top-[12%] !h-14 !w-14 -scale-x-100 max-md:hidden" />
        </Partner>
        <Partner
          icon="bicycle"
          tag={t("web.riderTag")}
          title={t("web.riderTitle", { city: town })}
          text={t("web.riderText")}
          href="/support"
          action={t("web.riderButton")}
          hill="#FFC9C7"
          className="rise bg-gradient-to-br from-[#FFD6D4] to-[#FFE9E7]"
        >
          <img
            src="/art/q-pin.webp"
            alt=""
            loading="lazy"
            className="absolute right-[3%] top-[4%] -z-10 w-[9%] animate-hover max-md:hidden"
          />
          <div className="swing absolute bottom-0 right-0 -z-10 w-[56%] origin-bottom transition-transform duration-500 group-hover:scale-105 md:right-[1%] md:w-[320px] lg:w-[min(49%,440px)]">
            <img src="/art/partner.webp" alt="" loading="lazy" className="w-full" />
            <BagLogo />
          </div>
          <Sparks className="right-[43%] top-[12%] !h-14 !w-14 -scale-x-100 max-md:hidden" />
        </Partner>
      </div>
    </Band>
  );
}

const QUESTIONS = ["q-card", "q-pin", "q-scooter", "bag", "q-calendar", "q-shop"];

/** Questions on the right, the first one open; the help team on the left. */
export function Questions() {
  const t = useT();
  return (
    <Band>
      <Waves side="right" size={CORNER} className="top-0 max-md:hidden" />
      <Waves side="right" size={CORNER} className="bottom-0 -scale-y-100 max-md:hidden" />
      <div className="md:grid md:grid-cols-[1fr_1.5fr] md:gap-[4vw]">
        <div className="flex flex-col items-start md:sticky md:top-28 md:self-start">
          <SectionHead
            badge={t("web.faqBadge")}
            badgeIcon="help-circle-outline"
            title={t("web.faqTitle")}
            text={t("web.faqText")}
          />
          <Link
            href="/support"
            className={`${CARD_LINK} bg-cta text-white shadow-lg shadow-brand-600/30`}
          >
            <Ionicons name="chatbubbles-outline" size={22} />
            {t("customer.helpSupport")}
          </Link>
          <div className="relative isolate mx-auto mt-5 w-[min(100%,350px)] md:mt-7 md:w-full lg:-ml-[4%] lg:w-[min(112%,640px)]">
            <span
              aria-hidden="true"
              className="absolute bottom-[4%] left-[2%] -z-10 h-[86%] w-[93%] rounded-[50%_50%_46%_46%] bg-gradient-to-b from-[#FFDF8C] to-[#FFF0CC]"
            />
            <img src="/art/support.webp" alt="" loading="lazy" className="w-full" />
          </div>
        </div>
        <div className="stagger mt-7 space-y-3 md:mt-2 md:space-y-[clamp(12px,1.05vw,18px)]">
          {QUESTIONS.map((art, i) => (
            <details
              key={art}
              name="questions"
              open={i === 0}
              className="answer group rounded-[22px] border-2 border-transparent bg-white shadow-lg shadow-[#C98A1B]/10 transition-[background-color,border-color,box-shadow] duration-300 open:border-brand-600 open:bg-gradient-to-br open:from-[#FFE4E4] open:to-[#FFF1F0] hover:shadow-xl md:rounded-[30px]"
            >
              <summary className="flex min-h-[76px] cursor-pointer list-none items-center gap-3 p-3 text-[15px] font-bold leading-[21px] md:min-h-[clamp(84px,6.2vw,108px)] md:gap-6 md:px-[clamp(20px,2vw,36px)] md:text-[clamp(18px,1.5vw,26px)] md:leading-[1.35] [&::-webkit-details-marker]:hidden">
                <img
                  src={`/art/${art}.webp`}
                  alt=""
                  loading="lazy"
                  className="h-12 w-12 shrink-0 object-contain transition-transform duration-300 group-open:-rotate-6 group-hover:scale-110 md:h-[clamp(60px,4.7vw,82px)] md:w-[clamp(64px,5.4vw,94px)]"
                />
                <span className="flex-1 border-l-2 border-brand-600/20 py-1 pl-3 md:py-2 md:pl-6">
                  {t(`web.faq${i + 1}`)}
                </span>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFE4E3] text-brand-600 transition-colors group-open:bg-cta group-open:text-white md:h-[clamp(46px,3.7vw,62px)] md:w-[clamp(46px,3.7vw,62px)] md:rounded-2xl">
                  <Ionicons name="add" size={28} className="group-open:hidden" />
                  <Ionicons name="chevron-up" size={26} className="hidden group-open:block" />
                </span>
              </summary>
              <p className="px-5 pb-5 text-[15px] leading-6 text-ink-700 md:px-[clamp(26px,2.8vw,48px)] md:pb-7 md:text-[clamp(16px,1.25vw,21px)] md:leading-[1.5]">
                {t(`web.faq${i + 1}Text`)}
              </p>
            </details>
          ))}
        </div>
      </div>
    </Band>
  );
}
