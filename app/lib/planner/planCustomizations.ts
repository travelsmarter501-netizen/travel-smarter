import "server-only";
import { buildBarcelonaDayTimeline, lunchPlacementFromTimeline, type TimelineMealInput, type TimelineStopInput } from "./barcelonaV2Timeline";
import { timelineLegBetween } from "./timelineLegs";
import { buildMealAdjacentLegs, hoursOfPlaceIn, resolveStop, seasonDayOf, withDayHours, withDaylightNotes, withSeasonStopNotes, withShowWindowNotes, type V2Day, type V2Plan } from "./barcelonaV2Resolve";
import { lunchIndexByClock } from "./barcelonaV2MealStops";
import type { CityPlannerModule } from "./cityPlannerModule";
import { findTimingViolations, scheduleProblems, TIMING_WARNING_AR } from "./plannerTimingGuard";
import { nearestValidStart } from "./startChoices";
import { resolvePlacesForTrip } from "./tripHours";
import type { PlannerRouteLeg } from "./plannerTransportTypes";
import { resolvePlannerPlace, summarizeResolvedPlace, type ResolvedPlace, type ResolvedPlaceSummary } from "../readyPlan";
import type { V2PlannerInterest } from "./v2PlannerTypes";

/**
 * The traveller's request as saved with the plan (preferences_json: interests, surprise me). Used to rank the places offered for adding
 * (cities with addAtBestPosition and placeRelevance). Absent (a plan saved without interests): the offer is ranked as before.
 */
export type AddRequest = { interests: readonly V2PlannerInterest[]; surpriseMe: boolean };

/** The request saved with a plan, or undefined when it holds no interests and is not "surprise me". */
export function addRequestFromPreferences(preferences: { interests?: readonly V2PlannerInterest[]; surpriseMe?: boolean } | null | undefined): AddRequest | undefined {
  const interests = preferences?.interests ?? [];
  const surpriseMe = !!preferences?.surpriseMe;
  return interests.length > 0 || surpriseMe ? { interests, surpriseMe } : undefined;
}

/**
 * Customer edits to a saved plan, made with buttons on the plan page (no free text): the day's start time, a stop's
 * duration, moving a stop up or down, removing a stop, adding a nearby place (see addCandidates), and resetting the day.
 *
 * Stored next to the untouched original (`generated_plan_json.customizations`), so "reset" always works and the engine's
 * plan is never rewritten. The effective day is rebuilt on the server from the original + the edits: route legs for the
 * new order, meals kept and re-placed (breakfast first, lunch in the middle, dinner last), the timeline recomputed, and
 * the same opening-hours check as the planner (a stop that no longer fits gets the "time is tight" warning).
 * Editing the plan from the questionnaire ("edit plan") rebuilds it and drops these edits, as before.
 */

export type DayCustomization = {
  /** Day start, minutes after midnight. */
  startMinutes?: number;
  /** The day's stops, in order (may drop stops of the original or add nearby suggestions). */
  order?: string[];
  /** Visit length per stop, minutes. */
  durations?: Record<string, number>;
};

export type PlanCustomizations = Record<string, DayCustomization>;

export type PlanChange =
  | { kind: "start"; dayNumber: number; minutes: number }
  | { kind: "duration"; dayNumber: number; placeId: string; minutes: number }
  | { kind: "move"; dayNumber: number; placeId: string; direction: -1 | 1 }
  /** Drag and drop: the stop goes to position `toIndex` (0-based) of the day. */
  | { kind: "reorder"; dayNumber: number; placeId: string; toIndex: number }
  | { kind: "remove"; dayNumber: number; placeId: string }
  | { kind: "add"; dayNumber: number; placeId: string }
  | { kind: "reset"; dayNumber: number };

export const START_MIN = 6 * 60;
export const START_MAX = 20 * 60;
export const DURATION_MIN = 15;
export const DURATION_MAX = 6 * 60;
export const DURATION_STEP = 15;
const MAX_STOPS = 8;

function isInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

/** Validates an untrusted change from the browser; null when it is not a well-formed change. */
export function parsePlanChange(input: unknown): PlanChange | null {
  if (!input || typeof input !== "object") return null;
  const c = input as Record<string, unknown>;
  if (!isInt(c.dayNumber) || c.dayNumber < 1 || c.dayNumber > 10) return null;
  const dayNumber = c.dayNumber;
  const placeId = typeof c.placeId === "string" && /^[a-z0-9-]{1,80}$/.test(c.placeId) ? c.placeId : null;
  switch (c.kind) {
    case "start":
      return isInt(c.minutes) && c.minutes >= START_MIN && c.minutes <= START_MAX && c.minutes % 15 === 0 ? { kind: "start", dayNumber, minutes: c.minutes } : null;
    case "duration":
      return placeId && isInt(c.minutes) && c.minutes >= DURATION_MIN && c.minutes <= DURATION_MAX && c.minutes % DURATION_STEP === 0 ? { kind: "duration", dayNumber, placeId, minutes: c.minutes } : null;
    case "move":
      return placeId && (c.direction === -1 || c.direction === 1) ? { kind: "move", dayNumber, placeId, direction: c.direction } : null;
    case "reorder":
      return placeId && isInt(c.toIndex) && c.toIndex >= 0 && c.toIndex < MAX_STOPS ? { kind: "reorder", dayNumber, placeId, toIndex: c.toIndex } : null;
    case "remove":
      return placeId ? { kind: "remove", dayNumber, placeId } : null;
    case "add":
      return placeId ? { kind: "add", dayNumber, placeId } : null;
    case "reset":
      return { kind: "reset", dayNumber };
    default:
      return null;
  }
}

