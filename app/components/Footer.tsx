"use client";

import Link from "next/link";
import Container from "./Container";
import Logo from "./Logo";
import SocialLinks from "./SocialLinks";
import { useLanguage } from "../lib/language";
import { BUSINESS_CONTACT } from "../lib/businessInfo";
import { LANDING_COPY } from "../lib/home/landingCopy";

const LINK = "rounded text-sm text-muted transition-colors hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

/**
 * Footer on every page (landing redesign 2026-12): the logo and the slogan, how to reach us (the support email, shown on every page now), the
 * account link, the legal pages (privacy, terms, the refund section of the terms), the photo credits page and the copyright line.
 * The brand's Instagram and TikTok (owner's accounts, 2026-12-16) sit under the email. (`id="contact"` is kept for older links.)
 */
export default function Footer() {
  const { t, language } = useLanguage();
  const copy = LANDING_COPY[language].footer;

  return (
    <footer id="contact" className="scroll-mt-20 border-t border-line bg-white">
      <Container className="grid gap-6 py-9 text-center sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:text-start">
        <div className="flex flex-col items-center gap-2 sm:items-start">
          <Logo wordmark />
          <p className="text-sm text-muted">{copy.slogan}</p>
          <p className="mt-2 text-sm text-ink">
            {copy.contact}:{" "}
            <a href={`mailto:${BUSINESS_CONTACT.email}`} className={`${LINK} font-semibold text-brand`} dir="ltr">
              {BUSINESS_CONTACT.email}
            </a>
          </p>
          <div className="mt-1 flex items-center gap-3">
            <span className="text-sm text-ink">{copy.follow}</span>
            <SocialLinks />
          </div>
        </div>
        <nav aria-label={copy.nav} className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 sm:max-w-md sm:justify-end">
          <Link href="/account" className={LINK}>
            {t.footer.linkAccount}
          </Link>
          <Link href="/privacy-policy" className={LINK}>
            {t.footer.privacyLabel}
          </Link>
          <Link href="/terms-of-service" className={LINK}>
            {t.footer.termsLabel}
          </Link>
          <Link href="/terms-of-service#refund" className={LINK}>
            {copy.refund}
          </Link>
          <Link href="/photo-credits" className={LINK}>
            {t.footer.photoCreditsLabel}
          </Link>
        </nav>
        <p className="text-xs text-muted sm:col-span-2">{t.footer.rights}</p>
      </Container>
    </footer>
  );
}
