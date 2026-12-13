"use client";

import { PLANNER_MY_PLANS } from "../../lib/planner/planLinks";
import { useSyncExternalStore } from "react";
import Link from "next/link";
import PersonalizedPlanWizard from "./PersonalizedPlanWizard";
import MyPersonalizedPlans from "./MyPersonalizedPlans";
import ScrollToTop from "../ScrollToTop";
import ClearPlannerDraft from "./ClearPlannerDraft";
import { usePlannerCopy } from "../../lib/usePlannerCopy";
import { readPlannerDraft, type PlannerDraft } from "../../lib/planner/plannerDraft";
import type { PlannerPlanSummary, PlannerRequestSummary } from "../../lib/commerce/personalizedPlan";

const noopSubscribe = () => () => {};
const NO_CITIES: readonly string[] = [];

/**
 * The questionnaire. Normally it renders straight away; when restoring a draft it waits until the page has hydrated
 * (session storage does not exist on the server), so the pre-filled first render can never disagree with the server's.
 */
function WizardSlot({
  initialDestinationId,
  restoreDraft,
  startOnInterests = false,
  serverDraft,
  ownedCityIds,
  editPlanId,
}: {
  initialDestinationId?: string;
  restoreDraft: boolean;
  startOnInterests?: boolean;
  /** An owner editing a plan: its answers, read on the server. Wins over anything this tab remembers. */
  serverDraft: PlannerDraft | null;
  ownedCityIds: readonly string[];
  editPlanId: string | null;
}) {
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  if (restoreDraft && !serverDraft && !mounted) return null;
  return (
    <PersonalizedPlanWizard
      initialDestinationId={initialDestinationId}
      initialDraft={serverDraft ?? (restoreDraft ? readPlannerDraft() : null)}
      startOnInterests={startOnInterests}
      ownedCityIds={ownedCityIds}
      editPlanId={editPlanId}
    />
  );
}

/**
 * The /planner page body (the server page decides WHICH view and loads the data; this component only renders it,
 * in the visitor's language):
 *   - "wizard": the questionnaire. For a city the customer does not have it ends in checkout; for a city they HAVE (new plan or
 *     "Edit plan") it ends in "Create my plan" / "Update my plan" with no payment;
 *   - "mine": "My Personalized Plans" -- their plans (Open / Edit / Delete) and "Create a new plan".
 */
export default function PlannerPageView({
  view,
  initialDestinationId,
  restoreDraft = false,
  startOnInterests = false,
  signedIn,
  ownedCityIds = NO_CITIES,
  editPlan = null,
  plans,
  requests,
}: {
  view: "wizard" | "mine";
  initialDestinationId?: string;
  /** Came back from checkout via "Edit answers": pre-fill the questionnaire from this tab's saved draft. */
  restoreDraft?: boolean;
  /** With restoreDraft: open the questionnaire on the interests step (length, dates and stay kept as saved). */
  startOnInterests?: boolean;
  signedIn: boolean;
  /** The cities open to the signed-in customer (decided on the server). */
  ownedCityIds?: readonly string[];
  /** An owner editing one of their own plans: its id and its stored answers. */
  editPlan?: { id: string; draft: PlannerDraft } | null;
  plans: PlannerPlanSummary[];
  requests: PlannerRequestSummary[];
}) {
  const copy = usePlannerCopy();
  /** Has at least one city. */
  const owner = ownedCityIds.length > 0;

  return (
    <main className="theme-brand pb-10">
      <ScrollToTop />
      {/* Whatever this tab remembers from an earlier questionnaire is stale on a fresh visit: only "Edit answers" (?edit=1) restores it. */}
      {!restoreDraft && <ClearPlannerDraft />}
      <div className="mx-auto w-full max-w-3xl px-5 pt-4 sm:px-8 lg:px-10">
        <Link href="/" className="touch-target inline-flex items-center gap-1 text-sm font-semibold text-teal-700 hover:text-teal-800">
          {copy.page.backHome}
        </Link>

        {view === "mine" ? (
          <div className="mt-4">
            <MyPersonalizedPlans plans={plans} requests={requests} owner={owner} />
          </div>
        ) : (
          <>
            {owner && (
              <p className="mt-3">
                <Link href={PLANNER_MY_PLANS} className="touch-target text-sm font-semibold text-teal-700 hover:text-teal-800">
                  {copy.mine.title}
                </Link>
              </p>
            )}
            <div className="mt-4">
              <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{copy.page.title}</h1>
              <p className="mt-2 text-sm leading-6 text-slate-600 sm:text-base">{copy.page.subtitle}</p>
            </div>
            {/* Owners: no tagline line (owner, 2026-11-21: «الخطط الجديدة بدون دفع إضافي» removed). Visitors keep theirs. */}
            {!owner && <p className="mt-4 text-center text-sm font-semibold text-teal-700">{copy.page.tagline}</p>}

            <div className="mt-6">
              <WizardSlot
                initialDestinationId={initialDestinationId}
                restoreDraft={restoreDraft}
                startOnInterests={startOnInterests}
                serverDraft={editPlan?.draft ?? null}
                ownedCityIds={ownedCityIds}
                editPlanId={editPlan?.id ?? null}
              />
            </div>

            {!signedIn && (
              <p className="mt-6 text-center">
                <Link href="/login?next=%2Fplanner" className="text-sm font-semibold text-teal-700 hover:underline">
                  {copy.page.alreadyBought}
                </Link>
              </p>
            )}
          </>
        )}
      </div>
    </main>
  );
}
