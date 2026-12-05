import { planningHoursOf, type HoursInfo, type Weekday } from "../hours";
import { buildBarcelonaDayTimeline, findCoveringInterval, lunchPlacementFromTimeline, MEAL_ASSUMED_DURATION_MINUTES, type DayTimeline, type MealType, type TimelineMealInput, type TimelineStopInput } from "./barcelonaV2Timeline";
import type { V2Day, V2Plan } from "./barcelonaV2Resolve";
import type { CityPlannerModule } from "./cityPlannerModule";
import type { GeneratedPlannerPlan, PlannerDay, PlannerDayStop } from "./plannerDayBuilder";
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

function simulate(city: CityPlannerModule, day: V2Day, order: number[], month: number | null, ignoreStopHours = false): { timeline: DayTimeline; legs: PlannerRouteLeg[] } {
  const stops: TimelineStopInput[] = order.map((i) => {
    const stop = day.stops[i];
    const meta = city.metadataById(stop.id);
    // ignoreStopHours (guardDayRepair only): the same day as if every place were open, to measure how long the real day WAITS.
    return { placeId: stop.id, visitDurationMinutes: stop.visitDurationMinutes, hours: ignoreStopHours ? undefined : stop.hours, preferredTime:meta?.preferredTime ?? "anytime", arrivalBufferMinutes: stop.visitMode === "outside" ? undefined : meta?.arrivalBufferMinutes, approachMarginMinutes: meta?.approachMarginMinutes, lateStartForDeparture: meta?.lateStartForDeparture, lunchInside: meta?.lunchInside, showWindow: meta?.showWindow };
  });
  const legs: PlannerRouteLeg[] = [];
  for (let i = 0; i < order.length - 1; i++) legs.push(city.routeLeg(day.stops[order[i]].id, day.stops[order[i + 1]].id));
  // Cities with mealStops.lunchFromTimeline: a lunch placed by the clock is placed by the clock again for this order (as the rebuild does).
  const floor = day.actualDate ? (city.dayStartFloor?.(day.actualDate)?.minutes ?? null) : null;
  const byClock = city.mealStops.lunchFromTimeline && (day.mealStops ?? []).some((meal) => meal.mealType === "lunch" && meal.placedByClock);
  const breakfast = byClock ? (day.mealStops ?? []).find((meal) => meal.mealType === "breakfast") : undefined;
  const lunchAt = byClock ? lunchPlacementFromTimeline(stops, legs, day.weekday ?? null, month, breakfast ? { placeId: breakfast.id, hours: breakfast.hours } : false, null, timelineLegBetween(city), false, floor)?.afterIndex : undefined;
  const meals: TimelineMealInput[] = (day.mealStops ?? []).map((meal) => ({ placeId: meal.id, mealType: meal.mealType, afterStopIndex: lunchAt !== undefined && meal.mealType === "lunch" ? lunchAt : meal.afterStopIndex, hours: meal.hours, ...(meal.optional ? { optional: true } : {}), ...(meal.earliestStart !== undefined ? { earliestStart: meal.earliestStart } : {}), ...(meal.alignToFirstStop ? { alignToFirstStop: true } : {}) }));
  return { timeline: buildBarcelonaDayTimeline(stops, legs, meals, day.weekday ?? null, month, null, timelineLegBetween(city), floor), legs };
}

/** Schedule problems as a cost: a flagship stop that cannot fit weighs as much as ten smaller problems. */
function problemWeight(problems: ReadonlySet<string>, flagships: ReadonlySet<string>): number {
  let sum = 0;
  for (const key of problems) sum += key.startsWith("stop:") && flagships.has(key.slice(5)) ? 10 : 1;
  return sum;
}

type Ranked = { violations: number; lateLunch: number; hops: number; dark: number; end: number; unresolved: number; travel: number; moved: number };

/** A lunch that starts at 15:00 or later counts against an order (the day is otherwise valid, but lunch is not a late snack). */
const LATE_LUNCH_MINUTES = 15 * 60;

/**
 * Fewer violations first, then no lunch from 15:00 on, then fewer hops between non-neighbouring areas, then (guardDayRepair only; 0
 * otherwise) fewer minutes of daylight visits after dark, then an earlier end of the last visit (waiting and travel), then fewer legs
 * with no transport data (an unresolved leg counts as 0 minutes of travel, which must not make it look cheaper), then less travel, then
 * fewer moved stops.
 */
