"use client";

import Image from "next/image";
import { IconBook, IconBus } from "../../icons";
import { useLanding } from "./HeroShared";
import heroData from "../../../lib/home/examples/hero.json";
import type { Language } from "../../../lib/homepageTranslations";

type PreviewStop = { id: string; name: string; image: string; category: string; start: number; end: number };
type PreviewLeg = { mode: string; min: number; max: number } | null;
type PreviewDay = { title: string; stops: PreviewStop[]; legs: PreviewLeg[]; lunch: (PreviewStop & { afterStopIndex: number }) | null };

const DATA = heroData as unknown as Record<Language, PreviewDay>;

const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

function WalkIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="13" cy="4" r="1.6" />
      <path d="M10 21l2-6 3 3v3M9 10l3-2 3 3 3 1M12 8l-1.5 6" />
    </svg>
  );
}

/**
 * A readable piece of a real plan for the product hero: the first stops of day 1 of a Barcelona plan the planner built (times, photos, the
 * lunch it chose and the way between two stops), frozen in hero.json (made locally with the real engine; no request, no database). It is
 * real HTML, not a screenshot, so it stays sharp and readable on every screen. Under it, a card for the guide that comes with the plan.
 */
export default function HeroPlanPreview() {
  const { copy, language } = useLanding();
  const day = DATA[language];
  const [first, second, third] = day.stops;
  const leg = day.legs[1];
  const lunch = day.lunch;

  const row = (stop: PreviewStop, label?: string) => (
    <li className="relative flex items-center gap-3 py-2.5">
      <span className="w-12 shrink-0 text-sm font-bold tabular-nums text-ink" dir="ltr">
        {clock(stop.start)}
      </span>
      <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-surface">
        <Image src={stop.image} alt="" fill sizes="48px" className="object-cover" />
      </span>
      <span className="min-w-0">
        <span className="block text-pretty text-[0.95rem] font-bold leading-6 text-ink">
          {stop.name}
        </span>
        <span className="block text-xs font-medium text-ink/65">
          {label ?? stop.category} · <span dir="ltr">{clock(stop.start)}–{clock(stop.end)}</span>
        </span>
      </span>
    </li>
  );

  return (
    <figure className="relative mx-auto w-full max-w-[23rem]">
      <div className="rounded-[1.75rem] border border-line bg-white p-4 shadow-[0_24px_48px_-28px_rgba(7,19,67,0.45)] sm:p-5">
        <figcaption className="flex items-center justify-between gap-3">
          <span className="rounded-full bg-sky-surface px-2.5 py-1 text-xs font-semibold text-brand">{copy.preview.badge}</span>
          <span className="text-xs font-semibold text-ink/65">{copy.preview.dayLabel}</span>
        </figcaption>
        <p className="mt-3 text-lg font-bold text-ink" style={{ fontFamily: "var(--font-display)" }}>
          {day.title}
        </p>
        <ol className="mt-1 divide-y divide-line/70">
          {row(first)}
          {lunch && lunch.afterStopIndex === 0 && row(lunch, `${copy.preview.lunch} · ${lunch.category}`)}
          {row(second)}
          {leg && (
            <li className="flex items-center gap-2 py-2 ps-[3.75rem] text-xs font-medium text-ink/70">
              {leg.mode === "walking" ? <WalkIcon className="h-4 w-4 text-brand" /> : <IconBus className="h-4 w-4 text-brand" />}
              <span>
                {copy.preview.modes[leg.mode] ?? leg.mode} · <span dir="ltr">{leg.min}–{leg.max}</span> {copy.preview.minutes}
              </span>
            </li>
          )}
          {row(third)}
        </ol>
      </div>

      {/* The guide that comes with the plan, peeking from under the card. */}
      <div className="relative z-10 mx-4 -mt-3 flex items-center gap-3 rounded-2xl bg-brand-deep px-4 py-3 text-white shadow-lg sm:mx-6">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-apricot text-brand-deep">
          <IconBook className="h-5 w-5" />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-bold">{copy.preview.guideTitle}</span>
          <span className="block text-xs text-on-deep">{copy.preview.guideLine}</span>
        </span>
      </div>
    </figure>
  );
}
