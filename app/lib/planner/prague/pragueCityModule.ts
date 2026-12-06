import "server-only";
import { resolvePlannerPlace } from "../../readyPlan";
import { haversineDistanceKm, type GeoPoint } from "../geoDistance";
import { buildEstimatedLeg, estimatedWalkingMinutes } from "../estimatedRouteLegs";
import { PRAGUE_ROUTED_WALKS } from "./pragueRoutedWalks";
import { CHECKED_TRANSIT_NOTE_AR, CHECKED_TRANSIT_REVERSE_NOTE_AR, checkedTransitMinutes, isCheckedDirection, UNCHECKED_TRANSIT_FACTOR } from "./pragueCheckedTransit";
import type { PlannerRouteLeg, TransportOption } from "../plannerTransportTypes";

// ── Transfers: straight-line estimate, except sensitive ones measured on a real walking route (pragueRoutedWalks.ts) ──
export const ROUTED_WALK_NOTE_AR = "المسافة من مسار مشي فعلي (OpenStreetMap)، والوقت محسوب على مشي 4.5 كم بالساعة.";
export const ROUTED_WALK_ACCESS_NOTE_AR = "المسافة: مسار مشي فعلي على شبكة الشوارع (OpenStreetMap) بين نقطتي المكانين، مع تقدير قصير بخط مستقيم من كل نقطة للشارع. الوقت محسوب على مشي 4.5 كم بالساعة.";
export const ROUTED_WALK_ACCESS_CLIMB_NOTE_AR = "المسافة: مسار مشي فعلي على شبكة الشوارع (OpenStreetMap) بين نقطتي المكانين، مع تقدير قصير بخط مستقيم من كل نقطة للشارع. الوقت محسوب على مشي 4.5 كم بالساعة مع 20% زيادة للطلعة.";
export const ROUTED_WALK_CLIMB_NOTE_AR = "المسافة من مسار مشي فعلي (OpenStreetMap) وفيه طلعة، فالوقت محسوب على مشي 4.5 كم بالساعة مع 20% زيادة للطلعة.";

const HILL_CLUSTERS = new Set(["hradcany", "petrin"]);
const NO_TRANSIT_PAIRS = new Set(["spravovna|vitkov-memorial"]);
function noPracticalTransit(a: string, b: string): boolean {
  const cluster = (id: string) => getPraguePlannerMetadataById(id)?.cluster ?? FOOD_PLACE_CLUSTER[id] ?? "";
  if (HILL_CLUSTERS.has(cluster(a)) && HILL_CLUSTERS.has(cluster(b))) return true;
  return NO_TRANSIT_PAIRS.has([a, b].sort().join("|"));
}

/**
 * The public-transport option of a leg: the checked time where the pair was checked (pragueCheckedTransit.ts), otherwise the
 * distance estimate lengthened by the factor those checks showed. When walking is then no slower (within 3 minutes), walking
 * is the recommended way.
 */
function withTransitCheck(leg: PlannerRouteLeg): PlannerRouteLeg {
  const index = leg.options.findIndex((option) => option.mode === "transit");
  if (index === -1) return leg;
  const checked = checkedTransitMinutes(leg.fromPlaceId, leg.toPlaceId);
  const old = leg.options[index];
  const transit: TransportOption = checked !== null
    ? {
        ...old,
        durationMinutesMin: Math.round(checked * 0.95),
        durationMinutesMax: Math.round(checked * 1.15),
        note: isCheckedDirection(leg.fromPlaceId, leg.toPlaceId) ? CHECKED_TRANSIT_NOTE_AR : CHECKED_TRANSIT_REVERSE_NOTE_AR,
      }
    : { ...old, durationMinutesMin: Math.round(old.durationMinutesMin * UNCHECKED_TRANSIT_FACTOR), durationMinutesMax: Math.round(old.durationMinutesMax * UNCHECKED_TRANSIT_FACTOR) };
  const options = leg.options.map((option, i) => (i === index ? transit : option));
  const walking = options.find((option) => option.mode === "walking");
  const mid = (option: TransportOption) => (option.durationMinutesMin + option.durationMinutesMax) / 2;
  const recommendedMode = leg.recommendedMode === "transit" && walking && mid(walking) <= mid(transit) + 3 ? "walking" : leg.recommendedMode;
  return { ...leg, options, recommendedMode };
}

function pragueLeg(fromPlaceId: string, toPlaceId: string): PlannerRouteLeg {
  return withTransitCheck(pragueLegBase(fromPlaceId, toPlaceId));
}

function pragueLegBase(fromPlaceId: string, toPlaceId: string): PlannerRouteLeg {
  const leg = buildEstimatedLeg(fromPlaceId, toPlaceId, PRAGUE_PLACE_COORDINATES);
  const routed = PRAGUE_ROUTED_WALKS[`${fromPlaceId}>${toPlaceId}`];
  const from = PRAGUE_PLACE_COORDINATES[fromPlaceId];
  const to = PRAGUE_PLACE_COORDINATES[toPlaceId];
  if (!routed || !from || !to || leg.sourceStatus === "unresolved") return leg;
  const [routeKm, climb, accessM] = routed;
  // The access part (straight-line estimate to the road) is added to the shown distance and named in the note.
  const km = Math.round((routeKm + (accessM ?? 0) / 1000) * 100) / 100;
  const minutes = (km / 4.5) * 60 * (climb ? 1.2 : 1);
  const walking: TransportOption = {
    mode: "walking",
    durationMinutesMin: Math.max(1, Math.round(minutes * 0.9)),
    durationMinutesMax: Math.max(1, Math.round(minutes * 1.15)),
    distanceKm: km,
    note: accessM !== undefined ? (climb ? ROUTED_WALK_ACCESS_CLIMB_NOTE_AR : ROUTED_WALK_ACCESS_NOTE_AR) : climb ? ROUTED_WALK_CLIMB_NOTE_AR : ROUTED_WALK_NOTE_AR,
  };
  // Same thresholds as estimatedRouteLegs.ts: walk only up to 20 minutes, walking still listed up to 60 minutes, transit estimated.
  const transitMinutes = ((haversineDistanceKm(from, to) * 1.3) / 18) * 60 + 10;
  const transit: TransportOption = leg.options.find((option) => option.mode === "transit") ?? {
    mode: "transit",
    durationMinutesMin: Math.round(transitMinutes * 0.85),
    durationMinutesMax: Math.round(transitMinutes * 1.25),
    note: leg.options[0]?.note,
  };
  const routeUrl = `https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&route=${from.lat}%2C${from.lng}%3B${to.lat}%2C${to.lng}`;
  // No practical public transport on these walks (Google Maps transit found no route, 2026-11-10: Castle-Petřín Tower,
  // Spravovna-Vítkov): walking is recommended up to 40 minutes instead of an estimated tram time that does not exist.
  if (noPracticalTransit(fromPlaceId, toPlaceId) && walking.durationMinutesMax <= 40) return { fromPlaceId, toPlaceId, recommendedMode: "walking", options: [walking], sourceStatus: "estimated", routeUrl };
  if (walking.durationMinutesMax <= 20) return { fromPlaceId, toPlaceId, recommendedMode: "walking", options: [walking], sourceStatus: "estimated", routeUrl };
  const options = walking.durationMinutesMax <= 60 ? [walking, transit] : [transit];
  return { fromPlaceId, toPlaceId, recommendedMode: "transit", options, sourceStatus: "estimated", routeUrl };
}
import { repairCityDayGeography } from "../cityGeographyRepair";
import { balanceCityDays, OWNER_MIN_VISITS, type DayFit } from "../cityDayBalance";
import { buildBarcelonaDayTimeline, lunchPlacementFromTimeline, LUNCH_BREAK_ID, type TimelineMealInput, type TimelineStopInput } from "../barcelonaV2Timeline";
import { checkWindow, scheduleProblems } from "../plannerTimingGuard";
import type { DayGeographyRepairContext } from "../cityPlannerModule";
import { ENABLE_MUST_SEE_PRIORITY, FLAGSHIP_MUST_SEE_BOOST, FLAGSHIP_TIER_B_BOOST, FLAGSHIP_TIER_B_SURPRISE_ME_BOOST } from "../barcelonaMustSeePolicy";
import { V2_PLANNER_INTERESTS, type V2PlannerInterest } from "../v2PlannerTypes";
import { PRAGUE_PLACES, PRAGUE_PLACE_COORDINATES } from "./praguePlaces";
import { pragueDaylightLateMinutes, pragueDaylightNoteAr, pragueDaylightReorderLateMinutes } from "./pragueDaylight";
import { pragueSeason } from "./pragueSeason";
import { PRAGUE_PLANNER_METADATA, getPraguePlannerMetadataById, praguePlannerMetadataForInterests, praguePlaceRelevance } from "./pragueMetadata";
import type { CityPlannerModule } from "../cityPlannerModule";
import type { V2Plan } from "../barcelonaV2Resolve";
import type { ClusterCompatibilityMap, CoverageGoal, DayBuilderConfig, FlagshipCoverageGoal, GeneratedPlannerPlan, SimilarityGroup } from "../plannerDayBuilder";
import type { RouteConfig } from "../plannerRouteOptimizer";
import type { DestinationConfig } from "../destinationConfig";
import type { PlannerOperationalWarning } from "../barcelonaPlannerOperationalWarnings";
import type { PlannerDayPresentation, PresentedPlannerPlan } from "../plannerPresentationTypes";
import type { FoodPlace } from "../../guideTypes";
import type { Weekday } from "../../hours";

