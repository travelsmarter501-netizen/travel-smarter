"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { plannerDestinationName } from "../../lib/planner/plannerDestinations";
import { useRouter } from "next/navigation";
import Button from "../Button";
import { useLanguage } from "../../lib/language";
import { fillCopy } from "../../lib/plannerCopy";
import { personalizedTripDetails, type TripDetailsInput } from "../../lib/planner/personalizedSummary";
import { deleteSavedPlanAction } from "../../planner/actions";

export type PlanCardData = {
  id: string;
  destinationId: string;
  days: number | null;
  /** The questionnaire answers the plan was built from (interests / accommodation), shown as trip details. */
  details?: TripDetailsInput | null;
  /** For an older plan whose interests are not in the current format: a ready-made interests line. */
  interestsLine?: string | null;
  href: string;
  /** Where "Edit plan" goes (the owner's pre-filled questionnaire). Absent for plans that cannot be regenerated (older planner versions). */
  editHref?: string;
};


const copy = {
  ar: {
    planTitle: "خطة {destination}",
    daysCount: "{n} أيام",
    dayOne: "يوم",
    daysTwo: "يومين",
    open: "افتح الخطة",
    edit: "تعديل الخطة",
    delete: "حذف",
    deleting: "جاري الحذف...",
    failed: "تعذّر تنفيذ الطلب. حاول مرة أخرى.",
    loginAgain: "انتهت جلستك. سجّل دخولك مرة أخرى ثم حاول من جديد.",
    notFound: "ما لقينا هذه الخطة ضمن حسابك. حدّث الصفحة وحاول مرة أخرى.",
  },
  en: {
    planTitle: "{destination} plan",
    daysCount: "{n} days",
    dayOne: "day",
    daysTwo: "2 days",
    open: "Open plan",
    edit: "Edit plan",
    delete: "Delete",
    deleting: "Deleting...",
    failed: "We couldn't complete that. Please try again.",
    loginAgain: "Your session ended. Sign in again and try once more.",
    notFound: "We couldn't find this plan in your account. Refresh the page and try again.",
  },
  he: {
    planTitle: "תוכנית ל{destination}",
    daysCount: "{n} ימים",
    dayOne: "יום",
    daysTwo: "יומיים",
    open: "פתיחת התוכנית",
    edit: "עריכת התוכנית",
    delete: "מחיקה",
    deleting: "מוחקים...",
    failed: "לא הצלחנו להשלים את הפעולה. נסו שוב.",
    loginAgain: "החיבור שלכם הסתיים. התחברו שוב ונסו פעם נוספת.",
    notFound: "לא מצאנו את התוכנית הזו בחשבון שלכם. רעננו את הדף ונסו שוב.",
  },
} as const;

/**
 * One saved plan as a card: destination, days, the trip details it was built from, "Open plan", an edit icon (three vertical dots) and a
 * delete icon (both icons carry their words as accessible names).
 *
 * Delete is PERMANENT for that one plan (planner/actions.ts -> delete_saved_plan, owner-checked on the server) and, by the owner's decision
 * (2026-12-04), runs on the first tap with no confirmation step. A second tap while it runs is ignored. It never touches the customer's order, payment or
 * ownership of the Personalized Plan, so they can still create plans afterwards. On success the card leaves the list at once and the page
 * refreshes from the server; on failure the card says why.
 */
export default function PlanCard({ plan }: { plan: PlanCardData }) {
  const { language } = useLanguage();
  const lang = language;
  const c = copy[lang];
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [gone, setGone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const destination = plannerDestinationName(plan.destinationId, lang);
  const days = plan.days === null ? null : plan.days === 1 ? `1 ${c.dayOne}` : plan.days === 2 ? c.daysTwo : fillCopy(c.daysCount, { n: plan.days });
  const trip = personalizedTripDetails(plan.details, lang);
  const interests = plan.interestsLine ?? trip.interests;

  const removing = useRef(false);

  async function remove() {
    if (removing.current) return;
    removing.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await deleteSavedPlanAction(plan.id);
      if (!result.ok) {
        console.error("[plans] delete failed:", result.code);
        setError(result.code === "login_required" ? c.loginAgain : result.code === "not_found" ? c.notFound : c.failed);
        setBusy(false);
        removing.current = false;
        return;
      }
    } catch {
      console.error("[plans] delete request failed");
      setError(c.failed);
      setBusy(false);
      removing.current = false;
      return;
    }
    setGone(true);
    router.refresh();
  }

  if (gone) return null;

  return (
    <li className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5">
      <div>
        <p dir="auto" className="font-semibold text-slate-900">
          {fillCopy(c.planTitle, { destination })}
          {days && ` · ${days}`}
        </p>
        {interests && (
          <p dir="auto" className="mt-0.5 text-xs text-slate-600">
            {interests}
          </p>
        )}
        {trip.accommodation && (
          <p dir="auto" className="text-xs text-slate-600">
            {trip.accommodation}
          </p>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button href={plan.href} size="md">
          {c.open}
        </Button>
        {plan.editHref && (
          <Link
            href={plan.editHref}
            aria-label={c.edit}
            title={c.edit}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-5 w-5">
              <circle cx="12" cy="5" r="1.9" />
              <circle cx="12" cy="12" r="1.9" />
              <circle cx="12" cy="19" r="1.9" />
            </svg>
          </Link>
        )}
        <button
          type="button"
          onClick={remove}
          disabled={busy}
          aria-label={busy ? c.deleting : c.delete}
          title={c.delete}
          aria-busy={busy}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-rose-200 bg-white text-rose-600 transition-colors hover:border-rose-300 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 disabled:opacity-50"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`h-5 w-5${busy ? " animate-pulse" : ""}`}>
            <path d="M4 7h16" />
            <path d="M10 11v6M14 11v6" />
            <path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" />
            <path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
          </svg>
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-2 text-xs font-semibold text-rose-600">
          {error}
        </p>
      )}
    </li>
  );
}
