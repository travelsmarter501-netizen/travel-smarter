"use client";

import Container from "./Container";
import Price from "./Price";
import HomeButton from "./home/HomeButton";
import HomeVideo from "./home/HomeVideo";
import { useHomeAudience } from "./home/HomeAudience";
import { PLAN_PRICE_ILS, START_PLAN_HREF } from "./home/homeOffer";
import { useLanguage } from "../lib/language";

/**
 * Top of the homepage: the destination-neutral introduction (headline and one line saying what the product is) and the product video on its own, in a clean frame (moderate corners, a thin border, no photo, layers or large shadow), with its small title
 * above it. The video file, player and poster are unchanged; the 4:5 box keeps the recording's own ratio. Its poster is a still of a real plan,
 * so the product is visible without playing it. Phones: the video's width follows the screen height, so the headline, the line and the whole
 * video fit on the first screen above the fixed purchase bar; from 768 px the text and the video sit side by side.
 *
 * The introduction appears on load with plain CSS (`.home-load`, none with reduced motion), so it never waits for scrolling or JavaScript.
 *
 * From 768 px the text column also carries the start button (same link and wording as the floating bar: "Buy now | price" for visitors,
 * "Create a new plan" for owners, nothing until we know who is looking), because on a wide screen the floating bar sits far below the eye
 * line. Phones keep only the floating bar. From 1280 px the headline and the video are a little larger so the first screen is not sparse.
 *
 * Anchors: `#video` (the header's "كيف بتشتغل") is the video; `#hero`, `#how` and `#about` are kept for older links.
 */
export default function Hero() {
  const { t } = useLanguage();
  const intro = t.home.intro;
  const video = t.home.video;
  const { audience, resolved } = useHomeAudience();
  const owner = audience === "owner";
  const showStart = resolved && audience !== "pending";

  return (
    <section id="top" className="bg-white pb-10 pt-6 sm:pb-14 sm:pt-12 lg:pb-16 lg:pt-14">
      <span id="hero" className="block scroll-mt-20" aria-hidden="true" />
      <span id="how" className="block scroll-mt-20" aria-hidden="true" />
      <span id="about" className="block scroll-mt-20" aria-hidden="true" />
      <Container>
        <div className="mx-auto grid max-w-5xl items-center gap-3 sm:gap-5 md:grid-cols-[minmax(0,1fr)_auto] md:gap-12 lg:max-w-4xl lg:gap-16 xl:max-w-5xl xl:gap-20">
          {/* Centred on phones (title and line, then the video under them); start-aligned beside the video from 768 px. */}
          <div className="text-center md:text-start">
            <h1 className="home-load text-balance text-[2.75rem] font-bold leading-[1.12] tracking-tight text-ink sm:text-[4rem] sm:leading-[1.08] md:text-[3.25rem] lg:text-[4rem] xl:text-[4.75rem]" style={{ "--d": "0.1s" } as React.CSSProperties}>
              {intro.headline}
            </h1>
            <p className="home-load mx-auto mt-4 max-w-[19rem] text-balance ltr:max-w-[22rem] text-base leading-[1.8] text-muted sm:max-w-md sm:text-lg sm:leading-8 md:mx-0" style={{ "--d": "0.2s" } as React.CSSProperties}>
              {intro.description}
            </p>
            {/* 2026-12-13 (owner «زبط الواجهة»): the supported cities, on the first screen (before, the page named them only at the price). */}
            <p className="home-load mt-3 inline-flex items-center gap-1.5 rounded-full sm:mt-4 bg-apricot/60 px-3 py-1 text-sm font-bold text-ink" style={{ "--d": "0.25s" } as React.CSSProperties}>
              <span aria-hidden="true">📍</span>
              {t.home.offer.availability}
            </p>
            {/* The wrapper hides it on phones: HomeButton sets its own display (inline-flex), which would win over `hidden` on the link. */}
            {showStart && (
              <div className="mt-8 hidden md:block">
                <HomeButton href={START_PLAN_HREF} size="lg" className="font-bold">
                  <span>{owner ? t.home.bottomCta.owner : t.home.bottomCta.buy}</span>
                  {!owner && (
                    <>
                      <span aria-hidden="true" className="h-5 w-px bg-white/40" />
                      <Price ils={PLAN_PRICE_ILS} className="font-bold" />
                    </>
                  )}
                </HomeButton>
              </div>
            )}
          </div>

          <div id="video" className="home-load mx-auto w-[clamp(8.5rem,calc((100svh-29rem)*0.61),14rem)] scroll-mt-24 sm:w-[15rem] md:w-[14.5rem] lg:w-[15.5rem] xl:w-[17rem]" style={{ "--d": "0.35s" } as React.CSSProperties}>
            <h2 className="mb-2 text-center text-sm font-semibold text-ink" style={{ fontFamily: "var(--font-noto-kufi-600), var(--font-cairo)" }}>
              {video.title}
            </h2>
            {/* HomeVideo draws its own frame: rounded corners, a thin border and a small shadow. */}
            <HomeVideo />
            {video.languageNote && <p className="mt-2 text-center text-sm text-muted">{video.languageNote}</p>}
          </div>
        </div>
      </Container>
    </section>
  );
}
