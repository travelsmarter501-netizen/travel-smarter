import { planningHoursOf, type HoursInfo, type Weekday } from "../hours";
import type { PreferredTime } from "./plannerTypes";
import type { PlannerRouteLeg } from "./plannerTransportTypes";

/**
 * Build Real Daily Timeline for Personalized Plans -- the Timeline Resolver.
 *
 * Pure, destination-agnostic-shaped, NO `server-only` dependency (mirrors barcelonaV2Density.ts's
 * own precedent: "stays testable directly via `npx tsx`") -- operates only on already-resolved
 * data the caller hands it (stop metadata, route legs, meal stops), never touches the Guide or
 * re-decides which places are selected. Called from barcelonaV2Resolve.ts, strictly AFTER Day
 * Builder -> Natural Cluster Reclaim -> Cross-Day Optimization -> Meal Stop resolution have all
 * already produced one day's FINAL stop list -- this file only decides WHEN, on the clock, each
 * already-decided stop happens. It never reorders stops, never changes which places are on the
 * day, never changes visitDurationMinutes, and never touches scoring.
 *
 * -- Honesty rules (the whole point of this task) ------------------------------------------------
 * - A `type: "fixed"` schedule + a known real weekday is the ONLY case ever treated as a hard
 *   constraint (matches barcelonaV2DateEligibility.ts's own reliability rules exactly -- this
 *   file re-derives nothing about weekday closure itself, it only reads the same HoursInfo shape
 *   for INTRA-day time-of-day fitting, which date-eligibility doesn't do).
 * - Every other case (`variable`/`event`/`always-open`/`temporarily-closed` is never reached here
 *   since date-eligibility already excludes it/missing hours/no known weekday) produces a window
 *   marked `approximate: true` -- never a fabricated precise claim.
 * - An unresolved transport leg NEVER receives an invented duration. A small internal-only
 *   buffer keeps the clock moving so the rest of the day doesn't collapse to the same instant,
 *   but it is never surfaced as a transport duration anywhere (see
 *   `UNRESOLVED_LEG_INTERNAL_BUFFER_MINUTES`'s own doc comment) -- the existing transport
 *   connector UI stays exactly as honest/unresolved as before this file existed.
 */

export type MealType = "breakfast" | "lunch" | "tapas" | "dinner";

export type TimelineWindow = {
  startMinutes: number;
  endMinutes: number;
  /** True whenever this window is NOT backed by a verified `type: "fixed"` schedule matched
   * against a known real weekday -- i.e. flexible/unknown hours, no arrival date, or (rare) a
   * visit that had to be truncated/best-effort-placed against a tight closing time. Never
   * exposed to the customer as verification jargon -- see barcelonaV2Resolve.ts's own
   * customer-facing wording ("الوقت تقريبي"). */
  approximate: boolean;
};

export type TimelineStopWindow = TimelineWindow & { placeId: string };
export type TimelineMealWindow = TimelineWindow & { placeId: string; mealType: MealType; afterStopIndex: number; /** An optional meal (cities with flexibleMeals: dinner). */ optional?: boolean };

/**
 * Timeline Final Customer-Experience Polish -- a genuinely large, unscheduled gap between two
 * consecutive timeline entries (see FREE_TIME_GAP_THRESHOLD_MINUTES). Never a fabricated venue or
 * activity -- just the open window itself, rendered as a lightweight "free time" block so a big
 * silent jump on the clock reads as an intentional pause, not a broken schedule.
 */
export type FreeTimeBlock = { startMinutes: number; endMinutes: number };

export type DayTimeline = {
  dayStartMinutes: number;
  dayEndMinutes: number;
  stops: TimelineStopWindow[];
  meals: TimelineMealWindow[];
  /** True when ANY stop or meal in this day is approximate (see TimelineWindow) -- drives the
   * day-level "الوقت تقريبي" note so individual cards don't need repeated caveats. */
  approximate: boolean;
  /** Gaps of at least FREE_TIME_GAP_THRESHOLD_MINUTES between two consecutive scheduled entries
   * -- see this file's own header comment on FreeTimeBlock. */
  freeTimeBlocks: FreeTimeBlock[];
  /** End of the day's program: the last stop or non-optional meal (an optional dinner is not counted). */
  activityEndMinutes?: number;
};

export type TimelineStopInput = {
  placeId: string;
  visitDurationMinutes: number;
  hours?: HoursInfo;
  preferredTime: PreferredTime;
  /** Minutes to arrive before the visit starts (a guided tour at a set time); omitted = 0, as before. */
  arrivalBufferMinutes?: number;
  /** Something to see only in the first `minutes` of every `everyMinutes`: wait for the next window when that costs at most `maxWaitMinutes`. */
  /** `offsetMinutes` (optional, default 0): the windows start at offset, offset + every, ... (e.g. 30-minute slots at :15 and :45). */
  showWindow?: { everyMinutes: number; minutes: number; maxWaitMinutes: number; offsetMinutes?: number };
  /** Optional (PlannerPlaceMetadata.approachMarginMinutes): this place's own margin on the way in, and a 5-minute grid for its start. */
  approachMarginMinutes?: number;
  /** Optional (PlannerPlaceMetadata.lateStartForDeparture): a timetabled departure the day may start later for. */
  lateStartForDeparture?: true;
  /** Optional (PlannerPlaceMetadata.lunchInside): lunch right after this place when that slot is no worse (lunchPlacementFromTimeline). */
  lunchInside?: true;
};

/** How much later (cost minutes) a lunch right after a lunchInside place may be than the clock's best slot. */
const LUNCH_INSIDE_TOLERANCE = 15;

/** The grid a stop with its own approach margin starts on (approachMarginMinutes). */
const APPROACH_ROUNDING_MINUTES = 5;
/** A wait before an opening of at least this long, after free outdoor places only, becomes a later start (see the end of buildBarcelonaDayTimeline). */
const ALIGN_MIN_WAIT_MINUTES = 15;
/** Breakfast.alignToFirstStop: the smallest wait for the first visit's opening that moves breakfast later. */
const BREAKFAST_ALIGN_MIN_WAIT = 30;
const ALIGN_LATEST_OPENING = 11 * 60;
const ALIGN_MAX_SHIFT_MINUTES = 60;
const LATE_START_MIN_WAIT = 45;
const LATE_START_MAX_MINUTES = 90;
const LATE_START_STEP_MINUTES = 15;
/** The lunch may start up to this many minutes after the latest start that ends it by its target latest (13:15 + 15 = 13:30). */
const LATE_START_LUNCH_SLACK = 15;

