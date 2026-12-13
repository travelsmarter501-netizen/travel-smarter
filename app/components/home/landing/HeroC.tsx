"use client";

import Image from "next/image";
import Link from "next/link";
import Container from "../../Container";
import HeroPlanPreview from "./HeroPlanPreview";
import { FOCUS, StartButton, VideoButton, useLanding } from "./HeroShared";
import { useHomeAudience } from "../HomeAudience";
import { LANDING_CITIES, startPlanHref, type LandingCity } from "../../../lib/home/landingCopy";

/**
 * The marketing photos for hero C (owner-supplied, AI-generated, homepage only: never used as documentary photos of a place in plans or
 * guides). 1600 px copies of the owner's 3840 px files; next/image serves small sizes from
 * them. One object-position per photo keeps the landmark in frame in both crops: on a phone the card is portrait (only the X value
 * matters), on a computer it is wide (only the Y value matters).
 */
const HERO_C_PHOTOS: Record<LandingCity, { src: string; position: string }> = {
  barcelona: { src: "/images-home/barcelona.jpg", position: "50% 32%" },
  prague: { src: "/images-home/prague.jpg", position: "64% 42%" },
  budapest: { src: "/images-home/budapest.jpg", position: "52% 58%" },
};

/**
 * Hero C, "destinations + product": the headline and one line; "where are you headed?" with the three cities as photo cards (a tap opens
 * the questionnaire on that city); the start button with the price and, under it, what the price buys (plan + full guide) above the
 * payment terms; then a readable piece of a real plan with the guide card and the video.
 *
 * One DOM, two layouts (CSS grid placement, so nothing renders twice):
 *  - phones: text, cities, button, preview, in that order; the three cards sit side by side and the top of the preview shows on the
 *    first screen;
 *  - from 1024 px: text and button on the start side, the plan preview beside them, and the cities as a wide strip of large photos
 *    across the full width under both, so the first screen holds the message, the product and the destinations.
 */
export default function HeroC() {
  const { copy } = useLanding();
  const { audience } = useHomeAudience();

  return (
    <section id="top" className="relative overflow-hidden bg-white pb-12 pt-6 sm:pb-16 sm:pt-10 lg:pb-14 lg:pt-5">
      <span id="hero" className="block scroll-mt-20" aria-hidden="true" />
      <Container>
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-x-6 lg:gap-y-5">
          {/* 1. The message */}
          <div className="text-center lg:col-start-1 lg:row-start-1 lg:self-end lg:text-start">
            <h1 className="text-balance text-[2.55rem] font-bold leading-[1.13] tracking-tight text-ink min-[400px]:text-[2.8rem] sm:text-[3.6rem] lg:text-[4.2rem] xl:text-[4.6rem]">
              {copy.heroC.headline}
            </h1>
            <p className="mx-auto mt-3.5 max-w-[32rem] text-pretty text-[1.05rem] font-medium leading-8 text-ink/85 sm:text-lg lg:mx-0">{copy.heroC.description}</p>
          </div>

          {/* 2. The destinations: on phones right under the message, on a computer a full-width strip under the fold line of the text. */}
          <div className="lg:col-span-2 lg:row-start-3 lg:mt-1">
            <h2 className="text-center text-base font-bold text-ink sm:text-lg lg:text-start lg:text-xl">{copy.heroC.citiesLabel}</h2>
            <ul className="mt-3 grid grid-cols-3 gap-2 min-[400px]:gap-2.5 sm:gap-4 lg:mt-4 lg:gap-5">
              {LANDING_CITIES.map((city) => (
                <li key={city}>
                  <Link
                    href={startPlanHref(city)}
                    className={`group relative block aspect-[3/4] overflow-hidden rounded-2xl bg-sky-surface shadow-[0_10px_24px_-16px_rgba(7,19,67,0.55)] transition-transform duration-200 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 sm:aspect-[4/3] lg:aspect-[2/1] lg:rounded-[1.4rem] ${FOCUS}`}
                  >
                    <Image
                      src={HERO_C_PHOTOS[city].src}
                      alt=""
                      fill
                      loading="eager"
                      sizes="(min-width: 1152px) 370px, (min-width: 640px) 31vw, 32vw"
                      className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                      style={{ objectPosition: HERO_C_PHOTOS[city].position }}
                    />
                    <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-1 bg-[linear-gradient(to_top,rgba(7,19,67,0.78)_0%,rgba(7,19,67,0.35)_55%,transparent_100%)] px-2.5 pb-2.5 pt-10 sm:px-4 sm:pb-3.5 lg:px-5 lg:pb-4">
                      <span className="text-[0.85rem] font-bold leading-5 text-white min-[400px]:text-[0.95rem] sm:text-lg lg:text-xl">{copy.cityNames[city]}</span>
                      {/* A small cue that the card opens something, from tablet up (phones keep the card clean). */}
                      <span aria-hidden="true" className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/90 text-brand-deep transition-colors group-hover:bg-white sm:flex">
                        <svg viewBox="0 0 24 24" className="h-4 w-4 rtl:-scale-x-100" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
                          <path d="M9 6l6 6-6 6" />
                        </svg>
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* 3. The start button and what the price buys (first line stronger: the plan AND the guide), then the terms. */}
          <div className="flex flex-col items-center gap-2.5 lg:col-start-1 lg:row-start-2 lg:items-start lg:self-start">
            <div className="flex w-full flex-col items-center lg:w-auto lg:flex-row lg:gap-5">
              <StartButton className="w-full max-w-sm sm:w-auto sm:min-w-[17rem]" />
              {/* On a computer the video sits beside the button (the preview column stays short enough for the cities to fit the first screen). */}
              <span className="hidden lg:inline-flex">
                <VideoButton />
              </span>
            </div>
            {audience !== "owner" && (
              <div className="text-center lg:text-start">
                <p className="flex items-center justify-center gap-1.5 text-[0.95rem] font-bold text-ink lg:justify-start">
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-brand" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12.5l4.2 4.2L19 7" />
                  </svg>
                  {copy.heroC.includes}
                </p>
                <p className="mt-0.5 text-sm font-medium text-ink/70">{copy.heroC.terms}</p>
              </div>
            )}
          </div>

          {/* 4. The product: a real plan with the guide card, and the video one tap away. */}
          <div className="flex flex-col items-center gap-3 pt-2 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center lg:pt-0">
            {/* From 1024 px the preview is drawn 10% larger (CSS zoom keeps the layout and the text sharp), toward the headline. */}
            <div className="w-full lg:[zoom:1.1] lg:[&>figure]:ms-0 lg:[&>figure]:me-auto">
              <HeroPlanPreview />
            </div>
            <span className="lg:hidden">
              <VideoButton />
            </span>
          </div>
        </div>
      </Container>
    </section>
  );
}
