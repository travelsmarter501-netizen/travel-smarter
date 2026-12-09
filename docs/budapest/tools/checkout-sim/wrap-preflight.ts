/* eslint-disable */
// The real preflight, with each call logged (the checkout simulation checks that the check runs before the order).
import { log } from "./log.mjs";
import * as real from "../../../../app/lib/planner/planPreflight";
export const personalizedAnswersHash = real.personalizedAnswersHash, withTripLength = real.withTripLength, suggestedPlanLength = real.suggestedPlanLength;
export async function preflightPersonalizedPlan(destinationId: string, answers: any, options?: any) {
  const r: any = await real.preflightPersonalizedPlan(destinationId, answers, options);
  log.push(["preflight", destinationId, answers.days, options?.judgeAsAlternative ? "alt" : "direct", r.ok ? (r.accepted?.required ? "judged-pass" : "not-judged") : r.code]);
  return r;
}
