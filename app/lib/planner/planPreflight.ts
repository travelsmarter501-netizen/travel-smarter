import "server-only";

import { generateBarcelonaPlanV2 } from "../../smart-planner/barcelona-v2/actions";
import { getCityPlannerModule } from "./cityPlannerRegistry";
import type { PersonalizedPlanAnswers } from "./personalizedPlanAnswers";

/**
 * Before payment (owner, 2026-12-03): for a city that opts in (`rejectEmptyDays`, Budapest), the request's plan is built once on the
 * server from the already-validated answers, exactly as it will be built after payment. When no valid plan comes out (a day without any
 * visit, or a generation error), the request is refused before an order is created, so nobody pays for a plan that cannot be built.
 *
 * Nothing is stored and nothing is granted here: the plan is discarded, and the paid plan is still built after payment by the existing
 * authorized path (lib/commerce/personalizedPlan.ts). Other cities: no change (no extra build).
 */
export type PlanPreflightResult = { ok: true } | { ok: false; code: "plan_not_buildable" };

export async function preflightPersonalizedPlan(destinationId: string, answers: PersonalizedPlanAnswers): Promise<PlanPreflightResult> {
  if (!getCityPlannerModule(destinationId)?.rejectEmptyDays) return { ok: true };
  try {
    const generated = await generateBarcelonaPlanV2({
      destinationId,
      dateMode: answers.dateMode,
      durationDays: answers.durationDays,
      arrivalDate: answers.arrivalDate,
      departureDate: answers.departureDate,
      interests: answers.interests,
      surpriseMe: answers.surpriseMe,
      accommodation: answers.accommodation,
    });
    return generated.ok ? { ok: true } : { ok: false, code: "plan_not_buildable" };
  } catch {
    return { ok: false, code: "plan_not_buildable" };
  }
}
