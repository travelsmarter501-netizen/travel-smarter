"use client";

import Link from "next/link";
import { useLanguage } from "../../lib/language";
import { PRODUCT_CONTENT_ROUTES, PRODUCT_SLUGS } from "../../lib/commerce/catalog";

const copy = {
  [PRODUCT_SLUGS.guide]: {
    ar: {
      badge: "🎁 مشمول مع خطتك",
      title: "دليل برشلونة الكامل",
      body: "الأماكن، المطاعم، التسوق والمزيد",
      cta: "افتح دليل برشلونة",
    },
    en: {
      badge: "🎁 Included with your plan",
      title: "Complete Barcelona Guide",
      body: "Places, restaurants, shopping and more",
      cta: "Open Barcelona Guide",
    },
    he: {
      badge: "🎁 כלול בתוכנית שלכם",
      title: "המדריך המלא לברצלונה",
      body: "מקומות, מסעדות, קניות ועוד",
      cta: "פתיחת מדריך ברצלונה",
    },
  },
  [PRODUCT_SLUGS.pragueGuide]: {
    ar: {
      badge: "🎁 مشمول مع خطتك",
      title: "دليل براغ الكامل",
      body: "الأماكن، المطاعم، التسوق والمزيد",
      cta: "افتح دليل براغ",
    },
    en: {
      badge: "🎁 Included with your plan",
      title: "Complete Prague Guide",
      body: "Places, restaurants, shopping and more",
      cta: "Open Prague Guide",
    },
    he: {
      badge: "🎁 כלול בתוכנית שלכם",
      title: "המדריך המלא לפראג",
      body: "מקומות, מסעדות, קניות ועוד",
      cta: "פתיחת מדריך פראג",
    },
  },
  [PRODUCT_SLUGS.budapestGuide]: {
    ar: {
      badge: "🎁 مشمول مع خطتك",
      title: "دليل بودابست الكامل",
      body: "الأماكن، المطاعم، التسوق والمزيد",
      cta: "افتح دليل بودابست",
    },
    en: {
      badge: "🎁 Included with your plan",
      title: "Complete Budapest Guide",
      body: "Places, restaurants, shopping and more",
      cta: "Open Budapest Guide",
    },
    he: {
      badge: "🎁 כלול בתוכנית שלכם",
      title: "המדריך המלא לבודפשט",
      body: "מקומות, מסעדות, קניות ועוד",
      cta: "פתיחת מדריך בודפשט",
    },
  },
} as const;

function isIncludedGuideSlug(slug: string): slug is keyof typeof copy {
  return Object.prototype.hasOwnProperty.call(copy, slug);
}

/**
 * Shown inside a personalized plan whose destination includes a guide (Barcelona, Prague, Budapest), ONLY for an owner who actually has THAT guide
 * (the page checks the entitlement on the server before rendering this). It just links to the real guide -- the guide's content is never
 * duplicated here. `guideSlug` is the plan destination's guide product (includedGuideSlugForDestination); an unknown slug renders nothing.
 */
export default function IncludedGuideCard({ guideSlug }: { guideSlug: string }) {
  const { language } = useLanguage();
  if (!isIncludedGuideSlug(guideSlug)) return null;
  const c = copy[guideSlug][language];

  return (
    <section className="rounded-2xl border border-teal-200 bg-teal-50/70 p-5 sm:p-6">
      <p className="text-sm font-bold text-teal-800">{c.badge}</p>
      <h2 className="mt-1 text-lg font-bold text-slate-900">{c.title}</h2>
      <p className="mt-1 text-sm leading-6 text-slate-600">{c.body}</p>
      <Link
        href={PRODUCT_CONTENT_ROUTES[guideSlug]}
        className="mt-4 flex w-full items-center justify-center rounded-full bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800 sm:w-auto"
      >
        {c.cta}
      </Link>
    </section>
  );
}