/**
 * Prague as a CityPlannerModule (multi-city foundation). Place facts live in praguePlaces.ts (with sources), planning
 * judgements in pragueMetadata.ts; this file holds the planning RULES: which areas combine in a day, walking order,
 * flagship goals, meal-stop mapping, accommodation matching, day titles and warnings.
 *
 * Transport: Prague has no checked route table yet, so every leg is a distance-based ESTIMATE (estimatedRouteLegs.ts),
 * always labelled as such in the plan. The same estimate feeds the route optimizer's travel-time signal.
 *
 * Not public yet: plannerDestinations.ts keeps Prague `available: false`; only the local preview switch enables it.
 */

// ── Areas that may share a day (symmetric) ──────────────────────────────────────────────────────────
const LINKS: [string, string, "strong" | "medium" | "weak"][] = [
  ["hradcany", "mala-strana", "strong"],
  ["hradcany", "petrin", "strong"],
  ["mala-strana", "petrin", "strong"],
  ["mala-strana", "old-town", "strong"],
  ["old-town", "josefov", "strong"],
  ["old-town", "republiky", "strong"],
  ["old-town", "new-town", "strong"],
  ["republiky", "new-town", "strong"],
  ["republiky", "josefov", "medium"],
  ["old-town", "riverside", "medium"],
  ["new-town", "riverside", "medium"],
  ["riverside", "vysehrad", "strong"],
  ["new-town", "vysehrad", "weak"],
  ["mala-strana", "riverside", "weak"],
  ["new-town", "zizkov", "medium"],
  ["republiky", "zizkov", "weak"],
  ["letna", "josefov", "medium"],
  ["letna", "old-town", "weak"],
  ["letna", "troja", "weak"],
  ["letna", "holesovice", "strong"],
  ["holesovice", "troja", "medium"],
  ["holesovice", "bubenec", "medium"],
  ["holesovice", "josefov", "weak"],
  ["bubenec", "letna", "medium"],
  ["bubenec", "hradcany", "weak"],
  // Added 2026-11-24: the Hvězda game reserve (tram 19 min to Loreta, 26 min to the castle; Google Maps transit).
  ["hvezda", "hradcany", "weak"],
];

function symmetric(links: typeof LINKS): ClusterCompatibilityMap {
  const map: ClusterCompatibilityMap = {};
  for (const [a, b, level] of links) {
    (map[a] ??= {})[b] = level;
    (map[b] ??= {})[a] = level;
  }
  return map;
}

export const PRAGUE_CLUSTER_COMPATIBILITY = symmetric(LINKS);

/** Charles Bridge physically joins Malá Strana and the Old Town, so a hop to it from either side is a neighbour hop. */
export const PRAGUE_CONNECTORS: Record<string, readonly string[]> = { "charles-bridge": ["mala-strana", "old-town"] };

const TIER_A = ["prague-castle", "charles-bridge", "old-town-square", "old-town-hall"];
const TIER_B = ["petrin-tower", "vysehrad", "clementinum", "st-nicholas-mala-strana", "john-lennon-wall", "letna-park", "jewish-museum"];

const SIMILARITY_GROUPS: SimilarityGroup[] = [
  { id: "towers", placeIds: ["old-town-bridge-tower", "powder-tower", "petrin-tower", "zizkov-tower"], maxByDefault: 2, unlockedByInterest: "viewsNature", maxWithInterest: 3 },
  { id: "shopping", placeIds: ["na-prikope", "palladium", "havelske-market"], maxByDefault: 1, unlockedByInterest: "foodShoppingNightlife", maxWithInterest: 3 },
  { id: "big-museums", placeIds: ["national-museum", "national-technical-museum", "jewish-museum", "franz-kafka-museum"], maxByDefault: 2, unlockedByInterest: "cultureLocal", maxWithInterest: 4 },
  // Quality pass (2026-11-24): two gardens of the same hillside / of the castle are one kind of visit: one per trip. No interest unlocks a
  // second (the questionnaire's "nature" always sends beachRelax too, so an unlock would always apply and put both on one day).
  { id: "petrin-hill-gardens", placeIds: ["petrin-gardens", "kinsky-garden"], maxByDefault: 1 },
  { id: "castle-gardens", placeIds: ["prague-castle-gardens", "chotek-gardens"], maxByDefault: 1 },
  { id: "art-galleries", placeIds: ["mucha-museum", "museum-kampa", "convent-st-agnes", "trade-fair-palace", "dox", "lobkowicz-palace-museum"], maxByDefault: 1, unlockedByInterest: "cultureLocal", maxWithInterest: 4 },
];

const COVERAGE_GOALS: CoverageGoal[] = [
  { interest: "popular", placeIds: TIER_A, minimumCoverage: 3, boost: 6 },
  { interest: "popular", placeIds: TIER_B, minimumCoverage: 0, boost: 3 },
  { interest: "viewsNature", placeIds: ["petrin-tower", "vysehrad", "letna-park", "old-town-bridge-tower", "zizkov-tower"], minimumCoverage: 1, boost: 5 },
  { interest: "cultureLocal", placeIds: ["prague-castle", "clementinum", "jewish-museum", "strahov-monastery", "municipal-house"], minimumCoverage: 1, boost: 5 },
  { interest: "footballExperiences", placeIds: ["vltava-one-hour-cruise", "zizkov-tower", "prague-zoo", "national-technical-museum"], minimumCoverage: 1, boost: 5 },
  { interest: "beachRelax", placeIds: ["naplavka", "kampa-island", "petrin-gardens", "riegrovy-sady", "letna-park", "stromovka", "havlicek-gardens"], minimumCoverage: 1, boost: 4 },
];

const FLAGSHIP_MUST_SEE = ["prague-castle"];