/** Keeps only well-formed entries (stored data is re-checked on every read). */
export function sanitizeCustomizations(raw: unknown): PlanCustomizations {
  if (!raw || typeof raw !== "object") return {};
  const out: PlanCustomizations = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^(10|[1-9])$/.test(key) || !value || typeof value !== "object") continue;
    const v = value as Record<string, unknown>;
    const day: DayCustomization = {};
    if (isInt(v.startMinutes) && v.startMinutes >= START_MIN && v.startMinutes <= START_MAX) day.startMinutes = v.startMinutes;
    if (Array.isArray(v.order) && v.order.length <= MAX_STOPS && v.order.every((id) => typeof id === "string" && /^[a-z0-9-]{1,80}$/.test(id))) day.order = [...new Set(v.order as string[])];
    if (v.durations && typeof v.durations === "object") {
      const durations: Record<string, number> = {};
      for (const [id, minutes] of Object.entries(v.durations as Record<string, unknown>)) {
        if (/^[a-z0-9-]{1,80}$/.test(id) && isInt(minutes) && minutes >= DURATION_MIN && minutes <= DURATION_MAX) durations[id] = minutes;
      }
      if (Object.keys(durations).length > 0) day.durations = durations;
    }
    if (Object.keys(day).length > 0) out[key] = day;
  }
  return out;
}

const MAX_ADD_OPTIONS = 4;
/** With the traveller's interests (AddRequest): the lowest match (0-10) a place needs to be offered; Prague uses the same floor for free-time ideas. */
const ADD_MIN_RELEVANCE = 3;

function dayOrder(baseDay: V2Day, edit: DayCustomization | undefined): string[] {
  return edit?.order ?? baseDay.stops.map((s) => s.id);
}

/** Every main stop of the plan as edited (a place is never offered twice in one trip). */
function usedPlaceIds(base: V2Plan, customizations: PlanCustomizations): Set<string> {
  return new Set(base.days.flatMap((day) => dayOrder(day, customizations[String(day.dayNumber)])));
}

/**
 * The places the customer may add to a day, best first (at most 4): that day's own "nearby" suggestions, then unused places
 * of the day's own area, then of a close neighbouring area (the city's cluster adjacency, "strong" / "medium"). Only real
 * main-stop places of the city (planner metadata + place data), never a place gated behind an interest, never one already in
 * the trip, and only one that still fits the day: appended at the end, it must not break its opening hours.
 */
export function addCandidates(city: CityPlannerModule, base: V2Plan, customizations: PlanCustomizations, dayNumber: number, request?: AddRequest): string[] {
  const baseDay = base.days.find((d) => d.dayNumber === dayNumber);
  if (!baseDay) return [];
  const edit = customizations[String(dayNumber)] ?? {};
  const order = dayOrder(baseDay, edit);
  if (order.length >= MAX_STOPS) return [];
  const used = usedPlaceIds(base, customizations);
  const clusters = new Set(order.map((id) => city.metadataById(id)?.cluster).filter((c): c is string => !!c));
  const adjacency = city.destinationConfig.routeOptimizationConfig.clusterAdjacency;
  const closeness = (cluster: string): number | null => {
    if (clusters.has(cluster)) return 1;
    for (const c of clusters) {
      const level = adjacency[c]?.[cluster];
      if (level === "strong" || level === "medium") return 2;
    }
    return null;
  };

  const ranked: { id: string; rank: number; tie: number }[] = [];
  baseDay.optionalNearby.forEach((n, i) => ranked.push({ id: n.id, rank: 0, tie: i }));
  for (const meta of city.destinationConfig.plannerMetadata) {
    const rank = closeness(meta.cluster);
    if (rank !== null) ranked.push({ id: meta.placeId, rank, tie: -meta.priority });
  }
  // Cities with addAtBestPosition and placeRelevance, when the plan carries the traveller's interests: places that match the request
  // (relevance at least the city's threshold) come first, then the rest; inside each, the order above (nearness, then priority), and the
  // stronger match first among equals. Nearness and a valid time stay required for every place offered (below).
  const relevance = request && city.addAtBestPosition && city.placeRelevance ? city.placeRelevance(request.interests, request.surpriseMe) : null;
  const threshold = city.relevanceThreshold ?? 5;
  const matches = (id: string) => (relevance && relevance(id) >= threshold ? 1 : 0);
  ranked.sort((a, b) => matches(b.id) - matches(a.id) || a.rank - b.rank || (relevance ? relevance(b.id) - relevance(a.id) : 0) || a.tie - b.tie || a.id.localeCompare(b.id));

  const out: string[] = [];
  const seen = new Set<string>();
  for (const { id } of ranked) {
    if (out.length >= MAX_ADD_OPTIONS) break;
    if (seen.has(id)) continue;
    seen.add(id);
    if (used.has(id) || city.experiencesGatedPlaceIds.has(id) || !city.metadataById(id) || !resolvePlannerPlace(id, city.places)) continue;
    if (city.exclusiveGroups?.some((group) => group.includes(id) && group.some((other) => other !== id && used.has(other)))) continue;
    // With the traveller's interests: a place that hardly matches the request (below ADD_MIN_RELEVANCE, e.g. a mall on a nature trip) is not
    // offered at all, even when it is near and fits; an empty offer is better than an unrelated one.
    if (relevance && relevance(id) < ADD_MIN_RELEVANCE) continue;
    if (city.addAtBestPosition) {
      if (bestAddOrder(city, base, baseDay, edit, order, id)) out.push(id);
      continue;
    }
    const trial = effectiveDay(city, baseDay, { ...edit, order: [...order, id] }, { ...(base.placeDetails ?? {}) });
    const added = trial.stops.find((s) => s.id === id);
    if (added && !added.warnings.some((w) => w.textAr === TIMING_WARNING_AR)) out.push(id);
  }
  return out;
}

