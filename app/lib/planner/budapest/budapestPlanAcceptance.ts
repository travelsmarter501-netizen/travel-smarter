import type { V2Plan, V2Day } from "../barcelonaV2Resolve";
import type { HoursInfo } from "../../hours";
import type { V2PlannerInterest } from "../v2PlannerTypes";
import { scheduleProblems } from "../plannerTimingGuard";
import { BUDAPEST_PLACES } from "./budapestPlaces";
import { BUDAPEST_SEASON_PLACES, BUDAPEST_SEASON_PLACE_IDS } from "./budapestSeason";
import { budapestRoof, hasPublishedDatedTimetable, isYearEndHoliday } from "./budapestHolidays";
import { budapestPlaceRelevance, getBudapestPlannerMetadataById } from "./budapestMetadata";
import { DAYLIGHT_PLACES, finalDayQuality, SUNSET_ESTIMATE_BY_MONTH } from "./budapestDayQuality";

/**
 * The customer's ACTUAL Budapest plan, judged day by day before payment (owner, 2026-12-03: "judge the customer's actual plan, every day
 * of the trip, not only holiday days"). The bar is the one the review tools used for the holiday days and the year-end sweep
 * (docs/budapest/tools/bud-holiday-acceptance.mts, bud-yearend-scope.mts, criteria A-I), moved here so the server decides with it; it is
 * not made stricter. Food, transfers and waits never count as activity.
 *
 *   A. activities (scheduled visits only) >= 180 min;
 *   B. worth it: >= 2 visits of >= 45 min whose relevance to the request is >= 5, or 1 visit of >= 120 min with relevance >= 5;
 *   C. food: a scheduled meal at a documented place (never only a "lunch break"); on a dated plan, confirmed open that date;
 *   D. an all-outdoor day needs enough varied content (3+ visits, or 2+ in different areas); it is then allowed, with a notice shown
 *      BEFORE payment (outdoor, weather-dependent; the indoor alternative only when the plan offers one confirmed open that date);
 *   E. dated plans: every visit and meal is open that date (never a confirmed closure, never "holiday hours not confirmed");
 *   F. the timing guard is clean (opening hours, last entry, tour slots, meal windows, no overlap, nothing past midnight);
 *   G. no repetition in the trip (a market VISITED once; its stalls as a meal on another day are allowed; the Fine Arts building once);
 *   H. dated plans: a nature walk never ends after the sunset estimate; other daylight places at most 30 min after dark;
 *   I. transfers at most 90 min in the day;
 *   J. no single wait of 60+ min between two items (the review tools' "wait" day);
 *   and a day without any visit never passes.
 *
 * Pure and deterministic: the same plan and request always give the same verdict. Nothing here trusts the browser; the server builds the
 * plan and calls this.
 */
export type BudapestDayFailure =
  | "empty"
  | "activities"
  | "worthwhile"
  | "food"
  | "outdoorContent"
  | "closed"
  | "timing"
  | "repeated"
  | "afterDark"
  | "transfers"
  | "wait";

export type BudapestDayVerdict = {
  dayNumber: number;
  date: string | null;
  pass: boolean;
  failures: BudapestDayFailure[];
  /** Human-readable detail per failure, for the review tools and logs (not shown to the customer). */
  detail: string[];
  activityMinutes: number;
  travelMinutes: number;
  longestWait: number;
  outdoorOnly: boolean;
  /** An indoor suggestion of the day, confirmed open that date (only meaningful on an all-outdoor day). */
  indoorAlternative: boolean;
};

export type BudapestPlanNotice = { kind: "outdoorDay"; dayNumber: number; date: string | null; indoorAlternative: boolean };

export type BudapestPlanVerdict = { ok: boolean; days: BudapestDayVerdict[]; notices: BudapestPlanNotice[] };

const ACTIVITY_MINUTES = 180;
/**
 * 2026-12-12 (owner: «اعمل الاتنين»): on 24, 25, 26 and 31 December most places close or close early, so a day there needs 2 hours of visits
 * instead of 3; the plan says it is a holiday (the day note BUDAPEST_HOLIDAY_DAY_NOTE_AR in budapestSeason.ts). The other criteria are unchanged.
 */