/** The same pairs as the similarity groups "petrin-hill-gardens" and "castle-gardens": one per trip, also in the balance and the add offer. */
const PRAGUE_EXCLUSIVE_GROUPS: readonly (readonly string[])[] = [["petrin-gardens", "kinsky-garden"], ["prague-castle-gardens", "chotek-gardens"]];

// ── Outside stops (PROPOSAL, owner review) ─────────────────────────────────────────────────────────
// Paid places whose outside is on a public street or square (no closing time for the outside), and that are not flagships:
// on a crowded day the plan may keep them as a 15-minute outside stop instead of the full visit.
const OUTSIDE_STOP_MINUTES: Record<string, number> = {
  "strahov-monastery": 15,
  loreta: 15,
  "old-town-bridge-tower": 15,
  "municipal-house": 15,
  "powder-tower": 15,
  "national-museum": 15,
  "zizkov-tower": 15,
};
const BALANCE_PROTECTED = new Set([...TIER_A, ...TIER_B]);

// ── A day tried on the real clock (day balance, 2026-11-13) ─────────────────────────────────────────
// The restaurant is chosen later (barcelonaV2MealStops.ts); its walk is not known while days are balanced, so lunch is tried as
// a break where the previous stop is, and everything after lunch is checked as if the walk to and from the restaurant took one more
// margin (15 minutes). The final plan is checked again on its real schedule by the timing guard.
const LUNCH_DETOUR_ALLOWANCE_MINUTES = 15;
/** Prague's dinner is suggested from 18:00 right after the day's program (mealStops.flexibleMeals below). */
const DINNER_FROM_MINUTES = 18 * 60;

/** One order of a day, tried on the clock: the places that break their opening hours / last entry, and when the program ends. */
export type DayOnClock = { failing: string[]; programEnd: number; windows: { placeId: string; start: number; end: number }[]; lunchAfterIndex: number | null };

/**
 * One order of a day on the clock: the same timeline the plan shows (walks, lunch, the 15-minute margin, rounding to the quarter
 * hour, opening hours and last entry for the trip's dates), lunch placed by the clock. An evening place (preferred time "evening",
 * e.g. the Žižkov tower) does not count for the end of the program.
 */
export function pragueDayOnClock(context: DayGeographyRepairContext): (ids: readonly string[], dayNumber: number, outside: ReadonlySet<string>) => DayOnClock {
  // Legs are pure functions of the two places and only read here; kept for the life of this closure (one plan's balance), so the
  // every-order search below does not rebuild the same estimate thousands of times.
  const legCache = new Map<string, PlannerRouteLeg>();
  const leg = (a: string, b: string): PlannerRouteLeg => {
    const key = `${a}>${b}`;
    let cached = legCache.get(key);
    if (!cached) { cached = pragueLeg(a, b); legCache.set(key, cached); }
    return cached;
  };
  const legBetween = (a: string, b: string) => (a === LUNCH_BREAK_ID || b === LUNCH_BREAK_ID ? undefined : leg(a, b));
  return (ids, dayNumber, outside) => {
    const weekday = context.weekdayForDayNumber?.(dayNumber) ?? null;
    const month = context.monthForDayNumber?.(dayNumber) ?? null;
    const stops: TimelineStopInput[] = ids.map((id) => {
      const meta = getPraguePlannerMetadataById(id);
      const outsideMinutes = outside.has(id) ? OUTSIDE_STOP_MINUTES[id] : undefined;
      return {
        placeId: id,
        visitDurationMinutes: outsideMinutes ?? meta?.visitDurationMinutes ?? 60,
        hours: outsideMinutes ? undefined : context.hoursForPlace?.(id),
        preferredTime: meta?.preferredTime ?? "anytime",
        arrivalBufferMinutes: outsideMinutes ? undefined : meta?.arrivalBufferMinutes,
        showWindow: meta?.showWindow,
      };
    });
    const legs = ids.slice(0, -1).map((id, i) => leg(id, ids[i + 1]));
    const lunch = ids.length > 1 ? lunchPlacementFromTimeline(stops, legs, weekday, month, false, null, legBetween) : null;
    const meals: TimelineMealInput[] = lunch ? [{ placeId: LUNCH_BREAK_ID, mealType: "lunch", afterStopIndex: lunch.afterIndex, earliestStart: lunch.estimatedStart }] : [];
    const timeline = buildBarcelonaDayTimeline(stops, legs, meals, weekday, month, null, legBetween);
    const failing: string[] = [];
    const windows: DayOnClock["windows"] = [];
    let programEnd = 0;
    for (let i = 0; i < timeline.stops.length; i++) {
      const window = timeline.stops[i];
      const shift = lunch && i > lunch.afterIndex ? LUNCH_DETOUR_ALLOWANCE_MINUTES : 0;
      const stop = stops[i];
      windows.push({ placeId: stop.placeId, start: window.startMinutes + shift, end: window.endMinutes + shift });
      if (checkWindow(stop.hours, weekday, window.startMinutes + shift, window.endMinutes + shift, stop.visitDurationMinutes)) failing.push(stop.placeId);
      if (stop.preferredTime !== "evening") programEnd = Math.max(programEnd, window.endMinutes + shift);
    }
    return { failing, programEnd, windows, lunchAfterIndex: lunch ? lunch.afterIndex : null };
  };
}

/**
 * Whether a day's real schedule holds these stops. The given order is tried first, then every other order (up to 6 stops), because
 * the plan's order is set later and the timing guard re-orders a day that breaks opening hours. The reason of a failure is decided
 * across ALL orders:
 * - "closing" (and the place): one place breaks its own opening hours / last entry in EVERY order, so its hours are what keeps it out;
 * - "late": otherwise. Either the hours can be kept in some order but the program then runs past the start of dinner, or no order keeps
 *   every place inside its hours but no single place is the cause (the day is simply too long to hold them all).
 */