export type PlanAddOptions = {
  byDay: Record<string, ResolvedPlaceSummary[]>;
  details: Record<string, ResolvedPlace>;
  /**
   * Cities with per-day hours (tripHoursForAddedPlaces): the details of each day's candidates with THAT day's hours. Opened from a day,
   * these win over `details` (which keeps one record per place, for older clients). Absent for other cities.
   */
  detailsByDay?: Record<string, Record<string, ResolvedPlace>>;
  /** Per day: the start choices (minutes) the day can hold; the rest would break opening hours or the order of visits. */
  starts: Record<string, number[]>;
};

/** The add candidates of every day, ready for the page (card summaries + the details sheet data). */
export function planAddOptions(city: CityPlannerModule, base: V2Plan, customizations: PlanCustomizations, request?: AddRequest): PlanAddOptions {
  const byDay: Record<string, ResolvedPlaceSummary[]> = {};
  const details: Record<string, ResolvedPlace> = {};
  const starts: Record<string, number[]> = {};
  const detailsByDay: Record<string, Record<string, ResolvedPlace>> = {};
  for (const day of base.days) {
    starts[String(day.dayNumber)] = dayValidStarts(city, base, customizations, day.dayNumber);
    byDay[String(day.dayNumber)] = addCandidates(city, base, customizations, day.dayNumber, request).flatMap((id) => {
      // The details of a candidate show that day's hours (cities with tripHoursForAddedPlaces); others unchanged.
      const resolved = resolvePlannerPlace(id, cityForAddedPlaces(city, day).places);
      if (!resolved) return [];
      details[id] = resolved;
      if (city.tripHoursForAddedPlaces) (detailsByDay[String(day.dayNumber)] ??= {})[id] = resolved;
      return [summarizeResolvedPlace(resolved)];
    });
  }
  return { byDay, details, starts, ...(city.tripHoursForAddedPlaces ? { detailsByDay } : {}) };
}

/**
 * What the server does with one requested change, BEFORE anything is saved (customizeSavedPlan saves only an `ok` result):
 * - a start the day cannot hold: "start_infeasible" with the nearest start it can hold;
 * - an "add" of a place the day cannot take (not one of its add candidates: unknown, already in the trip, or no valid time that day,
 *   e.g. a timetabled cruise with no published departure): "add_unavailable";
 * - any other change that does not apply: "invalid".
 */
export type PlanChangeDecision =
  | { ok: true; next: PlanCustomizations }
  | { ok: false; code: "invalid" | "add_unavailable" }
  /** Cities with rejectEditsThatBreakHours: the move / drag / duration change would make a place of the day miss its hours. */
  | { ok: false; code: "edit_infeasible" }
  | { ok: false; code: "start_infeasible"; suggestion: number | null };
export function decidePlanChange(city: CityPlannerModule, base: V2Plan, current: PlanCustomizations, change: PlanChange, request?: AddRequest): PlanChangeDecision {
  if (change.kind === "start" && !isDayStartValid(city, base, current, change.dayNumber, change.minutes)) {
    return { ok: false, code: "start_infeasible", suggestion: nearestValidStart(dayValidStarts(city, base, current, change.dayNumber), change.minutes) };
  }
  const next = applyPlanChange(city, base, current, change, request);
  if (!next) return { ok: false, code: change.kind === "add" ? "add_unavailable" : "invalid" };
  // Opt-in (city.rejectEditsThatBreakHours): a move, drag or duration change may not create a NEW schedule problem (a place missing its
  // hours or last entry, an overlap). A problem the day already had does not block other edits.
  if (city.rejectEditsThatBreakHours && (change.kind === "move" || change.kind === "reorder" || change.kind === "duration")) {
    const baseDay = base.days.find((d) => d.dayNumber === change.dayNumber);
    if (baseDay) {
      const placeDetails = { ...(base.placeDetails ?? {}) };
      const before = scheduleProblems(effectiveDay(city, baseDay, current[String(change.dayNumber)] ?? {}, placeDetails));
      const after = scheduleProblems(effectiveDay(city, baseDay, next[String(change.dayNumber)] ?? {}, placeDetails));
      if ([...after].some((problem) => !before.has(problem))) return { ok: false, code: "edit_infeasible" };
    }
  }
  return { ok: true, next };
}