function isBetter(a: Ranked, b: Ranked): boolean {
  if (a.violations !== b.violations) return a.violations < b.violations;
  if (a.lateLunch !== b.lateLunch) return a.lateLunch < b.lateLunch;
  if (a.hops !== b.hops) return a.hops < b.hops;
  if (a.dark !== b.dark) return a.dark < b.dark;
  if (a.end !== b.end) return a.end < b.end;
  if (a.unresolved !== b.unresolved) return a.unresolved < b.unresolved;
  if (a.travel !== b.travel) return a.travel < b.travel;
  return a.moved < b.moved;
}

/** guardDayRepair: minutes are compared in steps of this size, so a few minutes of rounding never decide an order. */
const REPAIR_STEP_MINUTES = 15;
/** guardDayRepair: a day without a violation changes its order only for at least this much less waiting (end of the last visit)... */
const REPAIR_MIN_EARLIER_END = 30;
/** ...or at least this many fewer minutes of daylight visits after dark. */
const REPAIR_MIN_LESS_DARK = 15;

/** Ranks one order of a day's stops (see isBetter); `dark` and `end` are 0 for cities without guardDayRepair. */
function rankOrder(city: CityPlannerModule, day: V2Day, order: number[], month: number | null): Ranked & { order: number[]; problems: Set<string>; timeline: DayTimeline } {
  const compatibility = city.destinationConfig.dayBuilderConfig.clusterCompatibility as Record<string, Record<string, unknown> | undefined>;
  const clusterOf = (index: number) => city.metadataById(day.stops[index].id)?.cluster ?? "";
  const { timeline, legs } = simulate(city, day, order, month);
  const simulatedDay = { ...day, stops: order.map((i) => day.stops[i]), timeline };
  // A flagship that cannot fit weighs as much as ten smaller stops: better to lose a small stop than cut the castle short.
  const flagships = new Set(city.compositionProtectedPlaceIds ?? []);
  const problems = scheduleProblems(simulatedDay);
  const violations = problemWeight(problems, flagships);
  const travel = legs.reduce((sum, leg) => sum + legMinutes(leg), 0);
  const moved = order.filter((value, index) => value !== index).length;
  // A hop between areas that are not neighbours (the same rule the day builder uses) counts against an order.
  const hops = order.slice(0, -1).filter((value, k) => { const a = clusterOf(value), b = clusterOf(order[k + 1]); return a !== b && !compatibility[a]?.[b] && !compatibility[b]?.[a]; }).length;
  const unresolved = legs.filter((leg) => leg.sourceStatus === "unresolved").length;
  const lunchStart = timeline.meals.find((m) => m.mealType === "lunch")?.startMinutes;
  // Cities that place lunch from the real timeline (mealLegsInTimeline) already choose it by the clock: not counted for them.
  const lateLunch = !city.mealLegsInTimeline && lunchStart !== undefined && lunchStart >= LATE_LUNCH_MINUTES ? 1 : 0;
  const repair = city.guardDayRepair;
  const step = (minutes: number) => Math.round(minutes / REPAIR_STEP_MINUTES);
  const dark = repair?.daylightLateMinutes ? step(timeline.stops.reduce((sum, w) => sum + repair.daylightLateMinutes!(w.placeId, w.endMinutes, month), 0)) : 0;
  const end = repair ? step(Math.max(0, ...timeline.stops.map((w) => w.endMinutes))) : 0;
  return { order, problems, timeline, violations, lateLunch, hops, dark, end, unresolved, travel, moved };
}

/** guardDayRepair: how many orders of a day are tried when the rebuild undoes one (the next best order is tried after an undo). */
const REORDER_TRIES = 3;

function bestOrderForDay(city: CityPlannerModule, day: V2Day, tried?: ReadonlySet<string>): number[] | null {
  const n = day.stops.length;
  if (n < 2 || n > 7) return null;
  const month = day.actualDate ? Number(day.actualDate.slice(5, 7)) : null;
  let best: Ranked & { order: number[] } | null = null;
  for (const order of permutations(n)) {
    if (tried?.has(order.join(","))) continue;
    const candidate = rankOrder(city, day, order, month);
    if (!best || isBetter(candidate, best)) best = candidate;
  }
  if (!best) return null;
  const currentFlagships = new Set(city.compositionProtectedPlaceIds ?? []);
  const current = problemWeight(scheduleProblems(day), currentFlagships);
  if (best.violations < current) return best.order;
  if (!city.guardDayRepair || best.violations > current) return null;
  // guardDayRepair: as many problems as now (usually none), but clearly less waiting or fewer daylight visits after dark.
  const now = rankOrder(city, day, permutations(n)[0], month);
  if (best.lateLunch > now.lateLunch || best.hops > now.hops) return null;
  const lessDark = (now.dark - best.dark) * REPAIR_STEP_MINUTES >= REPAIR_MIN_LESS_DARK;
  const earlier = best.dark <= now.dark && (now.end - best.end) * REPAIR_STEP_MINUTES >= REPAIR_MIN_EARLIER_END;
  return lessDark || earlier ? best.order : null;
}

