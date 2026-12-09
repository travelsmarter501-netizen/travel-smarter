import type { Metadata } from "next";
import LegalByLanguage from "../components/legal/LegalByLanguage";
import PrivacyPolicyAr from "./PrivacyPolicyAr";
import PrivacyPolicyEn from "./PrivacyPolicyEn";

export const metadata: Metadata = {
  title: "Privacy Policy | Travel Smarter",
  description:
    "How Travel Smarter collects, uses and protects personal data when you use our digital travel guides, ready-made itineraries and personalized trip planning.",
};

/** The policy in the visitor's site language: Arabic (translation, same meaning) or English (Hebrew visitors get English). */
export default function PrivacyPolicyPage() {
  return <LegalByLanguage ar={<PrivacyPolicyAr />} en={<PrivacyPolicyEn />} />;
}
