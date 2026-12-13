"use client";

import Link from "next/link";
import BackLink from "../detail/BackLink";
import { useLanguage } from "../../lib/language";
import { plannerDestinationName } from "../../lib/planner/plannerDestinations";

/**
 * Saved-plan page wording in the visitor's language (the page itself is a server component). Arabic text is unchanged.
 */
const COPY = {
  ar: {
    myPlans: "خططي",
    newPlan: "＋ خطة جديدة",
    account: "حسابي",
    notFound: "ما لقينا هاي الخطة. ممكن تكون انحذفت.",
    lockedTitle: "هذه الخطة محفوظة، لكن {city} غير مفتوحة في حسابك حاليًا.",
    lockedBody: "خطتك لم تُحذف. بعد فتح المدينة تعود خططها ودليلها كما كانت.",
    lockedCta: "افتح {city}",
  },
  en: {
    myPlans: "My plans",
    newPlan: "＋ New plan",
    account: "My account",
    notFound: "We couldn't find this plan. It may have been deleted.",
    lockedTitle: "This plan is saved, but {city} isn't open in your account right now.",
    lockedBody: "Your plan hasn't been deleted. Once the city is open again, its plans and guide come back as they were.",
    lockedCta: "Open {city}",
  },
  he: {
    myPlans: "התוכניות שלי",
    newPlan: "＋ תוכנית חדשה",
    account: "החשבון שלי",
    notFound: "לא מצאנו את התוכנית הזו. ייתכן שהיא נמחקה.",
    lockedTitle: "התוכנית שמורה, אבל {city} לא פתוחה כרגע בחשבון שלכם.",
    lockedBody: "התוכנית לא נמחקה. כשהעיר תיפתח שוב, התוכניות והמדריך שלה יחזרו כמו שהיו.",
    lockedCta: "פתיחת {city}",
  },
};

/** Back to "My plans" + start a new plan. */
export function SavedPlanNav() {
  const { language } = useLanguage();
  const copy = COPY[language];
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <BackLink href="/planner" label={copy.myPlans} />
      <Link href="/planner?new=1" className="text-sm font-semibold text-teal-700 hover:text-teal-800">
        {copy.newPlan}
      </Link>
    </div>
  );
}

/** Shown when the plan id does not resolve to one of the visitor's own valid saved plans. */
export function SavedPlanNotFound() {
  const { language } = useLanguage();
  const copy = COPY[language];
  return (
    <>
      <BackLink href="/account" label={copy.account} />
      <div className="mt-8 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-6 py-10 text-center">
        <p className="text-sm font-semibold text-slate-600">{copy.notFound}</p>
      </div>
    </>
  );
}

/**
 * Shown to the plan's OWNER when its city is not open to them any more (a refunded purchase). The plan is kept in their account; its
 * content is not served. The button leads to that city's questionnaire, which ends in its checkout.
 */
export function SavedPlanLocked({ cityId }: { cityId: string }) {
  const { language } = useLanguage();
  const copy = COPY[language];
  const city = plannerDestinationName(cityId, language);
  return (
    <>
      <BackLink href="/account" label={copy.account} />
      <div className="mt-8 rounded-2xl border border-amber-200 bg-amber-50/70 px-6 py-8 text-center">
        <p className="text-base font-bold text-slate-900">{copy.lockedTitle.replace("{city}", city)}</p>
        <p className="mt-2 text-sm leading-6 text-slate-600">{copy.lockedBody}</p>
        <Link
          href={`/planner?new=1&destination=${encodeURIComponent(cityId)}`}
          className="mt-5 inline-flex items-center justify-center rounded-full bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800"
        >
          {copy.lockedCta.replace("{city}", city)}
        </Link>
      </div>
    </>
  );
}