/** Applies one change to the stored edits; null when it does not apply to this plan. */
export function applyPlanChange(city: CityPlannerModule, base: V2Plan, current: PlanCustomizations, change: PlanChange, request?: AddRequest): PlanCustomizations | null {
  const baseDay = base.days.find((d) => d.dayNumber === change.dayNumber);
  if (!baseDay) return null;
  const key = String(change.dayNumber);
  const day: DayCustomization = { ...(current[key] ?? {}) };
  const order = day.order ?? baseDay.stops.map((s) => s.id);
  const next: PlanCustomizations = { ...current };

  switch (change.kind) {
    case "reset":
      delete next[key];
      return next;
    case "start":
      day.startMinutes = change.minutes;
      break;
    case "duration":
      if (!order.includes(change.placeId)) return null;
      day.durations = { ...(day.durations ?? {}), [change.placeId]: change.minutes };
      break;
    case "move": {
      const i = order.indexOf(change.placeId);
      const j = i + change.direction;
      if (i < 0 || j < 0 || j >= order.length) return null;
      const moved = [...order];
      [moved[i], moved[j]] = [moved[j], moved[i]];
      day.order = moved;
      break;
    }
    case "reorder": {
      const i = order.indexOf(change.placeId);
      if (i < 0) return null;
      const rest = order.filter((id) => id !== change.placeId);
      const to = Math.min(change.toIndex, rest.length);
      if (to === i) return null;
      day.order = [...rest.slice(0, to), change.placeId, ...rest.slice(to)];
      break;
    }
    case "remove": {
      if (!order.includes(change.placeId) || order.length <= 1) return null;
      day.order = order.filter((id) => id !== change.placeId);
      if (day.durations) delete day.durations[change.placeId];
      break;
    }
    case "add": {
      if (!addCandidates(city, base, current, change.dayNumber, request).includes(change.placeId)) return null;
      if (city.addAtBestPosition) {
        const best = bestAddOrder(city, base, baseDay, day, order, change.placeId);
        if (!best) return null;
        day.order = best;
        break;
      }
      day.order = [...order, change.placeId];
      // Cities with a daylight policy: a "prefers daylight" place goes where it ends before the monthly sunset estimate, when the day
      // can hold it there (no schedule problem); otherwise it stays last, with the note. Never a ban.
      if (city.daylight) day.order = daylightAddOrder(city, baseDay, day, base, order, change.placeId);
      break;
    }
  }
  next[key] = day;
  // A start saved earlier that the day can no longer hold (an old plan, or after this change) is dropped, so the plan never shows one time
  // and keeps another in storage, and the start cannot come back by itself later.
  if (change.kind !== "start" && day.startMinutes !== undefined && !isDayStartValid(city, base, next, change.dayNumber, day.startMinutes)) {
    const rest: DayCustomization = { ...day };
    delete rest.startMinutes;
    if (Object.keys(rest).length === 0) delete next[key];
    else next[key] = rest;
  }
  return next;
}

/**
 * For the check before payment only (budapest/budapestPlanRepair.ts, 2026-12-12): the edits with `placeId` added to the day at its best
 * position WITHOUT the add button's nearness rule and short list (the place may be anywhere in the city). Every other rule of an addition
 * still applies (unused in the trip, not gated, exclusive groups, at most MAX_STOPS, opening hours and last entry, fixed sessions kept,
 * daylight), with up to `maxExtraTravel` more minutes of transfers, at the position that costs the day least (bestAddOrder). null when
 * the day cannot hold it.
 */
export function addAnywhere(city: CityPlannerModule, base: V2Plan, current: PlanCustomizations, dayNumber: number, placeId: string, maxExtraTravel: number): PlanCustomizations | null {
  const baseDay = base.days.find((d) => d.dayNumber === dayNumber);
  if (!baseDay) return null;
  const key = String(dayNumber);
  const edit = current[key] ?? {};
  const order = dayOrder(baseDay, edit);
  if (order.length >= MAX_STOPS) return null;
  const used = usedPlaceIds(base, current);
  if (used.has(placeId) || city.experiencesGatedPlaceIds.has(placeId) || !city.metadataById(placeId) || !resolvePlannerPlace(placeId, city.places)) return null;
  if (city.exclusiveGroups?.some((group) => group.includes(placeId) && group.some((other) => other !== placeId && used.has(other)))) return null;
  const best = bestAddOrder(city, base, baseDay, edit, order, placeId, maxExtraTravel);
  if (!best) return null;
  return { ...current, [key]: { ...edit, order: best } };
}

/** Daylight policy: an added place may not make any visit already in the day start more than this much later. */
const DAYLIGHT_ADD_SHIFT_AT_MOST = 30;
/**
 * Daylight policy (city.daylight): the position for an added place. Only a place with a daylight preference is moved. Eligible positions
 * before the end: the day has no schedule problem, no visit already in the day starts more than DAYLIGHT_ADD_SHIFT_AT_MOST minutes later
 * than before the add, and every visit held to a fixed session (a tour or admission slot, metadata `showWindow`; a timetabled departure,
 * hours `startsAtOpening`) keeps exactly its session. The shift limit alone is not enough: the next slot can be 30 minutes away or less.
 * Of those, the fewest minutes after the sunset estimate, then the latest (closest to "added at the end"). Otherwise the end of the day,
 * where the note says the place is better before sunset.
 */