/** A lunch break with no set restaurant (cities with flexibleMeals): taken in the area of the stop before it. */
export const LUNCH_BREAK_ID = "lunch-break";

/** Whether a visit that starts at `startMinutes` begins inside the place's show window. */
export function startsInShowWindow(startMinutes: number, showWindow: { everyMinutes: number; minutes: number; offsetMinutes?: number }): boolean {
  return showWindowPhase(startMinutes, showWindow) < showWindow.minutes;
}

/** Minutes since the last window opened (0 = a window opens exactly then). Without an offset this is `start % every`, as before. */
function showWindowPhase(startMinutes: number, showWindow: { everyMinutes: number; offsetMinutes?: number }): number {
  const offset = showWindow.offsetMinutes ?? 0;
  if (offset === 0) return startMinutes % showWindow.everyMinutes;
  return (((startMinutes - offset) % showWindow.everyMinutes) + showWindow.everyMinutes) % showWindow.everyMinutes;
}

export type TimelineMealInput = {
  placeId: string;
  mealType: MealType;
  /** -1 means "before the day's first stop" (breakfast) -- every other meal type sits after a
   * real stop index, same as before. */
  afterStopIndex: number;
  hours?: HoursInfo;
  /** Cities with flexibleMeals: an optional meal (dinner) -- placed after the day's program, not counted in its end. */
  optional?: boolean;
  /** Cities with flexibleMeals: this meal's own earliest start (e.g. dinner from 18:00 instead of 20:00). */
  earliestStart?: number;
  /** Breakfast only (CityMealStopRules.breakfastNearFirstOpening): placed later when the first visit would wait for its opening. */
  alignToFirstStop?: boolean;
};

// ── Centralized policy (destination-level defaults, per this task's own "keep the policy
// centralized" instruction) -------------------------------------------------------------------

/** Normal sightseeing day default -- see this task's own suggested concept. */
export const DEFAULT_DAY_START_MINUTES = 9 * 60;

/**
 * A day whose FIRST stop's own `preferredTime` bucket is inherently a late-in-the-day thing
 * (a sunset viewpoint, an evening show) shouldn't pretend to start at 09:00 -- this table is the
 * ONLY place that decision is made. Every bucket not listed here keeps the 09:00 default. Real
 * opening hours (checked below, when verified) can still push the start even later than this
 * table suggests; they never pull it earlier than what the venue's own hours allow.
 */
const START_BUCKET_OVERRIDE_MINUTES: Partial<Record<PreferredTime, number>> = {
  afternoon: 12 * 60,
  "daytime/evening": 10 * 60,
  evening: 16 * 60,
  "daytime/sunset": 10 * 60,
  sunset: 16 * 60,
};

/**
 * Surprise Me Quality V2, Part C -- a "sunset"-bucketed stop's actual clock placement previously
 * depended only on ITS OWN bucket when it happened to be the day's first stop (via
 * `deriveDayStartMinutes` above); every other position just inherited whatever the day's
 * accumulated clock already was, which is not decided by time-of-day at all (Route Optimizer/
 * Cross-Day order stops for geography, per `deriveDayStartMinutes`'s own doc comment). Measured
 * live: sunset-catamaran-sail landing at 15:00 mid-trip, hours before any real Barcelona sunset.
 * This table/floor is the fix -- a per-stop MINIMUM start applied at placement time (below),
 * additive to the existing day-start derivation, which stays completely untouched (still governs
 * only whether the whole day itself starts late).
 *
 * Deliberately coarse, reviewed, non-astronomical monthly buckets (never a live sunset API, per
 * this task's explicit instruction) -- roughly Barcelona's typical sunset clock time each month,
 * used only to pick a conservative "not obviously wrong" floor, never claimed as precise.
 */
const SEASONAL_SUNSET_MINUTES_BY_MONTH: Record<number, number> = {
  1: 17 * 60 + 30,
  2: 18 * 60,
  3: 19 * 60,
  4: 20 * 60,
  5: 20 * 60 + 45,
  6: 21 * 60 + 15,
  7: 21 * 60 + 15,
  8: 20 * 60 + 30,
  9: 19 * 60 + 30,
  10: 18 * 60 + 30,
  11: 17 * 60 + 30,
  12: 17 * 60 + 15,
};

/** Minutes before the seasonal sunset estimate a "sunset" experience should realistically begin,
 * so its visit genuinely spans dusk rather than starting right as the sun is already down. */
const SUNSET_LEAD_MINUTES = 45;

/**
 * The earliest a "sunset"-bucketed stop should ever be placed, or `null` for every other bucket
 * (no floor -- their placement is unchanged). When the real calendar month is known, uses the
 * seasonal estimate above; otherwise falls back to the SAME generic value
 * `START_BUCKET_OVERRIDE_MINUTES.sunset` already uses for day-start derivation, so a flexible-mode
 * plan never gets a fabricated season-specific number, only the existing, already-reviewed
 * generic evening floor.
 */
function minimumStartForPreferredTime(preferredTime: PreferredTime, month: number | null): number | null {
  if (preferredTime !== "sunset") return null;
  if (month && SEASONAL_SUNSET_MINUTES_BY_MONTH[month]) {
    return SEASONAL_SUNSET_MINUTES_BY_MONTH[month] - SUNSET_LEAD_MINUTES;
  }
  return START_BUCKET_OVERRIDE_MINUTES.sunset ?? null;
}

/** Small, conservative transition buffer applied once per leg -- exiting an attraction, finding
 * the station, minor delays. Deliberately flat and small (never compounded per stop count) per
 * this task's own "keep it conservative, do NOT inflate every leg excessively" instruction. */
export const INTER_STOP_BUFFER_MINUTES = 15;

/**
 * Bounded, NEVER-displayed-as-verified internal scheduling buffer, used ONLY when a leg's
 * transport is genuinely unresolved (see PlannerRouteLeg.sourceStatus === "unresolved") -- exists
 * purely so an unresolved leg doesn't collapse the next stop's time onto the previous one's exact
 * end time. This number is NEVER read by any UI as a transport duration; the transport connector
 * keeps showing its existing honest "شوف التنقل على الخرائط" state regardless of this value. Its
 * only effect is advancing the internal clock, and it always marks the day `approximate`.
 */
