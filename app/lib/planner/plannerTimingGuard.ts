import { planningHoursOf, type HoursInfo, type Weekday } from "../hours";
import { buildBarcelonaDayTimeline, findCoveringInterval, MEAL_ASSUMED_DURATION_MINUTES, type DayTimeline, type MealType, type TimelineMealInput, type TimelineStopInput } from "./barcelonaV2Timeline";
import type { V2Day, V2Plan } from "./barcelonaV2Resolve";
import type { CityPlannerModule } from "./cityPlannerModule";
import type { GeneratedPlannerPlan } from "./plannerDayBuilder";
import type { PlannerRouteLeg } from "./plannerTransportTypes";
import { timelineLegBetween } from "./timelineLegs";

/**
 * Multi-city planner, cities that opt in (`timingGuard`): opening hours are a hard constraint on the FINAL plan.
 *
 * The timeline (barcelonaV2Timeline.ts) places each visit and meal at the first moment the day allows and, when a place
 * closes too early, only caps the displayed window at closing time. That keeps the times honest but can still produce a
 * visit that is cut short (e.g. a tower at 17:30-18:30 that closes at 18:00) or one that starts after the last entry.
 * This guard runs on the built plan (meals included), finds such days, tries every order of that day's stops (days have
 * at most 7) on a simulated timeline with the same meals, and keeps the order with the fewest violations, then the least
 * walking / transit time, then the fewest moved stops. The plan is then rebuilt with that order (meals re-chosen by the
 * normal rules) and checked again. A visit that still cannot fit gets a warning instead of a silent short slot.
 *
 * Checked only where it is verifiable: a fixed schedule (or a seasonal place's per-trip planning schedule) and a known
 * weekday -- or, in a plan without dates, a schedule that is the same every day.
 */

export const TIMING_WARNING_AR = "⚠️ الوقت ضيق: حسب ساعات العمل ممكن ما يكفي الوقت لهالزيارة قبل الإغلاق أو آخر دخول. ابدأ فيها بدري أو بدّل ترتيبها.";

export type TimingViolation = { dayNumber: number; kind: "stop" | "meal"; placeId: string; reason: "closed" | "past-closing" | "after-last-entry"; start: number; end: number };

const ALL_DAYS: Weekday[] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export function checkWindow(rawHours: HoursInfo | undefined, weekday: Weekday | null, start: number, end: number, fullDuration: number): TimingViolation["reason"] | null {
  const hours = planningHoursOf(rawHours);
  if (!hours || hours.type !== "fixed") return null;
  if (!weekday) {
    // A plan without dates can only be checked against a schedule that is the same every day.
    const days = ALL_DAYS.map((d) => JSON.stringify(hours.schedule[d] ?? []));
    if (days.some((d) => d !== days[0])) return null;
  }
  // Opt-in timetabled departures (hours.startsAtOpening): the visit must start EXACTLY at one departure and fit inside it. A start that is
  // not a published departure is "closed" (rejected), even if it lies inside an overlapping departure's interval.
  if (hours.startsAtOpening) {
    const ranges = hours.schedule[weekday ?? "monday"] ?? []; // no dates: every day is the same here (checked above)
    const exact = ranges.find((r) => toMinutes(r.open) === start);
    if (!exact) return "closed";
    const close = toMinutes(exact.close) <= start ? toMinutes(exact.close) + 1440 : toMinutes(exact.close);
    if (end - start < fullDuration || start + fullDuration > close) return "past-closing";
    if (hours.lastEntry && start > toMinutes(hours.lastEntry)) return "after-last-entry";
    return null;
  }
  const covering = findCoveringInterval(hours, weekday, start);
  if (!covering) return "closed";
  if (end - start < fullDuration || start + fullDuration > covering.close) return "past-closing";
  if (hours.lastEntry && start > toMinutes(hours.lastEntry)) return "after-last-entry";
  return null;
}

export function findTimingViolations(day: Pick<V2Day, "dayNumber" | "weekday" | "stops" | "mealStops" | "timeline">): TimingViolation[] {
  const weekday = day.weekday ?? null;
  const out: TimingViolation[] = [];
  if (!day.timeline) return out;
  const mealStops = day.mealStops ?? [];
  day.timeline.stops.forEach((window, index) => {
    const stop = day.stops[index];
    if (!stop) return;
    const reason = checkWindow(stop.hours, weekday, window.startMinutes, window.endMinutes, stop.visitDurationMinutes);
    if (reason) out.push({ dayNumber: day.dayNumber, kind: "stop", placeId: stop.id, reason, start: window.startMinutes, end: window.endMinutes });
  });
  for (const window of day.timeline.meals) {
    const meal = mealStops.find((m) => m.id === window.placeId);
    if (!meal) continue;
    const reason = checkWindow(meal.hours, weekday, window.startMinutes, window.endMinutes, MEAL_ASSUMED_DURATION_MINUTES[window.mealType as MealType]);
    if (reason) out.push({ dayNumber: day.dayNumber, kind: "meal", placeId: meal.id, reason, start: window.startMinutes, end: window.endMinutes });
  }
  return out;
}