function daylightAddOrder(city: CityPlannerModule, baseDay: V2Day, day: DayCustomization, base: V2Plan, order: string[], placeId: string): string[] {
  const daylight = city.daylight!;
  const month = baseDay.actualDate ? Number(baseDay.actualDate.slice(5, 7)) : null;
  const atEnd = [...order, placeId];
  if (daylight.lateMinutes(placeId, 24 * 60, month) === 0) return atEnd;
  const placeDetails = { ...(base.placeDetails ?? {}) };
  const before = buildDay(city, baseDay, { ...day, order }, placeDetails);
  const startBefore = new Map(order.map((id, i) => [id, before.timeline?.stops[i]?.startMinutes ?? 0]));
  let best: { order: string[]; late: number } | null = null;
  for (let index = order.length; index >= 0; index--) {
    const trial = [...order.slice(0, index), placeId, ...order.slice(index)];
    const built = buildDay(city, baseDay, { ...day, order: trial }, placeDetails);
    if (scheduleProblems(built).size > 0) continue;
    const shifted = trial.some((id, i) => id !== placeId && (built.timeline?.stops[i]?.startMinutes ?? 0) - (startBefore.get(id) ?? 0) > DAYLIGHT_ADD_SHIFT_AT_MOST);
    const sessionMoved = built.stops.some((stop, i) => stop.id !== placeId && hasFixedSession(city, stop) && built.timeline?.stops[i]?.startMinutes !== startBefore.get(stop.id));
    if ((shifted || sessionMoved) && index !== order.length) continue;
    const window = built.timeline?.stops[trial.indexOf(placeId)];
    const late = window ? daylight.lateMinutes(placeId, window.endMinutes, month) : Infinity;
    if (!best || late < best.late) best = { order: trial, late };
  }
  return best ? best.order : atEnd;
}

/** An added place may add at most this much travel to the day (the same bound as a planner hop, Prague's maxHopMinutes). */
const ADD_MAX_EXTRA_TRAVEL_MINUTES = 30;
/** Daylight minutes count double in the position cost: a later end is better than a park walk in the dark. */
const ADD_DAYLIGHT_WEIGHT = 2;

/** Middle minutes of a leg's recommended option (0 without one). */
function legMiddleMinutes(leg: PlannerRouteLeg | undefined): number {
  const option = leg?.options?.find((o) => o.mode === leg.recommendedMode);
  return option ? Math.round((option.durationMinutesMin + option.durationMinutesMax) / 2) : 0;
}

/**
 * The day's travel as the customer follows it: every move between consecutive scheduled items (stops and non-optional meals), the stop
 * leg between two consecutive stops and the meal leg around a meal; a lunch break is taken where the stop before it is (no leg).
 * And the end of the day's last scheduled item.
 */
function dayTravelAndEnd(day: V2Day): { travel: number; end: number } {
  const timeline = day.timeline;
  if (!timeline) return { travel: 0, end: 0 };
  const items = [
    ...timeline.stops.map((s, index) => ({ stop: true, index, id: s.placeId, start: s.startMinutes, end: s.endMinutes })),
    ...timeline.meals.filter((m) => !m.optional).map((m) => ({ stop: false, index: -1, id: m.placeId, start: m.startMinutes, end: m.endMinutes })),
  ].sort((a, b) => a.start - b.start);
  let travel = 0;
  for (let i = 1; i < items.length; i++) {
    const a = items[i - 1];
    const b = items[i];
    if (b.id === LUNCH_BREAK_PLACE_ID) continue;
    travel += legMiddleMinutes(a.stop && b.stop && b.index === a.index + 1 ? day.legs[a.index] : day.mealLegs?.[`${a.id}::${b.id}`]);
  }
  return { travel, end: items.length ? Math.max(...items.map((x) => x.end)) : 0 };
}
const LUNCH_BREAK_PLACE_ID = "lunch-break";

/**
 * Opt-in (city.addAtBestPosition): where an added place goes. Every position of the day is tried, each as the WHOLE day rebuilt the way
 * the customer will see it (effectiveDay: legs for the new order, opening hours and last entry, meals re-placed, the saved start).
 * A position is allowed when the rebuilt day has no schedule problem, every visit held to a fixed session keeps its session, and the day
 * gains at most ADD_MAX_EXTRA_TRAVEL_MINUTES of travel. Of those, the lowest cost wins: how much later the day ends beyond the added visit
 * itself (= the travel and waiting it adds), plus minutes after the monthly sunset estimate of "prefers daylight" places (cities with a
 * daylight policy), counted double. On a tie, the position that adds the least travel (lunch can absorb waiting, so several positions
 * often end the day at the same time), then the later one (closest to "added at the end"). Null when no position works.
 */
