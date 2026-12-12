import "server-only";

import { createHash } from "crypto";
import { generateBarcelonaPlanV2 } from "../../smart-planner/barcelona-v2/actions";
import { getCityPlannerModule } from "./cityPlannerRegistry";
import type { V2Plan } from "./barcelonaV2Resolve";
import type { PersonalizedPlanAnswers } from "./personalizedPlanAnswers";
import {
  BUDAPEST_ACCEPTANCE_VERSION,
  budapestAcceptanceRequired,
  budapestRefusalReason,
  judgeBudapestPlan,
  type BudapestRefusalReason,
} from "./budapest/budapestPlanAcceptance";
import { repairBudapestPlan } from "./budapest/budapestPlanRepair";

/**
 * Before payment (owner, 2026-12-03): for a city that opts in (`rejectEmptyDays`, Budapest), the request's plan is built once on the
 * server from the already-validated answers, exactly as it will be built after payment.
 *
 *   - No valid plan (a day without any visit, or a generation error): refused before an order is created.
 *   - Budapest requests that need acceptance (8+ days, or dated trips touching 24-26 Dec / 31 Dec / 1 Jan; budapestPlanAcceptance.ts):
 *     the ACTUAL plan is judged day by day (judgeBudapestPlan). A failing day refuses the request before any order, with that day and a
 *     customer reason. A day that passes is sold without any pre-payment notice (owner, 2026-12-04: no such messages to customers).
 *   - Every Budapest plan that passes is returned as `accepted`, to be stored against the request after the order exists
 *     (personalized_plan_accepted_plans) and delivered as is after payment, instead of a new build.
 *
 * Nothing is granted here. Other cities: no change (no extra build, nothing stored).
 */
export type PlanDayRefusal = { dayNumber: number; date: string | null; reason: BudapestRefusalReason };
export type AcceptedPlan = { plan: V2Plan; answersHash: string; checkVersion: string; required: boolean };

export type PlanPreflightResult =
  | { ok: true; accepted: AcceptedPlan | null }
  | { ok: false; code: "plan_not_buildable" }
  | { ok: false; code: "plan_day_refused"; day: PlanDayRefusal };

/** Canonical JSON (sorted keys at every level): jsonb does not keep key order, the hash must not depend on it. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value as Record<string, unknown>)
      .filter((key) => (value as Record<string, unknown>)[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

/** SHA-256 of the destination and the normalized answers: binds an accepted plan to exactly the inputs it was built from. */
export function personalizedAnswersHash(destinationId: string, answers: PersonalizedPlanAnswers): string {
  return createHash("sha256").update(canonical({ destinationId, answers })).digest("hex");
}

/** True when this destination's requests in this scope are sold only with an accepted plan stored before payment. */
export function acceptanceRequired(destinationId: string, answers: PersonalizedPlanAnswers): boolean {
  return destinationId === "budapest" && budapestAcceptanceRequired(answers);
}

/**
 * Judges an already built plan for a request in the acceptance scope (also used for owners' free plans, which have no payment step):
 * null when it may be delivered, else the first failing day.
 */
export function refusedDay(destinationId: string, answers: PersonalizedPlanAnswers, plan: V2Plan): PlanDayRefusal | null {
  if (!acceptanceRequired(destinationId, answers)) return null;
  const verdict = judgeBudapestPlan(plan, { interests: answers.interests, surpriseMe: answers.surpriseMe });
  const failing = verdict.days.find((day) => !day.pass);
  return failing ? { dayNumber: failing.dayNumber, date: failing.date, reason: budapestRefusalReason(failing.failures) } : null;
}

/**
 * options.judgeAsAlternative (owner, 2026-12-09): a shorter length the site itself suggested is judged by judgeBudapestPlan whatever its
 * length, also below the acceptance scope, and its judged plan must then be stored. Direct requests keep the scope above (8+ days,
 * year-end dates, nature only 3+). Known temporary gap: a customer who types the same shorter length directly is not judged.
 */
