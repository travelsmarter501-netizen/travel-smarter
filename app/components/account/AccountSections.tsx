"use client";

import Button from "../Button";
import PlansLists from "../planner/PlansLists";
import type { PlanCardData } from "../planner/PlanCard";
import { useLanguage } from "../../lib/language";
import { fillCopy } from "../../lib/plannerCopy";
import { formatPurchaseDate, productDisplayName, type AccountPurchase } from "../../lib/accountView";
import { PRODUCT_CONTENT_ROUTES, PRODUCT_SLUGS } from "../../lib/commerce/catalog";

const copy = {
  ar: {
    purchasesTitle: "مشترياتي",
    purchasesEmpty: "لسا ما عندك منتجات مشتراة.",
    purchasedOn: "تم الشراء بتاريخ {date}",
    open: "افتح",
    openPlanner: "افتح المخطط",
    includedWith: "متضمن مع {name} — بدون شراء منفصل",
    guideName: "دليل برشلونة",
    openGuide: "افتح الدليل",
    plansTitle: "خططي",
    plansEmpty: "لسا ما عندك أي خطة.",
    createPlan: "إنشاء خطة جديدة",
  },
  en: {
    purchasesTitle: "My purchases",
    purchasesEmpty: "You haven't bought anything yet.",
    purchasedOn: "Purchased on {date}",
    open: "Open",
    openPlanner: "Open planner",
    includedWith: "Included with {name} — no separate purchase",
    guideName: "Barcelona Travel Guide",
    openGuide: "Open guide",
    plansTitle: "My plans",
    plansEmpty: "You don't have any plan yet.",
    createPlan: "Create a new plan",
  },
  he: {
    purchasesTitle: "הרכישות שלי",
    purchasesEmpty: "עוד לא קניתם כלום.",
    purchasedOn: "נרכש ב־{date}",
    open: "פתיחה",
    openPlanner: "פתיחת המתכנן",
    includedWith: "כלול עם {name} — בלי רכישה נפרדת",
    guideName: "מדריך הטיולים לברצלונה",
    openGuide: "פתיחת המדריך",
    plansTitle: "התוכניות שלי",
    plansEmpty: "עוד אין לכם תוכנית.",
    createPlan: "יצירת תוכנית חדשה",
  },
} as const;

export function AccountPurchases({ purchases, inheritedGuideFrom }: { purchases: AccountPurchase[]; inheritedGuideFrom: { slug: string; name: string } | null }) {
  const { language } = useLanguage();
  const lang = language;
  const c = copy[lang];

  return (
    <div className="mt-8 border-t border-slate-100 pt-6">
      <h2 className="text-lg font-bold text-slate-900">{c.purchasesTitle}</h2>

      {purchases.length === 0 && !inheritedGuideFrom ? (
        <div className="mt-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center">
          <p className="text-sm text-slate-500">{c.purchasesEmpty}</p>
        </div>
      ) : (
        <ul className="mt-3 space-y-3">
          {purchases.map((purchase) => {
            const name = productDisplayName(purchase.slug, lang, purchase.fallbackName);
            const isGuide = purchase.slug === PRODUCT_SLUGS.guide || purchase.slug === PRODUCT_SLUGS.pragueGuide;
            const openLabel = isGuide ? c.openGuide : purchase.slug === PRODUCT_SLUGS.personalizedPlan ? c.openPlanner : c.open;
            return (
              <li key={purchase.key} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5">
                <div className="min-w-0">
                  <p dir="auto" className="font-semibold text-slate-900">
                    {name}
                  </p>
                  <p className="text-xs text-slate-500">{fillCopy(c.purchasedOn, { date: formatPurchaseDate(purchase.purchasedAt) })}</p>
                </div>
                {purchase.href && (
                  <Button href={purchase.href} size="md">
                    {openLabel}
                  </Button>
                )}
              </li>
            );
          })}
          {inheritedGuideFrom && (
            <li className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-200 bg-teal-50/50 px-4 py-3.5">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">{c.guideName}</p>
                <p dir="auto" className="text-xs text-teal-700">
                  {fillCopy(c.includedWith, { name: productDisplayName(inheritedGuideFrom.slug, lang, inheritedGuideFrom.name) })}
                </p>
              </div>
              <Button href={PRODUCT_CONTENT_ROUTES[PRODUCT_SLUGS.guide]} size="md">
                {c.openGuide}
              </Button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

/** "My plans" on the account page: the same cards as /planner (destination, days, trip details, Open plan, Edit plan, Delete). */
export function AccountPlans({ plans, canCreate = false }: { plans: PlanCardData[]; canCreate?: boolean }) {
  const { language } = useLanguage();
  const c = copy[language];

  return (
    <div className="mt-8 border-t border-slate-100 pt-6">
      <h2 className="text-lg font-bold text-slate-900">{c.plansTitle}</h2>

      {canCreate && (
        <div className="mt-3">
          <Button href="/planner?new=1" size="md" className="w-full sm:w-auto">
            ＋ {c.createPlan}
          </Button>
        </div>
      )}

      <PlansLists plans={plans} emptyText={c.plansEmpty} />
    </div>
  );
}