function bestAddOrder(city: CityPlannerModule, base: V2Plan, baseDay: V2Day, edit: DayCustomization, order: string[], placeId: string, maxExtraTravel = ADD_MAX_EXTRA_TRAVEL_MINUTES): string[] | null {
  const placeDetails = { ...(base.placeDetails ?? {}) };
  const month = baseDay.actualDate ? Number(baseDay.actualDate.slice(5, 7)) : null;
  const before = effectiveDay(city, baseDay, { ...edit, order }, placeDetails);
  const beforeFacts = dayTravelAndEnd(before);
  const startBefore = new Map(before.stops.map((s, i) => [s.id, before.timeline?.stops[i]?.startMinutes]));
  const late = (day: V2Day) =>
    city.daylight ? day.stops.reduce((sum, stop, i) => sum + city.daylight!.lateMinutes(stop.id, day.timeline?.stops[i]?.endMinutes ?? 0, month), 0) : 0;
  const lateBefore = late(before);
  let best: { order: string[]; cost: number; travel: number } | null = null;
  for (let index = order.length; index >= 0; index--) {
    const trial = [...order.slice(0, index), placeId, ...order.slice(index)];
    const built = effectiveDay(city, baseDay, { ...edit, order: trial }, placeDetails);
    if (built.stops.length !== trial.length || scheduleProblems(built).size > 0) continue;
    if (built.stops.some((stop) => stop.warnings.some((w) => w.textAr === TIMING_WARNING_AR))) continue;
    const sessionMoved = built.stops.some((stop, i) => stop.id !== placeId && hasFixedSession(city, stop) && built.timeline?.stops[i]?.startMinutes !== startBefore.get(stop.id));
    if (sessionMoved) continue;
    const facts = dayTravelAndEnd(built);
    if (facts.travel - beforeFacts.travel > maxExtraTravel) continue;
    const added = built.stops.find((s) => s.id === placeId)?.visitDurationMinutes ?? 0;
    const cost = facts.end - beforeFacts.end - added + ADD_DAYLIGHT_WEIGHT * Math.max(0, late(built) - lateBefore);
    const travel = facts.travel - beforeFacts.travel;
    if (!best || cost < best.cost || (cost === best.cost && travel < best.travel)) best = { order: trial, cost, travel };
  }
  return best ? best.order : null;
}

/** A visit held to a fixed session: a tour / admission slot (metadata `showWindow`) or a timetabled departure (hours `startsAtOpening`). */
function hasFixedSession(city: CityPlannerModule, stop: V2Day["stops"][number]): boolean {
  return !!city.metadataById(stop.id)?.showWindow || !!stop.hours?.startsAtOpening;
}

function placeMeals(baseDay: V2Day, stopCount: number, lunchAfterIndex?: number) {
  // Breakfast before the first stop, lunch after the middle stop (or by the clock, cities with lunchByClock), dinner after the last.
  const lunchAfter = lunchAfterIndex ?? Math.max(0, Math.floor((stopCount - 1) / 2));
  return (baseDay.mealStops ?? []).map((meal) => ({
    ...meal,
    afterStopIndex: meal.afterStopIndex === -1 ? -1 : meal.mealType === "lunch" ? Math.min(lunchAfter, stopCount - 1) : stopCount - 1,
  }));
}

/**
 * A start is valid when the day built with it has no schedule problem: every visit and meal full length inside its opening hours,
 * nothing overlapping, nothing past midnight. No start is exempt, the day's own start included: a day whose own schedule has such a
 * problem accepts only a start that removes it.
 */
function startIsValid(withStart: V2Day): boolean {
  return scheduleProblems(withStart).size === 0;
}

function effectiveDay(city: CityPlannerModule, baseDay: V2Day, edit: DayCustomization, placeDetails: Record<string, ResolvedPlace>): V2Day {
  if (edit.startMinutes === undefined) return buildDay(city, baseDay, edit, placeDetails);
  const plain = buildDay(city, baseDay, { ...edit, startMinutes: undefined }, placeDetails);
  const chosen = buildDay(city, baseDay, edit, placeDetails);
  // A saved start the day cannot hold (e.g. a visit would run past closing) is not applied: the day keeps its own start.
  return startIsValid(chosen) ? chosen : plain;
}

const START_CHOICES = Array.from({ length: (START_MAX - START_MIN) / 30 + 1 }, (_, i) => START_MIN + i * 30);

/** Can this day (with the customer's other edits) hold this start? */
export function isDayStartValid(city: CityPlannerModule, base: V2Plan, customizations: PlanCustomizations, dayNumber: number, minutes: number): boolean {
  const baseDay = base.days.find((d) => d.dayNumber === dayNumber);
  if (!baseDay) return false;
  const edit = customizations[String(dayNumber)] ?? {};
  const placeDetails = { ...(base.placeDetails ?? {}) };
  return startIsValid(buildDay(city, baseDay, { ...edit, startMinutes: minutes }, placeDetails));
}

/** The start choices of the day (06:00-20:00, every 30 minutes) that the day can hold. */
export function dayValidStarts(city: CityPlannerModule, base: V2Plan, customizations: PlanCustomizations, dayNumber: number): number[] {
  const baseDay = base.days.find((d) => d.dayNumber === dayNumber);
  if (!baseDay) return [];
  const edit = customizations[String(dayNumber)] ?? {};
  const placeDetails = { ...(base.placeDetails ?? {}) };
  return START_CHOICES.filter((minutes) => startIsValid(buildDay(city, baseDay, { ...edit, startMinutes: minutes }, placeDetails)));
}

