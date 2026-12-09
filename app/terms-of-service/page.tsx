import type { Metadata } from "next";
import LegalByLanguage from "../components/legal/LegalByLanguage";
import TermsOfServiceAr from "./TermsOfServiceAr";
import TermsOfServiceEn from "./TermsOfServiceEn";

export const metadata: Metadata = {
  title: "Terms of Service | Travel Smarter",
  description:
    "Terms governing the sale and use of Travel Smarter digital travel guides, ready-made itineraries and personalized trip planning services.",
};

/** The terms in the visitor's site language: Arabic (translation, same meaning) or English (Hebrew visitors get English). */
export default function TermsOfServicePage() {
  return <LegalByLanguage ar={<TermsOfServiceAr />} en={<TermsOfServiceEn />} />;
}
