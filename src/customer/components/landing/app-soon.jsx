import { useI18n, useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { Link } from "@/native/router";
import { useTown } from "@/customer/lib/use-delivery-area";
import { Badge, CORNER, SectionHead, Waves } from "./section-head";

// Pictures of our own screens, in public/app, in the language of the page.
const PHONES = [
  { shot: "menu", className: "app-phone app-phone-left" },
  { shot: "track", className: "app-phone app-phone-right" },
  { shot: "home", className: "app-phone z-10" },
];

const POINTS = [
  { icon: "flash", text: "web.appPoint1" },
  { icon: "location", text: "web.appPoint2" },
  { icon: "notifications-outline", text: "web.appPoint3" },
];

// The app is not out yet, so these are no links: change them to the real store buttons on the day it is.
const STORES = [
  { icon: "logo-google-playstore", color: "#0E9F6E", name: "Google Play" },
  { icon: "logo-apple", color: "#111114", name: "App Store" },
];

/** "Our app is on its way": says nothing about dates, and leads back to ordering here. */
export function AppSoon() {
  const t = useT();
  const town = useTown();
  const lang = useI18n((s) => s.code) === "hi" ? "hi" : "en";
  return (
    <section className="app-soon relative isolate mt-4 overflow-clip bg-gradient-to-b from-[#FFF8EC] to-[#FFEFD9] pt-9 md:mt-8 md:pt-14 lg:pt-0">
      <svg
        viewBox="0 0 330 520"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="waves absolute bottom-[90px] right-0 -z-10 h-[330px] w-[42vw] md:bottom-auto md:top-0 md:h-[62%] md:w-[20vw]"
        style={{ "--from": "45%" }}
      >
        <path
          fill="#FFD04A"
          d="M330 0H190C90 30 30 90 40 190 50 270 160 260 200 330 230 380 280 400 330 400Z"
        />
        <path
          fill="#F0483E"
          d="M330 190C240 220 250 300 190 340 120 390 170 440 230 420 270 408 300 440 330 452Z"
        />
        <path
          fill="#D8201C"
          d="M330 280C280 300 290 350 240 380 190 410 200 470 250 470 290 470 310 500 330 520Z"
        />
      </svg>
      <Waves side="left" size={CORNER} className="bottom-0 -scale-y-100 max-md:hidden" />
      <div className="wide grid lg:grid-cols-[1fr_1.12fr] lg:gap-6">
        <div className="relative z-10 lg:self-center lg:py-[5vw]">
          <Badge icon="rocket">{t("web.appSoon")}</Badge>
          <SectionHead
            big
            italic
            word="DibaiEat"
            title={t("web.appTitle")}
            className="mt-4 [&_h2]:text-balance [&_h2]:md:!text-[clamp(44px,4.9vw,90px)]"
          />
          <p className="rise mt-3.5 max-w-lg text-[15px] leading-6 text-ink-700 md:mt-6 md:max-w-[640px] md:text-[clamp(17px,1.5vw,26px)] md:leading-[1.45]">
            {t("web.appText", { city: town })}
          </p>
          <ul className="mt-5 grid grid-cols-3 gap-2 md:mt-[clamp(22px,2.2vw,40px)] md:flex md:gap-[clamp(14px,1.4vw,26px)]">
            {POINTS.map((p, i) => (
              <li
                key={p.text}
                className={`flex items-center gap-2 text-[13px] font-extrabold leading-4 max-md:flex-col max-md:text-center md:gap-3 md:text-[clamp(15px,1.15vw,20px)] md:leading-[1.2] ${i ? "md:border-l-2 md:border-[#F2A65A]/50 md:pl-[clamp(14px,1.4vw,26px)]" : ""}`}
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-white to-[#FFE9D3] shadow-md shadow-[#C98A1B]/15 md:h-[clamp(48px,3.7vw,64px)] md:w-[clamp(48px,3.7vw,64px)]">
                  <Ionicons name={p.icon} size={28} color={i ? "#D8201C" : "#FFA51A"} />
                </span>
                <span className="md:max-w-[92px] 2xl:max-w-[110px]">{t(p.text)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap items-center gap-3 md:mt-[clamp(26px,2.6vw,46px)] md:gap-4">
            <Link
              href="/restaurants"
              className="inline-flex min-h-[54px] items-center whitespace-nowrap rounded-full bg-gradient-to-b from-[#E8332B] to-[#C1121A] px-8 text-[16px] font-extrabold text-white shadow-lg shadow-brand-600/30 transition-transform hover:scale-[1.03] active:scale-95 max-md:w-full max-md:justify-center md:min-h-[clamp(58px,3.9vw,68px)] md:px-[clamp(30px,2.4vw,44px)] md:text-[clamp(17px,1.4vw,24px)]"
            >
              {t("customer.orderNow")}
            </Link>
            {STORES.map((s) => (
              <span
                key={s.name}
                className="flex min-h-[54px] items-center gap-2.5 rounded-[20px] bg-white px-4 shadow-md shadow-[#C98A1B]/15 max-md:flex-1 max-md:justify-center max-md:px-2 md:min-h-[clamp(58px,3.9vw,68px)] md:px-[clamp(16px,1.3vw,24px)]"
              >
                <Ionicons name={s.icon} size={28} color={s.color} className="shrink-0" />
                <span className="whitespace-nowrap">
                  <span className="block text-[11px] font-bold leading-[14px] text-ink-500 md:text-[13px] md:leading-4">
                    {t("web.appStoreSoon")}
                  </span>
                  <span className="block text-[15px] font-extrabold leading-[18px] md:text-[clamp(16px,1.2vw,20px)] md:leading-6">
                    {s.name}
                  </span>
                </span>
              </span>
            ))}
          </div>
        </div>

        <div
          role="img"
          aria-label={t("web.appShot")}
          className="relative mx-auto h-[440px] w-full max-w-[420px] md:h-[680px] md:max-w-[760px] lg:h-[clamp(620px,47vw,760px)]"
        >
          {/* the round table under the phones */}
          <svg
            viewBox="0 0 790 124"
            aria-hidden="true"
            className="absolute -left-[5%] bottom-3 w-[104%] drop-shadow-[0_22px_22px_rgba(160,90,0,.2)] md:bottom-6 lg:-left-[3%] lg:w-[92%]"
          >
            <path fill="#E99A07" d="M4 48v26c0 26 175 46 391 46s391-20 391-46V48Z" />
            <ellipse cx="395" cy="48" rx="391" ry="46" fill="#FFC02A" />
            <ellipse cx="395" cy="46" rx="360" ry="38" fill="#FFCF55" />
          </svg>
          {PHONES.map((p) => (
            <div key={p.shot} className={p.className}>
              <img
                src={`/app/${p.shot}-${lang}.webp`}
                alt=""
                width="585"
                height="1200"
                loading="lazy"
                className="w-full"
              />
            </div>
          ))}
          <img
            src="/art/combo.webp"
            alt=""
            loading="lazy"
            className="app-food absolute bottom-7 left-0 z-20 w-[150px] md:bottom-14 md:left-[2%] md:w-[260px] lg:-left-[1%] lg:w-[clamp(220px,18.5vw,320px)]"
          />
          {/* the picture of the tracking page shows their map */}
          <span className="absolute -bottom-0.5 right-0 z-20 text-[10px] text-ink-700/70 md:bottom-1.5">
            © OpenStreetMap
          </span>
        </div>
      </div>
    </section>
  );
}