export const UNRESOLVED_LEG_INTERNAL_BUFFER_MINUTES = 20;

/** All customer-facing times round UP to this boundary -- one consistent policy (this task's own
 * section 17), chosen over 5/10 min as the least falsely-precise while staying useful. */
export const TIME_ROUNDING_MINUTES = 15;

/**
 * Timeline Final Customer-Experience Polish -- a gap between two consecutive scheduled entries
 * at or above this size is genuinely large enough to call out as "free time" rather than a
 * normal transition. Matches the >180min bar this task's own audit was framed around -- smaller,
 * completely normal gaps (a short rest, a bit of slack before the next stop) stay silent so the
 * timeline doesn't clutter every day with a block for a routine 90-minute gap.
 */
export const FREE_TIME_GAP_THRESHOLD_MINUTES = 180;

/**
 * Meal durations are a scheduling ESTIMATE, not Guide data -- no `foodPlaces` record carries a
 * "how long does a meal take" field (real Guide `visitDurationMinutes` only exists for main-stop
 * attractions/experiences/shopping areas). Conservative, typical values, clearly isolated here
 * so they're never confused with verified data.
 */
export const MEAL_ASSUMED_DURATION_MINUTES: Record<MealType, number> = { breakfast: 45, lunch: 75, tapas: 90, dinner: 90 };

/**
 * Preferred scheduling window per meal type -- `earliest`/`latest` are soft targets (the real
 * day's own pace always wins if it runs later; a meal is never scheduled BEFORE the previous
 * stop realistically ends), `representative` is the single point-in-time used to check a
 * candidate's real hours both at meal-stop SELECTION time (barcelonaV2MealStops.ts) and here at
 * placement time, so the same real-hours judgment is used consistently in both places.
 */
export const MEAL_TARGET_WINDOW: Record<MealType, { earliest: number; latest: number; representative: number }> = {
  breakfast: { earliest: 8 * 60, latest: 9 * 60 + 30, representative: 8 * 60 + 30 },
  lunch: { earliest: 12 * 60 + 30, latest: 14 * 60 + 30, representative: 13 * 60 },
  tapas: { earliest: 19 * 60, latest: 21 * 60, representative: 19 * 60 + 30 },
  dinner: { earliest: 20 * 60, latest: 22 * 60, representative: 20 * 60 + 30 },
};

// ── Hours-window helpers (shared by meal-stop selection AND timeline placement) ────────────────

// "HH:MM" strings come from a small set of stored schedules and are parsed thousands of times when a city tries every order of a day
// (Prague's day balance): parsed once each.
const MINUTES_OF_TIME = new Map<string, number>();
function timeToMinutes(time: string): number {
  let minutes = MINUTES_OF_TIME.get(time);
  if (minutes === undefined) {
    const [h, m] = time.split(":").map(Number);
    minutes = h * 60 + m;
    MINUTES_OF_TIME.set(time, minutes);
  }
  return minutes;
}

const ALL_WEEKDAYS: Weekday[] = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

function intervalsEqual(a: { open: string; close: string }[] = [], b: { open: string; close: string }[] = []): boolean {
  if (a.length !== b.length) return false;
  return a.every((iv, i) => iv.open === b[i].open && iv.close === b[i].close);
}

/**
 * When the real calendar weekday isn't known (flexible/undated plan) but the place's `type:
 * "fixed"` schedule happens to be IDENTICAL on every single weekday (a common case for a major
 * attraction with no weekly closure -- e.g. Sagrada Família's own 09:00 daily opening), using
 * that schedule isn't "pretending to know the weekday" -- the schedule doesn't depend on it. This
 * returns an arbitrary stand-in weekday in that one safe case, or `null` otherwise (including
 * every case where the schedule genuinely varies by weekday, which would be an unsafe guess).
 * `approximate` on the resulting window still stays `true` when the real weekday is unknown --
 * this only improves the STARTING TIME chosen, never the honesty label shown to the customer
 * (see this task's own section 14: a flexible plan's timing is always "قد تحتاج تعديل").
 */
// Whether a weekly schedule is identical on every weekday: a property of the (never mutated) schedule object, kept per object.
const DAY_INVARIANT_SCHEDULE = new WeakMap<object, boolean>();
function resolveEffectiveWeekday(rawHours: HoursInfo | undefined, weekday: Weekday | null): Weekday | null {
  if (weekday) return weekday;
  // Seasonal places carry a per-trip planning schedule (hours.ts planningHoursOf); every other place is unchanged.
  const hours = planningHoursOf(rawHours);
  if (!hours || hours.type !== "fixed") return null;
  let invariant = DAY_INVARIANT_SCHEDULE.get(hours.schedule);
  if (invariant === undefined) {
    const [first, ...rest] = ALL_WEEKDAYS.map((day) => hours.schedule[day] ?? []);
    invariant = rest.every((intervals) => intervalsEqual(first, intervals));
    DAY_INVARIANT_SCHEDULE.set(hours.schedule, invariant);
  }
  return invariant ? "monday" : null;
}

/**
 * Returns the real {open, close} interval (in minutes-since-midnight, `close` possibly >= 24*60
 * for an overnight interval) that COVERS `minutes` on `weekday`, or `null` when no interval
 * covers it (including every case where hours aren't a verified `type: "fixed"` schedule, or the
 * weekday itself isn't known AND the schedule varies by weekday -- callers treat `null` as "not
 * verifiable", never as "closed"). See `resolveEffectiveWeekday` for the one safe flexible-mode
 * exception (a day-invariant fixed schedule).
 */
export function findCoveringInterval(rawHours: HoursInfo | undefined, weekday: Weekday | null, minutes: number): { open: number; close: number } | null {
  // Seasonal places carry a per-trip planning schedule (hours.ts planningHoursOf); every other place is unchanged.
  const hours = planningHoursOf(rawHours);
  const effectiveWeekday = resolveEffectiveWeekday(hours, weekday);
  if (!hours || hours.type !== "fixed" || !effectiveWeekday) return null;
  const intervals = hours.schedule[effectiveWeekday] ?? [];
  for (const interval of intervals) {
    const open = timeToMinutes(interval.open);
    let close = timeToMinutes(interval.close);
    if (close <= open) close += 24 * 60; // crosses midnight
    if (minutes >= open && minutes < close) return { open, close };
  }
  return null;
}