/**
 * guardDayRepair: is this day worth an order search although it has no problem? Only when it waits (the last visit ends at least
 * REPAIR_MIN_EARLIER_END later than it would if every place were open: an empty morning, a gap before an opening) or has a daylight
 * visit after dark. Everything else keeps its order untouched.
 */
function worthRepairing(city: CityPlannerModule, day: V2Day): boolean {
  const n = day.stops.length;
  if (!city.guardDayRepair || n < 2 || n > 7) return false;
  const month = day.actualDate ? Number(day.actualDate.slice(5, 7)) : null;
  const identity = permutations(n)[0];
  const real = rankOrder(city, day, identity, month);
  if (real.dark > 0) return true;
  const open = simulate(city, day, identity, month, true).timeline;
  const openEnd = Math.max(0, ...open.stops.map((w) => w.endMinutes));
  return real.end * REPAIR_STEP_MINUTES - openEnd >= REPAIR_MIN_EARLIER_END;
}

/** A copy of the day with these stops (meals after a stop that no longer exists move to the new last stop). */
function withStops(day: V2Day, stops: V2Day["stops"]): V2Day {
  const last = stops.length - 1;
  return { ...day, stops, mealStops: (day.mealStops ?? []).map((m) => (m.afterStopIndex > last ? { ...m, afterStopIndex: last } : m)) };
}

/** guardDayRepair: the best order of these stops with no problem at all (meals, midnight included), or null. */
function bestCleanOrder(city: CityPlannerModule, day: V2Day): (Ranked & { order: number[] }) | null {
  const n = day.stops.length;
  if (n < 1 || n > 7) return null;
  const month = day.actualDate ? Number(day.actualDate.slice(5, 7)) : null;
  let best: (Ranked & { order: number[] }) | null = null;
  for (const order of permutations(n)) {
    const candidate = rankOrder(city, day, order, month);
    if (candidate.problems.size === 0 && (!best || isBetter(candidate, best))) best = candidate;
  }
  return best;
}

/**
 * guardDayRepair, a day with stops that do not fit: the single stops whose removal leaves the rest with no problem in the simulation,
 * best first: the most visit time kept (a 35-minute garden goes before a 3-hour museum), then the better order. Never a protected
 * flagship. Each comes with the order of the rest, as indices of the ORIGINAL day's stops. Empty when no single removal makes the
 * day clean (the guard's usual rule then applies).
 */
function singleRemovals(city: CityPlannerModule, day: V2Day, protectedIds: ReadonlySet<string>): { removeIndex: number; order: number[] }[] {
  const n = day.stops.length;
  if (n < 2 || n > 7) return [];
  const found: { removeIndex: number; order: number[]; kept: number; rank: Ranked }[] = [];
  for (const [k, stop] of day.stops.entries()) {
    if (protectedIds.has(stop.id)) continue;
    const rest = day.stops.filter((_, i) => i !== k);
    const clean = bestCleanOrder(city, withStops(day, rest));
    if (!clean) continue;
    const original = rest.map((s) => day.stops.indexOf(s));
    found.push({ removeIndex: k, order: clean.order.map((i) => original[i]), kept: rest.reduce((sum, s) => sum + s.visitDurationMinutes, 0), rank: clean });
  }
  found.sort((a, b) => b.kept - a.kept || (isBetter(a.rank, b.rank) ? -1 : isBetter(b.rank, a.rank) ? 1 : 0));
  return found.map(({ removeIndex, order }) => ({ removeIndex, order }));
}

/** guardDayRepair: does some position of this day (its other stops kept in order) really fit the stop within its hours? */
function hasRealSlot(city: CityPlannerModule, day: V2Day, stop: V2Day["stops"][number]): boolean {
  const n = day.stops.length;
  const month = day.actualDate ? Number(day.actualDate.slice(5, 7)) : null;
  const trial = withStops(day, [...day.stops, stop]);
  for (let position = 0; position <= n; position++) {
    const order = [...Array.from({ length: n }, (_, i) => i).slice(0, position), n, ...Array.from({ length: n }, (_, i) => i).slice(position)];
    const { timeline } = simulate(city, trial, order, month);
    const simulated = { ...trial, stops: order.map((i) => trial.stops[i]), timeline };
    if (findTimingViolations(simulated).filter((v) => v.kind === "stop").length === 0) return true;
  }
  return false;
}

