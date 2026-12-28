import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { MAIN_ROADS, PHONE_ROUTE, PHONE_TO, PHONE_VIEW, STREETS } from "@/customer/lib/dibai-map";
import { useTown } from "@/customer/lib/use-delivery-area";
import { SectionHead, Waves } from "./section-head";

const TRACK_POINTS = [
  { icon: "map-outline", text: "web.track1" },
  { icon: "sync-outline", text: "web.track2" },
  { icon: "lock-closed-outline", text: "web.track3" },
];
const TOWN =
  "M0 78V50H16V28L22 16 28 28V50H44Q44 30 58 28V14L60 8 62 14V28Q76 30 76 50H90V34H98V20Q98 8 114 6 130 8 130 20V34H138V50H152V36L158 22 164 36V50H176Q176 30 192 28V16L194 8 196 16V28Q212 30 212 50H230V78Z";

/** A drawing of the order page: the rider moves through the real streets of the town. Decoration only, not a real order. */
function TrackingPhone() {
  const t = useT();
  return (
    <div
      aria-hidden="true"
      className="phone relative mx-auto h-[500px] w-[264px] rounded-[44px] border-[9px] border-[#232327] bg-[#F1EAE1] text-ink-900 [box-shadow:7px_3px_0_#0F0F12,30px_40px_60px_#5a2a0a40] md:h-[clamp(500px,37vw,640px)] md:w-[clamp(264px,20.5vw,352px)] lg:[box-shadow:14px_4px_0_#111114,40px_50px_70px_#5a2a0a40]"
    >
      <div className="absolute inset-0 overflow-hidden rounded-[35px]">
        <div className="absolute left-1/2 top-[34px] h-[270px] w-[260px] -translate-x-1/2 md:top-[clamp(50px,5vw,96px)] lg:scale-[1.12] 2xl:scale-[1.3]">
          <svg viewBox="0 0 260 270" className="absolute inset-0 overflow-visible">
            <svg
              viewBox={PHONE_VIEW}
              width="260"
              height="270"
              fill="none"
              stroke="#fff"
              className="overflow-visible"
            >
              <path
                fill="#D5E8A4"
                stroke="none"
                d="M1790 760h190v170h-190ZM2380 1120h230v190h-230ZM1800 1660h260v170h-260Z"
              />
              <path d={STREETS} strokeWidth="34" strokeLinejoin="round" strokeLinecap="round" />
              <path d={MAIN_ROADS} stroke="#FFE1A0" strokeWidth="46" strokeLinejoin="round" />
            </svg>
            <g fill="none" strokeLinejoin="round" strokeLinecap="round">
              <path d={PHONE_ROUTE} stroke="#FFC21A" strokeWidth="11" />
              <path d={PHONE_ROUTE} stroke="#D8201C" strokeWidth="7" />
            </g>
          </svg>
          {/* the house at the end of the way: the point of the pin is on the place */}
          <span
            className="absolute flex -translate-x-1/2 -translate-y-full"
            style={{ left: PHONE_TO[0], top: PHONE_TO[1] + 6 }}
          >
            <svg viewBox="0 0 48 60" className="w-[46px] drop-shadow-lg">
              <path fill="#D8201C" d="M24 58C10 42 3 33 3 23a21 21 0 0 1 42 0c0 10-7 19-21 35Z" />
              <path fill="#fff" d="M24 11 11 22.500h4V34h6.500v-8h5v8H33V22.500h4Z" />
            </svg>
          </span>
          <span
            className="map-rider absolute left-0 top-0 flex h-[52px] w-[52px] items-end justify-center overflow-hidden rounded-full border-[4px] border-white bg-[#FFC21A] shadow-lg"
            style={{ offsetPath: `path("${PHONE_ROUTE}")`, offsetRotate: "0deg" }}
          >
            <img src="/art/deliver.webp" alt="" loading="lazy" className="h-[92%] object-contain" />
          </span>
        </div>
        <span className="absolute left-1/2 top-0 h-[22px] w-[46%] -translate-x-1/2 rounded-b-2xl bg-[#232327]" />
        <span className="absolute bottom-1.5 right-4 text-[8px] text-ink-500">© OpenStreetMap</span>
        <div className="absolute inset-x-2.5 bottom-[104px] rounded-[22px] bg-white px-4 py-3.5 shadow-xl shadow-black/15 md:bottom-[clamp(22px,3vw,54px)]">
          <p className="text-[16px] font-extrabold leading-5 md:text-[clamp(16px,1.25vw,21px)] md:leading-[1.3]">
            {t("web.mockStatus")}
          </p>
          <p className="mt-0.5 text-[13px] leading-5 text-ink-700 md:text-[clamp(13px,1.05vw,18px)] md:leading-[1.4]">
            {t("web.mockArriving")}{" "}
            <b className="whitespace-nowrap text-brand-600">{t("web.mockMinutes")}</b>
          </p>
          <div className="mt-2.5 flex gap-1.5">
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                className={`h-[7px] flex-1 rounded-full ${i < 3 ? "bg-brand-600" : "bg-ink-100"}`}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="absolute -right-[34px] top-[33%] animate-bob rounded-[22px] bg-[#FFC21A] p-3 shadow-[0_5px_0_#E79E00,0_22px_34px_#5a2a0a33] md:-right-[clamp(40px,8.5vw,150px)] md:top-[36%] md:rounded-[28px] md:p-[clamp(12px,1.3vw,22px)]">
        <p className="flex items-center gap-1.5 whitespace-nowrap text-[13px] font-extrabold leading-4 md:gap-2 md:text-[clamp(14px,1.25vw,21px)] md:leading-[1.2]">
          <Ionicons name="lock-closed-outline" size={18} />
          {t("customer.deliveryCode")}
        </p>
        <p className="mt-2 flex gap-1 md:mt-3 md:gap-1.5">
          {["4", "8", "2", "7"].map((n) => (
            <span
              key={n}
              className="flex h-9 w-7 items-center justify-center rounded-lg bg-white text-[18px] font-extrabold md:h-[clamp(38px,3.6vw,60px)] md:w-[clamp(30px,2.7vw,46px)] md:rounded-xl md:text-[clamp(20px,1.9vw,32px)]"
            >
              {n}
            </span>
          ))}
        </p>
      </div>
    </div>
  );
}