export function pragueTryInDay(context: DayGeographyRepairContext): (ids: readonly string[], dayNumber: number, outside: ReadonlySet<string>) => DayFit {
  const onClock = pragueDayOnClock(context);
  const verdict = (clock: DayOnClock): boolean => clock.failing.length === 0 && clock.programEnd <= DINNER_FROM_MINUTES;
  // Up to 6 stops every order is tried, so the verdict depends on the SET of stops (and which of them are outside-only), not on the
  // order they were given in: kept per set. Larger days only look at the given order, so they are not cached.
  const verdictCache = new Map<string, DayFit>();
  return (ids, dayNumber, outside) => {
    if (ids.length > 6) return tryOrders(ids, dayNumber, outside);
    const key = `${dayNumber}|${[...ids].sort().join(",")}|${ids.filter((id) => outside.has(id)).sort().join(",")}`;
    let cached = verdictCache.get(key);
    if (!cached) { cached = tryOrders(ids, dayNumber, outside); verdictCache.set(key, cached); }
    return cached;
  };
  function tryOrders(ids: readonly string[], dayNumber: number, outside: ReadonlySet<string>): DayFit {
    const first = onClock(ids, dayNumber, outside);
    if (verdict(first)) return { ok: true };
    if (ids.length > 6) return first.failing.length > 0 ? { ok: false, reason: "closing", placeId: first.failing[0] } : { ok: false, reason: "late" };
    // The earliest ANY order can end: the day starts at 9:00 at the earliest, every visit and the lunch (75 minutes) happen, and each
    // transfer costs at least the 15-minute margin. When even that is past the start of dinner (and no evening place, which does not
    // count for the end of the program, is in the day) no order can fit, so the search only has to find out whether SOME order keeps
    // every hour: the first one found settles it ("late"), and the full search is needed only when none exists.
    const evening = ids.some((id) => getPraguePlannerMetadataById(id)?.preferredTime === "evening");
    const visitMinutes = ids.reduce((sum, id) => sum + ((outside.has(id) ? OUTSIDE_STOP_MINUTES[id] : undefined) ?? getPraguePlannerMetadataById(id)?.visitDurationMinutes ?? 60), 0);
    const cannotEndByDinner = !evening && ids.length > 1 && 9 * 60 + visitMinutes + 75 + 15 * (ids.length - 1) > DINNER_FROM_MINUTES;
    if (cannotEndByDinner && first.failing.length === 0) return { ok: false, reason: "late" };
    let alwaysFailing: Set<string> | null = new Set(first.failing);
    let hoursKeptSomewhere = first.failing.length === 0;
    const permute = (prefix: string[], rest: string[]): boolean => {
      if (rest.length === 0) {
        if (prefix.every((id, i) => id === ids[i])) return false;
        const clock = onClock(prefix, dayNumber, outside);
        if (verdict(clock)) return true;
        if (clock.failing.length === 0) {
          hoursKeptSomewhere = true;
          if (cannotEndByDinner) return true; // settled: "late" (nothing can end by dinner, and some order keeps the hours)
        }
        alwaysFailing = new Set([...alwaysFailing!].filter((id) => clock.failing.includes(id)));
        return false;
      }
      for (let i = 0; i < rest.length; i++) if (permute([...prefix, rest[i]], [...rest.slice(0, i), ...rest.slice(i + 1)])) return true;
      return false;
    };
    if (permute([], [...ids])) return cannotEndByDinner ? { ok: false, reason: "late" } : { ok: true };
    // Several places can fail in every order: the first by id, so the answer does not depend on the order the day was given in.
    const culprit = hoursKeptSomewhere ? undefined : [...alwaysFailing!].sort()[0];
    return culprit ? { ok: false, reason: "closing", placeId: culprit } : { ok: false, reason: "late" };
  };
}

/**
 * A shopping place that no day's route can take is offered as a nearby suggestion only when it is at most this many minutes from one of
 * that day's stops. Fixed at 20 (the walk-only limit used for every other leg): the nearest shopping place to a castle-based day is 23 to
 * 28 minutes away by transit, which is not "nearby" (owner decision, 2026-11-13).
 */
const NEARBY_SHOPPING_MAX_MINUTES = 20;
const FLAGSHIP_TIER_B_IDS = ["charles-bridge", "old-town-square"];

function flagshipGoals(context: { surpriseMe: boolean; days: number; interests?: readonly V2PlannerInterest[] }): FlagshipCoverageGoal[] {
  if (!ENABLE_MUST_SEE_PRIORITY) return [];
  // One day and shopping as the ONLY interest: the day is built around a shopping area. No flagship is required or boosted (the castle
  // and the Old Town landmarks would otherwise anchor the day); the place scoring starts from the shopping places and fills with the
  // places of that area first, then the areas next to it. Every other request keeps the flagships.
  if (context.days === 1 && !context.surpriseMe && context.interests?.length === 1 && context.interests[0] === "shopping") return [];
  const tierBBoost = context.surpriseMe && context.days >= 3 ? FLAGSHIP_TIER_B_SURPRISE_ME_BOOST : FLAGSHIP_TIER_B_BOOST;
  // PROPOSAL (owner review): from 2 days on, Charles Bridge and Old Town Square are required too (free, 30 minutes each); the
  // audit sample had 24 of 49 short plans without the bridge.
  if (context.days >= 2) {
    return [
      { candidates: FLAGSHIP_MUST_SEE, minCoverage: 1, boost: FLAGSHIP_MUST_SEE_BOOST },
      { candidates: ["charles-bridge"], minCoverage: 1, boost: tierBBoost },
      { candidates: ["old-town-square"], minCoverage: 1, boost: tierBBoost },
    ];
  }
  return [
    { candidates: FLAGSHIP_MUST_SEE, minCoverage: 1, boost: FLAGSHIP_MUST_SEE_BOOST },
    { candidates: FLAGSHIP_TIER_B_IDS, minCoverage: 0, boost: tierBBoost },
  ];
}

// Minutes between two places as the plan itself shows them: the recommended option of the leg (a real walking route where one
// is stored, otherwise the distance estimate; public transport on long hops).
const travelMinutes = (fromPlaceId: string, toPlaceId: string): number | null => {
  const leg = pragueLeg(fromPlaceId, toPlaceId);
  const option = leg.sourceStatus === "unresolved" ? undefined : leg.options.find((o) => o.mode === leg.recommendedMode);
  if (option) return Math.round((option.durationMinutesMin + option.durationMinutesMax) / 2);
  const minutes = estimatedWalkingMinutes(PRAGUE_PLACE_COORDINATES[fromPlaceId], PRAGUE_PLACE_COORDINATES[toPlaceId]);
  return minutes === null ? null : Math.round(minutes);
};

// ── Daylight order of dated days (quality pass, 2026-11-24) ────────────────────────────────────────────────
// On a DATED plan, a day whose "prefers daylight" place (pragueDaylight.ts: parks, gardens, the forest walk, viewpoints without hours)
// ends after the month's sunset estimate tries the other orders of the SAME places on the clock (pragueDayOnClock: walks, lunch,
// opening hours and last entry for that date). An order is taken only when nothing misses its hours, the daylight minutes go down, the
// day's travel grows by at most DAYLIGHT_ORDER_MAX_EXTRA_TRAVEL and its program ends at most DAYLIGHT_ORDER_MAX_LATER later. The whole
// plan is then rebuilt (restaurants, every transfer, the timing guard), and a changed day whose FINAL schedule has a problem, more
// daylight minutes or more travel than allowed goes back to its original order. Places, lengths and days never change; undated plans
// (no month) and an accommodation-anchored day 1 are left alone.
const DAYLIGHT_ORDER_MAX_EXTRA_TRAVEL = 15;
const DAYLIGHT_ORDER_MAX_LATER = 30;
const DAYLIGHT_ORDER_MAX_STOPS = 7;

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [items.slice()];
  return items.flatMap((item, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]));
}

function orderTravel(ids: readonly string[]): number {
  return ids.slice(0, -1).reduce((sum, id, i) => sum + (travelMinutes(id, ids[i + 1]) ?? 0), 0);
}

function resolvedDayFacts(day: V2Plan["days"][number], month: number): { late: number; travel: number; problems: number } {
  const timeline = day.timeline;
  const late = day.stops.reduce((sum, stop, i) => sum + pragueDaylightReorderLateMinutes(stop.id, timeline?.stops[i]?.endMinutes ?? 0, month), 0);
  const mid = (leg: PlannerRouteLeg | undefined) => {
    const option = leg?.options?.find((o) => o.mode === leg.recommendedMode);
    return option ? (option.durationMinutesMin + option.durationMinutesMax) / 2 : 0;
  };
  const travel = day.legs.reduce((sum, leg) => sum + mid(leg), 0) + Object.values(day.mealLegs ?? {}).reduce((sum, leg) => sum + mid(leg), 0);
  return { late, travel, problems: scheduleProblems(day).size };
}

