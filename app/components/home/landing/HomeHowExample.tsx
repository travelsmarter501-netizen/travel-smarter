"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import Container from "../../Container";
import { IconChevronDown } from "../../icons";
import { FOCUS, StartButton, useLanding } from "./HeroShared";
import type { ExampleSnapshot } from "./ExampleDay";
import guidesData from "../../../lib/home/examples/guides.json";
import { LANDING_CITIES, type LandingCity } from "../../../lib/home/landingCopy";
import type { Language } from "../../../lib/homepageTranslations";

const ExampleDay = dynamic(() => import("./ExampleDay"), { ssr: false });

/** One file per city and language (made locally with the real engine, see ExampleDay), fetched only when the example is about to show. */
const LOADERS: Record<LandingCity, Record<Language, () => Promise<{ default: unknown }>>> = {
  barcelona: {
    ar: () => import("../../../lib/home/examples/barcelona.ar.json"),
    en: () => import("../../../lib/home/examples/barcelona.en.json"),
    he: () => import("../../../lib/home/examples/barcelona.he.json"),
  },
  prague: {
    ar: () => import("../../../lib/home/examples/prague.ar.json"),
    en: () => import("../../../lib/home/examples/prague.en.json"),
    he: () => import("../../../lib/home/examples/prague.he.json"),
  },
  budapest: {
    ar: () => import("../../../lib/home/examples/budapest.ar.json"),
    en: () => import("../../../lib/home/examples/budapest.en.json"),
    he: () => import("../../../lib/home/examples/budapest.he.json"),
  },
};

type GuidePreview = {
  categories: { id: string; icon: string; label: string }[];
  top: { id: string; name: string; image: string; imagePosition?: string; imageAuthor?: string; imageSourceUrl?: string; imageLicense?: string; imageLicenseUrl?: string }[];
};
const GUIDES = guidesData as unknown as Record<LandingCity, GuidePreview>;

/** Guide section names for the English and Hebrew pages (the guide's own labels are Arabic). */
const SECTION_LABELS: Record<"en" | "he", Record<string, string>> = {
  en: {
    attractions: "Top sights", areas: "By area", food: "Where to eat", stay: "Where to stay", hotels: "Hotels", transport: "Getting around",
    shopping: "Shopping", beaches: "Beaches", "photo-spots": "Photo spots", nightlife: "At night", casino: "Casinos", experiences: "Experiences",
    free: "For free", "save-money": "Save money", mistakes: "Mistakes to avoid", checklist: "Before you go",
  },
  he: {
    attractions: "אטרקציות", areas: "לפי אזור", food: "איפה לאכול", stay: "איפה לישון", hotels: "מלונות", transport: "תחבורה",
    shopping: "קניות", beaches: "חופים", "photo-spots": "מקומות לצילום", nightlife: "בלילה", casino: "קזינו", experiences: "חוויות",
    free: "בחינם", "save-money": "לחסוך כסף", mistakes: "טעויות שכדאי להימנע מהן", checklist: "לפני הנסיעה",
  },
};
const SHOWN_SECTIONS = 7;

/**
 * "How it works" (three honest steps, including the account and email confirmation after paying) and the free example: one city tab per
 * supported city, each showing a full day 1 of a real plan with the customer's own day view, the titles of the other days, and a preview of
 * the city guide that comes with it (section names and three places with photos). No sign-up, no payment, nothing generated per visitor.
 */