/** The road that comes back in a wide curve, on yellow ground. Drawn 1716 wide. */
function Road() {
  return (
    <svg
      viewBox="0 0 1716 300"
      aria-hidden="true"
      className="absolute bottom-0 right-[-90px] -z-10 w-[1040px] max-w-none md:right-0 md:w-full"
    >
      <defs>
        <linearGradient id="ride-ground" x1="0" x2="1" y1="0" y2=".25">
          <stop offset="0" stopColor="#FFE9BE" />
          <stop offset=".55" stopColor="#FFDF94" />
          <stop offset="1" stopColor="#FFC83A" />
        </linearGradient>
        <linearGradient id="ride-road" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#8D8080" />
          <stop offset=".5" stopColor="#5F5557" />
          <stop offset="1" stopColor="#766A6A" />
        </linearGradient>
      </defs>
      <path
        fill="url(#ride-ground)"
        d="M0 175C170 150 330 190 520 184 820 172 1080 120 1300 82 1450 58 1600 62 1716 74V300H0Z"
      />
      <path
        fill="url(#ride-road)"
        stroke="#FFF3D6"
        strokeWidth="7"
        d="M230 306C420 214 700 180 1060 166 1250 158 1424 152 1444 124 1454 108 1420 98 1380 92L1392 70C1560 74 1682 98 1684 142 1684 214 1420 262 1090 306Z"
      />
      <g fill="none" stroke="#fff">
        <path
          className="lane"
          strokeWidth="10"
          strokeDasharray="110 90"
          d="M430 292C700 246 960 240 1180 224 1340 212 1470 196 1530 170"
        />
        <path
          className="lane lane-far"
          strokeWidth="5"
          strokeDasharray="44 36"
          d="M1552 156C1580 128 1500 98 1392 82"
        />
      </g>
      <path
        fill="#FFB01F"
        d="M0 160C130 152 190 214 330 250 430 276 480 290 520 302H0Z"
        className="max-md:hidden"
      />
      <path
        fill="#D8201C"
        d="M0 236C110 214 220 236 330 270 380 286 410 294 430 302H0Z"
        className="max-md:hidden"
      />
    </svg>
  );
}

