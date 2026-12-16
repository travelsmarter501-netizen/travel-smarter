/**
 * Public business details shown on the website. These are intentionally public (footer and
 * legal pages), not secrets.
 *
 * The physical address lives in its own export on purpose: only the legal pages
 * (Privacy Policy / Terms of Service) import it. The footer and homepage import
 * BUSINESS_CONTACT only, so the address is never rendered or bundled there.
 */
export const BUSINESS_CONTACT = {
  name: "Travel Smarter",
  email: "travelsmarter501@gmail.com",
} as const;

/** The brand's own social accounts (given by the owner on 2026-12-16), shown in the footer and the "Who we are" section. */
export const BUSINESS_SOCIAL = {
  instagram: "https://www.instagram.com/travel.smarter0",
  tiktok: "https://www.tiktok.com/@travelsmarter2",
} as const;

export const BUSINESS_ADDRESS = "Israel";