type PragueReviewInput = Parameters<NonNullable<CityPlannerModule["reviewResolvedPlan"]>>[0];
function pragueDaylightReview(input: PragueReviewInput): ReturnType<NonNullable<CityPlannerModule["reviewResolvedPlan"]>> {
  const { context, plan, legsByDay, data, build, accommodationAnchored } = input;
  const unchanged = { plan, legsByDay, data };
  if (!context.monthForDayNumber) return unchanged;
  const onClock = pragueDayOnClock(context);
  const months = plan.days.map((day) => context.monthForDayNumber?.(day.dayNumber) ?? null);
  const proposed = plan.days.map((day, index) => {
    const month = months[index];
    const resolved = data.days[index];
    if (!month || !resolved || (accommodationAnchored && index === 0) || day.stops.length < 2 || day.stops.length > DAYLIGHT_ORDER_MAX_STOPS) return null;
    if (resolvedDayFacts(resolved, month).late === 0) return null;
    const ids = day.stops.map((stop) => stop.placeId);
    const outside = new Set(day.stops.filter((stop) => stop.visitMode === "outside").map((stop) => stop.placeId));
    const lateOf = (r: DayOnClock) => r.windows.reduce((sum, w) => sum + pragueDaylightReorderLateMinutes(w.placeId, w.end, month), 0);
    const current = onClock(ids, day.dayNumber, outside);
    const currentLate = lateOf(current);
    const currentTravel = orderTravel(ids);
    let best: { ids: string[]; late: number; travel: number; end: number } | null = null;
    for (const order of permutations(ids)) {
      const r = onClock(order, day.dayNumber, outside);
      if (r.failing.length > 0) continue;
      const late = lateOf(r);
      const travel = orderTravel(order);
      if (late >= currentLate || travel - currentTravel > DAYLIGHT_ORDER_MAX_EXTRA_TRAVEL || r.programEnd - current.programEnd > DAYLIGHT_ORDER_MAX_LATER) continue;
      if (!best || late < best.late || (late === best.late && (travel < best.travel || (travel === best.travel && r.programEnd < best.end)))) best = { ids: order, late, travel, end: r.programEnd };
    }
    return best ? best.ids : null;
  });
  if (proposed.every((ids) => ids === null)) return unchanged;
  const withOrders = (orders: (string[] | null)[]) => {
    const days = plan.days.map((day, i) => (orders[i] ? { ...day, stops: orders[i]!.map((id) => day.stops.find((stop) => stop.placeId === id)!) } : day));
    const legs = days.map((day, i) => (orders[i] ? day.stops.slice(0, -1).map((stop, j) => pragueLeg(stop.placeId, day.stops[j + 1].placeId)) : legsByDay[i]));
    return { plan: { ...plan, days }, legsByDay: legs };
  };
  let orders = proposed;
  let next = withOrders(orders);
  let built = build(next.plan, next.legsByDay);
  // A changed day is kept only when its final schedule is valid and better in daylight, within the travel bound.
  const worse = orders.map((ids, i) => {
    if (!ids) return false;
    const month = months[i]!;
    const before = resolvedDayFacts(data.days[i], month);
    const after = resolvedDayFacts(built.days[i], month);
    return after.problems > 0 || after.late >= before.late || after.travel - before.travel > DAYLIGHT_ORDER_MAX_EXTRA_TRAVEL;
  });
  if (worse.some(Boolean)) {
    orders = orders.map((ids, i) => (worse[i] ? null : ids));
    if (orders.every((ids) => ids === null)) return unchanged;
    next = withOrders(orders);
    built = build(next.plan, next.legsByDay);
  }
  // Never a plan with a new schedule problem: if the rebuilt plan has one anywhere the original did not, keep the original.
  const newProblem = built.days.some((day, i) => scheduleProblems(day).size > scheduleProblems(data.days[i]).size);
  return newProblem ? unchanged : { plan: next.plan, legsByDay: next.legsByDay, data: built };
}

const DAY_BUILDER_CONFIG: DayBuilderConfig = {
  clusterCompatibility: PRAGUE_CLUSTER_COMPATIBILITY,
  similarityGroups: SIMILARITY_GROUPS,
  coverageGoals: COVERAGE_GOALS,
  iconicTiers: [TIER_A, TIER_B],
  tierCoverageGoals: [{ interest: "popular", tierPlaceIds: TIER_A, minCoverage: 3 }],
  flagshipCoverageGoals: flagshipGoals({ surpriseMe: false, days: 1 }),
  getVerifiedTravelMinutes: travelMinutes,
  // A clearly better-matching place whose route fits the day (at most 30 minutes from every stop so far, at most 15 minutes farther than
  // the nearer one) goes first; closer priorities keep the minutes tie-break. "Clearly" = the code's gap
  //     (stronger - weaker) / stronger >= minRelativeGap        (divided by the STRONGER priority, not by the weaker)
  // so 0.15 means the weaker is at least 15% below the stronger, i.e. stronger >= 1.176 x weaker (17.6% above the weaker), and 0.20 means
  // stronger >= 1.25 x weaker. 2026-11-13 review, 82 plans: 0.10 and 0.15 give the same plans (Petřín in every short nature plan). The
  // contested pair, Kampa 16.5 against Petřín Tower 20.0: gap = (20.0 - 16.5) / 20.0 = 17.5% (the same pair is 21.2% above the weaker,
  // 20.0 / 16.5 = 1.212), which passes 0.15 and fails 0.20 (needs 1.25), so at 0.20 it falls back to the minutes tie-break.
  priorityOverTravel: { minRelativeGap: 0.15, maxHopMinutes: 30, maxExtraMinutes: 15 },
};

const ROUTE_CONFIG: RouteConfig = {
  clusterAdjacency: PRAGUE_CLUSTER_COMPATIBILITY,
  // A natural downhill / west-to-east flow: Troja & Letná (north), the castle hill, across the bridge, the centre, then east and south.
  clusterDirectionalOrder: ["troja", "holesovice", "letna", "hvezda", "hradcany", "petrin", "mala-strana", "old-town", "josefov", "republiky", "new-town", "zizkov", "riverside", "vysehrad"],
  sameClusterOrderHints: {
    hradcany: ["strahov-monastery", "loreta", "prague-castle"],
    "mala-strana": ["st-nicholas-mala-strana", "john-lennon-wall", "kampa-island", "franz-kafka-museum"],
    "old-town": ["old-town-square", "old-town-hall", "tyn-church", "havelske-market", "clementinum", "old-town-bridge-tower", "charles-bridge"],
  },
  verifiedMinutesLookup: travelMinutes,
};

// ── Day titles / summaries (Prague's own simple presenter) ───────────────────────────────────────────
const CLUSTER_LABEL_AR: Record<string, string> = {
  hradcany: "منطقة القلعة",
  "mala-strana": "Malá Strana",
  petrin: "تلة Petřín",
  "old-town": "البلدة القديمة",
  republiky: "ساحة Republiky",
  josefov: "Josefov",
  "new-town": "المدينة الجديدة",
  riverside: "ضفة النهر",
  vysehrad: "Vyšehrad",
  zizkov: "Žižkov وVinohrady",
  letna: "Letná",
  holesovice: "Holešovice",
  troja: "Troja",
  hvezda: "Hvězda",
};

function placeName(placeId: string): string {
  return resolvePlannerPlace(placeId, PRAGUE_PLACES)?.place.name ?? placeId;
}

function clustersByWeight(placeIds: readonly string[]): string[] {
  const minutes = new Map<string, number>();
  for (const placeId of placeIds) {
    const meta = getPraguePlannerMetadataById(placeId);
    if (!meta) continue;
    minutes.set(meta.cluster, (minutes.get(meta.cluster) ?? 0) + meta.visitDurationMinutes);
  }
  return [...minutes.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([cluster]) => cluster);
}

/**
 * The day title and summary for these places, in this order (the texts a new plan gets). Also used for a day the customer edited
 * (CityPlannerModule.editedDayText), so an edited day never keeps a title naming an area it no longer visits.
 */