/**
 * What is wrong with a day's schedule, as keys: a visit or meal outside the place's opening hours, cut short at closing or after
 * the last entry, one that starts before the previous one ends (overlap), or a day that runs past midnight (the clock then shows
 * 00:30 after 23:00). Used by the guard (order search and repair) and to check a customer's chosen start.
 */
export function scheduleProblems(day: Pick<V2Day, "dayNumber" | "weekday" | "stops" | "mealStops" | "timeline">): Set<string> {
  const problems = new Set<string>();
  for (const v of findTimingViolations(day)) problems.add(`${v.kind}:${v.placeId}`);
  const timeline = day.timeline;
  if (!timeline) return problems;
  // Sequence of the day: breakfast, stop 1, its meals, stop 2, its meals, ...
  const seq: { id: string; start: number; end: number }[] = [];
  timeline.meals.filter((m) => m.afterStopIndex === -1).forEach((m) => seq.push({ id: m.placeId, start: m.startMinutes, end: m.endMinutes }));
  timeline.stops.forEach((w, i) => {
    seq.push({ id: w.placeId, start: w.startMinutes, end: w.endMinutes });
    timeline.meals.filter((m) => m.afterStopIndex === i).forEach((m) => seq.push({ id: m.placeId, start: m.startMinutes, end: m.endMinutes }));
  });
  for (let i = 1; i < seq.length; i++) if (seq[i].start < seq[i - 1].end) problems.add(`order:${seq[i].id}`);
  // The clock shows 00:30 after 23:00 when a day runs past midnight, which reads as going back in time: not a valid day.
  for (const w of seq) if (w.end > 24 * 60) problems.add(`midnight:${w.id}`);
  return problems;
}

// Every order of n stops, built once per n (the arrays are only read): the guard and the label check ask for the same sizes again and again.
const PERMUTATIONS_OF = new Map<number, number[][]>();
function permutations(n: number): number[][] {
  const cached = PERMUTATIONS_OF.get(n);
  if (cached) return cached;
  const result: number[][] = [];
  const walk = (prefix: number[], rest: number[]) => {
    if (rest.length === 0) {
      result.push(prefix);
      return;
    }
    rest.forEach((value, i) => walk([...prefix, value], [...rest.slice(0, i), ...rest.slice(i + 1)]));
  };
  walk([], Array.from({ length: n }, (_, i) => i));
  PERMUTATIONS_OF.set(n, result);
  return result;
}

function legMinutes(leg: PlannerRouteLeg): number {
  const option = leg.options.find((o) => o.mode === leg.recommendedMode) ?? leg.options[0];
  return option ? option.durationMinutesMax : 0;
}

function simulate(city: CityPlannerModule, day: V2Day, order: number[], month: number | null): { timeline: DayTimeline; legs: PlannerRouteLeg[] } {
  const stops: TimelineStopInput[] = order.map((i) => {
    const stop = day.stops[i];
    const meta = city.metadataById(stop.id);
    return { placeId: stop.id, visitDurationMinutes: stop.visitDurationMinutes, hours: stop.hours, preferredTime: meta?.preferredTime ?? "anytime", arrivalBufferMinutes: stop.visitMode === "outside" ? undefined : meta?.arrivalBufferMinutes, approachMarginMinutes: meta?.approachMarginMinutes, lateStartForDeparture: meta?.lateStartForDeparture, lunchInside: meta?.lunchInside, showWindow: meta?.showWindow };
  });
  const legs: PlannerRouteLeg[] = [];
  for (let i = 0; i < order.length - 1; i++) legs.push(city.routeLeg(day.stops[order[i]].id, day.stops[order[i + 1]].id));
  const meals: TimelineMealInput[] = (day.mealStops ?? []).map((meal) => ({ placeId: meal.id, mealType: meal.mealType, afterStopIndex: meal.afterStopIndex, hours: meal.hours, ...(meal.optional ? { optional: true } : {}), ...(meal.earliestStart !== undefined ? { earliestStart: meal.earliestStart } : {}) }));
  const floor = day.actualDate ? (city.dayStartFloor?.(day.actualDate)?.minutes ?? null) : null;
  return { timeline: buildBarcelonaDayTimeline(stops, legs, meals, day.weekday ?? null, month, null, timelineLegBetween(city), floor), legs };
}

