"use client";

import { useState, type InputHTMLAttributes } from "react";
import { authCopy } from "../../lib/authCopy";
import { useLanguage } from "../../lib/language";

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "dir"> & { invalid?: boolean };

const EYE = (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const EYE_OFF = (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-2.9 3.9" />
    <path d="M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7c1.9 0 3.6-.6 5-1.4" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    <path d="M3 3l18 18" />
  </svg>
);

/**
 * A password field with a show / hide ("eye") button, for sign-up, sign-in and the new-password form.
 *
 * - The button is type="button" (never submits the form), works by touch, mouse and keyboard (a real <button>, in the tab order
 *   after the field), and says what it will do to screen readers (aria-label + aria-pressed, aria-controls the field).
 * - Only the input's `type` changes, so typed text, paste, autofill and password managers keep working (autocomplete is passed through).
 * - The field text is always left-to-right (passwords are Latin); the button sits at the end of the line in the page's direction
 *   (left in Arabic, right in English), with padding on that side so text never runs under it.
 */
export default function PasswordInput({ invalid, className = "", ...props }: PasswordInputProps) {
  const { language } = useLanguage();
  const copy = authCopy[language].common;
  const [visible, setVisible] = useState(false);
  const rtl = language !== "en";
  const label = visible ? copy.hidePassword : copy.showPassword;

  return (
    <div className="relative">
      <input
        {...props}
        type={visible ? "text" : "password"}
        dir="ltr"
        aria-invalid={invalid || undefined}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className={`w-full rounded-xl border px-4 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 ${rtl ? "pl-12" : "pr-12"} ${
          invalid ? "border-red-400 focus:border-red-500 focus:ring-red-100" : "border-slate-300 focus:border-teal-600 focus:ring-teal-100"
        } ${className}`}
      />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        aria-label={label}
        title={label}
        aria-pressed={visible}
        aria-controls={props.id}
        className={`absolute inset-y-0 my-auto flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition-colors hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-teal-600 ${
          rtl ? "left-1" : "right-1"
        }`}
      >
        {visible ? EYE_OFF : EYE}
      </button>
    </div>
  );
}