export { nearestValidStart, scheduleProblems };

/**
 * Opt-in (city.tripHoursForAddedPlaces): a place the customer ADDS gets the hours the planner itself uses for that day's date (seasons,
 * dated exceptions, timetabled departures; tripHours.ts), not the place's stored hours, so creating, editing and adding follow the same
 * schedule rules. Plans without dates get the planner's dateless hours (with city.undatedKeepsFixedHours, as the planner: Barcelona).
 * Unset: unchanged (Prague).
 */
const CITY_FOR_DAY_DATE = new WeakMap<CityPlannerModule, Map<string, CityPlannerModule>>();
function cityForAddedPlaces(city: CityPlannerModule, baseDay: V2Day): CityPlannerModule {
  if (!city.tripHoursForAddedPlaces) return city;
  const key = baseDay.actualDate ?? "";
  let byDate = CITY_FOR_DAY_DATE.get(city);
  if (!byDate) CITY_FOR_DAY_DATE.set(city, (byDate = new Map()));
  let resolved = byDate.get(key);
  const dates = baseDay.actualDate ? [baseDay.actualDate] : null;
  if (!resolved) byDate.set(key, (resolved = { ...city, places: resolvePlacesForTrip(city.placesForDates ? city.placesForDates(city.places, dates) : city.places, dates, { undatedKeepsFixedHours: city.undatedKeepsFixedHours }) }));
  return resolved;
}

function buildDay(city: CityPlannerModule, baseDay: V2Day, edit: DayCustomization, placeDetails: Record<string, ResolvedPlace>): V2Day {
  const baseStops = new Map(baseDay.stops.map((s) => [s.id, s]));
  // Stored edits are re-checked: a stop is either one of the original day's or a real main-stop place of this city.
  const order = (edit.order ?? baseDay.stops.map((s) => s.id)).filter((id) => baseStops.has(id) || (!!city.metadataById(id) && !!resolvePlannerPlace(id, city.places)));
  const stops = order.map((id) => {
    const stop = baseStops.get(id) ?? resolveStop(cityForAddedPlaces(city, baseDay), id, 0, placeDetails, baseDay.weekday ?? null);
    const minutes = edit.durations?.[id];
    return {
      ...stop,
      visitDurationMinutes: minutes ?? stop.visitDurationMinutes,
      warnings: stop.warnings.filter((w) => w.textAr !== TIMING_WARNING_AR),
    };
  });
  if (stops.length === 0) return baseDay;

  const legs: PlannerRouteLeg[] = stops.slice(0, -1).map((stop, i) => city.routeLeg(stop.id, stops[i + 1].id));
  const timelineStops: TimelineStopInput[] = stops.map((stop) => ({
    placeId: stop.id,
    visitDurationMinutes: stop.visitDurationMinutes,
    hours: stop.hours,
    preferredTime: city.metadataById(stop.id)?.preferredTime ?? "anytime",
    arrivalBufferMinutes: stop.visitMode === "outside" ? undefined : city.metadataById(stop.id)?.arrivalBufferMinutes,
    approachMarginMinutes: city.metadataById(stop.id)?.approachMarginMinutes,
    lateStartForDeparture: city.metadataById(stop.id)?.lateStartForDeparture,
    lunchInside: city.metadataById(stop.id)?.lunchInside,
    showWindow: city.metadataById(stop.id)?.showWindow,
  }));
  const month = baseDay.actualDate ? Number(baseDay.actualDate.slice(5, 7)) : null;
  // Opt-in (city.dayStartFloor): without a start the customer chose, the day keeps the planned floor; a chosen start always wins.
  const startFloor = baseDay.actualDate ? (city.dayStartFloor?.(baseDay.actualDate) ?? null) : null;
  const floorMinutes = startFloor && edit.startMinutes == null ? startFloor.minutes : null;
  const breakfastMeal = (baseDay.mealStops ?? []).find((m) => m.mealType === "breakfast");
  const hasBreakfast = !!breakfastMeal;
  // Cities with `mealLegsInTimeline`: lunch is placed from the edited day's real timeline, like a new plan. Cities with
  // mealStops.lunchFromTimeline: the same, only for a lunch that was placed that way (a lunch saved before the rule keeps its position).
  const lunchByClock = !!city.mealStops.lunchFromTimeline && (baseDay.mealStops ?? []).some((meal) => meal.mealType === "lunch" && meal.placedByClock);
  const lunchAfterIndex = city.mealLegsInTimeline || lunchByClock
    ? lunchPlacementFromTimeline(timelineStops, legs, baseDay.weekday ?? null, month, breakfastMeal ? { placeId: breakfastMeal.id, hours: breakfastMeal.hours } : false, edit.startMinutes ?? null, timelineLegBetween(city), !!city.mealStops.lunchAfterLastStop, floorMinutes)?.afterIndex
    : city.mealStops.lunchByClock
      ? lunchIndexByClock(stops.map((stop) => stop.visitDurationMinutes), hasBreakfast)
      : undefined;
  const mealStops = placeMeals(baseDay, stops.length, lunchAfterIndex);
  const timelineMeals: TimelineMealInput[] = mealStops.map((meal) => ({ placeId: meal.id, mealType: meal.mealType, afterStopIndex: meal.afterStopIndex, hours: meal.hours, ...(meal.optional ? { optional: true } : {}), ...(meal.earliestStart !== undefined ? { earliestStart: meal.earliestStart } : {}), ...(meal.alignToFirstStop ? { alignToFirstStop: true } : {}) }));
  const timeline = buildBarcelonaDayTimeline(timelineStops, legs, timelineMeals, baseDay.weekday ?? null, month, edit.startMinutes ?? null, timelineLegBetween(city), floorMinutes);

  let day: V2Day = {
    ...baseDay,
    stops: withDaylightNotes(city, withShowWindowNotes(city, stops, timeline), timeline, month),
    legs,
    mealStops,
    timeline,
    totalVisitMinutes: stops.reduce((sum, stop) => sum + stop.visitDurationMinutes, 0),
    optionalNearby: baseDay.optionalNearby.filter((n) => !order.includes(n.id)),
  };
  if (startFloor) {
    // The floor's note follows the start: the default note without a chosen start, the reminder when the customer starts earlier.
    const kept = (day.notes ?? []).filter((text) => text !== startFloor.noteDefault && text !== startFloor.noteCustomerEarlier);
    const note = edit.startMinutes == null ? startFloor.noteDefault : edit.startMinutes < startFloor.minutes ? startFloor.noteCustomerEarlier : null;
    const notes = note ? [...kept, note] : kept;
    day = { ...day, notes };
    if (notes.length === 0) delete day.notes;
  }
  // Seasonal layer (dated days): the stops' seasonal notes for this date, and a seasonal evening idea only while it still fits the day.
  if (city.season && day.actualDate) {
    const season = city.season;
    const seasonDay = seasonDayOf(day);
    day = {
      ...day,
      stops: withSeasonStopNotes(season, day.stops, day.actualDate),
      optionalNearby: day.optionalNearby.filter((n) => !season.isSeasonalSuggestion(n.id) || (!!seasonDay && season.stillSuggested(n.id, seasonDay))),
    };
  }
  const late = new Set(findTimingViolations(day).filter((v) => v.kind === "stop").map((v) => v.placeId));
  if (late.size > 0) day = { ...day, stops: day.stops.map((s) => (late.has(s.id) ? { ...s, warnings: [...s.warnings, { textAr: TIMING_WARNING_AR }] } : s)) };
  return { ...day, mealLegs: buildMealAdjacentLegs(city, day) };
}