export default function HomeHowExample() {
  const { copy, language } = useLanding();
  const [city, setCity] = useState<LandingCity>("barcelona");
  const [snapshot, setSnapshot] = useState<{ key: string; data: ExampleSnapshot } | null>(null);
  const [near, setNear] = useState(false);
  // The day starts folded at about two phone screens (the first stops, meals and legs show at once); one tap opens the rest.
  const [expanded, setExpanded] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const key = `${city}.${language}`;

  // Start loading once the page is idle after its first load, or earlier when the section comes near the screen (or a tab is pressed),
  // so the example is usually ready before anyone reaches it and the page below it does not move.
  useEffect(() => {
    const element = sectionRef.current;
    if (!element || near) return;
    const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: "800px 0px" });
    observer.observe(element);
    const idle = window.requestIdleCallback ? window.requestIdleCallback(() => setNear(true), { timeout: 4000 }) : window.setTimeout(() => setNear(true), 2500);
    return () => {
      observer.disconnect();
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
    };
  }, [near]);

  useEffect(() => {
    if (!near) return;
    let alive = true;
    LOADERS[city][language]().then((module) => {
      if (alive) setSnapshot({ key, data: module.default as ExampleSnapshot });
    });
    return () => {
      alive = false;
    };
  }, [near, city, language, key]);

  const ready = snapshot?.key === key ? snapshot.data : null;
  const guide = GUIDES[city];
  const cityName = copy.cityNames[city];
  const sectionLabel = (category: GuidePreview["categories"][number]) =>
    language === "ar" ? category.label : SECTION_LABELS[language][category.id] ?? category.label;

  return (
    <section ref={sectionRef} aria-labelledby="how-title" className="scroll-mt-20 bg-white py-12 sm:py-16">
      <span id="how" className="block scroll-mt-20" aria-hidden="true" />
      <Container>
        <div id="how-steps" className="mx-auto max-w-5xl">
          <h2 id="how-title" data-reveal className="text-center text-[2rem] font-bold leading-tight tracking-tight text-ink sm:text-[2.75rem]">
            {copy.how.title}
          </h2>
          <ol className="mt-7 grid gap-3 sm:grid-cols-3 sm:gap-4">
            {copy.how.steps.map((step, index) => (
              <li key={step.title} data-reveal className="flex gap-3.5 rounded-2xl border border-line bg-white p-4 sm:flex-col sm:gap-3 sm:p-5">
                <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">
                  {index + 1}
                </span>
                <span>
                  <span className="block text-base font-bold text-ink">{step.title}</span>
                  <span className="mt-1 block text-sm leading-6 text-muted">{step.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>

        <div id="example" className="mx-auto mt-14 max-w-3xl scroll-mt-24 sm:mt-20">
          <h2 data-reveal className="text-center text-[2rem] font-bold leading-tight tracking-tight text-ink sm:text-[2.75rem]">
            {copy.example.title}
          </h2>
          <p data-reveal className="mx-auto mt-3 max-w-xl text-center text-base leading-7 text-muted">
            {copy.example.text}
          </p>

          <div role="tablist" aria-label={copy.example.tabsLabel} className="mx-auto mt-6 grid max-w-md grid-cols-3 gap-1 rounded-full bg-surface p-1">
            {LANDING_CITIES.map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                id={`example-tab-${id}`}
                aria-selected={city === id}
                aria-controls="example-panel"
                onClick={() => {
                  setCity(id);
                  setNear(true);
                  setExpanded(false);
                }}
                className={`min-h-11 rounded-full px-3 text-sm font-bold transition-colors motion-reduce:transition-none ${FOCUS} ${
                  city === id ? "bg-white text-brand shadow-sm" : "text-muted hover:text-ink"
                }`}
              >
                {copy.cityNames[id]}
              </button>
            ))}
          </div>

          <div id="example-panel" role="tabpanel" aria-labelledby={`example-tab-${city}`} className="mt-5">
            <p className="text-center text-sm font-semibold text-ink">{copy.example.inputs[city]}</p>
            <div className="mt-4 overflow-hidden rounded-[1.75rem] border border-line bg-surface p-3 sm:p-5">
              {ready ? (
                <div key={key} className="example-fade">
                  <div id="example-day" className={expanded ? undefined : "relative max-h-[68rem] overflow-hidden"}>
                    <ExampleDay snapshot={ready} lang={language} />
                    {!expanded && <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-[linear-gradient(to_top,var(--color-sky-surface),transparent)]" />}
                  </div>
                  {!expanded && (
                    <div className="flex justify-center pt-2">
                      <button
                        type="button"
                        aria-controls="example-day"
                        aria-expanded={false}
                        onClick={() => setExpanded(true)}
                        className={`inline-flex min-h-11 items-center gap-2 rounded-full border border-brand bg-white px-5 text-sm font-bold text-brand transition-colors hover:bg-brand-tint ${FOCUS}`}
                      >
                        {copy.example.showDay}
                        <IconChevronDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex min-h-[71rem] items-start justify-center pt-10 text-sm text-muted" aria-live="polite">
                  {copy.example.loading}
                </div>
              )}
            </div>

            {ready && ready.lockedDays.length > 0 && (
              <div className="mt-4">
                <p className="text-sm font-semibold text-ink">{copy.example.lockedTitle}</p>
                <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {ready.lockedDays.map((day) => (
                    <li key={day.dayNumber} className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-line bg-white px-4 py-3">
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold text-muted">{copy.example.lockedDay.replace("{n}", String(day.dayNumber))}</span>
                        <span className="block truncate text-sm font-bold text-ink" dir="auto">
                          {day.title}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-muted">
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                          <rect x="5" y="11" width="14" height="9" rx="2" />
                          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                        </svg>
                        {copy.example.lockedHint}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="mt-4 rounded-xl bg-sky-surface px-4 py-3 text-sm leading-6 text-ink">{copy.example.note}</p>
          </div>

          {/* The guide that comes with the plan. */}
          <div className="mt-10 rounded-[1.75rem] bg-brand-deep p-5 text-white sm:p-7">
            <h3 className="text-xl font-bold sm:text-2xl">{copy.example.guideTitle.replace("{city}", cityName)}</h3>
            <p className="mt-2 text-sm leading-6 text-on-deep">{copy.example.guideText[city]}</p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {guide.categories.slice(0, SHOWN_SECTIONS).map((category) => (
                <li key={category.id} className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold">
                  <span aria-hidden="true">{category.icon}</span> {sectionLabel(category)}
                </li>
              ))}
              {guide.categories.length > SHOWN_SECTIONS && (
                <li className="rounded-full bg-apricot px-3 py-1.5 text-xs font-bold text-brand-deep">
                  {copy.example.guideMore.replace("{n}", String(guide.categories.length - SHOWN_SECTIONS))}
                </li>
              )}
            </ul>
            <ul className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
              {guide.top.map((place) => (
                <li key={place.id} className="overflow-hidden rounded-xl bg-white/5">
                  <span className="relative block aspect-[4/5]">
                    <Image src={place.image} alt="" fill sizes="(min-width: 768px) 220px, 30vw" className="object-cover" style={place.imagePosition ? { objectPosition: place.imagePosition } : undefined} />
                  </span>
                  <span className="block px-2 py-2 text-xs font-semibold leading-5" dir="ltr" style={{ textAlign: "start" }}>
                    {place.name.replace(/\s*\(.*\)\s*$/, "")}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <details className="group mt-3 text-xs text-muted">
            <summary className={`inline-flex cursor-pointer list-none items-center gap-1 rounded ${FOCUS} [&::-webkit-details-marker]:hidden`}>
              {copy.example.photoCredits}
              <IconChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
            </summary>
            <ul className="mt-2 space-y-1 leading-5">
              {guide.top.map((place) => (
                <li key={place.id} dir="ltr" style={{ textAlign: "start" }}>
                  {place.name}:{" "}
                  {place.imageSourceUrl ? (
                    <a href={place.imageSourceUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
                      {place.imageAuthor ?? place.imageSourceUrl}
                    </a>
                  ) : (
                    place.imageAuthor
                  )}
                  {place.imageLicense && (
                    <>
                      {" "}
                      {place.imageLicenseUrl ? (
                        <a href={place.imageLicenseUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
                          ({place.imageLicense})
                        </a>
                      ) : (
                        `(${place.imageLicense})`
                      )}
                    </>
                  )}
                </li>
              ))}
            </ul>
            <Link href="/photo-credits" className={`mt-2 inline-block font-semibold text-brand hover:underline ${FOCUS}`}>
              {copy.example.photoCreditsPage}
            </Link>
          </details>

          <div className="mt-8 flex justify-center">
            <StartButton city={city} />
          </div>
        </div>
      </Container>
    </section>
  );
}
