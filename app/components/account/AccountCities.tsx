"use client";

import Link from "next/link";
import Price from "../Price";
import { useLanguage } from "../../lib/language";
import { fillCopy } from "../../lib/plannerCopy";
import { plannerDestinationName } from "../../lib/planner/plannerDestinations";

/** One city on the account page: decided on the server from the database (city_access_grants); this component only displays it. */
export type AccountCity = {
  id: string;
  flag: string;
  /** The city is open to this customer (a paid purchase of it, the earlier offer, or a grant by the owner). */
  owned: boolean;
  /** Their saved plans in this city (kept even when the city is not open any more). */
  planCount: number;
  /** Where the city's guide opens; null when the city has no guide. */
  guideHref: string | null;
};

/** The cap the database enforces per city (begin_city_plan_generation). Display only. */
const PLANS_PER_CITY = 30;

const copy = {
  ar: {
    title: "مدنك",
    intro: "كل مدينة تُفتح بدفعة واحدة، وتشمل خطتك المخصصة ودليل المدينة الكامل.",
    ownedBadge: "متاحة إلك ✓",
    plansCount: "{n} من {max} خطة محفوظة",
    createPlan: "أنشئ خطة جديدة",
    myPlans: "خططي المحفوظة",
    guide: "دليل المدينة",
    openFor: "افتح المدينة بـ",
    includes: "السعر يشمل خطتك المخصصة ودليل {city} الكامل. دفعة واحدة، بدون اشتراك.",
    limitReached: "وصلت لـ{max} خطة محفوظة بهالمدينة. احذف خطة من «خططي المحفوظة» وبتقدر تعمل خطة جديدة.",
    keptPlans: "خططك المحفوظة لهذه المدينة ({n}) لم تُحذف، وتعود للظهور بعد فتح المدينة.",
  },
  en: {
    title: "Your cities",
    intro: "Each city opens with one payment and includes your personal plan and the full city guide.",
    ownedBadge: "Yours ✓",
    plansCount: "{n} of {max} saved plans",
    createPlan: "Create a new plan",
    myPlans: "My saved plans",
    guide: "City guide",
    openFor: "Open this city for",
    includes: "The price includes your personal plan and the full {city} guide. One payment, no subscription.",
    limitReached: "You’ve reached {max} saved plans for this city. Delete one in “My saved plans” to create a new one.",
    keptPlans: "Your saved plans for this city ({n}) haven’t been deleted. They come back once the city is open.",
  },
  he: {
    title: "הערים שלכם",
    intro: "כל עיר נפתחת בתשלום אחד, וכוללת את התוכנית האישית ואת מדריך העיר המלא.",
    ownedBadge: "שלכם ✓",
    plansCount: "{n} מתוך {max} תוכניות שמורות",
    createPlan: "יצירת תוכנית חדשה",
    myPlans: "התוכניות השמורות שלי",
    guide: "מדריך העיר",
    openFor: "פתיחת העיר ב־",
    includes: "המחיר כולל את התוכנית האישית ואת המדריך המלא ל{city}. תשלום אחד, בלי מנוי.",
    limitReached: "הגעתם ל־{max} תוכניות שמורות בעיר הזאת. מחקו תוכנית ב„התוכניות השמורות שלי” כדי ליצור חדשה.",
    keptPlans: "התוכניות השמורות שלכם לעיר הזאת ({n}) לא נמחקו. הן יחזרו כשהעיר תיפתח.",
  },
} as const;

/**
 * "Your cities" on the account page (per-city purchase, owner decision 2026-12-13): which cities are open to the customer and what each
 * gives them (a new plan, their saved plans, the city guide), and for the others the one button that opens them. The button leads to that
 * city's questionnaire, which ends in its checkout; nothing is bought from this page.
 */
export default function AccountCities({ cities, priceIls }: { cities: AccountCity[]; priceIls: number | null }) {
  const { language } = useLanguage();
  const c = copy[language];
  if (cities.length === 0) return null;

  const action = "inline-flex items-center justify-center rounded-full px-4 py-2.5 text-sm font-semibold transition-colors";

  return (
    <div className="mt-8 border-t border-slate-100 pt-6">
      <h2 className="text-lg font-bold text-slate-900">{c.title}</h2>
      <p className="mt-1 text-sm leading-6 text-slate-600">{c.intro}</p>

      <ul className="mt-3 space-y-3">
        {cities.map((city) => {
          const name = plannerDestinationName(city.id, language);
          const newPlanHref = `/planner?new=1&destination=${encodeURIComponent(city.id)}`;
          return city.owned ? (
            <li key={city.id} className="rounded-2xl border border-teal-200 bg-teal-50/40 px-4 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-base font-bold text-slate-900">
                  <span aria-hidden="true">{city.flag}</span> {name}
                </p>
                <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold text-teal-800 ring-1 ring-teal-200">{c.ownedBadge}</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">{fillCopy(c.plansCount, { n: city.planCount, max: PLANS_PER_CITY })}</p>
              {city.planCount >= PLANS_PER_CITY && (
                <p className="mt-1 text-xs font-semibold leading-5 text-amber-800">{fillCopy(c.limitReached, { max: PLANS_PER_CITY })}</p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {city.planCount < PLANS_PER_CITY && (
                  <Link href={newPlanHref} className={`${action} bg-teal-700 text-white shadow-sm hover:bg-teal-800`}>
                    ＋ {c.createPlan}
                  </Link>
                )}
                <Link href="/planner" className={`${action} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50`}>
                  {c.myPlans}
                </Link>
                {city.guideHref && (
                  <Link href={city.guideHref} className={`${action} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50`}>
                    {c.guide}
                  </Link>
                )}
              </div>
            </li>
          ) : (
            <li key={city.id} className="rounded-2xl border border-slate-200 bg-white px-4 py-4">
              <p className="text-base font-bold text-slate-900">
                <span aria-hidden="true">{city.flag}</span> {name}
              </p>
              <p className="mt-1 text-xs leading-5 text-slate-500">{fillCopy(c.includes, { city: name })}</p>
              {city.planCount > 0 && <p className="mt-1 text-xs font-semibold leading-5 text-amber-800">{fillCopy(c.keptPlans, { n: city.planCount })}</p>}
              <div className="mt-3">
                <Link href={newPlanHref} className={`${action} bg-teal-700 text-white shadow-sm hover:bg-teal-800`}>
                  {c.openFor}
                  {priceIls !== null && (
                    <>
                      {language === "he" ? "" : " "}
                      <Price ils={priceIls} />
                    </>
                  )}
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
