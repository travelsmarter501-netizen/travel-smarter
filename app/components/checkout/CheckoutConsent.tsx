"use client";

import { Fragment } from "react";
import Link from "next/link";
import { useLanguage } from "../../lib/language";

/**
 * One line under a pay button: paying means agreeing to the Terms of Service (which hold the refund policy) and the Privacy Policy,
 * both linked. Text only: it does not gate the button and nothing is stored.
 */
export default function CheckoutConsent({ className = "" }: { className?: string }) {
  const { t } = useLanguage();
  const { consent, consentTerms, consentPrivacy } = t.checkout;
  const linkClass = "font-semibold text-teal-700 hover:underline";
  const parts = consent.split(/(\{terms\}|\{privacy\})/);
  return (
    <p className={`text-center text-xs leading-5 text-slate-500 ${className}`}>
      {parts.map((part, index) =>
        part === "{terms}" ? (
          <Link key={index} href="/terms-of-service" className={linkClass}>
            {consentTerms}
          </Link>
        ) : part === "{privacy}" ? (
          <Link key={index} href="/privacy-policy" className={linkClass}>
            {consentPrivacy}
          </Link>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        ),
      )}
    </p>
  );
}
