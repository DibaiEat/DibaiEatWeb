"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useQuery } from "@tanstack/react-query";
import { router } from "@/native/router";
import { useEffect, useState } from "react";
import { Image, Pressable, ScrollView, Text, useWindowDimensions, View } from "@/native";
import { getCategories } from "@/customer/api/endpoints";
import { useDeliveryArea } from "@/customer/lib/use-delivery-area";
import { BRAND, MenuSheet } from "@/customer/components/home-parts";
import { goBack } from "@/customer/lib/nav";
import { openLocationSheet } from "@/customer/components/location-sheet";
import { Sparks, TwoTone, Waves } from "@/customer/components/landing/section-head";
import { bigArt } from "@/customer/lib/food-images";
import { Logo } from "@/core/logo";
import { Stand } from "@/core/stand";

// Pieces shared by the Home and Explore screens.

export { Logo };

/** One tall peach category tile: a big picture on top, the name (up to two lines) below. */
export function CategoryTile({
  label,
  onPress,
  last,
  children,
  width = 92,
  height = 124,
  size = 64,
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="items-center rounded-[26px] bg-brand-50 px-1 pb-3 pt-4 active:opacity-80"
      style={{ width, height, marginRight: last ? 0 : 10 }}
    >
      <View style={{ width: size, height: size }} className="items-center justify-center">
        {children}
      </View>
      <View className="mt-1.5 flex-1 justify-center">
        <Text
          className="text-center text-[13px] font-extrabold leading-4 text-ink-900"
          numberOfLines={2}
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

export function SectionHeader({ title, actionLabel = "customer.seeAll3", onAction }) {
  const t = useT();
  return (
    <View className="mb-3 mt-7 flex-row items-center justify-between gap-3 px-4">
      <Text className="lean shrink text-[21px] font-extrabold text-[#2A0F0A] md:text-[30px] md:leading-9">
        {title}
      </Text>
      {onAction ? (
        <Pressable
          accessibilityRole="button"
          onPress={onAction}
          hitSlop={8}
          className="rounded-full bg-[#FFE1D3] px-4 py-1.5 active:opacity-80 md:px-6 md:py-2.5"
        >
          <Text className="font-extrabold text-brand-600 md:text-[16px]">{t(actionLabel)}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A short white stroke next to the photo, like the sparkles in the design. */
export function Spark({ style }) {
  return (
    <View
      pointerEvents="none"
      style={[
        { position: "absolute", width: 5, height: 20, borderRadius: 3, backgroundColor: "#fff" },
        style,
      ]}
    />
  );
}

export const goSearch = (q) => router.push(q ? { pathname: "/search", params: { q } } : "/search");

const SLIDE_GAP = 12;
const SLIDE_H = 178; // room for a two-line headline, the line under it and the button
const YELLOW = "#FFC21A";

/** First word white, the rest yellow: "Flat 50% OFF" reads as "Flat" + "50% OFF". */
function Headline({ text }) {
  const [first, ...rest] = String(text).split(" ");
  return (
    <Text
      numberOfLines={2}
      className="lean mt-1 text-[22px] font-black leading-[26px] text-white md:text-[34px] md:leading-[40px]"
    >
      {first}
      {rest.length ? <Text style={{ color: YELLOW }}> {rest.join(" ")}</Text> : null}
    </Text>
  );
}

/**
 * The designed offer card: dark red with orange waves, a badge, a big headline, a yellow button and a
 * dish picture. The words come from the admin banner when it has them; otherwise from `fallback`.
 * (No discount figure is ever made up here.)
 */
function OfferCard({ slide, width, height, onPress }) {
  const t = useT();
  return (
    <button
      type="button"
      aria-label={slide.headline}
      onClick={onPress}
      className="group relative isolate shrink-0 overflow-hidden rounded-[28px] bg-[linear-gradient(115deg,#7C0909,#B80F13)] text-left text-white active:opacity-95 md:rounded-[34px]"
      style={{ width, height }}
    >
      <svg
        viewBox="0 0 1000 220"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute inset-0 -z-10 h-full w-full"
      >
        <path fill="#E9480F" d="M330 220C470 214 540 150 640 104 750 54 850 96 1000 34V220Z" />
        <path fill="#FF9A2E" d="M440 220C560 216 610 170 700 142 800 112 880 142 1000 92V220Z" />
        <path fill="#FFC21A" d="M560 220C660 216 700 190 770 178 850 164 910 180 1000 148V220Z" />
      </svg>
      {slide.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- the dish picture of the admin
        <img
          src={slide.imageUrl}
          alt=""
          className="absolute -right-2 bottom-0 h-[84%] w-[44%] object-contain object-bottom md:right-[3%] md:h-[96%]"
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- small local picture
        <img
          {...bigArt("paneer")}
          sizes="420px"
          alt=""
          loading="lazy"
          className="absolute -bottom-[4%] -right-3 h-[72%] w-[46%] object-contain object-bottom drop-shadow-[0_12px_12px_rgba(50,0,0,.4)] transition-transform duration-500 group-hover:scale-105 md:right-[3%] md:h-[96%]"
        />
      )}
      <div className="flex h-full max-w-[60%] flex-col items-start justify-center pb-3 pl-5 md:pl-[4.5%]">
        {slide.badge ? (
          <p className="lean max-w-full truncate text-[14px] font-bold md:text-[20px]">
            {slide.badge}
          </p>
        ) : null}
        <Headline text={slide.headline} />
        {slide.subtitle ? (
          <p className="mt-1 line-clamp-2 text-[12px] leading-4 text-white/90 md:text-[16px] md:leading-6">
            {slide.subtitle}
          </p>
        ) : null}
        <span className="mt-2.5 rounded-full bg-[#FFC21A] px-4 py-1.5 text-[14px] font-extrabold text-ink-900 md:mt-3.5 md:px-7 md:py-2.5 md:text-[17px]">
          {slide.ctaLabel || t("customer.orderNow")}
        </span>
      </div>
    </button>
  );
}

/** Where the admin linked a banner to: a restaurant, a category (its dishes) or nothing. */
function bannerTarget(banner, categories) {
  if (!banner?.linkId) return null;
  if (banner.linkType === "restaurant") return () => router.push(`/restaurant/${banner.linkId}`);
  if (banner.linkType !== "category") return null;
  const all = categories.flatMap((c) => [c, ...(c.children ?? [])]);
  const category = all.find((c) => c.id === banner.linkId);
  return category ? () => goSearch(category.name) : null;
}

/** A plain picture banner (what the admin uploaded, with no text of its own). */
function PictureBanner({ banner, width, height, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={banner.title}
      disabled={!onPress}
      onPress={onPress}
      className="overflow-hidden rounded-3xl bg-ink-100 active:opacity-90"
      style={{ width, height }}
    >
      <Image
        source={{ uri: banner.imageUrl }}
        style={{ width: "100%", height: "100%" }}
        resizeMode="cover"
      />
    </Pressable>
  );
}

/** The width / height of the first picture banner, so it is shown whole instead of cropped. */
function usePictureRatio(banners) {
  const uri = banners.find((b) => !b.headline)?.imageUrl;
  const [ratio, setRatio] = useState(3.2);
  useEffect(() => {
    if (!uri) return;
    Image.getSize(
      uri,
      (w, h) => h > 0 && setRatio(w / h),
      () => {}, // keep the default ratio when the size cannot be read
    );
  }, [uri]);
  return ratio;
}

/** The pager dots: the open slide is a wide white pill, the others small and faint. */
function Dots({ count, index }) {
  if (count < 2) return null;
  return (
    <View
      pointerEvents="none"
      className="absolute bottom-2.5 left-0 right-0 flex-row items-center justify-center"
    >
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          className="mx-[3px] h-2 rounded-full bg-white"
          style={{ width: i === index ? 20 : 8, opacity: i === index ? 1 : 0.45 }}
        />
      ))}
    </View>
  );
}

/**
 * The offers carousel under the categories: the DEat team's banners from the admin, or, with none, one
 * plain card (its words are `fallback`, `onPress` is where it leads). Swipe sideways; the dots show where you are (hidden for a single card).
 */
export function Promotions({ banners, city, fallback, onPress }) {
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: getCategories,
    enabled: banners.some((b) => b.linkType === "category"),
  });
  const targetOf = (banner) => bannerTarget(banner, categories.data?.categories ?? []);
  const t = useT();
  const { width: screen } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const width = Math.min(screen, 480) - 32;
  const step = width + SLIDE_GAP;
  const ratio = usePictureRatio(banners);

  const slides = banners.length
    ? banners.map((b) => ({ key: b.id, banner: b }))
    : [
        {
          key: "default",
          card: fallback ?? {
            badge: city ? t("customer.hungryInCity", { city }) : t("customer.hungry"),
            headline: t("customer.cravingTastyFood"),
            subtitle: t("customer.restaurantsNearYou"),
            ctaLabel: t("customer.orderNow"),
          },
        },
      ];

  // Picture banners keep their own proportions; an offer card needs at least SLIDE_H.
  const pictureH = Math.round(Math.min(Math.max(width / ratio, 84), 220));
  const height = slides.some((sl) => sl.card || sl.banner.headline)
    ? Math.max(pictureH, screen >= 768 ? 224 : SLIDE_H)
    : pictureH;

  // A big screen shows up to three offer cards side by side, over the whole width of the page.
  const spread =
    screen >= 768 && slides.length <= 3 && slides.every((sl) => sl.card || sl.banner.headline);
  const slideWidth = spread
    ? `calc((100% - ${(slides.length - 1) * SLIDE_GAP}px) / ${slides.length})`
    : width;

  return (
    <View className="mt-6">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        contentContainerStyle={{ paddingHorizontal: 16, gap: SLIDE_GAP }}
        contentContainerClassName={spread ? "!w-full" : ""}
        scrollEventThrottle={16}
        onScroll={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / step))}
      >
        {slides.map((sl) =>
          sl.card || sl.banner.headline ? (
            <OfferCard
              key={sl.key}
              width={slideWidth}
              height={height}
              slide={sl.card ?? { ...sl.banner }}
              onPress={targetOf(sl.banner) ?? onPress ?? (() => router.push("/restaurants"))}
            />
          ) : (
            <PictureBanner
              key={sl.key}
              banner={sl.banner}
              width={width}
              height={height}
              onPress={targetOf(sl.banner)}
            />
          ),
        )}
      </ScrollView>
      <View className="absolute inset-x-4 bottom-0 top-0" pointerEvents="none">
        <Dots count={spread ? 1 : slides.length} index={Math.min(index, slides.length - 1)} />
      </View>
    </View>
  );
}