/** The route legs of every day, as the guard builds them after a change. */
function routeLegsOf(city: CityPlannerModule, days: readonly PlannerDay[]): PlannerRouteLeg[][] {
  return days.map((day) => (city.buildDayRouteLegs ? city.buildDayRouteLegs(day) : day.stops.slice(0, -1).map((stop, i) => city.routeLeg(stop.placeId, day.stops[i + 1].placeId))));
}

/** guardDayRepair: how many single removals (clean in the simulation) are tried on a day before the usual rule. */
const REMOVAL_TRIES = 3;

/** guardDayRepair with mealStops.lunchFromTimeline: a day's visits may end this late (or as late as they end without the lunch). */
const LUNCH_ROOM_LATEST_END = 20 * 60;

/**
 * guardDayRepair with mealStops.lunchFromTimeline: a lunch placed by the clock does not stretch the day. When the day's last visit ends
 * after max(20:00, the same day's end without that lunch), the stop whose removal keeps the most visit time while the day ends by then,
 * with no schedule problem, leaves it (it then goes to another day or becomes optional only where it fits, as any removed stop). Never a
 * protected flagship. null = the lunch does not stretch the day, or no single removal is enough (the day is left as it is).
 */
function lunchRoomRemoval(city: CityPlannerModule, day: V2Day, protectedIds: ReadonlySet<string>): string | null {
  if (!city.mealStops.lunchFromTimeline || !day.timeline || day.stops.length < 2) return null;
  const lunch = (day.mealStops ?? []).find((meal) => meal.mealType === "lunch" && meal.placedByClock);
  if (!lunch) return null;
  const month = day.actualDate ? Number(day.actualDate.slice(5, 7)) : null;
  const lastEnd = (timeline: DayTimeline) => Math.max(0, ...timeline.stops.map((w) => w.endMinutes));
  const identity = (n: number) => Array.from({ length: n }, (_, i) => i);
  const withoutLunch: V2Day = { ...day, mealStops: (day.mealStops ?? []).filter((meal) => meal !== lunch) };
  const limit = Math.max(LUNCH_ROOM_LATEST_END, lastEnd(simulate(city, withoutLunch, identity(day.stops.length), month).timeline));
  if (lastEnd(day.timeline) <= limit) return null;
  let best: { id: string; kept: number } | null = null;
  for (const [k, stop] of day.stops.entries()) {
    if (protectedIds.has(stop.id)) continue;
    const rest = day.stops.filter((_, i) => i !== k);
    // The lunch stays after the same visit (after the one before it when that visit is the one removed); the rebuild places it again.
    const trial: V2Day = { ...day, stops: rest, mealStops: (day.mealStops ?? []).map((meal) => (meal.afterStopIndex === -1 ? meal : { ...meal, afterStopIndex: meal === lunch ? Math.max(0, meal.afterStopIndex - (k <= meal.afterStopIndex ? 1 : 0)) : rest.length - 1 })) };
    const { timeline } = simulate(city, trial, identity(rest.length), month);
    if (lastEnd(timeline) > limit || scheduleProblems({ ...trial, timeline }).size > 0) continue;
    const kept = rest.reduce((sum, s) => sum + s.visitDurationMinutes, 0);
    if (!best || kept > best.kept) best = { id: stop.id, kept };
  }
  return best?.id ?? null;
}

/** guardDayRepair: a day's load (visits + travel + an hour for lunch) may not pass this, the same 7 hours as the day balance. */
const REHOME_MAX_DAY_MINUTES = 420;
const REHOME_LUNCH_MINUTES = 60;

/** guardDayRepair: a stop moved to another day, kept so that the move can be undone if that day gets a problem once rebuilt. */
type RehomeMove = { to: number; previous: PlannerDay; from: number; v2Stop: V2Day["stops"][number] };

/**
 * guardDayRepair: a stop just taken off day `from` (already removed from planDays[from] / work[from]) goes, in this order of preference:
 * 1. to another day of the trip (lightest first) that has no problem now and where it fits with NO problem in the best order of that
 *    day, within that day's own hours for the place (`hoursOnDay`), without a new hop between non-neighbouring areas, without more
 *    daylight visits after dark, within 7 hours (visits + travel + lunch) and at most 7 stops (the caller undoes the move when the
 *    rebuilt day still gets a problem, see settleMoves);
 * 2. otherwise see keepAsOptionalOrRemove.
 * Mutates planDays / work (the caller rebuilds the plan once per round). Returns the move, or null.
 */
