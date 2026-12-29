"use client";

import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { ShopCover } from "@/customer/components/shop-cover";
import { coverOf } from "@/customer/lib/food-images";

/**
 * The top of a restaurant's page: its shop (or its own photo) melting into red, and its name, kitchens
 * and facts beside it. `actions` are the round buttons, `facts` is [{ icon, value, label }].
 */
export function RestaurantHero({ restaurant, badges, facts, actions }) {
  const t = useT();
  const cover = coverOf(restaurant);
  return (
    <section className="hero-shop relative isolate overflow-hidden rounded-b-[32px] text-white md:mx-4 md:mt-5 md:min-h-[380px] md:rounded-[36px] xl:min-h-[420px]">
      <div className="hero-shop-art h-[236px] md:absolute md:inset-y-0 md:right-0 md:h-full md:w-[56%] lg:w-[60%]">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- the restaurant's own photo
          <img src={cover} alt="" className="h-full w-full object-cover" />
        ) : (
          <ShopCover restaurant={restaurant} className="shop-page h-full w-full" />
        )}
      </div>
      <div className="absolute inset-x-4 top-3 z-10 md:inset-x-6 md:top-6">{actions}</div>
      <div className="relative px-5 pb-6 pt-1 md:flex md:min-h-[inherit] md:w-[48%] md:flex-col lg:w-[56%] md:justify-center md:py-20 md:pl-10 xl:pl-14">
        <h1 className="text-balance text-[34px] font-extrabold leading-[1.06] tracking-tight md:text-[clamp(38px,4.2vw,72px)]">
          {restaurant.name}
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-2 md:mt-5">
          {(restaurant.cuisines ?? []).slice(0, 4).map((name) => (
            <span
              key={name}
              className="rounded-full bg-[#FFC21A] px-3.5 py-1.5 text-[14.5px] font-extrabold text-ink-900 md:text-[15.5px]"
            >
              {name}
            </span>
          ))}
          {badges}
        </div>
        <dl className="mt-5 grid grid-cols-3 gap-2 md:mt-8 md:flex md:flex-wrap md:gap-x-9 md:gap-y-4">
          {facts.map((fact) => (
            <div
              key={fact.label}
              className="flex flex-col gap-1.5 md:flex-row md:items-center md:gap-2.5"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 md:h-12 md:w-12">
                <Ionicons name={fact.icon} size={22} />
              </span>
              <div className="flex flex-col-reverse">
                <dt className="text-[13.5px] text-white/90 md:text-[14.5px]">{t(fact.label)}</dt>
                <dd className="text-[16.5px] font-extrabold leading-5 md:text-[21px] md:leading-6">
                  {fact.value}
                </dd>
              </div>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
