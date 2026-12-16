"use client";

import Container from "../../Container";
import SocialLinks from "../../SocialLinks";
import { BUSINESS_CONTACT } from "../../../lib/businessInfo";
import { FOCUS, useLanding } from "./HeroShared";

/**
 * "Who we are": the brand speaking in the plural ("we're Travel Smarter"), with the one fact the owner gave (more than 15 countries) as a
 * passport stamp. No personal name, no face, no invented years, customers or team size. Room is left for the owner's own travel photos
 * (without faces) when they send them; until then nothing stands in for them.
 */
export default function HomeAbout() {
  const { copy } = useLanding();
  const about = copy.about;
  return (
    <section id="about" aria-labelledby="about-title" className="scroll-mt-20 bg-white py-12 sm:py-16">
      <Container>
        <div className="mx-auto grid max-w-4xl items-center gap-8 md:grid-cols-[auto_minmax(0,1fr)] md:gap-12">
          <div data-reveal className="mx-auto flex h-40 w-40 rotate-[-8deg] flex-col items-center justify-center rounded-full border-[3px] border-double border-brand text-brand sm:h-44 sm:w-44">
            <span className="text-5xl font-bold leading-none tracking-tight" dir="ltr" style={{ fontFamily: "var(--font-display)" }}>
              {about.stampNumber}
            </span>
            <span className="mt-2 max-w-[7.5rem] text-center text-xs font-bold leading-5">{about.stampLabel}</span>
          </div>
          <div data-reveal className="text-center md:text-start">
            <h2 id="about-title" className="text-[2rem] font-bold leading-tight tracking-tight text-ink sm:text-[2.75rem]">
              {about.title}
            </h2>
            {about.paragraphs.map((paragraph) => (
              <p key={paragraph} className="mt-4 text-base leading-8 text-muted sm:text-lg">
                {paragraph}
              </p>
            ))}
            <p className="mt-5 text-sm text-ink">
              {about.contact}{" "}
              <a href={`mailto:${BUSINESS_CONTACT.email}`} className={`rounded font-semibold text-brand hover:underline ${FOCUS}`} dir="ltr">
                {BUSINESS_CONTACT.email}
              </a>
            </p>
            <div className="mt-3 flex items-center justify-center gap-3 md:justify-start">
              <span className="text-sm text-ink">{about.follow}</span>
              <SocialLinks />
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