export function pragueDayText(placeIds: readonly string[], dayNumber: number, usedTitles: ReadonlySet<string>): { title: string; summary: string } {
  const clusters = clustersByWeight(placeIds).map((cluster) => CLUSTER_LABEL_AR[cluster] ?? cluster);
  const firstStop = placeIds[0] ? placeName(placeIds[0]) : "";
  let title = clusters.length >= 2 ? `${clusters[0]} و${clusters[1]}` : clusters[0] ? `يوم ${clusters[0]}` : `اليوم ${dayNumber}`;
  if (usedTitles.has(title) && firstStop) title = `${title}: ${firstStop}`;
  const names = placeIds.map(placeName);
  const summary =
    names.length === 0 ? "" : names.length === 1 ? `محطة اليوم: ${names[0]}.` : `محطات اليوم: ${names.slice(0, -1).join("، ")} و${names[names.length - 1]}.`;
  return { title, summary };
}

function presentPraguePlan(plan: GeneratedPlannerPlan): PresentedPlannerPlan {
  const usedTitles = new Set<string>();
  const byDay: PlannerDayPresentation[] = plan.days.map((day) => {
    const { title, summary } = pragueDayText(day.stops.map((stop) => stop.placeId), day.dayNumber, usedTitles);
    usedTitles.add(title);
    // Day balance: places taken off a full day stay visible as optional suggestions of that day.
    const optionalNearby = [
      // The reason decided on the real schedule (day balance / timing guard): closing hours, or a day that runs too long.
      ...(day.optionalPlaceIds ?? []).map((placeId) => ({
        placeId,
        type: "experience" as const,
        reason: day.optionalReasons?.[placeId] === "closing" ? "اختياري: بيسكّر قبل ما توصله بهاليوم" : "اختياري: اليوم مليان، زوره إذا ضل عندك وقت",
      })),
      ...(day.goalSuggestionPlaceIds ?? []).map((placeId) => ({ placeId, type: "experience" as const, reason: "تسوّق قريب من مسارك إذا حابب" })),
      ...(day.freeTimePlaceIds ?? []).map((placeId) => ({ placeId, type: "experience" as const, reason: "قريب من مسارك إذا حابب" })),
    ];
    return { title, summary, optionalNearby };
  });
  return { byDay };
}

const DESTINATION_CONFIG: DestinationConfig = {
  id: "prague",
  name: "Prague",
  country: "Czech Republic",
  timezone: "Europe/Prague",
  plannerMetadata: PRAGUE_PLANNER_METADATA,
  dayBuilderConfig: DAY_BUILDER_CONFIG,
  routeOptimizationConfig: ROUTE_CONFIG,
  buildPlanRouteLegs: (plan) => plan.days.map((day) => day.stops.slice(0, -1).map((stop, i) => pragueLeg(stop.placeId, day.stops[i + 1].placeId))),
  presentationResolver: (plan) => presentPraguePlan(plan),
  resolvePlaceDisplayName: placeName,
};

// ── Accommodation ───────────────────────────────────────────────────────────────────────────────────
/** Cluster centroids averaged from the verified coordinates of each cluster's own places (never hand-picked). */
const CLUSTER_CENTROIDS: Record<string, GeoPoint> = (() => {
  const sums = new Map<string, { lat: number; lng: number; n: number }>();
  for (const meta of PRAGUE_PLANNER_METADATA) {
    const point = PRAGUE_PLACE_COORDINATES[meta.placeId];
    if (!point) continue;
    const sum = sums.get(meta.cluster) ?? { lat: 0, lng: 0, n: 0 };
    sums.set(meta.cluster, { lat: sum.lat + point.lat, lng: sum.lng + point.lng, n: sum.n + 1 });
  }
  return Object.fromEntries([...sums.entries()].map(([cluster, s]) => [cluster, { lat: s.lat / s.n, lng: s.lng / s.n }]));
})();

/** Generous box around the city of Prague: rejects a same-named hotel in another city. */
const BOUNDS = { minLat: 49.94, maxLat: 50.18, minLng: 14.22, maxLng: 14.71 };

/** Neighbourhood / landmark names a customer may type -> planner cluster. Areas with no planner cluster (Smíchov, Karlín, ...) stay unmatched. */
const KEYWORD_CLUSTERS: { cluster: string; patterns: RegExp[] }[] = [
  { cluster: "hradcany", patterns: [/hrad[cč]any/i, /prague castle/i, /pra[zž]sk[yý] hrad/i, /قلعة براغ/] },
  { cluster: "mala-strana", patterns: [/mal[aá] strana/i, /lesser town/i, /kampa/i] },
  { cluster: "old-town", patterns: [/star[eé] m[eě]sto/i, /old town/i, /البلدة القديمة/] },
  { cluster: "josefov", patterns: [/josefov/i, /jewish quarter/i, /pa[rř][ií][zž]sk[aá]/i] },
  { cluster: "republiky", patterns: [/n[aá]m[eě]st[ií] republiky/i, /republic square/i, /na p[rř][ií]kop[eě]/i] },
  { cluster: "new-town", patterns: [/nov[eé] m[eě]sto/i, /new town/i, /v[aá]clavsk[eé]/i, /wenceslas/i] },
  { cluster: "zizkov", patterns: [/[zž]i[zž]kov/i, /vinohrady/i] },
  { cluster: "letna", patterns: [/letn[aá]/i] },
  { cluster: "holesovice", patterns: [/hole[sš]ovice/i] },
  { cluster: "vysehrad", patterns: [/vy[sš]ehrad/i] },
];

function nearestCluster(point: GeoPoint): { cluster: string; distanceKm: number } {
  let best: { cluster: string; distanceKm: number } | null = null;
  for (const [cluster, centroid] of Object.entries(CLUSTER_CENTROIDS)) {
    const distanceKm = haversineDistanceKm(point, centroid);
    if (!best || distanceKm < best.distanceKm) best = { cluster, distanceKm };
  }
  return best!;
}

// ── Meals ───────────────────────────────────────────────────────────────────────────────────────────
/** Food place -> planner cluster, decided from each place's verified address / coordinates (see praguePlaces.ts). */
const FOOD_PLACE_CLUSTER: Record<string, string> = {
  "cafe-louvre": "new-town",
  "cafe-savoy": "mala-strana",
  "cafe-imperial": "republiky",
  "mansson-bakery": "josefov",
  "kavarna-slavia": "old-town",
  "grand-cafe-orient": "republiky",
  "kavarna-obecni-dum": "republiky",
  "lobkowicz-palace-cafe": "hradcany",
  "kavarna-novy-svet": "hradcany",
  // Café Kupka is on the top floor of the Army Museum Žižkov building (prague.eu, checked 2026-11-10); the memorial on the hill has
  // its own café (Café Vítkov), which is a different place. Description corrected, so it is offered again.
  "cafe-kupka": "zizkov",
  "kavarna-lucerna": "new-town",
  kuchyn: "hradcany",
  mlynec: "old-town",
  "u-modre-kachnicky-mala-strana": "mala-strana",
  "u-modre-kachnicky-old-town": "old-town",
  "petrinske-terasy": "petrin",
  "restaurant-obecni-dum": "republiky",
  "hostinec-na-vytoni": "riverside",
  "u-kroka": "vysehrad",
  "u-cedru": "bubenec",
  "habibi-prague": "republiky", // Na Příkopě 23, 0.2 km from the náměstí Republiky cluster centre
  "jaffa-restaurant": "republiky", // Panská 894/4, 0.3 km from the náměstí Republiky cluster centre; closes 21:00 (its own site), hours shown on the card
  "letensky-zamecek": "letna",
  "cafe-ornament": "troja",
  "bredovsky-dvur": "new-town",
  "u-pinkasu": "new-town",
  cestr: "new-town",
  "vinohradsky-parlament": "zizkov",
  spravovna: "zizkov",
  "kolkovna-v-kolkovne": "josefov",
  "u-mecenase": "mala-strana",
  "hanavsky-pavilon": "letna",
  "the-eatery": "holesovice",
  "host-restaurant": "hradcany",
  "maly-buddha": "hradcany",
  cukrkavalimonada: "mala-strana",
  // "lvi-dvur" is deliberately NOT mapped: it closes 19:00 every day, and flexible-date plans do not check meal hours, so it
  // could land on a dinner slot. It stays available as a supplementary food suggestion only.
};