const HOLIDAY_ACTIVITY_MINUTES = 120;
const LIGHT_HOLIDAY_MONTH_DAYS: readonly string[] = ["12-24", "12-25", "12-26", "12-31"];
const CHRISTMAS_MONTH_DAYS: readonly string[] = ["12-24", "12-25", "12-26"];
const WORTH_MINUTES = 45;
const LONG_MINUTES = 120;
const WORTH_RELEVANCE = 5;
// 2026-12-13 (owner «لاقي حل»): 100 instead of 90; the last refused days were 91-100 minutes, mostly with the evening cruise.
const MAX_TRANSFER_MINUTES = 100;
const MAX_SINGLE_WAIT = 60;
const AFTER_DARK_ALLOWANCE = 30;
const NATURE_NO_DARK: ReadonlySet<string> = new Set(["margaret-island", "normafa-loop"]);
const MARKET_OF: Record<string, string> = {
  "advent-bazilika": "advent-bazilika",
  "advent-bazilika-food": "advent-bazilika",
  "vorosmarty-xmas": "vorosmarty-xmas",
  "vorosmarty-xmas-food": "vorosmarty-xmas",
};
const FINE_ARTS_BUILDING: ReadonlySet<string> = new Set(["museum-of-fine-arts", "mfab-gauguin"]);

type WithHours = { id: string; hours?: HoursInfo };
let hoursById: Map<string, HoursInfo | undefined> | null = null;
function hoursOf(placeId: string): HoursInfo | undefined {
  if (!hoursById) {
    const all: WithHours[] = [
      ...BUDAPEST_PLACES.attractions,
      ...BUDAPEST_PLACES.experiences,
      ...BUDAPEST_PLACES.foodPlaces,
      ...(BUDAPEST_PLACES.shoppingAreas as WithHours[]),
      ...(BUDAPEST_SEASON_PLACES as readonly WithHours[]),
    ];
    hoursById = new Map(all.map((p) => [p.id, p.hours]));
  }
  return hoursById.get(placeId);
}
const SEASON_IDS: ReadonlySet<string> = new Set(BUDAPEST_SEASON_PLACE_IDS);

/** A place's status on a date from its own data (the review tools' definition). */
export function budapestPlaceStatusOn(placeId: string, date: string): "no-hours" | "open" | "closed" | "unconfirmed" {
  const h = hoursOf(placeId);
  if (!h || (h.type !== "fixed" && h.type !== "variable")) return "no-hours";
  const ex = (h.dateExceptions ?? []).filter((e) => e.from <= date && date <= e.to);
  // A seasonal place (a market, a dated exhibition, a holiday restaurant) is plannable only on the dates its data names.
  if (SEASON_IDS.has(placeId)) return ex.some((e) => e.hours && !e.closed) ? "open" : "closed";
  if (ex.length === 0) return hasPublishedDatedTimetable(placeId) ? "open" : isYearEndHoliday(date) ? "unconfirmed" : "open";
  if (ex.some((e) => e.note?.startsWith("PLANNING EXCLUSION"))) return "unconfirmed";
  if (ex.some((e) => e.closed)) return "closed";
  return "open";
}

function outsideIds(day: V2Day): Set<string> {
  return new Set(day.stops.filter((s) => s.visitMode === "outside").map((s) => s.id));
}

