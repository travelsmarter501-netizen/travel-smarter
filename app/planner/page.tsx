import type { Metadata } from "next";
import { redirect } from "next/navigation";
import PlannerPageView from "../components/planner/PlannerPageView";
import { loadEditablePlan, loadMyPersonalizedPlans } from "../lib/commerce/personalizedPlan";
import { ownedCityIds } from "../lib/commerce/cityAccess";
import { parsePlannerDraft, type PlannerDraft } from "../lib/planner/plannerDraft";
import { pendingClaimState } from "../claim-purchase/pendingClaimStatus";
import { isAvailablePlannerDestinationId, DEFAULT_PLANNER_DESTINATION_ID } from "../lib/planner/plannerDestinations";
import { createClient } from "../../utils/supabase/server";

/**
 * Unified Personalized Plan -- "خطة مخصصة إلك ✨", the ONE customer-facing planner route (the old
 * /smart-planner/barcelona and /custom-plan/barcelona routes redirect here).
 *
 * Per-city purchase (owner decision 2026-12-13): ₪39 opens ONE city (its plans + its guide). This page is decided on the server from the
 * database (never from a stale browser draft):
 *   - someone with no city sees the free questionnaire; its last step goes to /checkout?plan=personalized (summary + Allpay button);
 *   - a customer with at least one city lands on "My Personalized Plans" (Open / Edit / Delete, plus "Create a new plan"); "Create a new
 *     plan" (?new=1) and "Edit plan" (?editPlan=<id>) open the questionnaire. For a city they HAVE it ends in "Create my plan" / "Update my
 *     plan" -- no checkout; for a city they do not have it ends in the checkout for that city. The server re-checks the city on both paths;
 *   - a paid purchase of this browser that is not attached to an account yet goes to /claim-purchase first (it attaches it automatically);
 *   - an UNPAID (pending) order never changes this page: it shows as "awaiting payment confirmation" only for the specific order in ?order=<id>.
 */
export const metadata: Metadata = {
  title: "خطة مخصصة إلك ✨ | Travel Smarter",
  description: "جاوب على 4 أسئلة قصيرة وبنبني لك خطة مرتّبة يوم بيوم. برشلونة وبراغ وبودابست متاحين الآن.",
};

export default async function PlannerPage({
  searchParams,
}: {
  searchParams: Promise<{ destination?: string; new?: string; edit?: string; focus?: string; editPlan?: string | string[]; order?: string | string[] }>;
}) {
  const { destination, new: wantsNew, edit, focus, editPlan: editPlanParam, order } = await searchParams;
  // The one purchase attempt this visit is about, if any (a well-formed order id). Only that order can ever show "awaiting payment confirmation".
  const orderParam = Array.isArray(order) ? order[0] : order;
  const pendingOrderId = typeof orderParam === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderParam) ? orderParam : null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // The two lookups below are independent of each other, so they run together instead of one after the other. Both are read-only, and the
  // answer to each is still decided on the server from the database.
  const [claimState, ownedCities] = await Promise.all([pendingClaimState(user?.id ?? null), user ? ownedCityIds(user.id) : Promise.resolve([] as string[])]);
  /** Has at least one city: lands on their plans. Which button a questionnaire ends in is decided per city (ownedCities). */
  const owner = ownedCities.length > 0;
  // This browser holds a paid purchase that is not in an account yet: finish that first (signed out it asks to sign in, signed in it attaches it).
  if (claimState === "paid") redirect("/claim-purchase");

  const initialDestinationId = isAvailablePlannerDestinationId(destination) ? (destination as string) : DEFAULT_PLANNER_DESTINATION_ID;

  // "Edit plan": an owner's questionnaire pre-filled from one of THEIR plans (read with their own session, so another customer's id finds nothing).
  let editPlan: { id: string; draft: PlannerDraft } | null = null;
  const editPlanId = Array.isArray(editPlanParam) ? editPlanParam[0] : editPlanParam;
  if (user && editPlanId) {
    const plan = await loadEditablePlan(editPlanId);
    const booked = (plan?.rawAnswers.accommodation as { booked?: unknown } | undefined)?.booked === true;
    // The plan and its city come from the database (the owner's own session): its city is served even if closed to new requests.
    const draft = plan ? parsePlannerDraft(JSON.stringify({ destinationId: plan.destinationId, answers: plan.rawAnswers, accommodationStatus: booked ? "hotel" : "not_booked" }), { servingExisting: true }) : null;
    if (plan && draft) editPlan = { id: plan.id, draft };
  }

  // The plan / request lists are only shown on "My Personalized Plans". The questionnaire (?new=1, ?edit=1, or editing one of their plans) never
  // reads them, so those queries are skipped there -- the page does not wait for data it will not render.
  const questionnaireRequested = wantsNew === "1" || edit === "1" || !!editPlan;
  const mine = user && !questionnaireRequested ? await loadMyPersonalizedPlans(user.id, { pendingOrderId }) : { plans: [], requests: [] };

  const hasPlans = mine.plans.length > 0 || mine.requests.length > 0;
  const asksForQuestionnaire = wantsNew === "1" || edit === "1" || !!editPlan;
  // Who sees what:
  //   - signed out                         -> the questionnaire (it ends in checkout);
  //   - an OWNER of the Personalized Plan  -> their plans by default; a questionnaire only when they ask for one (new plan / edit plan) and
  //                                          it ends in "Create my plan" -- never in payment;
  //   - everyone else                      -> their paid/complimentary requests if they have any, otherwise the questionnaire (-> checkout).
  const view: "mine" | "wizard" = !user ? "wizard" : owner ? (asksForQuestionnaire ? "wizard" : "mine") : hasPlans && wantsNew !== "1" && edit !== "1" ? "mine" : "wizard";

  return (
    <PlannerPageView
      view={view}
      initialDestinationId={initialDestinationId}
      // "Edit answers" comes back from the checkout of a city the customer does not have yet -- also for someone who has another city.
      restoreDraft={edit === "1" && !editPlan}
      // Checkout's «عدّل الاهتمامات واحتفظ بكل الأيام» (2026-12-09): the restored answers open on the interests step.
      startOnInterests={edit === "1" && !editPlan && focus === "interests"}
      signedIn={!!user}
      ownedCityIds={ownedCities}
      editPlan={editPlan}
      plans={mine.plans}
      requests={mine.requests}
    />
  );
}