// ── Warnings shown on a stop ────────────────────────────────────────────────────────────────────────
const WARNINGS: Record<string, PlannerOperationalWarning[]> = {
  "vltava-one-hour-cruise": [{ textAr: "⚠️ الرحلات موسمية حسب prague.eu: أبريل–سبتمبر يوميًا، أكتوبر بالويكند فقط، ومتوقفة نوفمبر–مارس." }, { textAr: "فحصنا موقع الشركة (10 نوفمبر 2026): بموسم 2026 الرحلات كانت كل ساعة على رأس الساعة من رصيف رقم 2 (Rašínovo nábřeží)، ومواعيد وأسعار 2027 لسا مش منشورة. وقت الخطة تقريبي: ثبّته على موعد انطلاق وكون عالرصيف قبله." }],
  // The tower closure of 7-14 Nov 2026 is a one-off date range; warnings here are not date-aware, so it lives in the place
  // tip (praguePlaces.ts) instead of showing on every plan.
  "jewish-museum": [{ textAr: "⚠️ مغلق كل سبت وبالأعياد اليهودية." }],
  "tyn-church": [{ textAr: "⚠️ الزيارة بفترتين قصيرتين (10:00–13:00 و15:00–17:00)، ومغلقة الاثنين، والأحد كمان من مارس لنوفمبر." }],
  clementinum: [{ textAr: "⚠️ مشروطة بالحجز: الزيارة بجولة مرشدة بموعد محدد، ووقت الخطة تقريبي. احجز جولة قريبة منه ورتّب يومك حسبها." }],
  "municipal-house": [{ textAr: "⚠️ مشروطة بالحجز: القاعات بجولة مرشدة (ساعة) بمواعيد ثابتة منشورة لكل يوم على obecnidum.cz/en/tours. احجز الجولة الأقرب لوقتها بالخطة." }],
  "troja-chateau": [{ textAr: "⚠️ القصر بيفتح بموسمه بس (2026: 1 أبريل–29 أكتوبر)؛ برّا الموسم مسكّر." }],
  "prague-zoo": [{ textAr: "المواعيد بتتغير حسب الشهر (بالشتاء لحد 16:00)." }],
  // katedralasvatehovita.cz (checked 2026-11-10): Mon-Sat 9:00-17:00, Sunday 12:00-17:00, last admission 20 minutes before closing.
  "prague-castle": [{ textAr: "الأحد: كاتدرائية St. Vitus بتفتح للزوار من 12:00 بس، فابدأ بالقصر الملكي وGolden Lane وخلّي الكاتدرائية للآخر.", onlyRelevantOnWeekday: "sunday" }],
  // prague.eu (checked 2026-11-10): the Fata Morgana greenhouse is open Tuesday-Sunday; the outdoor garden every day.
  "botanical-garden": [{ textAr: "الاثنين: البيت الزجاجي Fata Morgana مسكّر، والحديقة برّا بس مفتوحة.", onlyRelevantOnWeekday: "monday" }],
};

function warningsFor(placeId: string, weekday?: Weekday | null): PlannerOperationalWarning[] | undefined {
  const all = WARNINGS[placeId];
  if (!all) return undefined;
  if (!weekday) return all;
  const relevant = all.filter((warning) => !warning.onlyRelevantOnWeekday || warning.onlyRelevantOnWeekday === weekday);
  return relevant.length > 0 ? relevant : undefined;
}

// ── Entry ticket estimates ────────────────────────────────────────────────────────────────────────────
function pragueTicketEstimate(placeId: string): number | null | undefined {
  const experience = PRAGUE_PLACES.experiences.some((p) => p.id === placeId);
  const place = [...PRAGUE_PLACES.attractions, ...PRAGUE_PLACES.experiences].find((p) => p.id === placeId) as { priceType?: string; priceText?: string } | undefined;
  if (!place) return undefined;
  if (place.priceType === "free") return 0;
  // An experience is a paid activity: without a published price it counts as "price not available", never as free.
  if (!place.priceType && !experience) return undefined;
  const match = (place.priceText ?? "").replace(/(\d)[ ,.](\d{3})/g, "$1$2").match(/(\d+)\s*CZK/);
  return match ? Number(match[1]) : null;
}

// ── Personalization ─────────────────────────────────────────────────────────────────────────────────
const SHOPPING_STRONG = new Set(["na-prikope", "palladium", "havelske-market"]);
const SHOPPING_MIXED = new Set(["wenceslas-square", "old-town-square"]);
const EXPERIENCE_BONUS = new Set(["vltava-one-hour-cruise", "zizkov-tower"]);

function placeSelectionBonus(interests: readonly V2PlannerInterest[]): (placeId: string) => number {
  const shopping = interests.includes("shopping");
  const solo = shopping && interests.length === 1;
  const experiences = interests.includes("footballExperiences") || interests.includes("nightlife");
  return (placeId) => {
    let bonus = 0;
    if (shopping && SHOPPING_STRONG.has(placeId)) bonus += solo ? 9 : 3;
    if (shopping && SHOPPING_MIXED.has(placeId)) bonus += solo ? 4 : 2;
    if (experiences && EXPERIENCE_BONUS.has(placeId)) bonus += 6;
    return bonus;
  };
}

/**
 * Shopping places a "shopping" request must actually get. Old Town Square is NOT one: it is in almost every plan as a flagship,
 * so counting it met the goal without any shopping (2026-11-13 review: a 1-day shopping plan had none, 2-3 day mixed plans only
 * the 20-minute Havelské market). Order = what fits a usual route first (the market is in the Old Town every plan visits, then
 * Na Příkopě and Palladium next to it, then Wenceslas Square); the goal is met by whichever of them the plan already has.
 */
const SHOPPING_COVERAGE_CANDIDATES = ["havelske-market", "na-prikope", "palladium", "wenceslas-square"];

function shoppingCoverage(interests: readonly V2PlannerInterest[], days: number) {
  if (!interests.includes("shopping")) return [];
  return [{ candidates: SHOPPING_COVERAGE_CANDIDATES, minCoverage: days <= 2 ? 1 : days <= 4 ? 2 : 3, onlyInLinkedDay: true }];
}

