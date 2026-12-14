import type { ReactNode } from "react";
import Container from "../Container";
import { BUSINESS_ADDRESS, BUSINESS_CONTACT } from "../../lib/businessInfo";

export type LegalLanguage = "ar" | "en";

const LABELS = {
  ar: { lastUpdated: "آخر تحديث:", email: "البريد الإلكتروني:", address: "عنوان العمل:", addressValue: "إسرائيل" },
  en: { lastUpdated: "Last updated:", email: "Email:", address: "Business address:", addressValue: BUSINESS_ADDRESS },
} as const;

/**
 * Shared shell for the public legal pages (Privacy Policy, Terms of Service). Each page exists in Arabic (RTL) and English (LTR); the
 * wrapper sets its own lang/dir from the version it shows (LegalByLanguage picks the version from the visitor's site language; Hebrew
 * visitors get English). The Arabic text is a translation of the English one with the same meaning, clause by clause.
 */
export default function LegalPageLayout({
  title,
  lastUpdated,
  lang = "en",
  children,
}: {
  title: string;
  lastUpdated: string;
  lang?: LegalLanguage;
  children: ReactNode;
}) {
  return (
    <main lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} className="py-10 sm:py-14">
      <Container className="max-w-3xl">
        <article className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
          <h1 className="text-3xl font-bold text-slate-900">{title}</h1>
          <p className="mt-2 text-sm text-slate-500">
            {LABELS[lang].lastUpdated} {lastUpdated}
          </p>
          <div className={`mt-8 space-y-8 text-slate-700 ${lang === "ar" ? "text-[0.95rem] leading-8" : "text-sm leading-7"}`}>{children}</div>
        </article>
      </Container>
    </main>
  );
}

export function LegalSection({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className={id ? "scroll-mt-24" : undefined}>
      <h2 className="text-lg font-bold text-slate-900">{title}</h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

export function LegalList({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-1.5 ps-5">{children}</ul>;
}

/** Full business details, including the physical address -- legal pages only. */
export function LegalContactBlock({ lang = "en" }: { lang?: LegalLanguage }) {
  const labels = LABELS[lang];
  return (
    <address className="not-italic rounded-2xl bg-slate-50 p-4 leading-7 text-slate-700">
      <p className="font-semibold text-slate-900">{BUSINESS_CONTACT.name}</p>
      <p>
        {labels.email}{" "}
        <a href={`mailto:${BUSINESS_CONTACT.email}`} dir="ltr" className="font-semibold text-teal-700 hover:underline">
          {BUSINESS_CONTACT.email}
        </a>
      </p>
      <p>
        {labels.address} {labels.addressValue}
      </p>
    </address>
  );
}