/**
 * Returns the opening time (minutes-since-midnight) of the earliest interval on `weekday` that
 * starts at or after `minutes`, or `null` when no such interval exists (hours not verified/fixed,
 * weekday unknown with a weekday-varying schedule, or every interval today already ended before
 * `minutes`).
 */
export function findNextOpeningOnOrAfter(rawHours: HoursInfo | undefined, weekday: Weekday | null, minutes: number): number | null {
  // Seasonal places carry a per-trip planning schedule (hours.ts planningHoursOf); every other place is unchanged.
  const hours = planningHoursOf(rawHours);
  const effectiveWeekday = resolveEffectiveWeekday(hours, weekday);
  if (!hours || hours.type !== "fixed" || !effectiveWeekday) return null;
  const intervals = hours.schedule[effectiveWeekday] ?? [];
  const opens = intervals.map((interval) => timeToMinutes(interval.open)).filter((open) => open >= minutes);
  if (opens.length === 0) return null;
  return Math.min(...opens);
}

/**
 * Whether a real `type: "fixed"` schedule on `weekday` covers the meal type's own representative
 * check-time (see MEAL_TARGET_WINDOW) -- used by barcelonaV2MealStops.ts to skip a candidate
 * whose real hours plainly don't support this meal type (e.g. a lunch-only bar considered for a
 * dinner slot), so a genuinely closed-at-that-time venue is never selected in the first place.
 * Returns `true` (never excludes) when hours aren't verified/fixed or the weekday is unknown --
 * exactly the same "absence of proof is not proof of closure" rule used everywhere else in this
 * project.
 */
export function isLikelyOpenForMealType(rawHours: HoursInfo | undefined, weekday: Weekday | null, mealType: MealType): boolean {
  // Seasonal places carry a per-trip planning schedule (hours.ts planningHoursOf); every other place is unchanged.
  const hours = planningHoursOf(rawHours);
  if (!hours || hours.type !== "fixed") return true;
  // 2026-12-13: without dates, a schedule that is the same every day (an undated trip's shared window, tripHours.ts) is checked too, so a
  // place open only in the morning is never the evening meal (La Cova Fumada, "tapas" at 13:00 with no time). Unknown weekdays: unchanged.
  const day = resolveEffectiveWeekday(hours, weekday);
  if (!day) return true;
  return findCoveringInterval(hours, day, MEAL_TARGET_WINDOW[mealType].representative) !== null;
}

/**
 * Round 3A Exact-Date Hours Safety Fix -- the LATEST real closing time (minutes-since-midnight,
 * possibly >= 24*60 for an overnight interval) across every interval on `weekday`, or `null`
 * when not verifiable (same "not verifiable, never treated as closed" rule as every other helper
 * in this file). Used only by `fitWindow`'s own no-usable-interval fallback (see its own comment)
 * to cap a displayed window at the real end of the day's schedule instead of floating an
 * arbitrary, valid-looking clock time past real closing.
 */
function findLastClosingMinutesForWeekday(rawHours: HoursInfo | undefined, weekday: Weekday | null): number | null {
  // Seasonal places carry a per-trip planning schedule (hours.ts planningHoursOf); every other place is unchanged.
  const hours = planningHoursOf(rawHours);
  const effectiveWeekday = resolveEffectiveWeekday(hours, weekday);
  if (!hours || hours.type !== "fixed" || !effectiveWeekday) return null;
  const intervals = hours.schedule[effectiveWeekday] ?? [];
  if (intervals.length === 0) return null;
  const closes = intervals.map((interval) => {
    const open = timeToMinutes(interval.open);
    let close = timeToMinutes(interval.close);
    if (close <= open) close += 24 * 60;
    return close;
  });
  return Math.max(...closes);
}

function roundUpToBoundary(minutes: number, boundary: number = TIME_ROUNDING_MINUTES): number {
  return Math.ceil(minutes / boundary) * boundary;
}

/**
 * Schedule Quality Audit fix: derives the day's start from the EARLIEST-appropriate bucket
 * across ALL of the day's stops, never just `stops[0]`'s own bucket. Route Optimizer/Cross-Day
 * Optimization order stops for GEOGRAPHIC efficiency, not time-of-day semantics (out of this
 * file's scope to change -- see this task's own "do not rebuild Day Builder" instruction), so an
 * evening-flavored stop (e.g. a flamenco show) can legitimately land at position 0 of a day that
 * is otherwise a normal daytime day. Trusting only `stops[0]` pushed the WHOLE day to a 16:00
 * start in exactly that measured case, scheduling the day's real daytime/sunset stops at 21:00+
 * and a following meal well past midnight -- a genuine timeline bug, fixed here (not by touching
 * stop order). A day only starts late when EVERY stop on it is late-appropriate.
 */
function deriveDayStartMinutes(preferredTimes: PreferredTime[]): number {
  if (preferredTimes.length === 0) return DEFAULT_DAY_START_MINUTES;
  return Math.min(...preferredTimes.map((preferredTime) => START_BUCKET_OVERRIDE_MINUTES[preferredTime] ?? DEFAULT_DAY_START_MINUTES));
}

/**
 * Fits one stop/meal's placement against its real hours (if verifiable), returning the actual
 * {start, end, approximate} to use. `earliestStart` is the clock position the day has already
 * reached (never scheduled earlier than this). Shared by both main stops and meal placement.
 */