function rehomeStop(
  city: CityPlannerModule,
  hoursOnDay: TimingGuardParams["hoursOnDay"],
  planDays: PlannerDay[],
  work: V2Day[],
  from: number,
  v2Stop: V2Day["stops"][number],
  planStop: PlannerDayStop,
): RehomeMove | null {
  const id = v2Stop.id;
  const presentSomewhere = planDays.some((day) => day.stops.some((s) => s.placeId === id));
  // A visit that is itself a meal (mealStops.mealActivities: Barcelona's paella class and tapas tour) never moves to a day that already
  // has another one: two food tours on one day (tapas 12:00-15:15, then the paella class 17:00-20:30) is not a real day (2026-12-05).
  const mealActivities = city.mealStops.mealActivities ?? [];
  const hasOtherMealActivity = (day: PlannerDay) => mealActivities.includes(id) && day.stops.some((s) => s.placeId !== id && mealActivities.includes(s.placeId));
  const candidates = presentSomewhere
    ? []
    : planDays
        .map((day, j) => ({ day, j }))
        .filter(({ day, j }) => j !== from && work[j] && day.stops.length + 1 <= 7 && !hasOtherMealActivity(day))
        .sort((a, b) => a.day.totalVisitMinutes - b.day.totalVisitMinutes || a.j - b.j);
  for (const { day, j } of candidates) {
    const target = work[j];
    const month = target.actualDate ? Number(target.actualDate.slice(5, 7)) : null;
    const now = target.stops.length > 0 ? rankOrder(city, target, permutations(target.stops.length)[0], month) : null;
    if (now && now.problems.size > 0) continue;
    const hours = hoursOnDay ? hoursOnDay(id, day.dayNumber) : v2Stop.hours;
    const trial = withStops(target, [...target.stops, { ...v2Stop, hours }]);
    const clean = bestCleanOrder(city, trial);
    if (!clean) continue;
    if (now && (clean.hops > now.hops || clean.dark > now.dark)) continue;
    const visits = trial.stops.reduce((sum, s) => sum + s.visitDurationMinutes, 0);
    if (visits + clean.travel + REHOME_LUNCH_MINUTES > REHOME_MAX_DAY_MINUTES) continue;
    const planStops = [...day.stops, planStop];
    const cluster = city.metadataById(id)?.cluster;
    planDays[j] = {
      ...day,
      stops: clean.order.map((i) => planStops[i]),
      totalVisitMinutes: day.totalVisitMinutes + v2Stop.visitDurationMinutes,
      clusters: cluster && !day.clusters.includes(cluster) ? [...day.clusters, cluster] : day.clusters,
      optionalPlaceIds: day.optionalPlaceIds?.filter((x) => x !== id),
    };
    work[j] = withStops(trial, clean.order.map((i) => trial.stops[i]));
    return { to: j, previous: day, from, v2Stop };
  }
  keepAsOptionalOrRemove(city, planDays, work, from, v2Stop);
  return null;
}

/**
 * guardDayRepair: a stop that left day `from` and found no other day becomes that day's optional suggestion ("full") ONLY when some
 * position of that day really fits it within its hours (owner, 2026-12-04); otherwise it leaves the plan (never shown as a suggestion
 * that cannot be visited that day).
 */
function keepAsOptionalOrRemove(city: CityPlannerModule, planDays: PlannerDay[], work: V2Day[], from: number, v2Stop: V2Day["stops"][number]): void {
  const id = v2Stop.id;
  const fromDay = planDays[from];
  if (work[from] && hasRealSlot(city, work[from], v2Stop)) {
    planDays[from] = {
      ...fromDay,
      optionalPlaceIds: [...(fromDay.optionalPlaceIds ?? []).filter((x) => x !== id), id],
      optionalReasons: { ...fromDay.optionalReasons, [id]: "full" },
    };
    return;
  }
  planDays[from] = { ...fromDay, optionalPlaceIds: fromDay.optionalPlaceIds?.filter((x) => x !== id) };
}

/**
 * guardDayRepair, last check: the slot keepAsOptionalOrRemove found was simulated with the meals of that moment, and the rebuild can
 * re-choose them (a lunch comes back once a stop is gone, 2026-12-04: Camp Nou kept as "full" on a day whose rebuilt lunch then took
 * its only slot). On the FINAL day, some position must take the suggestion with no new problem of any kind (its hours / last entry,
 * the other visits' hours, the meals, overlaps, midnight), and, with daylightLateMinutes, no visit ends later past the sunset estimate
 * than on the day without it (a garden or viewpoint offered for 18:00 in December is not a real slot).
 */