/** Schedule problems as a cost: a flagship stop that cannot fit weighs as much as ten smaller problems. */
function problemWeight(problems: ReadonlySet<string>, flagships: ReadonlySet<string>): number {
  let sum = 0;
  for (const key of problems) sum += key.startsWith("stop:") && flagships.has(key.slice(5)) ? 10 : 1;
  return sum;
}

type Ranked = { violations: number; lateLunch: number; hops: number; unresolved: number; travel: number; moved: number };

/** A lunch that starts at 15:00 or later counts against an order (the day is otherwise valid, but lunch is not a late snack). */
const LATE_LUNCH_MINUTES = 15 * 60;

/**
 * Fewer violations first, then no lunch from 15:00 on, then fewer hops between non-neighbouring areas, then fewer legs with no transport data (an unresolved leg
 * counts as 0 minutes of travel, which must not make it look cheaper), then less travel, then fewer moved stops.
 */
function isBetter(a: Ranked, b: Ranked): boolean {
  if (a.violations !== b.violations) return a.violations < b.violations;
  if (a.lateLunch !== b.lateLunch) return a.lateLunch < b.lateLunch;
  if (a.hops !== b.hops) return a.hops < b.hops;
  if (a.unresolved !== b.unresolved) return a.unresolved < b.unresolved;
  if (a.travel !== b.travel) return a.travel < b.travel;
  return a.moved < b.moved;
}

function bestOrderForDay(city: CityPlannerModule, day: V2Day): number[] | null {
  const n = day.stops.length;
  if (n < 2 || n > 7) return null;
  const month = day.actualDate ? Number(day.actualDate.slice(5, 7)) : null;
  const compatibility = city.destinationConfig.dayBuilderConfig.clusterCompatibility as Record<string, Record<string, unknown> | undefined>;
  const clusterOf = (index: number) => city.metadataById(day.stops[index].id)?.cluster ?? "";
  // A hop between areas that are not neighbours (the same rule the day builder uses) counts against an order.
  const hopsOf = (order: number[]) => order.slice(0, -1).filter((value, k) => { const a = clusterOf(value), b = clusterOf(order[k + 1]); return a !== b && !compatibility[a]?.[b] && !compatibility[b]?.[a]; }).length;
  let best: (Ranked & { order: number[] }) | null = null;
  for (const order of permutations(n)) {
    const { timeline, legs } = simulate(city, day, order, month);
    const simulatedDay = { ...day, stops: order.map((i) => day.stops[i]), timeline };
    // A flagship that cannot fit weighs as much as ten smaller stops: better to lose a small stop than cut the castle short.
    const flagships = new Set(city.compositionProtectedPlaceIds ?? []);
    const violations = problemWeight(scheduleProblems(simulatedDay), flagships);
    const travel = legs.reduce((sum, leg) => sum + legMinutes(leg), 0);
    const moved = order.filter((value, index) => value !== index).length;
    const hops = hopsOf(order);
    const unresolved = legs.filter((leg) => leg.sourceStatus === "unresolved").length;
    const lunchStart = timeline.meals.find((m) => m.mealType === "lunch")?.startMinutes;
    // Cities that place lunch from the real timeline (mealLegsInTimeline) already choose it by the clock: not counted for them.
    const lateLunch = !city.mealLegsInTimeline && lunchStart !== undefined && lunchStart >= LATE_LUNCH_MINUTES ? 1 : 0;
    const candidate = { order, violations, lateLunch, hops, unresolved, travel, moved };
    if (!best || isBetter(candidate, best)) best = candidate;
  }
  if (!best) return null;
  const currentFlagships = new Set(city.compositionProtectedPlaceIds ?? []);
  const current = problemWeight(scheduleProblems(day), currentFlagships);
  if (best.violations >= current) return null;
  return best.order;
}

/**
 * Applies the guard. `build` turns a (re-ordered) engine plan into the final V2 plan with the normal presentation /
 * resolve steps; it is called again only when a day actually changes.
 */
