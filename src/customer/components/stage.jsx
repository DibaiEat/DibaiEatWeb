"use client";

import { Stand } from "@/core/stand";
import { TwoTone, Waves } from "@/customer/components/landing/section-head";

/** A page that has one thing to say (an empty cart, "sign in", "not found"): words left, picture right. */
export function Stage({ title, word, text, art, beside, above, children }) {
  return (
    <div className="relative isolate mx-auto grid w-full max-w-[1240px] flex-1 content-center items-center gap-x-10 gap-y-7 px-5 py-10 text-center md:grid-cols-[1.02fr_1fr] md:px-10 md:py-14 md:text-left">
      <Waves className="top-0 md:hidden" size="h-[190px] w-[46vw]" />
      <Stand
        art={art}
        beside={beside}
        className="mx-auto w-[min(300px,80vw)] md:order-2 md:w-full md:max-w-[620px]"
      />
      <div className="min-w-0">
        {above}
        <h1 className="headline lean relative isolate text-balance text-[36px] text-[#2A0F0A] md:text-[clamp(44px,4.7vw,82px)] md:[&:lang(hi)]:text-[clamp(40px,4vw,68px)]">
          <TwoTone text={title} word={word} />
        </h1>
        {text ? (
          <p className="mx-auto mt-4 max-w-md text-balance text-[16px] leading-6 text-ink-700 md:mx-0 md:mt-6 md:text-[20px] md:leading-8">
            {text}
          </p>
        ) : null}
        <div className="mx-auto mt-7 flex w-full max-w-xs flex-col gap-3 md:mx-0 md:mt-9">
          {children}
        </div>
      </div>
    </div>
  );
}

export const STAGE_BUTTON =
  "flex min-h-[56px] items-center justify-center gap-2 rounded-full px-7 text-[17px] font-extrabold transition-transform hover:scale-[1.03] active:scale-95";
export const STAGE_RED = `${STAGE_BUTTON} bg-cta text-white shadow-lg shadow-brand-600/30`;
export const STAGE_YELLOW = `${STAGE_BUTTON} bg-[#FFC21A] text-ink-900 shadow-lg shadow-black/10`;
