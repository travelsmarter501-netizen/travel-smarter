"use client";

import { Fragment } from "react";
import Link from "next/link";
import { useLanguage } from "../../lib/language";
import { normalizeFullName, normalizeIsraeliMobile } from "../../lib/payments/buyerContact";

export type BuyerContact = { fullName: string; phone: string; acceptedTerms: boolean };

export const EMPTY_BUYER_CONTACT: BuyerContact = { fullName: "", phone: "", acceptedTerms: false };

/** Whether the form may be sent (the server checks the same rules again). */
export function buyerContactReady(contact: BuyerContact): boolean {
  return contact.acceptedTerms && normalizeFullName(contact.fullName) !== null && normalizeIsraeliMobile(contact.phone) !== null;
}

const inputClass =
  "w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";

/**
 * Full name + mobile number (the payment company requires both; this site does not store them) and the terms box, above a pay button.
 * The terms box replaces the old "by paying you agree" line: the payment company's review asks for a box the buyer ticks.
 */
export function BuyerContactFields({ value, onChange }: { value: BuyerContact; onChange: (next: BuyerContact) => void }) {
  const { t } = useLanguage();
  const { fullNameLabel, phoneLabel, contactHint, consentCheckbox, consentTerms, consentPrivacy } = t.checkout;
  const linkClass = "font-semibold text-teal-700 hover:underline";
  return (
    <div className="mt-6 space-y-4">
      <div>
        <label htmlFor="checkout-full-name" className="mb-1.5 block text-sm font-semibold text-slate-800">
          {fullNameLabel}
        </label>
        <input
          id="checkout-full-name"
          type="text"
          autoComplete="name"
          required
          maxLength={60}
          value={value.fullName}
          onChange={(event) => onChange({ ...value, fullName: event.target.value })}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="checkout-phone" className="mb-1.5 block text-sm font-semibold text-slate-800">
          {phoneLabel}
        </label>
        <input
          id="checkout-phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          dir="ltr"
          required
          maxLength={20}
          value={value.phone}
          onChange={(event) => onChange({ ...value, phone: event.target.value })}
          placeholder="05X-XXXXXXX"
          className={`${inputClass} text-start`}
        />
        <p className="mt-2 text-xs leading-5 text-slate-500">{contactHint}</p>
      </div>
      <label className="flex cursor-pointer items-start gap-3 text-sm leading-6 text-slate-700">
        <input
          type="checkbox"
          checked={value.acceptedTerms}
          onChange={(event) => onChange({ ...value, acceptedTerms: event.target.checked })}
          className="mt-1 h-5 w-5 shrink-0 rounded border-slate-300 accent-teal-700"
        />
        <span>
          {consentCheckbox.split(/(\{terms\}|\{privacy\})/).map((part, index) =>
            part === "{terms}" ? (
              <Link key={index} href="/terms-of-service" target="_blank" className={linkClass}>
                {consentTerms}
              </Link>
            ) : part === "{privacy}" ? (
              <Link key={index} href="/privacy-policy" target="_blank" className={linkClass}>
                {consentPrivacy}
              </Link>
            ) : (
              <Fragment key={index}>{part}</Fragment>
            ),
          )}
        </span>
      </label>
    </div>
  );
}
