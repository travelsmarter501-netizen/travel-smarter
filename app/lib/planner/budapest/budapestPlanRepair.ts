import "server-only";

import type { V2Plan } from "../barcelonaV2Resolve";
import type { CityPlannerModule } from "../cityPlannerModule";
import { addCandidates, applyPlanChange, applyPlanCustomizations, type AddRequest, type PlanCustomizations } from "../planCustomizations";
import { judgeBudapestPlan, type BudapestPlanVerdict } from "./budapestPlanAcceptance";

/**
 * 2026-12-12 (owner: «لاقي حل للطلبات الي بنرفضو»): most refused Budapest requests had a failing day while open places that match the
 * request were still unused in the trip (105 of 114 short days in the 397-request sweep). Before refusing, the check before payment fills
 * the failing days with the same logic as the customer's «إضافة مكان» button (addCandidates + applyPlanChange: near the day's route, a
 * valid time that date, the interests first), one place at a time, keeping an addition only when the whole plan judges better. The result
 * is the plan with those additions (applyPlanCustomizations), judged by the same judgeBudapestPlan; null when no plan passes.
 */
const MAX_ADDITIONS = 12;

type Score = [failingDays: number, failures: number, negativeActivityMinutes: number];
function score(verdict: BudapestPlanVerdict): Score {
  const failing = verdict.days.filter((day) => !day.pass);
  return [failing.length, failing.reduce((sum, day) => sum + day.failures.length, 0), -verdict.days.reduce((sum, day) => sum + day.activityMinutes, 0)];
}
function better(a: Score, b: Score): boolean {
  return a[0] < b[0] || (a[0] === b[0] && (a[1] < b[1] || (a[1] === b[1] && a[2] < b[2])));
}

export function repairBudapestPlan(city: CityPlannerModule, base: V2Plan, request: AddRequest): V2Plan | null {
  const judgeRequest = { interests: request.interests, surpriseMe: request.surpriseMe };
  let customizations: PlanCustomizations = {};
  let plan = base;
  let verdict = judgeBudapestPlan(plan, judgeRequest);
  let current = score(verdict);
  for (let round = 0; round < MAX_ADDITIONS && !verdict.ok; round++) {
    let best: { next: PlanCustomizations; plan: V2Plan; verdict: BudapestPlanVerdict; score: Score } | null = null;
    for (const day of verdict.days.filter((d) => !d.pass)) {
      for (const placeId of addCandidates(city, base, customizations, day.dayNumber, request)) {
        const next = applyPlanChange(city, base, customizations, { kind: "add", dayNumber: day.dayNumber, placeId }, request);
        if (!next) continue;
        const trial = applyPlanCustomizations(city, base, next);
        const trialVerdict = judgeBudapestPlan(trial, judgeRequest);
        const trialScore = score(trialVerdict);
        if (better(trialScore, best ? best.score : current)) best = { next, plan: trial, verdict: trialVerdict, score: trialScore };
      }
    }
    if (!best) break;
    ({ next: customizations, plan, verdict, score: current } = best);
  }
  return verdict.ok ? plan : null;
}