export function judgeBudapestPlan(plan: Pick<V2Plan, "days">, request: { interests: readonly V2PlannerInterest[]; surpriseMe: boolean }): BudapestPlanVerdict {
  const relevance = budapestPlaceRelevance(request.interests, request.surpriseMe);

  // Trip-level repetition.
  const visitDays = new Map<string, number>();
  const marketDays = new Map<string, Set<number>>();
  let fineArtsVisits = 0;
  for (const day of plan.days) {
    for (const s of day.timeline?.stops ?? []) {
      visitDays.set(s.placeId, (visitDays.get(s.placeId) ?? 0) + 1);
      if (FINE_ARTS_BUILDING.has(s.placeId)) fineArtsVisits++;
    }
    // A market's stalls as a meal are not a visit (owner 2026-12-03): visits and suggestions count, meals do not.
    for (const id of [...(day.timeline?.stops ?? []).map((s) => s.placeId), ...(day.optionalNearby ?? []).map((o) => o.id)]) {
      const market = MARKET_OF[id];
      if (market) marketDays.set(market, new Set([...(marketDays.get(market) ?? []), day.dayNumber]));
    }
  }

  const days: BudapestDayVerdict[] = [];
  const notices: BudapestPlanNotice[] = [];
  for (const day of plan.days) {
    const date = day.actualDate ?? null;
    const failures = new Set<BudapestDayFailure>();
    const detail: string[] = [];
    const fail = (code: BudapestDayFailure, text: string) => {
      failures.add(code);
      detail.push(`${code}: ${text}`);
    };
    const stops = day.timeline?.stops ?? [];
    const outside = outsideIds(day);
    const roof = (id: string) => (outside.has(id) ? "outdoor" : budapestRoof(id));
    const meals = (day.timeline?.meals ?? []).filter((m) => !m.optional);
    const activityMinutes = stops.reduce((sum, s) => sum + (s.endMinutes - s.startMinutes), 0);
    const quality = finalDayQuality(day);

    if (stops.length === 0) fail("empty", "no visit");
    const minActivity = date && LIGHT_HOLIDAY_MONTH_DAYS.includes(date.slice(5, 10)) ? HOLIDAY_ACTIVITY_MINUTES : ACTIVITY_MINUTES;
    if (activityMinutes < minActivity) fail("activities", `${activityMinutes} min < ${minActivity}`);
    const worth = stops.filter((s) => s.endMinutes - s.startMinutes >= WORTH_MINUTES && relevance(s.placeId) >= WORTH_RELEVANCE);
    const long = stops.filter((s) => s.endMinutes - s.startMinutes >= LONG_MINUTES && relevance(s.placeId) >= WORTH_RELEVANCE);
    // 2026-12-13 (owner «لاقي حل»): on 24-26 December almost every museum is closed, so the day is not asked for a long visit (the holiday
    // day note explains it); the other criteria stay.
    const christmas = !!date && CHRISTMAS_MONTH_DAYS.includes(date.slice(5, 10));
    if (!christmas && worth.length < 2 && long.length < 1) fail("worthwhile", `${worth.length} visit(s) of ${WORTH_MINUTES}+ min with relevance ${WORTH_RELEVANCE}+, ${long.length} of ${LONG_MINUTES}+`);

    const documented = meals.filter((m) => m.placeId !== "lunch-break" && (!date || budapestPlaceStatusOn(m.placeId, date) !== "closed") && (!date || budapestPlaceStatusOn(m.placeId, date) !== "unconfirmed"));
    if (documented.length === 0) fail("food", meals.map((m) => m.placeId).join(", ") || "no meal");

    let outdoorOnly = false;
    let indoorAlternative = false;
    if (stops.length > 0 && stops.every((s) => roof(s.placeId) === "outdoor")) {
      outdoorOnly = true;
      const areas = new Set(stops.map((s) => getBudapestPlannerMetadataById(s.placeId)?.cluster));
      if (!(stops.length >= 3 || (stops.length >= 2 && areas.size >= 2))) fail("outdoorContent", `${stops.length} outdoor visit(s) in ${areas.size} area(s)`);
      indoorAlternative = (day.optionalNearby ?? []).some((o) => budapestRoof(o.id) === "indoor" && (!date || budapestPlaceStatusOn(o.id, date) === "open"));
    }

    if (date) {
      for (const x of [...stops, ...meals.filter((m) => m.placeId !== "lunch-break")]) {
        if (outside.has(x.placeId)) continue;
        const st = budapestPlaceStatusOn(x.placeId, date);
        if (st === "closed" || st === "unconfirmed") fail("closed", `${x.placeId} ${st} on ${date}`);
      }
    }

    const problems = [...scheduleProblems(day)];
    if (problems.length) fail("timing", problems.join(", "));

    const repeatedHere = stops.filter((s) => (visitDays.get(s.placeId) ?? 0) > 1).map((s) => s.placeId);
    if (repeatedHere.length) fail("repeated", repeatedHere.join(", "));
    for (const [market, onDays] of marketDays) {
      if (onDays.size > 1 && stops.some((s) => MARKET_OF[s.placeId] === market)) fail("repeated", `${market} on ${onDays.size} days`);
    }
    if (fineArtsVisits > 1 && stops.some((s) => FINE_ARTS_BUILDING.has(s.placeId))) fail("repeated", "Fine Arts building twice");

    if (date) {
      const sunset = SUNSET_ESTIMATE_BY_MONTH[Number(date.slice(5, 7))];
      const natureLate = stops.filter((s) => NATURE_NO_DARK.has(s.placeId) && s.endMinutes > sunset);
      const afterDark = stops.reduce((sum, s) => sum + (DAYLIGHT_PLACES.has(s.placeId) && !outside.has(s.placeId) ? Math.max(0, s.endMinutes - sunset) : 0), 0);
      if (natureLate.length) fail("afterDark", natureLate.map((s) => `${s.placeId} ends after the sunset estimate`).join(", "));
      else if (afterDark > AFTER_DARK_ALLOWANCE) fail("afterDark", `${afterDark} min of daylight places after dark`);
    }

    if (quality.travel > MAX_TRANSFER_MINUTES) fail("transfers", `${quality.travel} min > ${MAX_TRANSFER_MINUTES}`);
    if (quality.longestWait >= MAX_SINGLE_WAIT) fail("wait", `longest wait ${quality.longestWait} min`);

    const pass = failures.size === 0;
    days.push({ dayNumber: day.dayNumber, date, pass, failures: [...failures], detail, activityMinutes, travelMinutes: quality.travel, longestWait: quality.longestWait, outdoorOnly, indoorAlternative });
    if (pass && outdoorOnly) notices.push({ kind: "outdoorDay", dayNumber: day.dayNumber, date, indoorAlternative });
  }
  return { ok: days.length > 0 && days.every((d) => d.pass), days, notices };
}