/**
 * Opt-in (city.editedDayText): a day whose places or order differ from the generated day gets the title and summary of the places it
 * has now. Days are handled in order, so the other days' titles are the ones the customer sees.
 */
function withEditedDayTexts(dayText: NonNullable<CityPlannerModule["editedDayText"]>, base: V2Plan, days: V2Day[]): V2Day[] {
  const out = [...days];
  out.forEach((day, index) => {
    const ids = day.stops.map((s) => s.id);
    const original = base.days[index].stops.map((s) => s.id);
    if (ids.length === original.length && ids.every((id, i) => id === original[i])) return;
    const otherTitles = new Set(out.filter((_, i) => i !== index).map((d) => d.title));
    const text = dayText(ids, day.dayNumber, otherTitles);
    out[index] = { ...day, title: text.title, summary: text.summary };
  });
  return out;
}

/** The plan as the customer edited it (the original when there are no edits), with the city's display texts (storedPlanForDisplay). */
export function applyPlanCustomizations(city: CityPlannerModule, storedBase: V2Plan, customizations: PlanCustomizations): V2Plan {
  const base = city.storedPlanForDisplay ? city.storedPlanForDisplay(storedBase) : storedBase;
  if (Object.keys(customizations).length === 0) return base;
  const placeDetails = { ...(base.placeDetails ?? {}) };
  const built = base.days.map((day) => {
    const edit = customizations[String(day.dayNumber)];
    return edit ? effectiveDay(city, day, edit, placeDetails) : day;
  });
  const days = city.editedDayText ? withEditedDayTexts(city.editedDayText, base, built) : built;
  if (!city.tripHoursForAddedPlaces) return { ...base, days, placeDetails };
  // Per-day hours: a place ADDED to a day that the plan already shows elsewhere keeps the plan-level record, and gets this day's own
  // record in dayPlaceDetails when its hours differ there; a place new to the plan gets this day's record as its only one.
  let dayPlaceDetails = base.dayPlaceDetails;
  days.forEach((day, index) => {
    const baseDay = base.days[index];
    const original = new Set(baseDay.stops.map((s) => s.id));
    for (const stop of day.stops) {
      if (original.has(stop.id) || !base.placeDetails?.[stop.id]) continue;
      placeDetails[stop.id] = base.placeDetails[stop.id];
      const own = withDayHours(base.placeDetails[stop.id], hoursOfPlaceIn(cityForAddedPlaces(city, baseDay).places, stop.id));
      if (own) dayPlaceDetails = { ...(dayPlaceDetails ?? {}), [String(day.dayNumber)]: { ...(dayPlaceDetails?.[String(day.dayNumber)] ?? {}), [stop.id]: own } };
    }
  });
  return { ...base, days, placeDetails, ...(dayPlaceDetails ? { dayPlaceDetails } : {}) };
}