function hasCleanSlot(city: CityPlannerModule, day: V2Day, stop: V2Day["stops"][number]): boolean {
  const n = day.stops.length;
  if (n + 1 > 7) return false;
  const month = day.actualDate ? Number(day.actualDate.slice(5, 7)) : null;
  const before = scheduleProblems(day);
  const lateMinutes = city.guardDayRepair?.daylightLateMinutes;
  const darkOf = (timeline: V2Day["timeline"]) => (lateMinutes && timeline ? timeline.stops.reduce((sum, w) => sum + lateMinutes(w.placeId, w.endMinutes, month), 0) : 0);
  const darkBefore = darkOf(day.timeline);
  const trial = withStops(day, [...day.stops, stop]);
  for (let position = 0; position <= n; position++) {
    const order = [...Array.from({ length: n }, (_, i) => i).slice(0, position), n, ...Array.from({ length: n }, (_, i) => i).slice(position)];
    const { timeline } = simulate(city, trial, order, month);
    const simulated = { ...trial, stops: order.map((i) => trial.stops[i]), timeline };
    if ([...scheduleProblems(simulated)].every((problem) => before.has(problem)) && darkOf(timeline) <= darkBefore) return true;
  }
  return false;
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
  /**
   * Optional (guardDayRepair, dated plans with per-day hours): a place's hours on another day of the trip, to check whether a stop
   * taken off one day fits another. Absent: the stop's own hours (plans without dates, the same every day).
   */
  hoursOnDay?: (placeId: string, dayNumber: number) => HoursInfo | undefined;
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
  // guardDayRepair: days whose re-orders were undone REORDER_TRIES times (see below) are not searched again; before that, the orders
  // already undone are skipped and the next best one is tried (2026-12-04: the first order's rebuilt lunch broke the cathedral's
  // Sunday hours, and the day then lost its tapas tour although another order kept every visit).
  const noRepair = new Set<number>();
  const triedOrders = new Map<number, Set<string>>();

  for (let round = 0; round < 3; round++) {
    let changed = false;
    const previous = new Map<number, { day: PlannerDay; legs: PlannerRouteLeg[]; problems: Set<string>; order: string }>();
    const days = plan.days.map((day, index) => {
      const v2Day = data.days[index];
      // guardDayRepair: a day without a problem is still searched when it waits or has a daylight visit after dark.
      const hasProblem = !!v2Day && scheduleProblems(v2Day).size > 0;
      if (!v2Day || noRepair.has(index) || (!hasProblem && !worthRepairing(city, v2Day))) return day;
      // Opt-in: meal-only problems are left to the meal step below (another restaurant), the day's order stays.
      if (keepOrderForMealProblems && scheduleProblems(v2Day).size > 0 && [...scheduleProblems(v2Day)].every((p) => p.startsWith("meal:"))) {
        if (kept) kept.used = true;
        return day;
      }
      const order = bestOrderForDay(city, v2Day, city.guardDayRepair ? triedOrders.get(index) : undefined);
      if (!order) return day;
      changed = true;
      if (city.guardDayRepair) previous.set(index, { day, legs: legsByDay[index], problems: scheduleProblems(v2Day), order: order.join(",") });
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
    // guardDayRepair: the order search simulates the day with its current meals, but the rebuild chooses the meals again on the new
    // clock. A re-order is kept only when the rebuilt day has no visit problem it did not have before (and, for a day re-ordered only
    // for less waiting / daylight, no problem at all); otherwise that day goes back to its previous order (the meal step and the
    // late-stop step below then handle it as before).
    const undo = [...previous.entries()]
      .filter(([index, before]) => {
        const now = data.days[index] ? scheduleProblems(data.days[index]) : new Set<string>(["missing"]);
        if (before.problems.size === 0) return now.size > 0;
        return [...now].some((key) => !key.startsWith("meal:") && !before.problems.has(key));
      })
      .map(([index]) => index);
    if (undo.length > 0) {
      for (const index of undo) {
        const tried = triedOrders.get(index) ?? new Set<string>();
        tried.add(previous.get(index)!.order);
        triedOrders.set(index, tried);
        if (tried.size >= REORDER_TRIES) noRepair.add(index);
      }
      plan = { ...plan, days: plan.days.map((day, index) => (undo.includes(index) ? previous.get(index)!.day : day)) };
      legsByDay = legsByDay.map((legs, index) => (undo.includes(index) ? previous.get(index)!.legs : legs));
      data = build(plan, legsByDay, mealExclusions);
    }
  }

  // guardDayRepair: stops moved to another day (rehomeStop) stay there only when that day, rebuilt, has no problem; otherwise the day
  // goes back to how it was and the stop becomes an optional suggestion or leaves the plan (keepAsOptionalOrRemove).
  const settleMoves = (moves: RehomeMove[], work: V2Day[]) => {
    const bad = new Set(moves.filter((m) => !data.days[m.to] || scheduleProblems(data.days[m.to]).size > 0).map((m) => m.to));
    if (bad.size === 0) return;
    const planDays = [...plan.days];
    for (const to of bad) planDays[to] = moves.find((m) => m.to === to)!.previous;
    for (const m of moves) if (bad.has(m.to)) keepAsOptionalOrRemove(city, planDays, work, m.from, m.v2Stop);
    plan = { ...plan, days: planDays };
    legsByDay = routeLegsOf(city, planDays);
    data = build(plan, legsByDay, mealExclusions);
  };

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

  const isOpenThatDay = (day: V2Day, placeId: string): boolean => {
    const hours = planningHoursOf(day.stops.find((s) => s.id === placeId)?.hours);
    if (!hours || hours.type !== "fixed") return false;
    const weekday = day.weekday ?? "monday";
    return (hours.schedule[weekday] ?? []).length > 0;
  };
  // guardDayRepair (Barcelona): a late stop leaves its day only after a re-order failed, the removal keeps the most visit time, and the
  // removed stop goes to another day where it fits, or becomes an optional suggestion only where it really fits (see rehomeStop).
  if (city.guardDayRepair && (city.mealLegsInTimeline || city.dropLateStops)) {
    const protectedIds = new Set(city.compositionProtectedPlaceIds ?? []);
    // The removals tried for a day, best first: up to REMOVAL_TRIES single removals that are clean in the simulation, then the usual
    // rule (the late stops). The simulation keeps the day's current meals, but the rebuild chooses them again (a lunch can come back
    // once a stop is gone): a removal whose rebuilt day still has a visit problem is replaced by the next one, from the same day.
    type Removal = { removeIds: string[]; order: number[] | null };
    for (let dropRound = 0; dropRound < 3; dropRound++) {
      const basePlanDays = [...plan.days];
      const baseWork = [...data.days];
      const tries = new Map<number, { options: Removal[]; at: number }>();
      basePlanDays.forEach((current, index) => {
        const v2Day = baseWork[index];
        if (!v2Day) return;
        const late = findTimingViolations(v2Day)
          .filter((v) => v.kind === "stop" && !protectedIds.has(v.placeId) && (v.reason !== "closed" || isOpenThatDay(v2Day, v.placeId)))
          .map((v) => v.placeId);
        if (late.length === 0) {
          const roomFor = lunchRoomRemoval(city, v2Day, protectedIds);
          if (roomFor) tries.set(index, { options: [{ removeIds: [roomFor], order: null }], at: 0 });
          return;
        }
        const options: Removal[] = singleRemovals(city, v2Day, protectedIds)
          .slice(0, REMOVAL_TRIES)
          .map((r) => ({ removeIds: [v2Day.stops[r.removeIndex].id], order: r.order }));
        const usual = late.filter((id) => current.stops.length - late.length >= 1 || id !== current.stops[0]?.placeId).slice(0, Math.max(0, current.stops.length - 1));
        if (usual.length > 0) options.push({ removeIds: usual, order: null });
        if (options.length > 0) tries.set(index, { options, at: 0 });
      });
      if (tries.size === 0) break;
      for (let attempt = 0; attempt <= REMOVAL_TRIES; attempt++) {
        const planDays = [...basePlanDays];
        const work = [...baseWork];
        const removed: { from: number; v2Stop: V2Day["stops"][number]; planStop: PlannerDayStop }[] = [];
        for (const [index, choice] of tries) {
          const { removeIds, order } = choice.options[choice.at];
          const current = basePlanDays[index];
          const v2Day = baseWork[index];
          const keptPlan = order ? order.map((i) => current.stops[i]) : current.stops.filter((s) => !removeIds.includes(s.placeId));
          const keptV2 = order ? order.map((i) => v2Day.stops[i]) : v2Day.stops.filter((s) => !removeIds.includes(s.id));
          const removedMinutes = removeIds.reduce((sum, id) => sum + (v2Day.stops.find((s) => s.id === id)?.visitDurationMinutes ?? 0), 0);
          planDays[index] = { ...current, stops: keptPlan, totalVisitMinutes: Math.max(0, current.totalVisitMinutes - removedMinutes) };
          work[index] = withStops(v2Day, keptV2);
          for (const id of removeIds) {
            const v2Stop = v2Day.stops.find((s) => s.id === id);
            const planStop = current.stops.find((s) => s.placeId === id);
            if (v2Stop && planStop) removed.push({ from: index, v2Stop, planStop });
          }
        }
        // After every day lost its late stops: each one looks for another day (removals of this round are already done there).
        const moves = removed.flatMap((r) => rehomeStop(city, params.hoursOnDay, planDays, work, r.from, r.v2Stop, r.planStop) ?? []);
        plan = { ...plan, days: planDays };
        legsByDay = routeLegsOf(city, planDays);
        data = build(plan, legsByDay, mealExclusions);
        settleMoves(moves, work);
        let retry = false;
        for (const [index, choice] of tries) {
          const stillLate = data.days[index] && findTimingViolations(data.days[index]).some((v) => v.kind === "stop");
          if (stillLate && choice.at < choice.options.length - 1) {
            choice.at++;
            retry = true;
          }
        }
        if (!retry) break;
      }
    }
  } else if (city.mealLegsInTimeline || city.dropLateStops) {
    // Cities with `mealLegsInTimeline` (or `dropLateStops`): a stop that still runs past closing or starts after the last entry is not
    // kept as a cut-short visit. It leaves the day and becomes that day's optional suggestion ("if there is time left"), and the day is
    // rebuilt. Never the city's protected flagships, and never a day's only stop.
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
    if (city.guardDayRepair) {
      // guardDayRepair: the same last visit leaves the day, then another day or a real optional slot (rehomeStop). With startsAfterDark,
      // a daylight-only visit that would start after the sunset estimate leaves its day the same way (the latest such visit).
      const startsAfterDark = city.guardDayRepair.startsAfterDark;
      const planDays = [...plan.days];
      const work = [...data.days];
      const removed: { from: number; v2Stop: V2Day["stops"][number]; planStop: PlannerDayStop }[] = [];
      planDays.forEach((_, index) => {
        const v2Day = work[index];
        const current = planDays[index];
        if (!v2Day || current.stops.length < 2) return;
        const lateEvening = [...scheduleProblems(v2Day)].some((key) => key.startsWith("midnight:") || key.startsWith("meal:"));
        const month = v2Day.actualDate ? Number(v2Day.actualDate.slice(5, 7)) : null;
        const dark = lateEvening || !startsAfterDark ? undefined : [...(v2Day.timeline?.stops ?? [])].reverse().find((w) => !protectedIds.has(w.placeId) && startsAfterDark(w.placeId, w.startMinutes, month));
        if (!lateEvening && !dark) return;
        const last = dark ? current.stops.find((stop) => stop.placeId === dark.placeId) : [...current.stops].reverse().find((stop) => !protectedIds.has(stop.placeId));
        const v2Stop = last ? v2Day.stops.find((s) => s.id === last.placeId) : undefined;
        if (!last || !v2Stop) return;
        planDays[index] = { ...current, stops: current.stops.filter((s) => s.placeId !== last.placeId), totalVisitMinutes: Math.max(0, current.totalVisitMinutes - v2Stop.visitDurationMinutes) };
        work[index] = withStops(v2Day, v2Day.stops.filter((s) => s.id !== last.placeId));
        removed.push({ from: index, v2Stop, planStop: last });
      });
      if (removed.length === 0) break;
      const moves = removed.flatMap((r) => rehomeStop(city, params.hoursOnDay, planDays, work, r.from, r.v2Stop, r.planStop) ?? []);
      plan = { ...plan, days: planDays };
      legsByDay = routeLegsOf(city, planDays);
      data = build(plan, legsByDay, mealExclusions);
      settleMoves(moves, work);
      continue;
    }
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

  // guardDayRepair: a "full" optional suggestion stays only when the FINAL day really has a slot for it (hasCleanSlot); otherwise it
  // leaves the plan, as keepAsOptionalOrRemove does when there is no slot. The visits and meals of the day are not changed.
  if (city.guardDayRepair) {
    let changed = false;
    const planDays = plan.days.map((day, index) => {
      const finalDay = data.days[index];
      const full = (day.optionalPlaceIds ?? []).filter((id) => day.optionalReasons?.[id] === "full");
      if (!finalDay || full.length === 0) return day;
      const stale = full.filter((id) => {
        const original = params.data.days[index]?.stops.find((s) => s.id === id) ?? params.data.days.flatMap((d) => d.stops).find((s) => s.id === id);
        if (!original) return true;
        const hours = params.hoursOnDay ? params.hoursOnDay(id, day.dayNumber) : original.hours;
        return !hasCleanSlot(city, finalDay, { ...original, hours });
      });
      if (stale.length === 0) return day;
      changed = true;
      const optionalReasons = { ...day.optionalReasons };
      for (const id of stale) delete optionalReasons[id];
      return { ...day, optionalPlaceIds: (day.optionalPlaceIds ?? []).filter((id) => !stale.includes(id)), optionalReasons };
    });
    if (changed) {
      plan = { ...plan, days: planDays };
      data = build(plan, legsByDay, mealExclusions);
    }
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