// ── Which requests must be accepted before payment (owner, 2026-12-03) ─────────────────────────────────────────────────────────────
/** Version of the bar above, stored with every accepted plan (personalized_plan_accepted_plans.check_version). */
export const BUDAPEST_ACCEPTANCE_VERSION = "budapest-accept-2026-12-13";
/** Trips of this many days or more are sold only when every day passes (the 1-7-day release keeps its own bar). */
export const BUDAPEST_ACCEPTANCE_FROM_DAYS = 8;
/**
 * Nature-only requests (every chosen interest is nature / beach, not "surprise me") are judged from this many days (owner 2026-12-09,
 * when every interest opened to 10 days): measured on 400 plans (1-10 days x 10 sets x 4 date cases, 2026-12-09) nature only passes at
 * 1-2 days and fails at 3-10 (Budapest has about two days of nature content), so a longer nature-only trip is never sold unchecked.
 */
export const BUDAPEST_NATURE_ONLY_CHECK_FROM_DAYS = 3;
const NATURE_ONLY: readonly string[] = ["natureViews", "beachRelax"];

/**
 * True for the requests the judge decides before payment: 8+ days, or a dated trip that touches 24-26 Dec, 31 Dec or 1 Jan (it replaced
 * the old date block), and nature-only requests of BUDAPEST_NATURE_ONLY_CHECK_FROM_DAYS or more. Other requests keep the 1-7-day release
 * bar (a day without any visit is still refused, planPreflight.ts).
 */
export function budapestAcceptanceRequired(request: {
  days: number;
  dateMode: "flexible" | "specific";
  arrivalDate?: string;
  departureDate?: string;
  interests?: readonly string[];
  surpriseMe?: boolean;
}): boolean {
  if (request.days >= BUDAPEST_ACCEPTANCE_FROM_DAYS) return true;
  const interests = request.interests ?? [];
  const natureOnly = !request.surpriseMe && interests.length > 0 && interests.every((interest) => NATURE_ONLY.includes(interest));
  if (natureOnly && request.days >= BUDAPEST_NATURE_ONLY_CHECK_FROM_DAYS) return true;
  if (request.dateMode !== "specific" || !request.arrivalDate || !request.departureDate) return false;
  const day = new Date(`${request.arrivalDate}T00:00:00Z`);
  const end = new Date(`${request.departureDate}T00:00:00Z`);
  for (let n = 0; n < 31 && day <= end; n++, day.setUTCDate(day.getUTCDate() + 1)) if (isYearEndHoliday(day.toISOString().slice(0, 10))) return true;
  return false;
}

/** The customer-facing reason of a failing day (one, the most fundamental first): never the review detail. */
export type BudapestRefusalReason = "content" | "closed" | "food" | "schedule" | "daylight";
export function budapestRefusalReason(failures: readonly BudapestDayFailure[]): BudapestRefusalReason {
  if (failures.some((f) => f === "empty" || f === "activities" || f === "worthwhile" || f === "outdoorContent")) return "content";
  if (failures.includes("closed")) return "closed";
  if (failures.includes("food")) return "food";
  if (failures.includes("afterDark")) return "daylight";
  return "schedule";
}