function fitWindow(earliestStart: number, durationMinutes: number, rawHours: HoursInfo | undefined, weekday: Weekday | null, rounding: number = TIME_ROUNDING_MINUTES): TimelineWindow {
  // Seasonal places carry a per-trip planning schedule (hours.ts planningHoursOf); every other place is unchanged.
  const hours = planningHoursOf(rawHours);
  let start = roundUpToBoundary(earliestStart, rounding);
  // Customer-facing honesty flag: true whenever the real calendar weekday isn't known, even if
  // the hours math below still manages to use a day-invariant fixed schedule internally (see
  // resolveEffectiveWeekday's own doc comment) -- flexible-mode timing is always "قد تحتاج
  // تعديل" per this task's own section 14, regardless of how good the underlying data is.
  let approximate = !weekday || !hours || hours.type !== "fixed";
  // Whether real hours math can be attempted at all -- unlike `approximate` above, this DOES
  // allow the day-invariant flexible-mode exception.
  const canUseHours = !!hours && hours.type === "fixed" && resolveEffectiveWeekday(hours, weekday) !== null;

  // Opt-in (hours.startsAtOpening): each opening interval is one timetabled departure / session. The visit starts EXACTLY at the first
  // departure at or after the arrival (no quarter-hour rounding, which would move it off a real :20 / :40 departure) and must fit inside
  // that interval. No departure left today: the same capped "no real time available" result as below, so the guard flags it.
  if (canUseHours && hours.startsAtOpening) {
    const effective = resolveEffectiveWeekday(hours, weekday)!;
    const departures = (hours.schedule[effective] ?? [])
      .map((range) => ({ open: timeToMinutes(range.open), close: timeToMinutes(range.close) <= timeToMinutes(range.open) ? timeToMinutes(range.close) + 1440 : timeToMinutes(range.close) }))
      .filter((range) => range.open >= earliestStart && range.close - range.open >= durationMinutes)
      .sort((a, b) => a.open - b.open);
    if (departures.length > 0) return { startMinutes: departures[0].open, endMinutes: departures[0].open + durationMinutes, approximate };
    const lastClose = findLastClosingMinutesForWeekday(hours, weekday);
    return lastClose !== null ? { startMinutes: Math.min(start, lastClose), endMinutes: lastClose, approximate: true } : { startMinutes: start, endMinutes: start + durationMinutes, approximate: true };
  }

  if (canUseHours) {
    let covering = findCoveringInterval(hours, weekday, start);
    if (!covering) {
      const nextOpen = findNextOpeningOnOrAfter(hours, weekday, start);
      if (nextOpen !== null) {
        start = roundUpToBoundary(nextOpen);
        // Round 3A Bug A fix: previously this branch returned `start + durationMinutes` as the
        // end time WITHOUT ever checking it against the interval it just bumped into -- a visit
        // longer than that interval could run past real closing while still being marked
        // `approximate: false` (false-confidence overrun). Re-resolving the covering interval at
        // the bumped `start` (guaranteed to find it, since `start` now sits exactly at that
        // interval's own opening boundary or later within it) lets the SAME truncation check
        // below run for this case too, instead of duplicating it.
        covering = findCoveringInterval(hours, weekday, start);
      }
    }
    if (covering) {
      let end = start + durationMinutes;
      if (end > covering.close) {
        // Real closing time can't accommodate the full visit from this arrival -- cap the
        // displayed end at the verified close time (never an impossible past-closing range) and
        // flag it so the day-level "الوقت تقريبي" note covers this instead of a false precise claim.
        end = covering.close;
        approximate = true;
      }
      return { startMinutes: start, endMinutes: end, approximate };
    }
    // Round 3A Bug B fix: verified fixed hours exist for this weekday, but nothing covers OR
    // follows `start` today (arriving after the last interval already closed, or rounding pushed
    // past a very short final interval). Previously this fell through to the final fallback below
    // and returned `start + durationMinutes` starting at whatever the accumulated clock already
    // was -- a plausible-looking full-duration visit that could sit hours past real closing,
    // weakly flagged only by the generic day-level "approximate" footnote. Never fabricate that:
    // cap the window at the day's own real last closing time instead, so it reads as "no real
    // time was actually available" rather than a normal slot.
    const lastClose = findLastClosingMinutesForWeekday(hours, weekday);
    if (lastClose !== null) {
      return { startMinutes: Math.min(start, lastClose), endMinutes: lastClose, approximate: true };
    }
    approximate = true;
  }

  return { startMinutes: start, endMinutes: start + durationMinutes, approximate: true };
}

function transportAdvance(leg: PlannerRouteLeg | undefined): { minutes: number; approximate: boolean } {
  if (leg && leg.sourceStatus !== "unresolved" && leg.recommendedMode) {
    const option = leg.options.find((o) => o.mode === leg.recommendedMode);
    if (option) {
      const travelMinutes = Math.round((option.durationMinutesMin + option.durationMinutesMax) / 2);
      return { minutes: travelMinutes + INTER_STOP_BUFFER_MINUTES, approximate: false };
    }
  }
  // Unresolved/no real data -- internal-only buffer, never shown as a transport duration (see
  // UNRESOLVED_LEG_INTERNAL_BUFFER_MINUTES's own doc comment).
  return { minutes: UNRESOLVED_LEG_INTERNAL_BUFFER_MINUTES, approximate: true };
}

/**
 * Finds every gap of at least FREE_TIME_GAP_THRESHOLD_MINUTES between two consecutive scheduled
 * entries (stops + meals, in chronological order) -- see FreeTimeBlock's own doc comment. Purely
 * a read of the already-computed windows; never influences scheduling itself.
 */
function computeFreeTimeBlocks(stopWindows: TimelineStopWindow[], mealWindows: TimelineMealWindow[]): FreeTimeBlock[] {
  const all = [...stopWindows, ...mealWindows].sort((a, b) => a.startMinutes - b.startMinutes);
  const blocks: FreeTimeBlock[] = [];
  for (let i = 0; i < all.length - 1; i++) {
    const gap = all[i + 1].startMinutes - all[i].endMinutes;
    if (gap >= FREE_TIME_GAP_THRESHOLD_MINUTES) {
      blocks.push({ startMinutes: all[i].endMinutes, endMinutes: all[i + 1].startMinutes });
    }
  }
  return blocks;
}

/**
 * Builds one day's real clock timeline from its ALREADY-FINAL stop list, route legs, and meal
 * stops. Never reorders or drops anything -- `stops`/`meals` are placed in the exact order/
 * structure the caller already decided (see this file's own header comment).
 */
