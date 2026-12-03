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

/**
 * Before payment (owner, 2026-12-03): for a city that opts in (`rejectEmptyDays`, Budapest), the request's plan is built once on the
 * server from the already-validated answers, exactly as it will be built after payment.
 *
 *   - No valid plan (a day without any visit, or a generation error): refused before an order is created.
 *   - Budapest requests that need acceptance (8+ days, or dated trips touching 24-26 Dec / 31 Dec / 1 Jan; budapestPlanAcceptance.ts):
 *     the ACTUAL plan is judged day by day (judgeBudapestPlan). A failing day refuses the request before any order, with that day and a
 *     customer reason. An all-outdoor day that passes needs the customer's acknowledgment of its notice before payment (the browser's
 *     acknowledgment is consent to the notice only; the verdict itself is always the server's).
 *   - Every Budapest plan that passes is returned as `accepted`, to be stored against the request after the order exists
 *     (personalized_plan_accepted_plans) and delivered as is after payment, instead of a new build.
 *
 * Nothing is granted here. Other cities: no change (no extra build, nothing stored).
 */
export type PlanDayRefusal = { dayNumber: number; date: string | null; reason: BudapestRefusalReason };
export type PlanNotice = { kind: "outdoorDay"; dayNumber: number; date: string | null; indoorAlternative: boolean };
export type AcceptedPlan = { plan: V2Plan; answersHash: string; checkVersion: string; required: boolean };

export type PlanPreflightResult =
  | { ok: true; accepted: AcceptedPlan | null; notices: PlanNotice[] }
  | { ok: false; code: "plan_not_buildable" }
  | { ok: false; code: "plan_day_refused"; day: PlanDayRefusal }
  | { ok: false; code: "plan_notice_required"; notices: PlanNotice[] };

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

export async function preflightPersonalizedPlan(destinationId: string, answers: PersonalizedPlanAnswers, options: { acknowledgedNotices?: boolean } = {}): Promise<PlanPreflightResult> {
  if (!getCityPlannerModule(destinationId)?.rejectEmptyDays) return { ok: true, accepted: null, notices: [] };
  let plan: V2Plan;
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
    if (!generated.ok) return { ok: false, code: "plan_not_buildable" };
    plan = generated.data;
  } catch {
    return { ok: false, code: "plan_not_buildable" };
  }
  const required = acceptanceRequired(destinationId, answers);
  let notices: PlanNotice[] = [];
  if (required) {
    const verdict = judgeBudapestPlan(plan, { interests: answers.interests, surpriseMe: answers.surpriseMe });
    const failing = verdict.days.find((day) => !day.pass);
    if (failing) return { ok: false, code: "plan_day_refused", day: { dayNumber: failing.dayNumber, date: failing.date, reason: budapestRefusalReason(failing.failures) } };
    notices = verdict.notices.map((notice) => ({ kind: notice.kind, dayNumber: notice.dayNumber, date: notice.date, indoorAlternative: notice.indoorAlternative }));
    if (notices.length > 0 && options.acknowledgedNotices !== true) return { ok: false, code: "plan_notice_required", notices };
  }
  return { ok: true, accepted: { plan, answersHash: personalizedAnswersHash(destinationId, answers), checkVersion: BUDAPEST_ACCEPTANCE_VERSION, required }, notices };
}