/** The white "Dibai, Uttar Pradesh / 203393" pill: the live location or the saved default address. */
function AreaPill() {
  const t = useT();
  const { pincode, areaLabel } = useDeliveryArea();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("customer.changeDeliveryAddress")}
      onPress={openLocationSheet}
      className="ml-1.5 shrink flex-row items-center rounded-2xl bg-white px-2 py-1.5 active:opacity-80 min-[360px]:ml-2"
    >
      <Ionicons name="location" size={20} color={BRAND} className="hidden min-[360px]:block" />
      <View className="mr-1 shrink min-[360px]:mx-1">
        <Text className="text-[12px] font-extrabold text-ink-900" numberOfLines={2}>
          {areaLabel}
        </Text>
        {pincode ? (
          <Text className="!whitespace-nowrap text-[11px] text-ink-700">{pincode}</Text>
        ) : null}
      </View>
      <Ionicons name="chevron-down" size={14} color="#1B1B1F" />
    </Pressable>
  );
}

/**
 * The bar at the top of a phone: menu (or back) button, logo and the delivery area. It stays at the top
 * while the page scrolls, and is a white bar like the one of a big screen as soon as something is under it.
 * `floating`: for a page whose top has these buttons already (Home): it only comes in further down.
 */
export function PhoneBar({ back = false, right = null, onMenu, floating = false }) {
  const t = useT();
  const [down, setDown] = useState(false);
  useEffect(() => {
    const look = () => setDown(window.scrollY > (floating ? 160 : 4));
    look();
    window.addEventListener("scroll", look, { passive: true });
    return () => window.removeEventListener("scroll", look);
  }, [floating]);
  const place = floating
    ? `fixed inset-x-0 ${down ? "" : "invisible -translate-y-full"}`
    : "sticky shrink-0";
  return (
    <div
      data-phone-bar=""
      className={`${place} top-[env(safe-area-inset-top)] z-30 flex h-16 items-center justify-between rounded-b-3xl px-4 pt-1 transition-[background-color,box-shadow,transform,visibility] duration-200 md:hidden ${
        // the strip above it is the one behind the clock of an installed app
        down
          ? "bg-white shadow-[0_8px_24px_rgba(120,40,10,.12)] before:absolute before:inset-x-0 before:bottom-full before:h-[env(safe-area-inset-top)] before:bg-white"
          : ""
      }`}
    >
      <View className="shrink-0 flex-row items-center">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={back ? t("customer.back") : t("customer.menu")}
          onPress={back ? goBack : onMenu}
          hitSlop={8}
          className="mr-2 h-11 w-11 items-center justify-center rounded-full bg-white shadow-md shadow-[#78280A]/10 active:scale-90"
        >
          <Ionicons name={back ? "arrow-back" : "menu"} size={back ? 23 : 25} color="#1B1B1F" />
        </Pressable>
        <Logo />
      </View>
      {right}
    </div>
  );
}