export function buildBarcelonaDayTimeline(
  stops: TimelineStopInput[],
  legs: PlannerRouteLeg[],
  meals: TimelineMealInput[],
  weekday: Weekday | null,
  month: number | null = null,
  /** Customer-chosen day start (minutes after midnight); null = derived from the stops as before. */
  startMinutesOverride: number | null = null,
  /**
   * Optional (cities with `mealLegsInTimeline` or `mealTransfersInTimeline`, i.e. Prague and Barcelona): the real leg between any two places of the day. When given, the trip to and
   * from each meal is counted on the clock (breakfast -> first stop, stop -> meal, meal -> next stop) instead of a flat
   * 15-minute buffer and the stop-to-stop leg. Omitted = a flat 15-minute margin around meals (callers that place stops only, e.g. the beach guard).
   */
  legBetween?: (fromPlaceId: string, toPlaceId: string) => PlannerRouteLeg | undefined,
  /**
   * Optional (CityPlannerModule.dayStartFloor; Budapest 1 January): without a start the customer chose, the day starts no earlier than
   * this (minutes after midnight). Each place still follows its own hours. Omitted / null: unchanged.
   */
  startFloorMinutes: number | null = null
): DayTimeline {
  if (stops.length === 0) {
    return { dayStartMinutes: DEFAULT_DAY_START_MINUTES, dayEndMinutes: DEFAULT_DAY_START_MINUTES, stops: [], meals: [], approximate: true, freeTimeBlocks: [] };
  }
  const mealAdvance = (fromPlaceId: string, toPlaceId: string): number => {
    const advance = transportAdvance(legBetween?.(fromPlaceId, toPlaceId));
    if (advance.approximate) anyApproximate = true;
    return advance.minutes;
  };

  let clock = startMinutesOverride ?? Math.max(deriveDayStartMinutes(stops.map((s) => s.preferredTime)), startFloorMinutes ?? 0);
  let anyApproximate = false;
  let dayStartMinutes = clock;

  const stopWindows: TimelineStopWindow[] = [];
  const mealWindows: TimelineMealWindow[] = [];
  // Each stop's earliest possible start (before opening hours and rounding): the wait = window start - arrival.
  const arrivals: number[] = [];

  // Redesign Food Stops + Timeline UI: breakfast (afterStopIndex === -1) is scheduled BEFORE the
  // day's first stop, using its own real morning target window -- never the day-start bucket
  // used for sightseeing. When present, it genuinely becomes the day's earliest activity; the
  // first stop's own arrival time still respects its own opening hours via the normal fitWindow
  // call below (breakfast only ever pushes things later via the buffer, never earlier).
  const breakfast = meals.find((m) => m.afterStopIndex === -1);
  if (breakfast) {
    // Before the first stop: breakfast (every city), or -- cities with flexibleMeals, on a one-stop day that starts late -- lunch.
    const preType: MealType = breakfast.mealType === "lunch" ? "lunch" : "breakfast";
    const target = MEAL_TARGET_WINDOW[preType];
    const breakfastWindow = fitWindow(startMinutesOverride ?? Math.max(breakfast.earliestStart ?? target.earliest, startFloorMinutes ?? 0), MEAL_ASSUMED_DURATION_MINUTES[preType], breakfast.hours, weekday);
    mealWindows.push({ placeId: breakfast.placeId, mealType: preType, afterStopIndex: -1, ...breakfastWindow });
    if (breakfastWindow.approximate) anyApproximate = true;
    dayStartMinutes = breakfastWindow.startMinutes;
    clock = Math.max(clock, breakfastWindow.endMinutes + (legBetween && breakfast.placeId !== LUNCH_BREAK_ID ? mealAdvance(breakfast.placeId, stops[0].placeId) : INTER_STOP_BUFFER_MINUTES));
  }

  stops.forEach((stop, index) => {
    const sunsetFloor = minimumStartForPreferredTime(stop.preferredTime, month);
    const arrival = clock + (stop.arrivalBufferMinutes ?? 0);
    let earliestStart = sunsetFloor !== null ? Math.max(arrival, sunsetFloor) : arrival;
    if (stop.showWindow) {
      // A short wait for the next show window (e.g. the top of the hour) when it is close; otherwise the time stays as it is.
      const rounded = roundUpToBoundary(earliestStart);
      const wait = stop.showWindow.everyMinutes - showWindowPhase(rounded, stop.showWindow);
      if (!startsInShowWindow(rounded, stop.showWindow) && wait <= stop.showWindow.maxWaitMinutes) earliestStart = rounded + wait;
    }
    arrivals.push(earliestStart);
    const window = fitWindow(earliestStart, stop.visitDurationMinutes, stop.hours, weekday, stop.approachMarginMinutes !== undefined ? APPROACH_ROUNDING_MINUTES : TIME_ROUNDING_MINUTES);
    stopWindows.push({ placeId: stop.placeId, ...window });
    if (window.approximate) anyApproximate = true;
    // Round 3C.1 Day-Start Truth Rule: with no breakfast claiming the day-start slot, the
    // customer-facing "ابدأ يومك" banner must reflect THIS stop's own real resolved start --
    // never the generic preferredTime-bucket guess computed before hours/sunset-floor
    // resolution ran. Never overrides breakfast's own real window (set above, already correct).
    // Purely a reporting fix -- `clock` (the value that actually drives every later placement)
    // is untouched, so the rest of the schedule cannot change.
    if (index === 0 && !breakfast) dayStartMinutes = window.startMinutes;
    clock = window.endMinutes;

    let lastPlaceId = stop.placeId;
    for (const meal of meals.filter((m) => m.afterStopIndex === index)) {
      const target = MEAL_TARGET_WINDOW[meal.mealType];
      // A lunch break has no place of its own: it is taken where the previous stop is, and the walk to the next stop is the
      // normal stop-to-stop leg.
      const breakHere = meal.placeId === LUNCH_BREAK_ID;
      const earliestStart = Math.max(clock + (legBetween && !breakHere ? mealAdvance(lastPlaceId, meal.placeId) : INTER_STOP_BUFFER_MINUTES), meal.earliestStart ?? target.earliest);
      if (!breakHere) lastPlaceId = meal.placeId;
      const mealWindow = fitWindow(earliestStart, MEAL_ASSUMED_DURATION_MINUTES[meal.mealType], meal.hours, weekday);
      mealWindows.push({ placeId: meal.placeId, mealType: meal.mealType, afterStopIndex: meal.afterStopIndex, ...mealWindow, ...(meal.optional ? { optional: true } : {}) });
      if (mealWindow.approximate) anyApproximate = true;
      clock = mealWindow.endMinutes;
    }

    if (index < stops.length - 1) {
      // Opt-in: the next place's own approach margin replaces the flat buffer (the walk itself is unchanged).
      const approach = stops[index + 1].approachMarginMinutes;
      if (legBetween && lastPlaceId !== stop.placeId) {
        // The customer walks from the meal to the next stop, not from the previous stop.
        clock += mealAdvance(lastPlaceId, stops[index + 1].placeId) + (approach !== undefined ? approach - INTER_STOP_BUFFER_MINUTES : 0);
      } else {
        const leg = legs[index];
        const advance = transportAdvance(leg);
        if (advance.approximate) anyApproximate = true;
        clock += advance.minutes + (approach !== undefined && !advance.approximate ? approach - INTER_STOP_BUFFER_MINUTES : 0);
      }
    }
  });

  // Opt-in (breakfast.alignToFirstStop; Barcelona 2026-12-04): the first visit waits BREAKFAST_ALIGN_MIN_WAIT+ minutes for its opening
  // after breakfast -> breakfast starts later (whole TIME_ROUNDING_MINUTES steps, no later than its target latest start, inside its own
  // hours), so the wait becomes a later breakfast. The visits keep their times. Never with a start the customer chose.
  if (breakfast?.alignToFirstStop && startMinutesOverride === null && breakfast.mealType === "breakfast") {
    const b = mealWindows.findIndex((m) => m.afterStopIndex === -1);
    const wait = stopWindows[0].startMinutes - arrivals[0];
    if (b >= 0 && wait >= BREAKFAST_ALIGN_MIN_WAIT) {
      const current = mealWindows[b];
      const walk = arrivals[0] - current.endMinutes;
      const latest = MEAL_TARGET_WINDOW.breakfast.latest;
      for (let shift = Math.floor(wait / TIME_ROUNDING_MINUTES) * TIME_ROUNDING_MINUTES; shift >= TIME_ROUNDING_MINUTES; shift -= TIME_ROUNDING_MINUTES) {
        const start = current.startMinutes + shift;
        if (start > latest) continue;
        const window = fitWindow(start, MEAL_ASSUMED_DURATION_MINUTES.breakfast, breakfast.hours, weekday);
        if (window.startMinutes !== start || window.endMinutes + walk > stopWindows[0].startMinutes) continue;
        mealWindows[b] = { ...current, ...window };
        dayStartMinutes = window.startMinutes;
        break;
      }
    }
  }

  // Opt-in (places with approachMarginMinutes; Budapest 2026-12-01, owner review): when the day opens with free outdoor places only and
  // then WAITS for the next place's opening (Heroes' Square at 09:00, then 40 min before the museum opens at 10:00), those first places
  // start later instead, so the wait becomes a later start. Never with a start the customer chose, a breakfast, or a meal before that
  // place; each moved place must stay inside its own hours. Every other city has no such place and is unchanged.
  if (startMinutesOverride === null && !breakfast && stops.length > 1) {
    // Only a MORNING opening (the place starts by ALIGN_LATEST_OPENING), never a timetabled departure or a show window, and at most
    // ALIGN_MAX_SHIFT_MINUTES: an evening cruise is not a reason to start the day in the afternoon.
    const k = stopWindows.findIndex((w, i) => i > 0 && w.startMinutes - arrivals[i] >= ALIGN_MIN_WAIT_MINUTES);
    const opening = k > 0 && stopWindows[k].startMinutes <= ALIGN_LATEST_OPENING && !stops[k].showWindow && !planningHoursOf(stops[k].hours)?.startsAtOpening;
    const lead = k > 0 ? stops.slice(0, k) : [];
    if (opening && lead.every((s) => s.approachMarginMinutes !== undefined) && !mealWindows.some((m) => m.afterStopIndex < k)) {
      const shift = Math.min(ALIGN_MAX_SHIFT_MINUTES, Math.floor((stopWindows[k].startMinutes - arrivals[k]) / APPROACH_ROUNDING_MINUTES) * APPROACH_ROUNDING_MINUTES);
      const moved = stopWindows.slice(0, k).map((w) => ({ ...w, startMinutes: w.startMinutes + shift, endMinutes: w.endMinutes + shift }));
      const fits = moved.every((w, i) => {
        const hours = planningHoursOf(stops[i].hours);
        if (!hours || hours.type !== "fixed") return true;
        if (resolveEffectiveWeekday(hours, weekday) === null) return true;
        const covering = findCoveringInterval(hours, weekday, w.startMinutes);
        return !!covering && w.endMinutes <= covering.close;
      });
      if (shift > 0 && fits) {
        moved.forEach((w, i) => (stopWindows[i] = w));
        dayStartMinutes = stopWindows[0].startMinutes;
      }
    }
  }

  // Opt-in (places with lateStartForDeparture; Budapest 2026-12-01, round 4, owner approved the test): a day that WAITS LATE_START_MIN_WAIT+
  // min for a timetabled departure (the evening cruise) starts later instead, by LATE_START_STEP_MINUTES steps up to LATE_START_MAX_MINUTES:
  // the latest start that keeps the departure, every place inside its hours and the lunch by its target latest. Never with a start the
  // customer chose (startMinutesOverride) or a breakfast. It does not add content: the wait becomes a later start.
  // Decided on the day WITH its lunch only (a timeline without meals, used to place the lunch, is left at the default start).
  if (startMinutesOverride === null && !breakfast && meals.some((m) => m.mealType === "lunch" && !m.optional)) {
    const d = stops.findIndex((s) => s.lateStartForDeparture);
    if (d > 0 && stopWindows[d].startMinutes - arrivals[d] >= LATE_START_MIN_WAIT) {
      const base = Math.max(deriveDayStartMinutes(stops.map((s) => s.preferredTime)), startFloorMinutes ?? 0);
      for (let shift = LATE_START_MAX_MINUTES; shift >= LATE_START_STEP_MINUTES; shift -= LATE_START_STEP_MINUTES) {
        const later = buildBarcelonaDayTimeline(stops, legs, meals, weekday, month, base + shift, legBetween);
        if (later.stops[d].startMinutes !== stopWindows[d].startMinutes) continue;
        const lunch = later.meals.find((m) => m.mealType === "lunch" && !m.optional);
        if (lunch && lunch.startMinutes > MEAL_TARGET_WINDOW.lunch.latest - MEAL_ASSUMED_DURATION_MINUTES.lunch + LATE_START_LUNCH_SLACK) continue;
        const fits = later.stops.every((w, i) => {
          const hours = planningHoursOf(stops[i].hours);
          if (!hours || hours.type !== "fixed" || resolveEffectiveWeekday(hours, weekday) === null) return true;
          const covering = findCoveringInterval(hours, weekday, w.startMinutes);
          return !!covering && w.endMinutes <= covering.close;
        });
        if (fits && later.stops[0].startMinutes > stopWindows[0].startMinutes) return later;
      }
    }
  }

  return {
    dayStartMinutes,
    dayEndMinutes: clock,
    stops: stopWindows,
    meals: mealWindows,
    approximate: anyApproximate,
    freeTimeBlocks: computeFreeTimeBlocks(stopWindows, mealWindows),
    ...(meals.some((m) => m.optional) || legBetween ? { activityEndMinutes: Math.max(...stopWindows.map((w) => w.endMinutes), ...mealWindows.filter((w) => !w.optional).map((w) => w.endMinutes)) } : {}),
  };
}