type TimingGuardParams = {
  city: CityPlannerModule;
  plan: GeneratedPlannerPlan;
  legsByDay: PlannerRouteLeg[][];
  data: V2Plan;
  build: (plan: GeneratedPlannerPlan, legsByDay: PlannerRouteLeg[][], mealExclusionsByDay?: Readonly<Record<number, readonly string[]>>) => V2Plan;
};
export function applyTimingGuard(params: TimingGuardParams): V2Plan {
  if (!params.city.timingGuardKeepOrderForMealProblems) return runTimingGuard(params, false);
  // Opt-in: a day whose only problems are meals keeps its order and gets another restaurant; that result is used only when it keeps
  // at least as many scheduled visits on every day as the usual repair (found 2026-12-01: keeping the order could push a later visit
  // past its closing, and the last step then drops it).
  const kept = { used: false };
  const keepOrder = runTimingGuard(params, true, kept);
  if (!kept.used) return keepOrder;
  const usual = runTimingGuard(params, false);
  return keepOrder.days.every((day, i) => day.stops.length >= (usual.days[i]?.stops.length ?? 0)) ? keepOrder : usual;
}

function runTimingGuard(params: TimingGuardParams, keepOrderForMealProblems: boolean, kept?: { used: boolean }): V2Plan {
  const { city, build } = params;
  let plan = params.plan;
  let legsByDay = params.legsByDay;
  let data = params.data;
  const mealExclusions: Record<number, string[]> = {};

  for (let round = 0; round < 3; round++) {
    let changed = false;
    const days = plan.days.map((day, index) => {
      const v2Day = data.days[index];
      if (!v2Day || scheduleProblems(v2Day).size === 0) return day;
      // Opt-in: meal-only problems are left to the meal step below (another restaurant), the day's order stays.
      if (keepOrderForMealProblems && [...scheduleProblems(v2Day)].every((p) => p.startsWith("meal:"))) {
        if (kept) kept.used = true;
        return day;
      }
      const order = bestOrderForDay(city, v2Day);
      if (!order) return day;
      changed = true;
      const stops = order.map((i) => day.stops[i]);
      const reordered = { ...day, stops };
      const legs: PlannerRouteLeg[] = city.buildDayRouteLegs
        ? city.buildDayRouteLegs(reordered)
        : stops.slice(0, -1).map((stop, i) => city.routeLeg(stop.placeId, stops[i + 1].placeId));
      legsByDay = legsByDay.map((dayLegs, d) => (d === index ? legs : dayLegs));
      return reordered;
    });
    if (!changed) break;
    plan = { ...plan, days };
    data = build(plan, legsByDay, mealExclusions);
  }

  // A meal that still runs past closing (e.g. dinner starting late) -> that restaurant is excluded for that day and the
  // meals are chosen again by the normal rules.
  for (let round = 0; round < 3; round++) {
    let added = false;
    for (const day of data.days) {
      for (const violation of findTimingViolations(day).filter((v) => v.kind === "meal")) {
        const list = (mealExclusions[day.dayNumber] ??= []);
        if (!list.includes(violation.placeId)) {
          list.push(violation.placeId);
          added = true;
        }
      }
    }
    if (!added) break;
    data = build(plan, legsByDay, mealExclusions);
  }

  // Cities with `mealLegsInTimeline`: a stop that still runs past closing or starts after the last entry is not kept as a cut-short
  // visit. It leaves the day and becomes that day's optional suggestion ("if there is time left"), and the day is rebuilt. Never
  // the city's protected flagships, and never a day's only stop.
  if (city.mealLegsInTimeline) {
    const isOpenThatDay = (day: V2Day, placeId: string): boolean => {
      const hours = planningHoursOf(day.stops.find((s) => s.id === placeId)?.hours);
      if (!hours || hours.type !== "fixed") return false;
      const weekday = day.weekday ?? "monday";
      return (hours.schedule[weekday] ?? []).length > 0;
    };
    const protectedIds = new Set(city.compositionProtectedPlaceIds ?? []);
    // The reason a dropped stop shows: "closing" only when ITS OWN hours / last entry keep it out, i.e. in no order of the day's stops
    // (the real meals stay where they are, as in the order search above) does it fit them. When it fits in some order, the day is what
    // cannot hold it (another stop would break its hours instead, or the day runs too long): "full". Days of more than 7 stops are not
    // searched (that is the guard's own limit) and keep "closing".
    const closesInEveryOrder = (v2Day: V2Day, placeId: string): boolean => {
      const n = v2Day.stops.length;
      if (n < 2 || n > 7) return true;
      const month = v2Day.actualDate ? Number(v2Day.actualDate.slice(5, 7)) : null;
      for (const order of permutations(n)) {
        const { timeline } = simulate(city, v2Day, order, month);
        const simulated = { ...v2Day, stops: order.map((i) => v2Day.stops[i]), timeline };
        if (!findTimingViolations(simulated).some((v) => v.kind === "stop" && v.placeId === placeId)) return false;
      }
      return true;
    };
    // Repeated (at most 3 rounds): dropping a stop re-chooses the meals, which can move a later stop past closing.
    for (let dropRound = 0; dropRound < 3; dropRound++) {
    let dropped = false;
    const days = plan.days.map((day, index) => {
      const v2Day = data.days[index];
      if (!v2Day) return day;
      const late = findTimingViolations(v2Day)
        // "closed" here also covers a visit pushed to the closing minute (no time left); a place really closed that weekday is
        // left to the date repair and keeps its warning.
        .filter((v) => v.kind === "stop" && !protectedIds.has(v.placeId) && (v.reason !== "closed" || isOpenThatDay(v2Day, v.placeId)))
        .map((v) => v.placeId);
      const remove = late.filter((id) => day.stops.length - late.length >= 1 || id !== day.stops[0]?.placeId).slice(0, Math.max(0, day.stops.length - 1));
      if (remove.length === 0) return day;
      dropped = true;
      const removedMinutes = remove.reduce((sum, id) => sum + (v2Day.stops.find((s) => s.id === id)?.visitDurationMinutes ?? 0), 0);
      return {
        ...day,
        stops: day.stops.filter((s) => !remove.includes(s.placeId)),
        totalVisitMinutes: Math.max(0, day.totalVisitMinutes - removedMinutes),
        optionalPlaceIds: [...(day.optionalPlaceIds ?? []), ...remove.filter((id) => !(day.optionalPlaceIds ?? []).includes(id))],
        // The real reason (see closesInEveryOrder): its own hours, or the day that cannot hold it.
        optionalReasons: { ...day.optionalReasons, ...Object.fromEntries(remove.map((id) => [id, closesInEveryOrder(v2Day, id) ? ("closing" as const) : ("full" as const)])) },
      };
    });
    if (dropped) {
      plan = { ...plan, days };
      legsByDay = days.map((day) => (city.buildDayRouteLegs ? city.buildDayRouteLegs(day) : day.stops.slice(0, -1).map((stop, i) => city.routeLeg(stop.placeId, day.stops[i + 1].placeId))));
      data = build(plan, legsByDay, mealExclusions);
    }
    if (!dropped) break;
    }
  }

  // Every city with the guard: a day whose evening still runs too late after the re-order and the restaurant swap (a meal past its
  // restaurant's closing, or the day past midnight) loses its LAST visit, which becomes that day's optional suggestion, and the day
  // is rebuilt (at most 3 rounds). Never a protected flagship, never a day's only stop. Days without such a problem are untouched.
  for (let lateRound = 0; lateRound < 3; lateRound++) {
    const protectedIds = new Set(city.compositionProtectedPlaceIds ?? []);
    let dropped = false;
    const days = plan.days.map((day, index) => {
      const v2Day = data.days[index];
      if (!v2Day || day.stops.length < 2) return day;
      const lateEvening = [...scheduleProblems(v2Day)].some((key) => key.startsWith("midnight:") || key.startsWith("meal:"));
      if (!lateEvening) return day;
      const last = [...day.stops].reverse().find((stop) => !protectedIds.has(stop.placeId));
      if (!last) return day;
      dropped = true;
      const removedMinutes = v2Day.stops.find((s) => s.id === last.placeId)?.visitDurationMinutes ?? 0;
      return {
        ...day,
        stops: day.stops.filter((s) => s.placeId !== last.placeId),
        totalVisitMinutes: Math.max(0, day.totalVisitMinutes - removedMinutes),
        optionalPlaceIds: [...(day.optionalPlaceIds ?? []).filter((id) => id !== last.placeId), last.placeId],
      };
    });
    if (!dropped) break;
    plan = { ...plan, days };
    legsByDay = days.map((day) => (city.buildDayRouteLegs ? city.buildDayRouteLegs(day) : day.stops.slice(0, -1).map((stop, i) => city.routeLeg(stop.placeId, day.stops[i + 1].placeId))));
    data = build(plan, legsByDay, mealExclusions);
  }

  // Whatever still cannot fit is said plainly on the stop (meals are re-chosen by the normal hours rules and are only reported).
  const days = data.days.map((day) => {
    const stopViolations = findTimingViolations(day).filter((v) => v.kind === "stop");
    if (stopViolations.length === 0) return day;
    const ids = new Set(stopViolations.map((v) => v.placeId));
    return {
      ...day,
      stops: day.stops.map((stop) => (ids.has(stop.id) && !stop.warnings.some((w) => w.textAr === TIMING_WARNING_AR) ? { ...stop, warnings: [...stop.warnings, { textAr: TIMING_WARNING_AR }] } : stop)),
    };
  });
  return { ...data, days };
}