/** Home has its own buttons over the picture at the top; this bar follows once they are out of sight. */
export function HomeBar({ onMenu }) {
  return <PhoneBar floating onMenu={onMenu} right={<AreaPill />} />;
}

/**
 * The header of nearly every page. A phone: menu (or back) button, logo and the delivery area, then the
 * title. A big screen has the first line in the header of the site already. The key word of the title is
 * red (see "web.redWords") and `art` stands on a yellow table beside it.
 */
export function AreaHeader({ back = false, showArea = true, right = null, title, subtitle, art }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <>
      <PhoneBar
        back={back}
        onMenu={() => setMenuOpen(true)}
        right={showArea ? <AreaPill /> : right}
      />
      {/* on a phone it starts behind the bar, so that the waves run up beside the logo */}
      <div
        className={`relative isolate mb-4 shrink-0 overflow-clip px-4 md:mb-5 md:mt-0 md:overflow-visible md:pb-2 md:pt-6 ${
          title ? "-mt-16 pb-3 pt-16" : "md:invisible md:h-2 md:p-0"
        }`}
      >
        {title ? (
          <Waves className="top-10 md:hidden" size="h-[calc(100%-40px)] max-h-[190px] w-[42vw]" />
        ) : null}
        {title ? (
          <div className="mt-1 flex items-center justify-between gap-3 md:mt-0 md:min-h-[176px] md:gap-8 md:px-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-6">
                <h1 className="headline lean relative isolate text-balance text-[clamp(25px,7.4vw,31px)] text-[#2A0F0A] md:text-[clamp(38px,3.7vw,64px)] md:[&:lang(hi)]:text-[clamp(36px,3.2vw,54px)]">
                  <TwoTone text={title} />
                  <span className="relative inline-block h-[.7em] w-0">
                    <Sparks className="-top-[.2em] left-[.2em]" />
                  </span>
                </h1>
                {right ? <div className="ml-10 hidden md:block">{right}</div> : null}
              </div>
              {subtitle ? (
                <p className="mt-2 max-w-xl text-[13.5px] leading-[19px] text-ink-700 md:mt-4 md:text-[18px] md:leading-7">
                  {subtitle}
                </p>
              ) : null}
            </div>
            {art ? (
              <Stand
                art={art}
                className="w-[112px] shrink-0 md:mr-[12%] md:w-[clamp(210px,18.5vw,320px)]"
              />
            ) : null}
          </div>
        ) : null}
      </div>
      {back ? null : <MenuSheet visible={menuOpen} onClose={() => setMenuOpen(false)} />}
    </>
  );
}