/** Formats minutes-since-midnight as "HH:MM", wrapping a value past 24:00 back into 00:00+. */
export function formatTimelineClock(totalMinutes: number): string {
  const wrapped = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const hours = Math.floor(wrapped / 60);
  const minutes = wrapped % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/**
 * Cities with `mealLegsInTimeline`: whether a food place can serve a meal that starts at `start` (minutes) for its assumed
 * length -- an interval must cover the whole meal, and the meal must start by the place's last entry / last seating when one
 * is known. `null` = not verifiable (no fixed schedule, or a flexible-date plan whose schedule changes by weekday).
 */
export function canServeMealAt(rawHours: HoursInfo | undefined, weekday: Weekday | null, start: number, mealType: MealType): boolean | null {
  const hours = planningHoursOf(rawHours);
  if (!hours || hours.type !== "fixed" || !resolveEffectiveWeekday(hours, weekday)) return null;
  const covering = findCoveringInterval(hours, weekday, start);
  if (!covering || covering.close < start + MEAL_ASSUMED_DURATION_MINUTES[mealType]) return false;
  if (hours.lastEntry && start > timeToMinutes(hours.lastEntry)) return false;
  return true;
}

/**
 * Cities with `mealLegsInTimeline`: where lunch goes, read from the day's real timeline (same rules as
 * buildBarcelonaDayTimeline: opening hours, rounding, legs) instead of an estimated clock. For every stop that is not the
 * last one, the lunch start is estimated as that stop's real end + the inter-stop margin + a typical short walk, never before
 * 12:30; the choice minimises waiting before 12:30 plus twice the lateness after 13:30, and avoids a start after 14:30 when
 * any other position allows it. Returns the stop index to put lunch after and the estimated start (for the restaurant's
 * hours check); `null` when the day has fewer than two stops.
 */
export function lunchPlacementFromTimeline(
  stops: TimelineStopInput[],
  legs: PlannerRouteLeg[],
  weekday: Weekday | null,
  month: number | null,
  hasBreakfast: boolean | { placeId: string; hours?: HoursInfo },
  startMinutesOverride: number | null = null,
  legBetween?: (fromPlaceId: string, toPlaceId: string) => PlannerRouteLeg | undefined,
  /**
   * Optional (cities with mealStops.lunchAfterLastStop): lunch may also come after the day's LAST visit, when that gives the best lunch
   * time. The restaurant, the walk to it, its hours and the full meal are still checked later (meal choice and the timing guard).
   * Default false: lunch always has a visit after it (unchanged).
   */
  afterLastStop = false,
  /** Optional: the day's start floor without a customer start (see buildBarcelonaDayTimeline). */
  startFloorMinutes: number | null = null
): { afterIndex: number; estimatedStart: number } | null {
  if (stops.length === 0) return null;
  if (stops.length === 1) {
    // A one-stop day: lunch after its only stop, never before 12:30 -- or at 12:30 before it when that stop starts at 13:00 or later.
    const one = buildBarcelonaDayTimeline(stops, legs, [], weekday, month, startMinutesOverride, legBetween, startFloorMinutes);
    if (one.stops[0].startMinutes >= 13 * 60) return { afterIndex: -1, estimatedStart: MEAL_TARGET_WINDOW.lunch.earliest };
    return { afterIndex: 0, estimatedStart: roundUpToBoundary(Math.max(one.stops[0].endMinutes + INTER_STOP_BUFFER_MINUTES + 10, MEAL_TARGET_WINDOW.lunch.earliest)) };
  }
  // The real breakfast place when known (its opening time and walk to the first stop count), else a placeholder at 8:00.
  const meals: TimelineMealInput[] =
    typeof hasBreakfast === "object" ? [{ placeId: hasBreakfast.placeId, mealType: "breakfast", afterStopIndex: -1, hours: hasBreakfast.hours }] : hasBreakfast ? [{ placeId: "__breakfast__", mealType: "breakfast", afterStopIndex: -1 }] : [];
  const safeLeg = legBetween ? (a: string, b: string) => (a.startsWith("__") || b.startsWith("__") ? undefined : legBetween(a, b)) : undefined;
  const timeline = buildBarcelonaDayTimeline(stops, legs, meals, weekday, month, startMinutesOverride, safeLeg, startFloorMinutes);
  const TYPICAL_WALK = 10;
  const earliest = MEAL_TARGET_WINDOW.lunch.earliest;
  let best: { afterIndex: number; estimatedStart: number; cost: number } | null = null;
  for (let i = 0; i < (afterLastStop ? stops.length : stops.length - 1); i++) {
    const ready = timeline.stops[i].endMinutes + INTER_STOP_BUFFER_MINUTES + TYPICAL_WALK;
    const start = roundUpToBoundary(Math.max(ready, earliest));
    const cost = Math.max(0, earliest - ready) + 2 * Math.max(0, start - (13 * 60 + 30)) + (start > MEAL_TARGET_WINDOW.lunch.latest ? 1000 : 0);
    if (!best || cost < best.cost || (cost === best.cost && i > best.afterIndex)) best = { afterIndex: i, estimatedStart: start, cost };
  }
  // Opt-in (lunchInside): right after a place with a restaurant inside it, when that slot is no worse than the best by more than the
  // tolerance (the day does not leave the market and walk back to eat there).
  if (best && stops.some((s) => s.lunchInside)) {
    for (let i = 0; i < (afterLastStop ? stops.length : stops.length - 1); i++) {
      if (!stops[i].lunchInside) continue;
      const ready = timeline.stops[i].endMinutes + INTER_STOP_BUFFER_MINUTES + TYPICAL_WALK;
      const start = roundUpToBoundary(Math.max(ready, earliest));
      const cost = Math.max(0, earliest - ready) + 2 * Math.max(0, start - (13 * 60 + 30)) + (start > MEAL_TARGET_WINDOW.lunch.latest ? 1000 : 0);
      if (cost <= best.cost + LUNCH_INSIDE_TOLERANCE) return { afterIndex: i, estimatedStart: start };
    }
  }
  return best ? { afterIndex: best.afterIndex, estimatedStart: best.estimatedStart } : null;
}
