import type { CityPlaceData } from "../cityPlannerModule";
import type { HoursDateException, HoursInfo } from "../../hours";

/**
 * Year-end holidays, planner only (owner, 2026-12-03). Applied per trip (CityPlannerModule.placesForDates), to the holiday dates
 * INSIDE that trip only: a trip on ordinary dates gets the place data object unchanged, and the guide never sees any of this.
 *
 * 1. Hours not confirmed: on 24, 25, 26 and 31 December and 1 January, a place or restaurant with opening hours but no dated entry
 *    of its own for that date (no source for that day) is never on the clock. It does not count as the day's content or as a meal.
 *    It may be offered as an optional extra (budapestCityModule.ts, "holidayUnconfirmed"), never as open. Places without hours
 *    (squares, bridges, the island, exteriors) and always-open places are not affected.
 * 2. A place confirmed CLOSED that day (a dated `closed` entry that is not a planning exclusion) is never suggested for it.
 * 3. A restaurant inside a facility that is closed that day (Fakanál inside the Great Market Hall) is closed with it, unless its own
 *    data has a dated entry for that day (evidence it runs and can be entered on its own).
 *
 * Every date of a trip outside these five is left exactly as it is.
 */

/** The year-end holiday dates the rule covers, as "MM-DD". */
const YEAR_END_MONTH_DAYS = ["12-24", "12-25", "12-26", "12-31", "01-01"] as const;

export function isYearEndHoliday(isoDate: string): boolean {
  return (YEAR_END_MONTH_DAYS as readonly string[]).includes(isoDate.slice(5, 10));
}

/** Note of the added entries. It starts with "PLANNING EXCLUSION", like the other planning exclusions, so every reader treats it alike. */
export const HOLIDAY_HOURS_UNCONFIRMED_NOTE = "PLANNING EXCLUSION (not a closure): year-end holiday hours not confirmed for this date (no source)";
const INSIDE_CLOSED_FACILITY_NOTE = "closed: inside a facility that is closed on this date (no evidence it opens on its own)";

/** Restaurants inside another place: they close with it on a holiday unless their own data says otherwise. */
const INSIDE_OF: Record<string, string> = { fakanal: "great-market-hall" };

/**
 * Places whose own published timetable already answers these dates, date by date: the operator's 2026 timetable for the Danube Legend
 * lists every evening from 23 November to 31 December and publishes 24 December separately (no evening departures, a dated entry), and
 * its data excludes 2027+ (no timetable published). So 25, 26 and 31 December 2026 are sourced; the rule adds nothing to it.
 */
const DATED_TIMETABLE_IDS: ReadonlySet<string> = new Set(["danube-legend-cruise"]);
export const hasPublishedDatedTimetable = (placeId: string) => DATED_TIMETABLE_IDS.has(placeId);

const covers = (e: HoursDateException, date: string) => e.from <= date && date <= e.to;
const isPlanningExclusion = (e: HoursDateException) => !!e.note?.startsWith("PLANNING EXCLUSION");

function hasDatedRules(hours: HoursInfo | undefined): hours is Extract<HoursInfo, { type: "fixed" | "variable" }> {
  return !!hours && (hours.type === "fixed" || hours.type === "variable");
}

/** Confirmed closed on that date by the place's own data (a closure, not a planning exclusion). */
function confirmedClosed(hours: HoursInfo | undefined, date: string): boolean {
  return hasDatedRules(hours) && (hours.dateExceptions ?? []).some((e) => covers(e, date) && e.closed && !isPlanningExclusion(e));
}

type WithHours = { id: string; hours?: HoursInfo };

/** The entries the rule adds to one place for these holiday dates (empty when its data already covers them, or it has no hours). */
function addedEntries(item: WithHours, holidays: readonly string[], hostHours: HoursInfo | undefined): HoursDateException[] {
  const hours = item.hours;
  if (!hasDatedRules(hours) || hasPublishedDatedTimetable(item.id)) return [];
  const own = hours.dateExceptions ?? [];
  const out: HoursDateException[] = [];
  for (const date of holidays) {
    if (own.some((e) => covers(e, date))) continue;
    if (hostHours && confirmedClosed(hostHours, date)) out.push({ from: date, to: date, closed: true, note: INSIDE_CLOSED_FACILITY_NOTE });
    else out.push({ from: date, to: date, closed: true, note: HOLIDAY_HOURS_UNCONFIRMED_NOTE });
  }
  return out;
}

function withRule<T extends WithHours>(items: readonly T[], holidays: readonly string[], hoursById: Map<string, HoursInfo | undefined>): T[] {
  let changed = false;
  const out = items.map((item) => {
    const host = INSIDE_OF[item.id];
    const added = addedEntries(item, holidays, host ? hoursById.get(host) : undefined);
    if (added.length === 0) return item;
    changed = true;
    const hours = item.hours as Extract<HoursInfo, { type: "fixed" | "variable" }>;
    return { ...item, hours: { ...hours, dateExceptions: [...(hours.dateExceptions ?? []), ...added] } };
  });
  return changed ? out : (items as T[]);
}