export const PRAGUE_CITY_MODULE: CityPlannerModule = {
  id: "prague",
  nameAr: "براغ",
  nameEn: "Prague",
  places: PRAGUE_PLACES,
  destinationConfig: DESTINATION_CONFIG,
  metadataById: getPraguePlannerMetadataById,
  clusterCentroids: CLUSTER_CENTROIDS,
  accommodation: {
    center: { lat: 50.087524890749, lng: 14.421104907924 }, // Old Town Square (prague.eu)
    genericWords: new Set(["hotel", "hotels", "apartment", "apartments", "apartmany", "prague", "praha", "prag", "czech", "the", "spa", "residence"]),
    isWithinBounds: (point) => point.lat >= BOUNDS.minLat && point.lat <= BOUNDS.maxLat && point.lng >= BOUNDS.minLng && point.lng <= BOUNDS.maxLng,
    nearestCluster,
    keywordCluster: (text) => {
      const trimmed = text.trim();
      if (!trimmed) return null;
      return KEYWORD_CLUSTERS.find(({ patterns }) => patterns.some((pattern) => pattern.test(trimmed)))?.cluster ?? null;
    },
  },
  supportedInterests: V2_PLANNER_INTERESTS,
  // Seasonal river cruise: only when the customer asked for experiences (same rule as Barcelona's cable car).
  experiencesGatedPlaceIds: new Set(["vltava-one-hour-cruise"]),
  flagshipCoverageGoals: flagshipGoals,
  placeSelectionBonus,
  secondaryCoverageGoals: shoppingCoverage,
  routeLeg: pragueLeg,
  // Seasonal hours, dated closures and last entry are planned per trip, and the final plan is checked against them.
  resolveHoursPerTrip: true,
  timingGuard: true,
  buildDayRouteLegs: (day) => day.stops.slice(0, -1).map((stop, i) => pragueLeg(stop.placeId, day.stops[i + 1].placeId)),
  operationalWarnings: warningsFor,
  mealStops: {
    clusterForFoodPlace: (place: FoodPlace) => FOOD_PLACE_CLUSTER[place.id] ?? null,
    // Only places verified to open by 9:00 every day (Café Louvre, Café Savoy, Café Imperial, Mansson Bakery). Cafés that
    // open at 10:00 or later stay out of the breakfast slot, because flexible-date plans cannot check opening hours.
    breakfastCategories: ["breakfast"],
    lunchCategories: ["local", "middle-eastern", "restaurants"],
    lunchByClock: true,
    // A light lunch at a café with food when no restaurant near the day fits (Troja, Letná, the castle on some days).
    lunchFallbackCategories: ["cafes"],
    coffeeBreakCategories: ["cafes"],
    // Lunch for every customer; breakfast only suggested; dinner optional from 18:00 right after the day's program.
    flexibleMeals: { dinnerEarliest: 18 * 60 },
    // Café Ornament is inside the Botanical Garden and Lobkowicz Palace Café inside the castle complex (prague.eu): whether they
    // can be reached without the visit is not stated, so they are offered only on a day that goes there.
    insideStop: { "cafe-ornament": "botanical-garden", "lobkowicz-palace-cafe": "prague-castle" },
    eveningSpecialCategory: null,
    dinnerCategories: ["local", "middle-eastern", "restaurants"],
  },
  // The Surprise Me composition pass classifies Prague places from Prague's own data and never moves these flagships.
  compositionProtectedPlaceIds: [...FLAGSHIP_MUST_SEE, ...FLAGSHIP_TIER_B_IDS],
  repairDayGeography: (context) => {
    const repaired = repairCityDayGeography(context, { compatibility: PRAGUE_CLUSTER_COMPATIBILITY, connectors: PRAGUE_CONNECTORS, metadataById: getPraguePlannerMetadataById, travelMinutes });
    return balanceCityDays(
      { ...context, plan: repaired.plan, legsByDay: repaired.legsByDay },
      {
        compatibility: PRAGUE_CLUSTER_COMPATIBILITY,
        connectors: PRAGUE_CONNECTORS,
        metadataById: getPraguePlannerMetadataById,
        travelMinutes,
        protectedPlaceIds: BALANCE_PROTECTED,
        gatedPlaceIds: new Set(["vltava-one-hour-cruise"]),
        exclusiveGroups: PRAGUE_EXCLUSIVE_GROUPS,
        outsideMinutes: (placeId) => OUTSIDE_STOP_MINUTES[placeId],
        heavyMinutes: 380,
        // Crowded / has room: decided on the day's real schedule (pragueTryInDay), not on the 380 minutes above.
        tryInDay: pragueTryInDay(context),
        unmetGoalSuggestions: { maxMinutes: NEARBY_SHOPPING_MAX_MINUTES },
        lightMinutes: 170,
        minVisits: OWNER_MIN_VISITS,
        minPriorityToAdd: 5,
        keepInsideRelevance: 9,
        // 2026-11-25 (10-day diagnosis): a strong match (7+, the level step 6b already uses) cut to an outside stop becomes a full visit
        // when one weaker stop of its day can move to a linked day with room.
        makeRoomRelevance: 7,
        regroup: { splitPenalty: 45, lightWeight: 6, emptyPenalty: 300, comfortStops: 5, crowdPenalty: 25, maxStops: 6, hopPenalty: 60, restoreBonus: 20 },
        // A light day may take one free place of at most 45 minutes in an area it already visits (Kampa, the Lennon Wall, a garden).
        walkByStop: { isFreeShort: (placeId) => pragueTicketEstimate(placeId) === 0 && (getPraguePlannerMetadataById(placeId)?.visitDurationMinutes ?? 999) <= 45, minRelevance: 3 },
        // For a light day: nearby ideas that match the request (3+), or a free place of at most 45 minutes within a 15-minute
        // walk of the day's stops that matches at least a little (2+), e.g. the Lennon Wall next to the Old Town Bridge Tower.
        freeTimeIdeas: { minRelevance: 3, nearFree: { minRelevance: 2, maxMinutes: 15 } },
      }
    );
  },
  mealLegsInTimeline: true,
  // Entry tickets: the first CZK amount of the place's own price text (adult), 0 when free, null when paid without a known price.
  ticketEstimate: { currency: "CZK", forPlace: pragueTicketEstimate },
  metadataForInterests: praguePlannerMetadataForInterests,
  placeRelevance: praguePlaceRelevance,
  relevanceThreshold: 5,
  // A place needs a match of 5 of 10 to be added. When the trip is longer than the places at that level can fill (about 3.5 hours
  // of visits a day), the level drops to 4 and then 3 (still a real match, never an unrelated place), so a long trip with one
  // narrow interest is not spread over days of a single stop.
  relevanceThresholdFor: ({ days, relevance }) => {
    const minutesAt = (level: number) => PRAGUE_PLANNER_METADATA.filter((m) => m.placeId !== "vltava-one-hour-cruise" && relevance(m.placeId) >= level).reduce((sum, m) => sum + m.visitDurationMinutes, 0);
    for (const level of [5, 4]) if (minutesAt(level) >= days * 210) return level;
    return 3;
  },
  outsideVisit: (placeId) => (OUTSIDE_STOP_MINUTES[placeId] ? { visitDurationMinutes: OUTSIDE_STOP_MINUTES[placeId] } : undefined),
  // 2026-11-24 (Prague quality pass): daylight notes and positions for added places, added places at their best position, and the
  // title / summary of an edited day re-written for its places.
  daylight: { lateMinutes: pragueDaylightLateMinutes, noteAr: pragueDaylightNoteAr },
  // Christmas season 2026/27 (owner, 2026-11-25; dated plans only): market notes on the squares, at most two evening market ideas,
  // the New Year's Eve note. Official dates and hours of this season only (pragueSeason.ts).
  season: pragueSeason(travelMinutes),
  addAtBestPosition: true,
  rejectEditsThatBreakHours: true,
  exclusiveGroups: PRAGUE_EXCLUSIVE_GROUPS,
  reviewResolvedPlan: (input) => pragueDaylightReview(input),
  editedDayText: pragueDayText,
  capacityWarning: (daysGenerated) => `قدرنا نبني خطة قوية لـ ${daysGenerated} أيام من البيانات المتاحة حاليًا لبراغ. عم نوسّع المحتوى للأيام الأطول.`,
};