export async function preflightPersonalizedPlan(
  destinationId: string,
  answers: PersonalizedPlanAnswers,
  options: { judgeAsAlternative?: boolean } = {},
): Promise<PlanPreflightResult> {
  if (!getCityPlannerModule(destinationId)?.rejectEmptyDays) return { ok: true, accepted: null };
  const build = async (withExtraPlaces: boolean, withBaths = false): Promise<V2Plan | null> => {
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
        ...(withExtraPlaces ? { withExtraPlaces: true } : {}),
        ...(withBaths ? { withBaths: true } : {}),
      });
      return generated.ok ? generated.data : null;
    } catch {
      return null;
    }
  };
  const required = acceptanceRequired(destinationId, answers) || (destinationId === "budapest" && options.judgeAsAlternative === true);
  const firstFailing = (plan: V2Plan) => judgeBudapestPlan(plan, { interests: answers.interests, surpriseMe: answers.surpriseMe }).days.find((day) => !day.pass);
  let plan = await build(false);
  if (!required) {
    if (!plan) return { ok: false, code: "plan_not_buildable" };
  } else {
    let failing = plan ? firstFailing(plan) : undefined;
    // 2026-12-12: a judged request whose normal plan fails is built again with the city's extra places (Budapest:
    // JUDGED_ONLY_PLACE_IDS), first without the baths, then with them; each plan is judged the same way and the first that passes is
    // the one stored and delivered. A request that passes with fewer places is never built with more.
    const builds: V2Plan[] = plan ? [plan] : [];
    for (const withBaths of [false, true]) {
      if (plan && !failing) break;
      const next = await build(true, withBaths);
      if (next && !firstFailing(next)) {
        plan = next;
        failing = undefined;
      } else if (next) builds.push(next);
    }
    // Still failing: fill the failing days of each build in the same order (normal, extra places, baths) with places the trip does not use
    // yet, like the customer's add button (budapestPlanRepair.ts); the first repaired plan that passes is the one stored and delivered.
    const city = getCityPlannerModule(destinationId);
    if ((!plan || failing) && city) {
      for (const candidate of builds) {
        const repaired = repairBudapestPlan(city, candidate, { interests: answers.interests, surpriseMe: answers.surpriseMe });
        if (repaired) {
          plan = repaired;
          failing = undefined;
          break;
        }
      }
    }
    if (!plan) return { ok: false, code: "plan_not_buildable" };
    if (failing) return { ok: false, code: "plan_day_refused", day: { dayNumber: failing.dayNumber, date: failing.date, reason: budapestRefusalReason(failing.failures) } };
  }
  return { ok: true, accepted: { plan, answersHash: personalizedAnswersHash(destinationId, answers), checkVersion: BUDAPEST_ACCEPTANCE_VERSION, required } };
}

/** The same request with a shorter trip: the same arrival date (a dated trip ends earlier), the same interests and stay. */
export function withTripLength(answers: PersonalizedPlanAnswers, days: number): PersonalizedPlanAnswers {
  if (answers.dateMode === "flexible") return { ...answers, durationDays: days, days };
  const end = new Date(`${answers.arrivalDate}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + days - 1);
  return { ...answers, departureDate: end.toISOString().slice(0, 10), days };
}

/** Upper bound on the search below (it runs only after a refusal, before any order): builds take about 0.3-4 s each. */
const SUGGESTION_BUDGET_MS = 20_000;

/**
 * After a refusal before payment (owner, 2026-12-09: every interest open to 10 days, no weak plan sold, and the customer is offered what
 * works instead of a failure): the longest shorter trip, same arrival, interests and stay, whose actual plan is built AND passes
 * judgeBudapestPlan, whatever its length (judgeAsAlternative). null when none passes within the budget: the page then offers only to change
 * the interests. Only the checkout calls it; delivery after payment never does. Nothing here marks the plan as passed for later: when the
 * customer pays for the suggested length the server builds and judges it again (startPersonalizedPlanCheckout) and stores that plan.
 */
export async function suggestedPlanLength(destinationId: string, answers: PersonalizedPlanAnswers): Promise<number | null> {
  const started = Date.now();
  for (let days = answers.days - 1; days >= 1; days--) {
    if (Date.now() - started > SUGGESTION_BUDGET_MS) return null;
    const check = await preflightPersonalizedPlan(destinationId, withTripLength(answers, days), { judgeAsAlternative: true });
    if (check.ok) return days;
  }
  return null;
}