/** The rider of DEat, with the name on the box. */
function Rider() {
  return (
    <div
      aria-hidden="true"
      className="rider absolute bottom-[36px] left-[calc(50%-168px)] w-[142px] md:bottom-[3.4vw] md:left-[25vw] md:w-[21vw] lg:left-[42vw] lg:max-w-[430px]"
    >
      <span className="absolute inset-x-[6%] bottom-[1%] -z-10 h-[9%] rounded-[50%] bg-black/35 blur-md" />
      <div className="relative animate-bump">
        <img src="/art/deliver.webp" alt="" loading="lazy" className="w-full" />
        <svg viewBox="0 0 900 1166" className="absolute inset-0 h-full w-full">
          <g fill="#D8201C" transform="translate(110 590) skewY(-1)">
            <path d="M-44-4a45 45 0 0 1 90 0ZM-54 3H56V11H-54ZM-7-60H9V-46H-7Z" />
            <text
              y="66"
              x="1"
              textAnchor="middle"
              fontSize="60"
              fontWeight="900"
              fontStyle="italic"
            >
              DEAT
            </text>
          </g>
        </svg>
      </div>
    </div>
  );
}

/** Live tracking: the rider comes into the picture along the road while the page scrolls. */
export function Tracking() {
  const t = useT();
  const town = useTown();
  return (
    <section className="ride relative isolate mt-6 overflow-clip bg-gradient-to-b from-[#FFF8EC] to-[#FFF1DF] pt-9 text-ink-900 md:mt-10 md:pt-[clamp(36px,4vw,76px)]">
      <Waves
        side="right"
        className="top-0"
        size="h-[120px] w-[34vw] md:h-[clamp(160px,15vw,280px)] md:w-[17vw]"
      />
      <svg
        viewBox="0 0 460 78"
        preserveAspectRatio="xMidYMax slice"
        aria-hidden="true"
        className="ride-town absolute bottom-[110px] left-[-10%] -z-20 h-[190px] w-[130%] text-[#FFDDB9] [mask-image:linear-gradient(#000_25%,transparent_92%)] md:bottom-[9vw] md:left-[30%] md:h-[22vw] md:w-[84%]"
      >
        <path fill="currentColor" d={TOWN} />
        <path fill="currentColor" transform="translate(230 0)" d={TOWN} />
      </svg>
      <Road />
      <div className="wide grid gap-9 pb-[112px] md:grid-cols-[1.15fr_1fr] md:gap-8 md:pb-[8vw] lg:grid-cols-[1.35fr_1fr]">
        <div className="md:pb-[25vw] lg:pb-[4vw]">
          <p className="rise mb-3 flex w-fit items-center gap-2 rounded-full border-2 border-brand-600 bg-white/70 py-1.5 pl-3 pr-4 text-[13px] font-extrabold md:mb-4 md:py-2 md:pl-4 md:pr-5 md:text-[17px]">
            <Ionicons name="location" size={20} color="#D8201C" />
            {t("web.trackBadge")}
          </p>
          <SectionHead
            big
            italic
            title={t("web.trackTitle")}
            word={t("web.trackRed")}
            className="[&_h2]:md:!text-[clamp(44px,5vw,92px)]"
          />
          <p className="rise mt-3.5 max-w-md text-balance text-[15px] leading-6 text-ink-500 md:mt-6 md:max-w-[560px] md:text-[clamp(17px,1.55vw,27px)] md:leading-[1.45]">
            {t("web.trackText", { city: town })}
          </p>
          <ul className="stagger mt-6 space-y-3 md:mt-[clamp(20px,2.2vw,40px)] md:space-y-[clamp(12px,1vw,18px)]">
            {TRACK_POINTS.map((p) => (
              <li
                key={p.text}
                className="flex items-center gap-3.5 text-[15px] font-bold leading-[21px] md:gap-[clamp(16px,1.7vw,30px)] md:text-[clamp(16px,1.4vw,24px)] md:leading-[1.3] lg:max-w-[33vw]"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-gradient-to-br from-[#FFE3D8] to-[#FFCDBD] text-brand-600 shadow-md shadow-brand-600/10 md:h-[clamp(48px,4.1vw,72px)] md:w-[clamp(48px,4.1vw,72px)] md:rounded-[18px]">
                  <Ionicons name={p.icon} size={28} />
                </span>
                {t(p.text)}
              </li>
            ))}
          </ul>
        </div>
        <div className="max-md:pl-10 max-md:pr-5 md:self-end">
          <TrackingPhone />
        </div>
      </div>
      <Rider />
    </section>
  );
}
