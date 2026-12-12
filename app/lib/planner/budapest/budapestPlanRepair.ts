import "server-only";

import type { V2Plan } from "../barcelonaV2Resolve";
import type { CityPlannerModule } from "../cityPlannerModule";
import { addAnywhere, addCandidates, applyPlanChange, applyPlanCustomizations, type AddRequest, type PlanCustomizations } from "../planCustomizations";
import { budapestPlaceRelevance } from "./budapestMetadata";
import { budapestPlaceStatusOn, judgeBudapestPlan, type BudapestPlanVerdict } from "./budapestPlanAcceptance";

/**
 * 2026-12-12 (owner: «لاقي حل للطلبات الي بنرفضو», then «بدي تلاقي حل»): most refused Budapest requests had a failing day while open places
 * that match the request were still unused in the trip. Before refusing, the check before payment repairs the failing days, one change at a
 * time, keeping a change only when the whole plan judges better (judgeBudapestPlan), in this order:
 *   1. add a place near the day's route, as the customer's «إضافة مكان» button would (addCandidates + applyPlanChange);
 *   2. add a matching place from anywhere in the city, never one this trip does not plan with (placesNotForTrip) (addAnywhere: the day's hours, fixed sessions and daylight still apply, up to
 *      WIDE_EXTRA_TRAVEL more minutes of transfers; the judge still caps the day at 90);
 *   3. swap: take out a stop of the day that does not match the request (relevance below 5) and add a matching place (1 or 2); a day
 *      failing on transfers, a long wait or the dark may also just lose a stop.
 * The result is the plan with those edits (applyPlanCustomizations), judged by the same judgeBudapestPlan; null when no plan passes.
 */
const MAX_CHANGES = 14;
const WIDE_EXTRA_TRAVEL = 60;
const WIDE_CANDIDATES_PER_DAY = 8;
const MATCH = 5;

type Score = [failingDays: number, failures: number, negativeActivityMinutes: number];
function score(verdict: BudapestPlanVerdict): Score {
  const failing = verdict.days.filter((day) => !day.pass);
  return [failing.length, failing.reduce((sum, day) => sum + day.failures.length, 0), -verdict.days.reduce((sum, day) => sum + day.activityMinutes, 0)];
}
function better(a: Score, b: Score): boolean {
  return a[0] < b[0] || (a[0] === b[0] && (a[1] < b[1] || (a[1] === b[1] && a[2] < b[2])));
}

type State = { customizations: PlanCustomizations; plan: V2Plan; verdict: BudapestPlanVerdict; score: Score };

export function repairBudapestPlan(city: CityPlannerModule, base: V2Plan, request: AddRequest): V2Plan | null {
  const judgeRequest = { interests: request.interests, surpriseMe: request.surpriseMe };
  const relevance = budapestPlaceRelevance(request.interests, request.surpriseMe);
  const evaluate = (customizations: PlanCustomizations): State => {
    const plan = applyPlanCustomizations(city, base, customizations);
    const verdict = judgeBudapestPlan(plan, judgeRequest);
    return { customizations, plan, verdict, score: score(verdict) };
  };
  // Never a place this trip does not plan with (held out, or for longer trips: placesNotForTrip, with every extra place allowed).
  const dates = base.days.map((d) => d.actualDate).filter((d): d is string => !!d);
  const notForTrip = city.placesNotForTrip?.(base.days.length, { relevance, surpriseMe: request.surpriseMe, withExtraPlaces: true, withBaths: true, dates: dates.length ? dates : null }) ?? new Set<string>();
  const usedIn = (plan: V2Plan) => new Set(plan.days.flatMap((d) => d.stops.map((s) => s.id)));
  // Matching places the trip does not use, open on that date, strongest match first.
  const wideCandidates = (state: State, date: string | null): string[] => {
    const used = usedIn(state.plan);
    return city.destinationConfig.plannerMetadata
      .map((m) => m.placeId)
      .filter((id) => !used.has(id) && !notForTrip.has(id) && relevance(id) >= MATCH && (!date || budapestPlaceStatusOn(id, date) === "open"))
      .sort((a, b) => relevance(b) - relevance(a) || a.localeCompare(b))
      .slice(0, WIDE_CANDIDATES_PER_DAY);
  };
  const additions = (state: State, dayNumber: number, date: string | null, customizations: PlanCustomizations): PlanCustomizations[] => [
    ...addCandidates(city, base, customizations, dayNumber, request).flatMap((id) => {
      const next = applyPlanChange(city, base, customizations, { kind: "add", dayNumber, placeId: id }, request);
      return next ? [next] : [];
    }),
    ...wideCandidates(state, date).flatMap((id) => {
      const next = addAnywhere(city, base, customizations, dayNumber, id, WIDE_EXTRA_TRAVEL);
      return next ? [next] : [];
    }),
  ];

  let state = evaluate({});
  for (let change = 0; change < MAX_CHANGES && !state.verdict.ok; change++) {
    let best: State | null = null;
    const consider = (next: PlanCustomizations) => {
      const trial = evaluate(next);
      if (better(trial.score, best ? best.score : state.score)) best = trial;
    };
    const failing = state.verdict.days.filter((d) => !d.pass);
    for (const day of failing) for (const next of additions(state, day.dayNumber, day.date, state.customizations)) consider(next);
    if (!best) {
      // Swap: a stop that does not match the request makes room for one that does. A day failing on transfers, a long wait or the
      // dark may also simply lose a stop (any stop), when the day still passes the rest.
      for (const day of failing) {
        const stops = state.plan.days.find((d) => d.dayNumber === day.dayNumber)?.stops ?? [];
        const routeProblem = day.failures.some((f) => f === "transfers" || f === "wait" || f === "afterDark");
        for (const stop of [...stops].sort((a, b) => relevance(a.id) - relevance(b.id))) {
          const removed = applyPlanChange(city, base, state.customizations, { kind: "remove", dayNumber: day.dayNumber, placeId: stop.id }, request);
          if (!removed) continue;
          if (routeProblem) consider(removed);
          if (relevance(stop.id) < MATCH) for (const next of additions(state, day.dayNumber, day.date, removed)) consider(next);
        }
      }
    }
    if (!best) break;
    state = best;
  }
  return state.verdict.ok ? state.plan : null;
}
