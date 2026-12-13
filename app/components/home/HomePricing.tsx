"use client";

import Link from "next/link";
import Container from "../Container";
import TextWithPrice from "./TextWithPrice";
import { useHomeAudience } from "./HomeAudience";
import { MY_PLANS_HREF, PLAN_PRICE_ILS } from "./homeOffer";
import { IconBook, IconCheck } from "../icons";
import { StartButton, useLanding } from "./landing/HeroShared";

/**
 * The price as a travel ticket (landing redesign 2026-12): the stub carries the price for one city and "one payment, no subscription"; the
 * body names the two things it buys (the personal plan and the full city guide), what comes with them (each line checked in the code), the
 * start button and what is not included. Phones: the stub on top, the perforation across; from 768 px the stub sits at the side.
 *
 * Anchors: `id="price"` is the navigation target; `#products` and `#destinations` are kept for older links. Owner: no price, a link to their
 * plans. While a signed-in visitor's purchases are being read, the purchase content keeps its space but stays hidden.
 * The start button marks `data-home-cta-anchor`, so the floating bar hides while it is on screen.
 */
export default function HomePricing() {
  const { copy } = useLanding();
  const { audience } = useHomeAudience();
  const pricing = copy.pricing;
  const owner = audience === "owner";
  const pending = audience === "pending";

  return (
    <section id="price" aria-labelledby="price-title" className="scroll-mt-20 bg-sky-surface py-12 sm:py-16">
      <span id="products" className="block scroll-mt-20" aria-hidden="true" />
      <span id="destinations" className="block scroll-mt-20" aria-hidden="true" />
      <Container>
        <div
          data-reveal
          className={`ticket mx-auto grid max-w-4xl overflow-hidden rounded-[1.75rem] bg-white shadow-[0_30px_60px_-40px_rgba(7,19,67,0.55)] md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.6fr)] ${pending ? "invisible" : ""}`}
          aria-hidden={pending || undefined}
        >
          {/* Stub */}
          <div className="ticket-stub relative flex flex-col items-center justify-center gap-2 bg-brand-deep px-6 py-8 text-center text-white md:py-10">
            {owner ? (
              <>
                <h2 id="price-title" className="text-2xl font-bold leading-tight sm:text-3xl">
                  {pricing.ownerTitle}
                </h2>
                <p className="text-sm leading-6 text-on-deep">{pricing.ownerBody}</p>
                <Link
                  href={MY_PLANS_HREF}
                  className="mt-3 inline-flex min-h-11 items-center justify-center rounded-full bg-white px-6 text-sm font-bold text-brand-deep transition-colors hover:bg-sky-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  {pricing.myPlans}
                </Link>
              </>
            ) : (
              <>
                <h2 id="price-title" className="flex flex-col items-center text-lg font-bold">
                  <TextWithPrice text={pricing.perCity} ils={PLAN_PRICE_ILS} priceClassName="block text-6xl font-bold tracking-tight text-white sm:text-7xl" />
                </h2>
                <p className="text-sm font-semibold text-apricot">{pricing.once}</p>
              </>
            )}
          </div>

          {/* Body */}
          <div className="border-t-2 border-dashed border-line px-5 py-7 sm:px-8 sm:py-9 md:border-s-2 md:border-t-0">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-sky-surface p-4">
                <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-white">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
                    <path d="M4 6h16M4 12h10M4 18h7" />
                  </svg>
                </span>
                <p className="mt-3 text-base font-bold text-ink">{pricing.planTitle}</p>
                <p className="mt-1 text-sm leading-6 text-muted">{pricing.planText}</p>
              </div>
              <div className="rounded-2xl bg-[#fff4e8] p-4">
                <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-xl bg-apricot text-brand-deep">
                  <IconBook className="h-5 w-5" />
                </span>
                <p className="mt-3 text-base font-bold text-ink">{pricing.guideTitle}</p>
                <p className="mt-1 text-sm leading-6 text-muted">{pricing.guideText}</p>
              </div>
            </div>

            <h3 className="mt-7 text-base font-bold text-ink">{pricing.listTitle}</h3>
            <ul className="mt-3 space-y-2.5">
              {pricing.points.map((point) => (
                <li key={point} className="flex items-start gap-3 text-[0.95rem] leading-7 text-ink">
                  <span aria-hidden="true" className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-tint text-brand">
                    <IconCheck className="h-3.5 w-3.5" />
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>

            {!owner && (
              <div className="mt-7">
                <StartButton className="w-full sm:w-auto" />
              </div>
            )}
            <p className="mt-5 border-t border-line pt-4 text-sm leading-6 text-muted">{pricing.notIncluded}</p>
          </div>
        </div>
      </Container>
    </section>
  );
}