/** The places for a trip with these dates: unchanged unless the trip has a year-end holiday date. */
export function budapestPlacesForDates(places: CityPlaceData, dates: readonly string[] | null): CityPlaceData {
  const holidays = (dates ?? []).filter(isYearEndHoliday);
  if (holidays.length === 0) return places;
  const hoursById = new Map<string, HoursInfo | undefined>();
  for (const list of [places.attractions, places.experiences, places.foodPlaces, places.shoppingAreas, places.nightlifeVenues] as WithHours[][]) {
    for (const item of list ?? []) hoursById.set(item.id, item.hours);
  }
  return {
    ...places,
    attractions: withRule(places.attractions, holidays, hoursById),
    experiences: withRule(places.experiences, holidays, hoursById),
    foodPlaces: withRule(places.foodPlaces, holidays, hoursById),
    nightlifeVenues: withRule(places.nightlifeVenues, holidays, hoursById),
    shoppingAreas: withRule(places.shoppingAreas as (CityPlaceData["shoppingAreas"][number] & WithHours)[], holidays, hoursById),
  };
}

/** For a place's raw data: is it "hours not confirmed" on this holiday date (rule 1)? Confirmed closures and covered dates are not. */
export function holidayHoursUnconfirmed(hours: HoursInfo | undefined, date: string, placeId?: string): boolean {
  if (!isYearEndHoliday(date) || !hasDatedRules(hours) || (placeId && hasPublishedDatedTimetable(placeId))) return false;
  return !(hours.dateExceptions ?? []).some((e) => covers(e, date));
}

/**
 * 1 January (owner, 2026-12-03): after New Year's Eve the program starts no earlier than 11:00 by default. A decision about the
 * program, NOT about opening hours: every place still follows its own hours that day. A start the customer chose is kept, with a
 * reminder when it is earlier. No rest window after an optional evening event is computed (owner: only once an event is part of the plan).
 * Customer texts: AI-written, not reviewed by the owner.
 */
export const NEW_YEARS_DAY_START_MINUTES = 11 * 60;
export const NEW_YEARS_DAY_START_NOTE_AR = "1 يناير بعد ليلة رأس السنة: البرنامج ما بيبلّش قبل الساعة 11:00. بتقدر تغيّر وقت البداية من تعديل اليوم، وكل مكان بيضل حسب مواعيده بهاليوم.";
export const NEW_YEARS_DAY_EARLY_START_NOTE_AR = "اخترت تبلّش يوم 1 يناير قبل 11:00، بعد ليلة رأس السنة. خلّينا وقتك متل ما هو، وكل مكان محسوب حسب مواعيده بهاليوم.";

export function budapestDayStartFloor(isoDate: string): { minutes: number; noteDefault: string; noteCustomerEarlier: string } | null {
  if (isoDate.slice(5, 10) !== "01-01") return null;
  return { minutes: NEW_YEARS_DAY_START_MINUTES, noteDefault: NEW_YEARS_DAY_START_NOTE_AR, noteCustomerEarlier: NEW_YEARS_DAY_EARLY_START_NOTE_AR };
}

/**
 * Indoor or outdoor (2026-12-03, for the holiday-day rules and the acceptance tool): places with a roof over the visit, by hand. The zoo
 * and the cruise are mixed (part indoor); every other planner place is outdoor. An all-outdoor day is allowed when its content, food and
 * transfers are good and no nature walk is after sunset, but it is never presented as fit for any weather.
 */
export const BUDAPEST_INDOOR_PLACE_IDS: ReadonlySet<string> = new Set([
  "st-stephens-basilica", "hungarian-national-gallery", "opera-house-tour", "great-market-hall", "hungarian-national-museum", "arena-mall", "museum-of-fine-arts",
  "mfab-gauguin", "house-of-music", "house-of-terror", "castle-museum", "holocaust-memorial-center", "museum-of-ethnography", "szemlo-hegyi-cave",
  // 2026-12-03 (up to 10 days).
  "dohany-street-synagogue", "ludwig-museum", "pinball-museum",
  // 2026-12-12 (judged trips only).
  "budapest-eye", "natural-history-museum", "pal-volgyi-cave",
]);

/** Aquincum (2026-12-03): a museum building and an open-air archaeological park (open only when dry). */
export const BUDAPEST_MIXED_PLACE_IDS: ReadonlySet<string> = new Set(["budapest-zoo", "danube-legend-cruise", "aquincum", "szechenyi-bath", "rudas-baths", "lukacs-baths"]);
export function budapestRoof(placeId: string): "indoor" | "mixed" | "outdoor" {
  return BUDAPEST_INDOOR_PLACE_IDS.has(placeId) ? "indoor" : BUDAPEST_MIXED_PLACE_IDS.has(placeId) ? "mixed" : "outdoor";
}
