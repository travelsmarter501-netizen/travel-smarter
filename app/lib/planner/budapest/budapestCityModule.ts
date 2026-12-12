import "server-only";
import { resolvePlannerPlace } from "../../readyPlan";
import { haversineDistanceKm, type GeoPoint } from "../geoDistance";
import { buildEstimatedLeg, estimatedWalkingMinutes } from "../estimatedRouteLegs";
import { BUDAPEST_ROUTED_WALKS } from "./budapestRoutedWalks";
import { checkedTransit, checkedTransitNoteAr, UNCHECKED_TRANSIT_FACTOR } from "./budapestCheckedTransit";
import type { PlannerRouteLeg, TransportOption } from "../plannerTransportTypes";
import { repairCityDayGeography } from "../cityGeographyRepair";
import { balanceCityDays, OWNER_MIN_VISITS, type DayFit } from "../cityDayBalance";
import { buildBarcelonaDayTimeline, lunchPlacementFromTimeline, LUNCH_BREAK_ID, type TimelineMealInput, type TimelineStopInput } from "../barcelonaV2Timeline";
import { checkWindow, scheduleProblems, TIMING_WARNING_AR } from "../plannerTimingGuard";
import { DAY_REFERENCE_START, DAYLIGHT_PLACES, finalDayQuality, SUNSET_ESTIMATE_BY_MONTH, type DayQualityMeasure, type FinalDayQuality } from "./budapestDayQuality";
import { budapestReviewExperimentsEnabled } from "./reviewExperiments";
import { budapestDaylightLateMinutes, budapestDaylightNoteAr, budapestSunsetEstimate } from "./budapestDaylight";
import type { V2Day, V2Plan } from "../barcelonaV2Resolve";
import type { DayGeographyRepairContext } from "../cityPlannerModule";
import { ENABLE_MUST_SEE_PRIORITY, FLAGSHIP_MUST_SEE_BOOST, FLAGSHIP_TIER_B_BOOST, FLAGSHIP_TIER_B_SURPRISE_ME_BOOST } from "../barcelonaMustSeePolicy";
import { V2_PLANNER_INTERESTS, type V2PlannerInterest } from "../v2PlannerTypes";
import { BUDAPEST_PLACES, BUDAPEST_PLACE_COORDINATES } from "./budapestPlaces";
import { budapestDayStartFloor, budapestPlacesForDates, budapestRoof, holidayHoursUnconfirmed, isYearEndHoliday } from "./budapestHolidays";
import { BUDAPEST_SEASON_PLACES, BUDAPEST_SEASON_RESTAURANTS, budapestSeason, withBudapestSeasonPlaces } from "./budapestSeason";
import { BUDAPEST_PLANNER_METADATA, getBudapestPlannerMetadataById, budapestPlannerMetadataForInterests, budapestPlaceRelevance } from "./budapestMetadata";
import type { CityPlannerModule } from "../cityPlannerModule";
import type { PlannerPlaceMetadata } from "../plannerTypes";
import type { ClusterCompatibilityMap, CoverageGoal, DayBuilderConfig, FlagshipCoverageGoal, GeneratedPlannerPlan, PlannerDay, SimilarityGroup } from "../plannerDayBuilder";
import type { RouteConfig } from "../plannerRouteOptimizer";
import type { DestinationConfig } from "../destinationConfig";
import type { PlannerOperationalWarning } from "../barcelonaPlannerOperationalWarnings";
import type { PlannerDayPresentation, PresentedPlannerPlan } from "../plannerPresentationTypes";
import type { FoodPlace } from "../../guideTypes";
import { planningHoursOf, type HoursInfo, type Weekday } from "../../hours";

/**
 * Budapest as a CityPlannerModule: LOCAL REVIEW PROTOTYPE (2026-11-13), built on the Prague module's rules unchanged (day balance on the
 * real clock, priority over travel, outside stops, timing guard, meal legs on the clock). Not public: plannerDestinations.ts keeps
 * Budapest `available: false`; only the local preview switch enables it. Place facts: budapestPlaces.ts; planning judgements:
 * budapestMetadata.ts; walking routes: budapestRoutedWalks.ts (every pair); checked transit: budapestCheckedTransit.ts.
 */

// ── Transfers ─────────────────────────────────────────────────────────────────────────────────────────
export const ROUTED_WALK_NOTE_AR = "المسافة من مسار مشي فعلي (OpenStreetMap)، والوقت تقدير على مشي 4.5 كم بالساعة.";
export const ROUTED_WALK_CLIMB_NOTE_AR = "المسافة من مسار مشي فعلي (OpenStreetMap) وفيه طلعة أو نزلة تلة، فالوقت تقدير على مشي 4.5 كم بالساعة مع 20% زيادة.";

const FOOD_PLACE_CLUSTER: Record<string, string> = {
  "hungarikum-bisztro": "lipotvaros",
  menza: "terezvaros",
  "frici-papa": "erzsebetvaros",
  "21-restaurant": "castle-hill",
  fakanal: "belvaros",
  pierrot: "castle-hill",
  "new-york-cafe": "erzsebetvaros",
  gerbeaud: "belvaros",
  gundel: "city-park",
  "varosliget-cafe": "city-park",
  // Up to 10 days (2026-12-03): planned only in trips of TEN_DAY_FROM_DAYS+ days (TEN_DAY_FOOD_IDS, forTripDays below).
  kiskakukk: "ujlipotvaros",
  kehli: "obuda",
  puder: "ferencvaros",
  // The Christmas markets' food stalls (budapestSeason.ts), on the market's own square.
  "advent-bazilika-food": "lipotvaros",
  "vorosmarty-xmas-food": "belvaros",
  // Posner Bistro (budapestSeason.ts, 25-26 Dec 2026 only), Csengery utca 31.
  "posner-bistro": "terezvaros",
  // VarázsLiget's food stalls (budapestSeason.ts, 31 Dec 2026 and 1 Jan 2027 only), City Park next to Vajdahunyad Castle.
  "varazsliget-food": "city-park",
};

/** On top of Castle Hill there is no useful public transport between two places: walking only. */
function bothOnCastleHill(a: string, b: string): boolean {
  const cluster = (id: string) => getBudapestPlannerMetadataById(id)?.cluster ?? FOOD_PLACE_CLUSTER[id] ?? "";
  return cluster(a) === "castle-hill" && cluster(b) === "castle-hill";
}

function withTransitCheck(leg: PlannerRouteLeg): PlannerRouteLeg {
  const index = leg.options.findIndex((option) => option.mode === "transit");
  if (index === -1) return leg;
  // Only the checked direction (no reverse-direction borrowing); the note names the one departure that was checked.
  const checked = checkedTransit(leg.fromPlaceId, leg.toPlaceId);
  const old = leg.options[index];
  const transit: TransportOption = checked !== null
    ? { ...old, durationMinutesMin: Math.round(checked.minutes * 0.95), durationMinutesMax: Math.round(checked.minutes * 1.15), note: checkedTransitNoteAr(checked) }
    : { ...old, durationMinutesMin: Math.round(old.durationMinutesMin * UNCHECKED_TRANSIT_FACTOR), durationMinutesMax: Math.round(old.durationMinutesMax * UNCHECKED_TRANSIT_FACTOR) };
  const options = leg.options.map((option, i) => (i === index ? transit : option));
  const walking = options.find((option) => option.mode === "walking");
  const mid = (option: TransportOption) => (option.durationMinutesMin + option.durationMinutesMax) / 2;
  const recommendedMode = leg.recommendedMode === "transit" && walking && mid(walking) <= mid(transit) + 3 ? "walking" : leg.recommendedMode;
  return { ...leg, options, recommendedMode };
}

// A leg depends only on its two ids and this module's fixed data, so it is built once per pair (2026-11-21: generation spent about a
// third of its time rebuilding the same legs). Callers never change a leg object in place.
const LEG_CACHE = new Map<string, PlannerRouteLeg>();
export function budapestLeg(fromPlaceId: string, toPlaceId: string): PlannerRouteLeg {
  const key = `${fromPlaceId}>${toPlaceId}`;
  let leg = LEG_CACHE.get(key);
  if (!leg) LEG_CACHE.set(key, (leg = budapestLegUncached(fromPlaceId, toPlaceId)));
  return leg;
}
function budapestLegUncached(fromPlaceId: string, toPlaceId: string): PlannerRouteLeg {
  const leg = withTransitCheck(budapestLegBase(fromPlaceId, toPlaceId));
  // The points the leg was computed between: the directions links (Google / Apple Maps, any mode) use them, not a text address.
  const from = BUDAPEST_PLACE_COORDINATES[fromPlaceId];
  const to = BUDAPEST_PLACE_COORDINATES[toPlaceId];
  return from && to ? { ...leg, fromPoint: from, toPoint: to } : leg;
}

function budapestLegBase(fromPlaceId: string, toPlaceId: string): PlannerRouteLeg {
  const leg = buildEstimatedLeg(fromPlaceId, toPlaceId, BUDAPEST_PLACE_COORDINATES);
  const routed = BUDAPEST_ROUTED_WALKS[`${fromPlaceId}>${toPlaceId}`];
  const from = BUDAPEST_PLACE_COORDINATES[fromPlaceId];
  const to = BUDAPEST_PLACE_COORDINATES[toPlaceId];
  if (!routed || !from || !to || leg.sourceStatus === "unresolved") return leg;
  const [km, climb] = routed;
  const minutes = (km / 4.5) * 60 * (climb ? 1.2 : 1);
  const walking: TransportOption = {
    mode: "walking",
    durationMinutesMin: Math.max(1, Math.round(minutes * 0.9)),
    durationMinutesMax: Math.max(1, Math.round(minutes * 1.15)),
    distanceKm: km,
    note: climb ? ROUTED_WALK_CLIMB_NOTE_AR : ROUTED_WALK_NOTE_AR,
  };
  const transitMinutes = ((haversineDistanceKm(from, to) * 1.3) / 18) * 60 + 10;
  const transit: TransportOption = leg.options.find((option) => option.mode === "transit") ?? {
    mode: "transit",
    durationMinutesMin: Math.round(transitMinutes * 0.85),
    durationMinutesMax: Math.round(transitMinutes * 1.25),
    note: leg.options[0]?.note,
  };
  const routeUrl = `https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&route=${from.lat}%2C${from.lng}%3B${to.lat}%2C${to.lng}`;
  if (bothOnCastleHill(fromPlaceId, toPlaceId) && walking.durationMinutesMax <= 40) return { fromPlaceId, toPlaceId, recommendedMode: "walking", options: [walking], sourceStatus: "estimated", routeUrl };
  if (walking.durationMinutesMax <= 20) return { fromPlaceId, toPlaceId, recommendedMode: "walking", options: [walking], sourceStatus: "estimated", routeUrl };
  const options = walking.durationMinutesMax <= 60 ? [walking, transit] : [transit];
  return { fromPlaceId, toPlaceId, recommendedMode: "transit", options, sourceStatus: "estimated", routeUrl };
}

// ── Areas that may share a day (symmetric) ──────────────────────────────────────────────────────────
const LINKS: [string, string, "strong" | "medium" | "weak"][] = [
  ["lipotvaros", "belvaros", "strong"],
  ["lipotvaros", "terezvaros", "strong"],
  ["terezvaros", "erzsebetvaros", "strong"],
  ["erzsebetvaros", "belvaros", "strong"],
  ["erzsebetvaros", "palotanegyed", "strong"],
  ["palotanegyed", "belvaros", "medium"],
  ["belvaros", "gellert-hill", "medium"],
  // Across the Chain Bridge and up the hill (walk 1.8 km with the climb, or bus / funicular).
  ["lipotvaros", "castle-hill", "medium"],
  ["castle-hill", "gellert-hill", "weak"],
  ["lipotvaros", "margaret-island", "medium"],
  ["terezvaros", "city-park", "medium"],
  ["erzsebetvaros", "kerepes", "medium"],
  ["city-park", "kerepes", "weak"],
  ["belvaros", "castle-hill", "weak"],
  // Added 2026-11-21: Ferencváros-Józsefváros (Holocaust Memorial Center, Botanical Garden), 1-1.5 km south-east of the National Museum.
  ["ferencvaros", "palotanegyed", "strong"],
  ["ferencvaros", "belvaros", "medium"],
  // Nature inside the city (round 3): the Buda Hills (Normafa) and Szemlőhegy are bus rides from the centre; weak links only.
  ["buda-hills", "castle-hill", "weak"],
  ["szemlohegy", "margaret-island", "weak"],
  ["szemlohegy", "castle-hill", "weak"],
  ["buda-hills", "szemlohegy", "weak"],
  // 2026-12-03 (up to 10 days): Újlipótváros (the Pinball Museum) faces Margaret Island across the Pest bank, 1.5 km north of Parliament;
  // Óbuda (Aquincum) is 4 km north of the island (HÉV suburban rail), a weak link only.
  ["ujlipotvaros", "margaret-island", "strong"],
  ["ujlipotvaros", "lipotvaros", "medium"],
  ["ujlipotvaros", "terezvaros", "weak"],
  ["obuda", "margaret-island", "weak"],
  ["obuda", "ujlipotvaros", "weak"],
  // 2026-12-12: Memento Park (Budafok, about 7 km south-west of the centre): a weak link to Gellért Hill only.
  ["budafok", "gellert-hill", "weak"],
];

function symmetric(links: typeof LINKS): ClusterCompatibilityMap {
  const map: ClusterCompatibilityMap = {};
  for (const [a, b, level] of links) {
    (map[a] ??= {})[b] = level;
    (map[b] ??= {})[a] = level;
  }
  return map;
}

export const BUDAPEST_CLUSTER_COMPATIBILITY = symmetric(LINKS);

/** The Chain Bridge joins Lipótváros and Castle Hill, so a hop to it from either side is a neighbour hop. */
export const BUDAPEST_CONNECTORS: Record<string, readonly string[]> = { "chain-bridge": ["lipotvaros", "castle-hill"] };

const TIER_A = ["parliament-exterior", "st-stephens-basilica", "fishermans-bastion", "chain-bridge"];
const TIER_B = ["heroes-square", "danube-legend-cruise", "citadella", "matthias-church-exterior", "great-market-hall"];

/**
 * TEMPORARY PROTECTION (2026-11-21, owner), NOT the final place-selection rule: the places added for longer trips plan only trips of
 * LONG_TRIP_FROM_DAYS+ days, so the published 1-4-day plans are built from the published set exactly as before (these places can still be
 * added by hand). A real rule should let a short trip use a new place when it makes that trip better; to be designed and measured.
 */
export const LONG_TRIP_FROM_DAYS = 5;
/**
 * The free outdoor places' own approach margin (budapestMetadata.ts, owner review 2026-12-01) is used on trips of LONG_TRIP_FROM_DAYS+
 * days only: on the published 1-4-day lengths it moved places between days (38 of 300 days worse by the fixed test against production,
 * 12 without it), so those trips keep the shared 15-minute buffer. The later start before a departure (lateStartForDeparture, round 4)
 * is scoped the same way.
 */
const withoutApproachCache = new Map<string, PlannerPlaceMetadata | undefined>();
function metadataWithoutApproach(placeId: string): PlannerPlaceMetadata | undefined {
  if (!withoutApproachCache.has(placeId)) {
    const meta = getBudapestPlannerMetadataById(placeId);
    withoutApproachCache.set(placeId, meta && (meta.approachMarginMinutes !== undefined || meta.lateStartForDeparture) ? { ...meta, approachMarginMinutes: undefined, lateStartForDeparture: undefined } : meta);
  }
  return withoutApproachCache.get(placeId);
}
const approachMarginFor = (meta: PlannerPlaceMetadata | undefined, tripDays: number) => (tripDays >= LONG_TRIP_FROM_DAYS ? meta?.approachMarginMinutes : undefined);
export const LONG_TRIP_PLACE_IDS: ReadonlySet<string> = new Set(["house-of-terror", "holocaust-memorial-center", "castle-museum", "buda-castle-terraces", "varkert-bazar", "liberty-square", "danube-promenade", "liberty-bridge", "fuveszkert", "normafa-loop", "szemlo-hegyi-cave", "museum-of-ethnography", "buda-arboretum"]);
/**
 * Up to 10 days (owner, 2026-12-03): the places added for trips of 8-10 days plan only trips of TEN_DAY_FROM_DAYS+ days, so trips of 1-7
 * days are built from the same places as before (they can still be added by hand). On those trips the Museum of Ethnography is no longer
 * held out (the owner's 10-day structure: "House of Music or Ethnography" in City Park); the Buda Arboretum stays held out.
 */
export const TEN_DAY_FROM_DAYS = 8;
export const TEN_DAY_PLACE_IDS: ReadonlySet<string> = new Set(["dohany-street-synagogue", "ludwig-museum", "pinball-museum", "aquincum"]);
const HELD_OUT_FROM_TEN_DAYS = ["buda-arboretum"];
/**
 * 2026-12-12 (owner: «زيد اماكن بودابست»): extra places used only on the SECOND build of the check before payment (planPreflight.ts), when
 * the normal plan of a judged request failed the check: plans that pass today stay exactly as they are (adding the places to every build
 * fixed 51 judged requests but broke 58 others). Every other build uses the same places as before; they can still be added by hand.
 * The ice rink is seasonal: dated trips only.
 */
export const JUDGED_ONLY_PLACE_IDS: ReadonlySet<string> = new Set(["budapest-eye", "city-park-ice-rink", "natural-history-museum", "fiumei-road-cemetery", "pal-volgyi-cave", "memento-park", "szechenyi-bath", "rudas-baths", "lukacs-baths"]);
const DATED_ONLY_JUDGED_PLACE_IDS = ["city-park-ice-rink"];
/** The baths (owner 2026-12-12): only on the THIRD build before payment, after the build with the other extra places failed too. */
const BATH_PLACE_IDS = ["szechenyi-bath", "rudas-baths", "lukacs-baths"];
type NotForTripRequest = { relevance: ((placeId: string) => number) | null; surpriseMe: boolean; withExtraPlaces?: boolean; withBaths?: boolean; dates?: readonly string[] | null };
function budapestPlacesNotForTrip(days: number, request?: NotForTripRequest): ReadonlySet<string> {
  const notJudged = request?.withExtraPlaces ? [...(request.dates?.length ? [] : DATED_ONLY_JUDGED_PLACE_IDS), ...(request.withBaths ? [] : BATH_PLACE_IDS)] : [...JUDGED_ONLY_PLACE_IDS];
  if (days < LONG_TRIP_FROM_DAYS) return new Set([...LONG_TRIP_PLACE_IDS, ...TEN_DAY_PLACE_IDS, ...notJudged]);
  if (days < TEN_DAY_FROM_DAYS) return new Set([...kindMismatchPlaces(days, request), ...HELD_OUT_PLACE_IDS, ...TEN_DAY_PLACE_IDS, ...notJudged]);
  return new Set([...kindMismatchPlaces(days, request), ...HELD_OUT_FROM_TEN_DAYS, ...notJudged]);
}

/**
 * Held out of NEW plans of every length (2026-12-02, owner: the area-allocation experiments with them did not keep the trip's quality;
 * "keep the best version"): their data is complete (places batch 1), the guide shows them, and the "add" button still offers them, but the
 * planner does not schedule them, so plans stay as in round 4 (75477f8). Experiments: tags budapest-area-experiment-2515b3f and
 * budapest-short-days-experiment. Trips of 5+ days: the last review stage (reviewHeldOutPlaces) may add one of them to a short day.
 */
const HELD_OUT_PLACE_IDS = ["museum-of-ethnography", "buda-arboretum"];

/**
 * Kind mismatch (owner review 2026-12-01; trips of LONG_TRIP_FROM_DAYS+ days): a place of another kind than the request that matches it
 * only weakly (relevance under KIND_MISMATCH_RELEVANCE) is not a core visit; it is offered as an optional suggestion instead
 * (withKindMismatchSuggestions): a big museum on a trip without culture = a rainy-day alternative (the National Gallery, 120 min, on a
 * nature trip); a garden on a trip without nature = an optional green break (the Botanical Garden on a culture trip). Surprise me: none.
 */
const KIND_MISMATCH_RELEVANCE = 5;
const GARDENS = ["fuveszkert"];
function kindMismatchPlaces(days: number, request?: { relevance: ((placeId: string) => number) | null; surpriseMe: boolean }): Set<string> {
  const out = new Set<string>();
  if (days < LONG_TRIP_FROM_DAYS || !request?.relevance || request.surpriseMe) return out;
  // The 8+-day places (TEN_DAY_PLACE_IDS) are never part of a shorter trip, not even as a suggestion (2026-12-03).
  for (const id of [...BIG_MUSEUMS, ...GARDENS]) if (request.relevance(id) < KIND_MISMATCH_RELEVANCE && (days >= TEN_DAY_FROM_DAYS || !TEN_DAY_PLACE_IDS.has(id))) out.add(id);
  return out;
}
const RAIN_ALTERNATIVE_REASON_AR = "بديل اختياري ليوم ممطر: متحف داخلي قريب من مسارك.";
const GREEN_BREAK_REASON_AR = "اختياري: حديقة قريبة من مسارك إذا حابب استراحة خضراء.";

/** Each kind-mismatch place, when it fits a day of the trip, is offered once as an optional suggestion on the day closest to it. */
function withKindMismatchSuggestions(result: { plan: GeneratedPlannerPlan; legsByDay: PlannerRouteLeg[][] }, context: DayGeographyRepairContext): { plan: GeneratedPlannerPlan; legsByDay: PlannerRouteLeg[][] } {
  const relevance = context.config.dayBuilderConfig.placeRelevance;
  const mismatch = kindMismatchPlaces(result.plan.days.length, relevance ? { relevance, surpriseMe: false } : undefined);
  if (mismatch.size === 0) return result;
  let days = result.plan.days;
  for (const placeId of mismatch) {
    if (days.some((day) => day.stops.some((stop) => stop.placeId === placeId) || day.optionalPlaceIds?.includes(placeId))) continue;
    // At most one such suggestion per day (a rainy-day list, not a second program).
    const open = days.filter((day) => day.stops.length > 0 && !Object.values(day.optionalReasons ?? {}).some((r) => r === "rainAlternative" || r === "greenBreak") && (!context.isPlaceEligibleForDay || context.isPlaceEligibleForDay(placeId, day.dayNumber)));
    if (open.length === 0) continue;
    const target = [...open].sort((a, b) => Math.min(...a.stops.map((s) => legMidMinutes(s.placeId, placeId))) - Math.min(...b.stops.map((s) => legMidMinutes(s.placeId, placeId))) || a.dayNumber - b.dayNumber)[0];
    const reason = GARDENS.includes(placeId) ? ("greenBreak" as const) : ("rainAlternative" as const);
    days = days.map((day) => (day !== target ? day : { ...day, optionalPlaceIds: [...(day.optionalPlaceIds ?? []), placeId], optionalReasons: { ...day.optionalReasons, [placeId]: reason } }));
  }
  return days === result.plan.days ? result : { plan: { ...result.plan, days }, legsByDay: result.legsByDay };
}

// 2026-12-03 (up to 10 days): the Ludwig Museum and Aquincum count as big museums too (caps, "two museums a day", kind mismatch). They plan only
// trips of TEN_DAY_FROM_DAYS+ days, so the shorter trips' caps never meet them.
const BIG_MUSEUMS = ["hungarian-national-gallery", "hungarian-national-museum", "museum-of-fine-arts", "castle-museum", "house-of-terror", "holocaust-memorial-center", "ludwig-museum", "aquincum"];
const SHOPPING_PLACES = ["vaci-utca", "andrassy-avenue", "arena-mall", "gozsdu-udvar"];
/** The Gauguin exhibition is inside the Museum of Fine Arts (research 2026-12-03): one visit to the building per trip, never both. */
const MFA_BUILDING: SimilarityGroup = { id: "mfa-building", placeIds: ["museum-of-fine-arts", "mfab-gauguin"], maxByDefault: 1 };
/** The same rule for the later stages (day balance) and the customer's "add a place" list. */
const BUDAPEST_EXCLUSIVE_GROUPS: readonly (readonly string[])[] = [MFA_BUILDING.placeIds];
const SIMILARITY_GROUPS: SimilarityGroup[] = [
  { id: "big-museums", placeIds: BIG_MUSEUMS, maxByDefault: 1, unlockedByInterest: "cultureLocal", maxWithInterest: 3 },
  { id: "shopping", placeIds: SHOPPING_PLACES, maxByDefault: 1, unlockedByInterest: "foodShoppingNightlife", maxWithInterest: 4 },
  MFA_BUILDING,
];

/**
 * The same groups for a trip of `days` days (2026-11-21): a cap on the WHOLE trip that suits 3 days starves a long one (a 10-day trip
 * without the culture interest could hold one big museum in all). The default cap grows by one per 3 days; with the interest, every
 * place of the group may be used. Trips of 1-3 days keep exactly the caps above.
 */
function similarityGroupsFor(days: number): SimilarityGroup[] {
  // Trips of 1-4 days keep the caps they are sold with today (2026-11-21: the published lengths must not change).
  const extra = days < LONG_TRIP_FROM_DAYS ? 0 : Math.floor((days - 1) / 3);
  if (extra === 0) return SIMILARITY_GROUPS;
  return [
    { id: "big-museums", placeIds: BIG_MUSEUMS, maxByDefault: 1 + extra, unlockedByInterest: "cultureLocal", maxWithInterest: BIG_MUSEUMS.length },
    { id: "shopping", placeIds: SHOPPING_PLACES, maxByDefault: 1 + extra, unlockedByInterest: "foodShoppingNightlife", maxWithInterest: SHOPPING_PLACES.length },
    MFA_BUILDING,
  ];
}

const COVERAGE_GOALS: CoverageGoal[] = [
  { interest: "popular", placeIds: TIER_A, minimumCoverage: 3, boost: 6 },
  { interest: "popular", placeIds: TIER_B, minimumCoverage: 0, boost: 3 },
  { interest: "viewsNature", placeIds: ["citadella", "fishermans-bastion", "margaret-island", "budapest-zoo"], minimumCoverage: 1, boost: 5 },
  { interest: "cultureLocal", placeIds: ["hungarian-national-gallery", "hungarian-national-museum", "museum-of-fine-arts", "opera-house-tour"], minimumCoverage: 1, boost: 5 },
  { interest: "footballExperiences", placeIds: ["danube-legend-cruise", "opera-house-tour", "house-of-music", "budapest-zoo"], minimumCoverage: 1, boost: 5 },
  { interest: "beachRelax", placeIds: ["margaret-island", "citadella", "vajdahunyad-castle"], minimumCoverage: 1, boost: 4 },
];

const FLAGSHIP_MUST_SEE = ["parliament-exterior"];
const FLAGSHIP_TIER_B_IDS = ["fishermans-bastion", "st-stephens-basilica"];

// Paid places whose outside stands on a public street, square or park: on a crowded day the plan may keep them as a 15-minute outside stop.
// Not the House of Music or the Opera tour: their visit is the slot / tour itself, never shortened to fit a day (owner, 2026-11-13).
const OUTSIDE_STOP_MINUTES: Record<string, number> = {
  "hungarian-national-gallery": 15,
  "hungarian-national-museum": 15,
  "museum-of-fine-arts": 15,
};
const BALANCE_PROTECTED = new Set([...TIER_A, ...TIER_B]);

// ── A day tried on the real clock (same rules as Prague) ─────────────────────────────────────────────
const LUNCH_DETOUR_ALLOWANCE_MINUTES = 15;

/** Timetabled departures (hours.startsAtOpening, the cruise): the first published departure at or after `minutes` that day, or null. */
function nextDeparture(hours: HoursInfo | undefined, weekday: Weekday | null, minutes: number): number | null {
  const planned = planningHoursOf(hours);
  if (!planned || planned.type !== "fixed" || !planned.startsAtOpening) return null;
  const starts = (planned.schedule[weekday ?? "monday"] ?? []).map((r) => Number(r.open.slice(0, 2)) * 60 + Number(r.open.slice(3, 5))).filter((m) => m >= minutes);
  return starts.length ? Math.min(...starts) : null;
}
const DINNER_FROM_MINUTES = 18 * 60;

export type DayOnClock = {
  failing: string[];
  programEnd: number;
  windows: { placeId: string; start: number; end: number }[];
  lunchAfterIndex: number | null;
  /** The day's timeline with a lunch break at the planned lunch slot (no detour allowance), for the order choice. */
  timeline: ReturnType<typeof buildBarcelonaDayTimeline>;
  legs: PlannerRouteLeg[];
};

/**
 * Day-quality switches (round 1, 2026-11-14). Each can be turned off on a test-only copy of the module (budapestModuleWith) so its
 * effect is measured alone. Defaults = what Budapest plans use.
 * - cafeLunch: a cafe may be lunch when no restaurant fits. OFF: no Budapest cafe has evidence of serving lunch (Gerbeaud: coffee and
 *   cakes), so lunch is a restaurant that fits, else the lunch break in the area.
 * - lunchAfterLastStop: lunch may come after the day's last visit (the restaurant, its walk, hours and full meal are still checked).
 * - clockOrder: each day's order is proposed on the clock and ACCEPTED on the final schedule (reviewDayOrders), same places and lengths.
 * - crossDay: a place that opens much later on its day than on another trip day may move there (reviewDayMoves), judged on the trip.
 *
 * Round 3 (TEST-ONLY, absent = the round-2 behaviour): travelRule ("A" = +15, "B" / "C" = more after lost time, see TRAVEL_RULES),
 * mealCheck ("tolerance" / "explicit"), datedAreas (areas by date, see reviewDatedAreas), report (every review decision, for the tools).
 */
export type BudapestQualityOptions = {
  cafeLunch: boolean;
  lunchAfterLastStop: boolean;
  clockOrder: boolean;
  crossDay: boolean;
  travelRule?: TravelRuleName;
  mealCheck?: "tolerance" | "explicit";
  datedAreas?: boolean;
  /** 2026-11-21: a day whose lunch is a break tries an order of the SAME places that puts lunch next to a free restaurant (reviewLunchBreaks). */
  lunchRestaurants?: boolean;
  /** 2026-11-21: a day with one wait of 90 min or more takes a place from (or swaps with) another day of a linked area (reviewLongWaits). */
  longWaits?: boolean;
  /** Default on (omitted = on), 2026-12-01: area cohesion for trips of 5+ days (reviewCohesion). false = off (tests). */
  cohesion?: boolean;
  /** Default on (omitted = on): the optional dinner is a suggestion, not a used restaurant (flexibleMeals.optionalDinnersApart). false = off (tests). */
  dinnersApart?: boolean;
  /**
   * Default on (omitted = on), local test 2026-11-22: when a day's baseline lunch was a break (its walk to food never counted),
   * reviewLunchBreaks does not charge the travel rule with the new lunch restaurant's own detour (up to LUNCH_DETOUR_ALLOWANCE_MINUTES);
   * every other leg still counts. false = off (tests: the 2026-11-21 behaviour).
   */
  lunchBreakDetourAllowance?: boolean;
  /**
   * Default on (omitted = on), local test 2026-11-22: a lunch break after the day's last visit is optional, after the program
   * (flexibleMeals.optionalLunchBreakAfterProgram). false = off (tests).
   */
  lunchBreakAfterProgram?: boolean;
  /**
   * Local fix 2026-11-22: the day measure the review and the plan choice use. "program" (default) = scheduled visits and meals only;
   * "legacy" = the earlier measure with optional suggestions included (tests: to measure what the change does to the chosen plans).
   */
  qualityMeasure?: DayQualityMeasure;
  /**
   * Local test 2026-11-22, NOT approved for release: off unless budapestReviewExperimentsEnabled() (reviewExperiments.ts; never on Vercel Production). A long-wait move refused only by the per-day travel rule of its
   * two days is judged on the whole trip within explicit limits (tripLevelLongWaitRefusals). false = off (tests).
   */
  tripLevelLongWaits?: boolean;
  /** Local test 2026-11-22, NOT approved for release: off unless budapestReviewExperimentsEnabled() (reviewExperiments.ts). See reviewDayOrders (lostTimeQ). */
  lostTimeFromBaseline?: boolean;
  report?: (entry: ReviewReportEntry) => void;
  /** Test switch (2026-12-02): false = no held-out place is added to a short day (reviewHeldOutPlaces). Default: on. */
  heldOut?: boolean;
};
/** Defaults (owner decision 2026-11-15): travel rule B1 with the explicit meal check. Rule A + tolerance = the 8e8a309 behaviour. */
export const BUDAPEST_QUALITY_DEFAULTS: BudapestQualityOptions = { cafeLunch: false, lunchAfterLastStop: true, clockOrder: true, crossDay: true, travelRule: "B1", mealCheck: "explicit", lunchRestaurants: true, longWaits: true };

export function budapestDayOnClock(context: DayGeographyRepairContext, lunchAfterLastStop = BUDAPEST_QUALITY_DEFAULTS.lunchAfterLastStop): (ids: readonly string[], dayNumber: number, outside: ReadonlySet<string>) => DayOnClock {
  const legCache = new Map<string, PlannerRouteLeg>();
  const leg = (a: string, b: string): PlannerRouteLeg => {
    const key = `${a}>${b}`;
    let cached = legCache.get(key);
    if (!cached) { cached = budapestLeg(a, b); legCache.set(key, cached); }
    return cached;
  };
  const legBetween = (a: string, b: string) => (a === LUNCH_BREAK_ID || b === LUNCH_BREAK_ID ? undefined : leg(a, b));
  return (ids, dayNumber, outside) => {
    const weekday = context.weekdayForDayNumber?.(dayNumber) ?? null;
    const month = context.monthForDayNumber?.(dayNumber) ?? null;
    const stops: TimelineStopInput[] = ids.map((id) => {
      const meta = getBudapestPlannerMetadataById(id);
      const outsideMinutes = outside.has(id) ? OUTSIDE_STOP_MINUTES[id] : undefined;
      return {
        placeId: id,
        visitDurationMinutes: outsideMinutes ?? meta?.visitDurationMinutes ?? 60,
        hours: outsideMinutes ? undefined : (context.hoursForPlaceOnDay?.(id, dayNumber) ?? context.hoursForPlace?.(id)),
        preferredTime: meta?.preferredTime ?? "anytime",
        arrivalBufferMinutes: outsideMinutes ? undefined : meta?.arrivalBufferMinutes,
        approachMarginMinutes: approachMarginFor(meta, context.plan.days.length),
        // No lateStartForDeparture here: the engine and the review choose orders on a 09:00 clock; only the final schedule (resolve,
        // timing guard, edits) starts later before the departure (round 4: on this clock the later start read as a morning gap and
        // changed the culture cruise day's order, losing its restaurant lunch).
        lunchInside: meta?.lunchInside,
        showWindow: outsideMinutes ? undefined : meta?.showWindow,
      };
    });
    const legs = ids.slice(0, -1).map((id, i) => leg(id, ids[i + 1]));
    const isoDate = context.isoDateForDayNumber?.(dayNumber);
    const startFloor = isoDate ? (budapestDayStartFloor(isoDate)?.minutes ?? null) : null;
    const lunch = ids.length > 1 ? lunchPlacementFromTimeline(stops, legs, weekday, month, false, null, legBetween, lunchAfterLastStop, startFloor) : null;
    const meals: TimelineMealInput[] = lunch ? [{ placeId: LUNCH_BREAK_ID, mealType: "lunch", afterStopIndex: lunch.afterIndex, earliestStart: lunch.estimatedStart }] : [];
    const timeline = buildBarcelonaDayTimeline(stops, legs, meals, weekday, month, null, legBetween, startFloor);
    const failing: string[] = [];
    const windows: DayOnClock["windows"] = [];
    let programEnd = 0;
    for (let i = 0; i < timeline.stops.length; i++) {
      const window = timeline.stops[i];
      const shift = lunch && i > lunch.afterIndex ? LUNCH_DETOUR_ALLOWANCE_MINUTES : 0;
      const stop = stops[i];
      let start = window.startMinutes + shift;
      let end = window.endMinutes + shift;
      // A timetabled departure is never shifted off the timetable: with the lunch detour the cruise takes the next published departure at
      // or after its estimated arrival + the detour. Arrival = end of the previous stop or its meal + the leg's longest time + the shared
      // 15-minute margin (never later than the window's own start); none left = it fails, as before.
      let departure: number | null = null;
      if (shift > 0 && i > 0) {
        const previousEnd = Math.max(timeline.stops[i - 1].endMinutes, ...timeline.meals.filter((m) => m.afterStopIndex === i - 1).map((m) => m.endMinutes));
        const legIn = legs[i - 1];
        const travel = legIn?.options.find((o) => o.mode === legIn.recommendedMode)?.durationMinutesMax ?? 0;
        departure = nextDeparture(stop.hours, weekday, Math.min(window.startMinutes, previousEnd + travel + 15) + shift);
      }
      if (departure !== null) { start = departure; end = departure + (window.endMinutes - window.startMinutes); }
      windows.push({ placeId: stop.placeId, start, end });
      if (checkWindow(stop.hours, weekday, start, end, stop.visitDurationMinutes)) failing.push(stop.placeId);
      if (stop.preferredTime !== "evening") programEnd = Math.max(programEnd, end);
    }
    return { failing, programEnd, windows, lunchAfterIndex: lunch ? lunch.afterIndex : null, timeline, legs };
  };
}

export function budapestTryInDay(context: DayGeographyRepairContext, lunchAfterLastStop = BUDAPEST_QUALITY_DEFAULTS.lunchAfterLastStop): (ids: readonly string[], dayNumber: number, outside: ReadonlySet<string>) => DayFit {
  const onClock = budapestDayOnClock(context, lunchAfterLastStop);
  const verdict = (clock: DayOnClock): boolean => clock.failing.length === 0 && clock.programEnd <= DINNER_FROM_MINUTES;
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
    const evening = ids.some((id) => getBudapestPlannerMetadataById(id)?.preferredTime === "evening");
    const visitMinutes = ids.reduce((sum, id) => sum + ((outside.has(id) ? OUTSIDE_STOP_MINUTES[id] : undefined) ?? getBudapestPlannerMetadataById(id)?.visitDurationMinutes ?? 60), 0);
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
          if (cannotEndByDinner) return true;
        }
        alwaysFailing = new Set([...alwaysFailing!].filter((id) => clock.failing.includes(id)));
        return false;
      }
      for (let i = 0; i < rest.length; i++) if (permute([...prefix, rest[i]], [...rest.slice(0, i), ...rest.slice(i + 1)])) return true;
      return false;
    };
    if (permute([], [...ids])) return cannotEndByDinner ? { ok: false, reason: "late" } : { ok: true };
    const culprit = hoursKeptSomewhere ? undefined : [...alwaysFailing!].sort()[0];
    return culprit ? { ok: false, reason: "closing", placeId: culprit } : { ok: false, reason: "late" };
  }
}

const NEARBY_SHOPPING_MAX_MINUTES = 20;

function flagshipGoals(context: { surpriseMe: boolean; days: number; interests?: readonly V2PlannerInterest[] }): FlagshipCoverageGoal[] {
  if (!ENABLE_MUST_SEE_PRIORITY) return [];
  if (context.days === 1 && !context.surpriseMe && context.interests?.length === 1 && context.interests[0] === "shopping") return [];
  const tierBBoost = context.surpriseMe && context.days >= 3 ? FLAGSHIP_TIER_B_SURPRISE_ME_BOOST : FLAGSHIP_TIER_B_BOOST;
  if (context.days >= 2) {
    return [
      { candidates: FLAGSHIP_MUST_SEE, minCoverage: 1, boost: FLAGSHIP_MUST_SEE_BOOST },
      { candidates: ["fishermans-bastion"], minCoverage: 1, boost: tierBBoost },
      { candidates: ["st-stephens-basilica"], minCoverage: 1, boost: tierBBoost },
    ];
  }
  return [
    { candidates: FLAGSHIP_MUST_SEE, minCoverage: 1, boost: FLAGSHIP_MUST_SEE_BOOST },
    { candidates: FLAGSHIP_TIER_B_IDS, minCoverage: 0, boost: tierBBoost },
  ];
}

const travelMinutes = (fromPlaceId: string, toPlaceId: string): number | null => {
  const leg = budapestLeg(fromPlaceId, toPlaceId);
  const option = leg.sourceStatus === "unresolved" ? undefined : leg.options.find((o) => o.mode === leg.recommendedMode);
  if (option) return Math.round((option.durationMinutesMin + option.durationMinutesMax) / 2);
  const minutes = estimatedWalkingMinutes(BUDAPEST_PLACE_COORDINATES[fromPlaceId], BUDAPEST_PLACE_COORDINATES[toPlaceId]);
  return minutes === null ? null : Math.round(minutes);
};

const DAY_BUILDER_CONFIG: DayBuilderConfig = {
  clusterCompatibility: BUDAPEST_CLUSTER_COMPATIBILITY,
  similarityGroups: SIMILARITY_GROUPS,
  coverageGoals: COVERAGE_GOALS,
  iconicTiers: [TIER_A, TIER_B],
  tierCoverageGoals: [{ interest: "popular", tierPlaceIds: TIER_A, minCoverage: 3 }],
  flagshipCoverageGoals: flagshipGoals({ surpriseMe: false, days: 1 }),
  getVerifiedTravelMinutes: travelMinutes,
  priorityOverTravel: { minRelativeGap: 0.15, maxHopMinutes: 30, maxExtraMinutes: 15 },
};

const ROUTE_CONFIG: RouteConfig = {
  clusterAdjacency: BUDAPEST_CLUSTER_COMPATIBILITY,
  // Buda first (Castle Hill, Gellért Hill), across the river, then Pest from the river eastwards; the evening cruise ends a day.
  clusterDirectionalOrder: ["buda-hills", "szemlohegy", "castle-hill", "gellert-hill", "margaret-island", "lipotvaros", "belvaros", "terezvaros", "erzsebetvaros", "palotanegyed", "ferencvaros", "kerepes", "city-park", "budafok"],
  sameClusterOrderHints: {
    // North to south along the hill, then down the Castle Garden Bazaar stairs to the river.
    "castle-hill": ["fishermans-bastion", "matthias-church-exterior", "buda-castle-terraces", "castle-museum", "hungarian-national-gallery", "varkert-bazar"],
    lipotvaros: ["st-stephens-basilica", "liberty-square", "parliament-exterior", "shoes-on-the-danube", "chain-bridge"],
    "city-park": ["budapest-zoo", "heroes-square", "museum-of-fine-arts", "vajdahunyad-castle", "museum-of-ethnography", "house-of-music"],
  },
  verifiedMinutesLookup: travelMinutes,
};

// ── Presenter ─────────────────────────────────────────────────────────────────────────────────────────
const CLUSTER_LABEL_AR: Record<string, string> = {
  lipotvaros: "البرلمان والكاتدرائية",
  belvaros: "وسط Pest",
  "castle-hill": "تلة القلعة",
  "gellert-hill": "تلة Gellért",
  terezvaros: "Andrássy والأوبرا",
  erzsebetvaros: "الحي اليهودي",
  palotanegyed: "حي المتحف",
  "city-park": "حديقة المدينة",
  "margaret-island": "جزيرة Margaret",
  kerepes: "Keleti",
  ferencvaros: "Ferencváros",
  "buda-hills": "تلال Buda",
  szemlohegy: "Szemlőhegy",
  // 2026-12-03 (up to 10 days): the areas of the places added for 8+-day trips.
  ujlipotvaros: "Újlipótváros",
  obuda: "Óbuda",
  // 2026-12-12: Memento Park.
  budafok: "Memento Park",
};

/** Conditional activities (no planner metadata): shown as suggestions on a day that visits their area, with their condition. */
const CONDITIONAL_BY_CLUSTER: Record<string, { placeId: string; reason: string }[]> = {
  "city-park": [{ placeId: "szechenyi-bath", reason: "اختياري بشرط: ممنوع تحت 14 سنة، مختلط وبلباس سباحة؛ مش ضمن الجدول" }],
  "castle-hill": [{ placeId: "hospital-in-the-rock", reason: "اختياري بشرط: ممنوع تحت 6 سنين، والزيارة بجولة بموعد؛ مش ضمن الجدول" }],
};

function placeName(placeId: string): string {
  return resolvePlannerPlace(placeId, BUDAPEST_PLACES)?.place.name ?? BUDAPEST_SEASON_PLACES.find((p) => p.id === placeId)?.name ?? placeId;
}

function dayClustersByWeight(placeIds: readonly string[]): string[] {
  const minutes = new Map<string, number>();
  for (const placeId of placeIds) {
    const meta = getBudapestPlannerMetadataById(placeId);
    if (!meta) continue;
    minutes.set(meta.cluster, (minutes.get(meta.cluster) ?? 0) + meta.visitDurationMinutes);
  }
  return [...minutes.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([cluster]) => cluster);
}

/**
 * Areas whose label names places: the label names only the ones the day has, so an edited day never names a removed place. The
 * one-place and fallback labels (added 2026-11-15) await the owner's review (docs/budapest/texts-review.md).
 */
const PLACE_NAMED_CLUSTER_LABEL_AR: Record<string, (has: (id: string) => boolean) => string> = {
  lipotvaros: (has) =>
    has("parliament-exterior") && has("st-stephens-basilica") ? "البرلمان والكاتدرائية" : has("parliament-exterior") ? "البرلمان" : has("st-stephens-basilica") ? "الكاتدرائية" : "ضفة الدانوب",
  terezvaros: (has) => (has("andrassy-avenue") && has("opera-house-tour") ? "Andrássy والأوبرا" : has("opera-house-tour") ? "الأوبرا" : "شارع Andrássy"),
};

/** Arabic "and": attached to an Arabic word; before a Latin name with a space (attached, it renders against the name's last letter). */
function arAnd(word: string): string {
  return /^[؀-ۿ]/.test(word) ? `و${word}` : `و ${word}`;
}

/**
 * A repeated day title is told apart by one of the day's places (owner 2026-12-03): a short name in the interface language, never the
 * catalogue name (English, with "(from outside)"). The places of the two areas that fill two days of one trip (City Park, Castle Hill);
 * English / Hebrew in budapestCatalog.ts (TITLE_STOP). AI-written, not reviewed by a person.
 */
const TITLE_STOP_LABEL_AR: Record<string, string> = {
  "vajdahunyad-castle": "قلعة Vajdahunyad",
  "budapest-zoo": "حديقة الحيوانات",
  "museum-of-fine-arts": "متحف الفنون الجميلة",
  "house-of-music": "بيت الموسيقى",
  "museum-of-ethnography": "متحف الإثنوغرافيا",
  "heroes-square": "ساحة الأبطال",
  "fishermans-bastion": "حصن الصيادين",
  "matthias-church-exterior": "كنيسة ماتياس",
  "buda-castle-terraces": "تراسات قصر Buda",
  "castle-museum": "متحف القلعة",
  "hungarian-national-gallery": "المعرض الوطني",
  "varkert-bazar": "Várkert Bazár",
};

/**
 * A title saved before 2026-12-03 ends with the catalogue name of the day's first stop ("يوم حديقة المدينة: Vajdahunyad Castle (from
 * outside)"): shown with the short name instead, and with no suffix when the place has none. Display only: places, order and times
 * are untouched, and nothing is written back.
 */
function storedBudapestTitle(title: string, placeIds: readonly string[]): string {
  const colon = title.indexOf(": ");
  if (colon < 0) return title;
  const suffix = title.slice(colon + 2);
  if (/[؀-ۿ]/.test(suffix)) return title;
  const placeId = placeIds.find((id) => placeName(id) === suffix);
  if (!placeId) return title;
  const label = TITLE_STOP_LABEL_AR[placeId];
  return label ? `${title.slice(0, colon)}: ${label}` : title.slice(0, colon);
}

/** The plan with its saved day titles in the interface language (storedBudapestTitle). The same object when nothing changes. */
export function budapestStoredPlanForDisplay(plan: V2Plan): V2Plan {
  let changed = false;
  const days = plan.days.map((day) => {
    const title = storedBudapestTitle(day.title, day.stops.map((s) => s.id));
    if (title === day.title) return day;
    changed = true;
    return { ...day, title };
  });
  return changed ? { ...plan, days } : plan;
}

/**
 * The day title and summary for these places (creation and edits alike). A title already used by another day gets the short name of
 * the day's first place that has one (TITLE_STOP_LABEL_AR); with none, the title stays as it is.
 */
export function budapestDayText(placeIds: readonly string[], dayNumber: number, usedTitles: ReadonlySet<string>): { title: string; summary: string } {
  const present = new Set(placeIds);
  const clusters = dayClustersByWeight(placeIds).map((cluster) => PLACE_NAMED_CLUSTER_LABEL_AR[cluster]?.((id) => present.has(id)) ?? CLUSTER_LABEL_AR[cluster] ?? cluster);
  const stopLabel = placeIds.map((id) => TITLE_STOP_LABEL_AR[id]).find((label) => !!label);
  let title = clusters.length >= 2 ? `${clusters[0]} ${arAnd(clusters[1])}` : clusters[0] ? `يوم ${clusters[0]}` : `اليوم ${dayNumber}`;
  if (usedTitles.has(title) && stopLabel) title = `${title}: ${stopLabel}`;
  const names = placeIds.map(placeName);
  const summary = names.length === 0 ? "" : names.length === 1 ? `محطة اليوم: ${names[0]}.` : `محطات اليوم: ${names.slice(0, -1).join("، ")} ${arAnd(names[names.length - 1])}.`;
  return { title, summary };
}

function presentBudapestPlan(plan: GeneratedPlannerPlan): PresentedPlannerPlan {
  const usedTitles = new Set<string>();
  // A conditional suggestion is not shown when the plan already visits that place (the baths of judged trips, 2026-12-12).
  const scheduled = new Set(plan.days.flatMap((day) => day.stops.map((stop) => stop.placeId)));
  const byDay: PlannerDayPresentation[] = plan.days.map((day) => {
    const placeIds = day.stops.map((stop) => stop.placeId);
    const clusterIds = dayClustersByWeight(placeIds);
    const { title, summary } = budapestDayText(placeIds, day.dayNumber, usedTitles);
    usedTitles.add(title);
    const optionalNearby = [
      ...(day.optionalPlaceIds ?? []).map((placeId) => ({
        placeId,
        type: "experience" as const,
        reason: day.optionalReasons?.[placeId] === "unpublished" ? CRUISE_UNPUBLISHED_REASON_AR : day.optionalReasons?.[placeId] === "holidayUnconfirmed" ? HOLIDAY_UNCONFIRMED_REASON_AR : day.optionalReasons?.[placeId] === "rainAlternative" ? RAIN_ALTERNATIVE_REASON_AR : day.optionalReasons?.[placeId] === "greenBreak" ? GREEN_BREAK_REASON_AR : day.optionalReasons?.[placeId] === "daylight" ? NATURE_DAYLIGHT_REASON_AR :getBudapestPlannerMetadataById(placeId)?.preferredTime === "evening" && !day.optionalReasons?.[placeId] ? "اختياري: رحلة مسائية، مواعيدها حسب فترة سفرك؛ احجز موعد لما تعرف تاريخك" : day.optionalReasons?.[placeId] === "closing" ? "اختياري: بيسكّر قبل ما توصله بهاليوم" : "اختياري: اليوم مليان، زوره إذا ضل عندك وقت",
      })),
      ...(day.goalSuggestionPlaceIds ?? []).map((placeId) => ({ placeId, type: "experience" as const, reason: "تسوّق قريب من مسارك إذا حابب" })),
      ...(day.freeTimePlaceIds ?? []).map((placeId) => ({ placeId, type: "experience" as const, reason: "قريب من مسارك إذا حابب" })),
      ...clusterIds.flatMap((cluster) => CONDITIONAL_BY_CLUSTER[cluster] ?? []).filter((c) => !day.hiddenSuggestionIds?.includes(c.placeId) && !scheduled.has(c.placeId)).map((c) => ({ placeId: c.placeId, type: "experience" as const, reason: c.reason })),
    ];
    return { title, summary, optionalNearby };
  });
  return { byDay };
}

const DESTINATION_CONFIG: DestinationConfig = {
  id: "budapest",
  name: "Budapest",
  country: "Hungary",
  timezone: "Europe/Budapest",
  plannerMetadata: BUDAPEST_PLANNER_METADATA,
  dayBuilderConfig: DAY_BUILDER_CONFIG,
  routeOptimizationConfig: ROUTE_CONFIG,
  buildPlanRouteLegs: (plan) => plan.days.map((day) => day.stops.slice(0, -1).map((stop, i) => budapestLeg(stop.placeId, day.stops[i + 1].placeId))),
  presentationResolver: (plan) => presentBudapestPlan(plan),
  resolvePlaceDisplayName: placeName,
};

// ── Accommodation ───────────────────────────────────────────────────────────────────────────────────
const CLUSTER_CENTROIDS: Record<string, GeoPoint> = (() => {
  const sums = new Map<string, { lat: number; lng: number; n: number }>();
  for (const meta of BUDAPEST_PLANNER_METADATA) {
    // The judged-only places (2026-12-12) do not move an area's centre: the stay of every other trip resolves as before.
    if (JUDGED_ONLY_PLACE_IDS.has(meta.placeId)) continue;
    const point = BUDAPEST_PLACE_COORDINATES[meta.placeId];
    if (!point) continue;
    const sum = sums.get(meta.cluster) ?? { lat: 0, lng: 0, n: 0 };
    sums.set(meta.cluster, { lat: sum.lat + point.lat, lng: sum.lng + point.lng, n: sum.n + 1 });
  }
  return Object.fromEntries([...sums.entries()].map(([cluster, s]) => [cluster, { lat: s.lat / s.n, lng: s.lng / s.n }]));
})();

/** Generous box around the city of Budapest: rejects a same-named hotel in another city. */
const BOUNDS = { minLat: 47.34, maxLat: 47.62, minLng: 18.92, maxLng: 19.34 };

const KEYWORD_CLUSTERS: { cluster: string; patterns: RegExp[] }[] = [
  { cluster: "castle-hill", patterns: [/budav[aá]r/i, /castle (hill|district)/i, /v[aá]rnegyed/i, /قلعة بودا/] },
  { cluster: "lipotvaros", patterns: [/lip[oó]tv[aá]ros/i, /parliament/i, /kossuth/i, /البرلمان/] },
  { cluster: "belvaros", patterns: [/belv[aá]ros/i, /v[aá]ci utca/i, /v[oö]r[oö]smarty/i, /de[aá]k/i] },
  { cluster: "terezvaros", patterns: [/ter[eé]zv[aá]ros/i, /andr[aá]ssy/i, /oktogon/i] },
  { cluster: "erzsebetvaros", patterns: [/erzs[eé]betv[aá]ros/i, /jewish quarter/i, /blaha/i] },
  { cluster: "palotanegyed", patterns: [/palotanegyed/i, /j[oó]zsefv[aá]ros/i, /astoria/i] },
  { cluster: "city-park", patterns: [/v[aá]rosliget/i, /city park/i, /h[oő]s[oö]k tere/i, /heroes'? square/i] },
  { cluster: "gellert-hill", patterns: [/gell[eé]rt/i] },
];

function nearestCluster(point: GeoPoint): { cluster: string; distanceKm: number } {
  let best: { cluster: string; distanceKm: number } | null = null;
  for (const [cluster, centroid] of Object.entries(CLUSTER_CENTROIDS)) {
    const distanceKm = haversineDistanceKm(point, centroid);
    if (!best || distanceKm < best.distanceKm) best = { cluster, distanceKm };
  }
  return best!;
}

// ── Warnings shown on a stop ────────────────────────────────────────────────────────────────────────
const WARNINGS: Record<string, PlannerOperationalWarning[]> = {
  "opera-house-tour": [{ textAr: "⚠️ الجولات بس 13:30 و15:00 و16:30، حسب توفّر التذاكر، والتذاكر بتنزل قبل أسبوع. ما في جولات وقت العروض." }],
  "danube-legend-cruise": [{ textAr: "⚠️ الأماكن حسب التوفّر، فاحجز بكّير. المشروب المشمول مي أو مشروب غازي." }],
  "house-of-music": [{ textAr: "⚠️ الدخول بفترات كل نص ساعة (:15 و:45)، وتذاكر الويكند بتخلص بسرعة. خزانة الملابس إلزامية." }],
  "budapest-zoo": [{ textAr: "المواعيد بتتغير حسب الشهر (بالشتا لحد 16:00 وآخر دخول 15:00)." }],
  "st-stephens-basilica": [{ textAr: "الأحد: الكنيسة بتفتح من 13:00 بس (التراس من 9:00).", onlyRelevantOnWeekday: "sunday" }],
  "hungarian-national-museum": [{ textAr: "في قاعات مسكّرة للترميم حسب موقع المتحف." }],
};

function warningsFor(placeId: string, weekday?: Weekday | null): PlannerOperationalWarning[] | undefined {
  const all = WARNINGS[placeId];
  if (!all) return undefined;
  if (!weekday) return all;
  const relevant = all.filter((warning) => !warning.onlyRelevantOnWeekday || warning.onlyRelevantOnWeekday === weekday);
  return relevant.length > 0 ? relevant : undefined;
}

// ── Entry ticket estimates (HUF; an amount in another currency counts as "price not available in HUF") ──
function budapestTicketEstimate(placeId: string): number | null | undefined {
  // The season's experiences (markets: free; the exhibition: no single HUF price) count like the city's own.
  const experiences = [...BUDAPEST_PLACES.experiences, ...BUDAPEST_SEASON_PLACES.filter((p) => "priceType" in p)];
  const experience = experiences.some((p) => p.id === placeId);
  const place = [...BUDAPEST_PLACES.attractions, ...experiences].find((p) => p.id === placeId) as { priceType?: string; priceText?: string } | undefined;
  if (!place) return undefined;
  if (place.priceType === "free") return 0;
  if (!place.priceType && !experience) return undefined;
  const match = (place.priceText ?? "").replace(/(\d)[ ,.](\d{3})/g, "$1$2").match(/(\d+)\s*HUF/);
  return match ? Number(match[1]) : null;
}

// ── Personalization ─────────────────────────────────────────────────────────────────────────────────
const SHOPPING_STRONG = new Set(["great-market-hall", "vaci-utca", "andrassy-avenue", "arena-mall"]);
const EXPERIENCE_BONUS = new Set(["danube-legend-cruise", "opera-house-tour", "house-of-music"]);

function placeSelectionBonus(interests: readonly V2PlannerInterest[]): (placeId: string) => number {
  const shopping = interests.includes("shopping");
  const solo = shopping && interests.length === 1;
  const experiences = interests.includes("footballExperiences") || interests.includes("nightlife");
  return (placeId) => {
    let bonus = 0;
    if (shopping && SHOPPING_STRONG.has(placeId)) bonus += solo ? 9 : 3;
    if (experiences && EXPERIENCE_BONUS.has(placeId)) bonus += 6;
    return bonus;
  };
}

/**
 * Budapest only: an evening place (the river cruise) ends its day. The shared route order treats the preferred time as a soft hint, and
 * the first sample put day-time stops after the cruise (past 18:00 and after dark). The rest of the day keeps its order.
 * Flexible dates: the cruise is moved to that day's suggestions (its departures depend on the travel dates).
 */
const CRUISE_ID = "danube-legend-cruise";
/** The season's places (budapestSeason.ts) and the timetabled cruise: they exist on their dated entries only (datedOnlyPlaceIds). */
const BUDAPEST_DATED_ONLY_PLACE_IDS: readonly string[] = [CRUISE_ID, "advent-bazilika", "vorosmarty-xmas", "mfab-gauguin"];
/** Owner-approved text (2026-11-14) for the cruise on dates whose timetable the operator has not published. */
const CRUISE_UNPUBLISHED_REASON_AR = "رحلة مسائية على الدانوب — خيار إضافي. احجز الموعد اللي بيناسب تاريخك من موقعهم.";
const RIVER_CLUSTERS = new Set(["belvaros", "lipotvaros"]);

/** A place's hours are not published for this date: the "PLANNING EXCLUSION" entries of its data (budapestPlaces.ts). */
function planningExcludedOn(placeId: string, isoDate: string): boolean {
  const hours = (resolvePlannerPlace(placeId, BUDAPEST_PLACES)?.place as { hours?: HoursInfo } | undefined)?.hours;
  const exceptions = hours && (hours.type === "variable" || hours.type === "fixed") ? hours.dateExceptions : undefined;
  return !!exceptions?.some((e) => e.note?.startsWith("PLANNING EXCLUSION") && isoDate >= e.from && isoDate <= e.to);
}

/** The cruise's timetable is not published for this date. */
function cruiseTimetableUnpublished(isoDate: string): boolean {
  return planningExcludedOn(CRUISE_ID, isoDate);
}

/**
 * Places whose year-end holiday hours are not confirmed for the trip's dates (PLANNING EXCLUSION entries: the National Gallery, the Opera
 * tour and the House of Music from Dec 2026; the National Museum from Dec 2027, its 2026 table being official): never on the clock on
 * those dates. When such a museum matches the request (the same relevance rule as the cruise) and the plan does not have it on
 * another day, it is a conditional suggestion on one of those dates (the day with the most minutes in its area, else the last one), with
 * a reason that says the hours are not published -- never that it is closed. Plans without dates and other dates are not affected.
 */
const HOLIDAY_UNCONFIRMED_PLACE_IDS = ["hungarian-national-museum", "hungarian-national-gallery", "opera-house-tour", "house-of-music"];
/**
 * Year-end holidays without a source (budapestHolidays.ts, owner 2026-12-03): every other planner place with hours whose 24-26 Dec,
 * 31 Dec or 1 Jan has no dated entry is off the clock too, and may be offered the same way, as an optional extra only. The museums above
 * come first, unchanged and uncapped; then by the place's priority, each only while its day has fewer than HOLIDAY_UNCONFIRMED_PER_DAY
 * such extras (the list stays short). The
 * cruise has its own suggestion, and the held-out places stay out. A place confirmed closed that day is never offered.
 */
const HOLIDAY_UNCONFIRMED_PER_DAY = 2;
function holidayUnconfirmedCandidateIds(): string[] {
  const first = HOLIDAY_UNCONFIRMED_PLACE_IDS;
  const rest = BUDAPEST_PLANNER_METADATA.filter((m) => !first.includes(m.placeId) && m.placeId !== CRUISE_ID && !HELD_OUT_PLACE_IDS.includes(m.placeId) && !TEN_DAY_PLACE_IDS.has(m.placeId) && !JUDGED_ONLY_PLACE_IDS.has(m.placeId))
    .filter((m) => !BUDAPEST_PLACES.foodPlaces.some((f) => f.id === m.placeId))
    .sort((a, b) => b.priority - a.priority || a.placeId.localeCompare(b.placeId))
    .map((m) => m.placeId);
  return [...first, ...rest];
}
/** Not on the clock that day because its hours that day are not confirmed (a planning exclusion, or a holiday without a source). */
function unconfirmedOn(placeId: string, isoDate: string): boolean {
  if (planningExcludedOn(placeId, isoDate)) return true;
  const hours = (resolvePlannerPlace(placeId, BUDAPEST_PLACES)?.place as { hours?: HoursInfo } | undefined)?.hours;
  return holidayHoursUnconfirmed(hours, isoDate, placeId);
}
/**
 * Customer text (2026-11-16) of the former suggestion. Since 2026-12-03 (owner) no new plan carries it: kept only so that a plan saved
 * before then, whose day still has a "holidayUnconfirmed" reason, reads the same.
 */
const HOLIDAY_UNCONFIRMED_REASON_AR = "اختياري: المكان ما نشر مواعيد العطلة لهاليوم؛ موقعه الرسمي بيعطيك الجواب.";

/**
 * 2026-12-03 (owner): a place whose holiday hours are not confirmed is no longer suggested in the customer's plan (no item, no text), and
 * it never counts as day content or food. The places the earlier rule would have offered are kept in an INTERNAL list only, for our own
 * research and checking tools (docs/budapest/tools): a tool sets the sink, the product never does, and nothing reaches the plan.
 */
export type BudapestHolidayUnconfirmedEntry = { dayNumber: number; date: string; placeId: string };
let holidayUnconfirmedSink: ((entry: BudapestHolidayUnconfirmedEntry) => void) | null = null;
export function setBudapestHolidayUnconfirmedSink(sink: ((entry: BudapestHolidayUnconfirmedEntry) => void) | null): void {
  holidayUnconfirmedSink = sink;
}

function withHolidayUnconfirmedSuggestions(result: { plan: GeneratedPlannerPlan; legsByDay: PlannerRouteLeg[][] }, context: DayGeographyRepairContext): { plan: GeneratedPlannerPlan; legsByDay: PlannerRouteLeg[][] } {
  if (context.weekdayForDayNumber?.(1) == null) return result;
  const sink = holidayUnconfirmedSink;
  if (!sink) return result;
  // The same selection as the former suggestion, on a private copy of the days: the plan itself is returned unchanged.
  let days = result.plan.days;
  const extrasOn = (day: PlannerDay) => Object.values(day.optionalReasons ?? {}).filter((reason) => reason === "holidayUnconfirmed").length;
  for (const placeId of holidayUnconfirmedCandidateIds()) {
    if (days.some((day) => day.stops.some((stop) => stop.placeId === placeId) || day.optionalPlaceIds?.includes(placeId))) continue;
    if (!context.config.dayBuilderConfig.isPlaceRelevant?.(placeId)) continue;
    const original = HOLIDAY_UNCONFIRMED_PLACE_IDS.includes(placeId);
    const candidates = days.filter((day) => {
      const iso = context.isoDateForDayNumber?.(day.dayNumber);
      if (!iso) return false;
      // The four museums keep their earlier behaviour (no cap); the places added by the holiday rule fill a day up to the cap only.
      if (original) return planningExcludedOn(placeId, iso);
      return extrasOn(day) < HOLIDAY_UNCONFIRMED_PER_DAY && isYearEndHoliday(iso) && unconfirmedOn(placeId, iso);
    });
    if (candidates.length === 0) continue;
    const cluster = getBudapestPlannerMetadataById(placeId)?.cluster;
    const areaMinutes = (day: PlannerDay) => day.stops.reduce((sum, stop) => { const meta = getBudapestPlannerMetadataById(stop.placeId); return sum + (meta && meta.cluster === cluster ? meta.visitDurationMinutes : 0); }, 0);
    const target = [...candidates].sort((a, b) => areaMinutes(b) - areaMinutes(a) || b.dayNumber - a.dayNumber)[0];
    days = days.map((day) =>
      day !== target ? day : { ...day, optionalPlaceIds: [...(day.optionalPlaceIds ?? []), placeId], optionalReasons: { ...day.optionalReasons, [placeId]: "holidayUnconfirmed" as const } }
    );
    sink({ dayNumber: target.dayNumber, date: context.isoDateForDayNumber?.(target.dayNumber) ?? "", placeId });
  }
  return result;
}

/**
 * 2026-12-03 (owner): on a year-end holiday date, no suggestion of the customer's plan names a place whose hours that date are not
 * confirmed, whatever stage proposed it (a full day, closing, a kind mismatch, the cruise). Removed with its text. Other dates: unchanged.
 */
/**
 * Round 3 (owner 2026-12-03, "without exception"): a conditional activity (bath, Hospital in the Rock) has no structured hours, only a text,
 * so the test above never saw it: on a holiday it is shown only when a dated source covers that date. And a shopping street suggested
 * on a holiday would read as a shopping promise (its reason says shopping, or its card describes shops), while the shops' holiday hours
 * have no source: such suggestions are dropped. A shopping street that is a VISIT stays, as a walk outside (budapestSeason.ts stop note).
 */
const HOLIDAY_NO_SHOPPING_SUGGESTION_IDS: ReadonlySet<string> = new Set(SHOPPING_PLACES);
function datedSourceCovers(placeId: string, isoDate: string): boolean {
  const hours = (resolvePlannerPlace(placeId, BUDAPEST_PLACES)?.place as { hours?: HoursInfo } | undefined)?.hours;
  const exceptions = hours && (hours.type === "fixed" || hours.type === "variable") ? (hours.dateExceptions ?? []) : [];
  return exceptions.some((e) => e.from <= isoDate && isoDate <= e.to && !e.note?.startsWith("PLANNING EXCLUSION"));
}
function withoutHolidayUnconfirmedOptional(result: { plan: GeneratedPlannerPlan; legsByDay: PlannerRouteLeg[][] }, context: DayGeographyRepairContext): { plan: GeneratedPlannerPlan; legsByDay: PlannerRouteLeg[][] } {
  if (context.weekdayForDayNumber?.(1) == null) return result;
  let changed = false;
  const conditionalIds = [...new Set(Object.values(CONDITIONAL_BY_CLUSTER).flatMap((list) => list.map((c) => c.placeId)))];
  const days = result.plan.days.map((day) => {
    const iso = context.isoDateForDayNumber?.(day.dayNumber);
    if (!iso || !isYearEndHoliday(iso)) return day;
    const unconfirmed = (placeId: string) => unconfirmedOn(placeId, iso) || HOLIDAY_NO_SHOPPING_SUGGESTION_IDS.has(placeId);
    const drop = (day.optionalPlaceIds ?? []).filter(unconfirmed);
    const goals = (day.goalSuggestionPlaceIds ?? []).filter(unconfirmed);
    const free = (day.freeTimePlaceIds ?? []).filter(unconfirmed);
    const hidden = conditionalIds.filter((id) => unconfirmedOn(id, iso) || !datedSourceCovers(id, iso)).filter((id) => !day.hiddenSuggestionIds?.includes(id));
    if (drop.length + goals.length + free.length + hidden.length === 0) return day;
    changed = true;
    const optionalReasons = { ...day.optionalReasons };
    for (const placeId of drop) delete optionalReasons[placeId];
    return {
      ...day,
      ...(day.optionalPlaceIds ? { optionalPlaceIds: day.optionalPlaceIds.filter((placeId) => !drop.includes(placeId)), optionalReasons } : {}),
      ...(day.goalSuggestionPlaceIds ? { goalSuggestionPlaceIds: day.goalSuggestionPlaceIds.filter((placeId) => !goals.includes(placeId)) } : {}),
      ...(day.freeTimePlaceIds ? { freeTimePlaceIds: day.freeTimePlaceIds.filter((placeId) => !free.includes(placeId)) } : {}),
      ...(hidden.length ? { hiddenSuggestionIds: [...(day.hiddenSuggestionIds ?? []), ...hidden] } : {}),
    };
  });
  return changed ? { plan: { ...result.plan, days }, legsByDay: result.legsByDay } : result;
}

/**
 * The cruise as a suggestion only, never on the clock: in a plan without dates (it is never scheduled there: datedOnlyPlaceIds), and on
 * dated trips whose dates have no published timetable (2027+, 20 Aug). Only when it matches this request (the same relevance rule as any
 * place) and the plan does not already have it. Day: the one with the most minutes by the river (Belváros / Lipótváros), else the last.
 * Dated: the reason "unpublished" (owner-approved text); without dates the existing evening-cruise text. The "add" button still rejects
 * it on those days (no departure to start at).
 */
function withCruiseSuggestion(result: { plan: GeneratedPlannerPlan; legsByDay: PlannerRouteLeg[][] }, context: DayGeographyRepairContext): { plan: GeneratedPlannerPlan; legsByDay: PlannerRouteLeg[][] } {
  const { plan } = result;
  if (plan.days.some((day) => day.stops.some((stop) => stop.placeId === CRUISE_ID) || day.optionalPlaceIds?.includes(CRUISE_ID))) return result;
  if (!context.config.dayBuilderConfig.isPlaceRelevant?.(CRUISE_ID)) return result;
  const flexible = context.weekdayForDayNumber?.(1) == null;
  const candidates = plan.days.filter((day) => {
    if (flexible) return true;
    const iso = context.isoDateForDayNumber?.(day.dayNumber);
    return !!iso && cruiseTimetableUnpublished(iso);
  });
  if (candidates.length === 0) return result;
  const riverMinutes = (day: PlannerDay) => day.stops.reduce((sum, stop) => { const meta = getBudapestPlannerMetadataById(stop.placeId); return sum + (meta && RIVER_CLUSTERS.has(meta.cluster) ? meta.visitDurationMinutes : 0); }, 0);
  const target = [...candidates].sort((a, b) => riverMinutes(b) - riverMinutes(a) || b.dayNumber - a.dayNumber)[0];
  const days = plan.days.map((day) =>
    day !== target
      ? day
      : { ...day, optionalPlaceIds: [...(day.optionalPlaceIds ?? []), CRUISE_ID], ...(flexible ? {} : { optionalReasons: { ...day.optionalReasons, [CRUISE_ID]: "unpublished" as const } }) }
  );
  return { plan: { ...plan, days }, legsByDay: result.legsByDay };
}

// ── Day quality: order on the clock, judged on the FINAL schedule (rounds 1-2) ──────────────────────────────
const ORDER_MAX_TRAVEL_INCREASE = 15;
const ORDER_MIN_GAIN = 30;
const ORDER_MAX_CANDIDATES = 120;
const ORDER_PROPOSALS_PER_DAY = 4;
const REVIEW_MAX_BUILDS = 6;
const MOVE_MAX_BUILDS = 12;
const MOVE_OPENING_LATER_BY = 120;
/** Stage 1: a day that was NOT reordered may move by this much (e.g. its restaurant taken by another day); stage 2: no day may get worse. */
const NO_WEAKER_TOLERANCE = 10;

export type DayClockQuality = { morningGap: number; waits: number; travel: number; lateLunch: number; afterDark: number; cost: number };

/** The clock estimate of a day (lunch break placeholder, no restaurant): only used to PROPOSE orders; acceptance reads the final day. */
export function dayClockQuality(clock: DayOnClock, month: number | null): DayClockQuality {
  const t = clock.timeline;
  const mid = (leg: PlannerRouteLeg | undefined) => {
    const o = leg?.options.find((x) => x.mode === leg.recommendedMode);
    return o ? Math.round((o.durationMinutesMin + o.durationMinutesMax) / 2) : 0;
  };
  type Item = { stop: number; after: number; start: number; end: number };
  const items: Item[] = [
    ...t.stops.map((w, i) => ({ stop: i, after: i, start: w.startMinutes, end: w.endMinutes })),
    ...t.meals.filter((m) => m.mealType === "lunch").map((m) => ({ stop: -1, after: m.afterStopIndex, start: m.startMinutes, end: m.endMinutes })),
  ].sort((a, b) => a.start - b.start);
  let waits = 0;
  let travel = 0;
  for (let j = 1; j < items.length; j++) {
    const a = items[j - 1];
    const b = items[j];
    const legMinutes = b.stop >= 0 && b.stop === a.after + 1 ? mid(clock.legs[a.after]) : 0;
    travel += legMinutes;
    waits += Math.max(0, b.start - a.end - legMinutes - 15);
  }
  const morningGap = Math.max(0, (t.stops[0]?.startMinutes ?? DAY_REFERENCE_START) - DAY_REFERENCE_START);
  const lunch = t.meals.find((m) => m.mealType === "lunch");
  const lateLunch = lunch ? Math.max(0, lunch.startMinutes - (13 * 60 + 30)) : 0;
  const sunset = month ? SUNSET_ESTIMATE_BY_MONTH[month] : null;
  const afterDark = sunset === null ? 0 : t.stops.reduce((sum, w) => sum + (DAYLIGHT_PLACES.has(w.placeId) ? Math.max(0, w.endMinutes - sunset) : 0), 0);
  return { morningGap, waits, travel, lateLunch, afterDark, cost: morningGap + waits + 2 * lateLunch + afterDark + 0.5 * travel };
}

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  return items.flatMap((x, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [x, ...rest]));
}

const isEveningPlace = (placeId: string) => getBudapestPlannerMetadataById(placeId)?.preferredTime === "evening";
function legMidMinutes(a: string, b: string): number {
  const leg = budapestLeg(a, b);
  const o = leg.options.find((x) => x.mode === leg.recommendedMode);
  return o ? (o.durationMinutesMin + o.durationMinutesMax) / 2 : 30;
}
const routeTravel = (ids: readonly string[]) => ids.slice(1).reduce((sum, id, i) => sum + legMidMinutes(ids[i], id), 0);

/**
 * Orders proposed for a day by the clock estimate: same places, evening places last, at most +15 min (or the given limit) of stop-to-stop travel, the 120
 * cheapest orders by travel tried, the best ones first. `minClockGain` filters orders whose estimate is not clearly better.
 */
function clockOrderProposals(day: PlannerDay, context: DayGeographyRepairContext, onClock: ReturnType<typeof budapestDayOnClock>, ids: readonly string[], minClockGain: number, limit: number, maxTravelIncrease = ORDER_MAX_TRAVEL_INCREASE): string[][] {
  const rest = ids.filter((id) => !isEveningPlace(id));
  const evening = ids.filter((id) => isEveningPlace(id));
  if (rest.length < 1 || rest.length > 6) return [];
  const outside = new Set(day.stops.filter((stop) => stop.visitMode === "outside").map((stop) => stop.placeId));
  const month = context.monthForDayNumber?.(day.dayNumber) ?? null;
  const current = day.stops.map((s) => s.placeId);
  const sameSet = current.length === ids.length && current.every((id) => ids.includes(id));
  const base = sameSet ? dayClockQuality(onClock(current, day.dayNumber, outside), month) : null;
  const baseTravel = sameSet ? routeTravel(current) : Infinity;
  const scored: { order: string[]; cost: number }[] = [];
  const tried = permutations(rest)
    .map((order) => [...order, ...evening])
    .filter((order) => !sameSet || order.some((id, i) => id !== current[i]))
    .map((order) => ({ order, travel: routeTravel(order) }))
    .filter((c) => c.travel <= baseTravel + maxTravelIncrease)
    .sort((a, b) => a.travel - b.travel)
    .slice(0, ORDER_MAX_CANDIDATES);
  for (const c of tried) {
    const clock = onClock(c.order, day.dayNumber, outside);
    if (clock.failing.length > 0) continue;
    const q = dayClockQuality(clock, month);
    if (base && base.cost - q.cost < minClockGain) continue;
    scored.push({ order: c.order, cost: q.cost });
  }
  return scored.sort((a, b) => a.cost - b.cost).slice(0, limit).map((s) => s.order);
}

function stopMinutes(stop: { placeId: string; visitMode?: "outside" }): number {
  return (stop.visitMode === "outside" ? OUTSIDE_STOP_MINUTES[stop.placeId] : undefined) ?? getBudapestPlannerMetadataById(stop.placeId)?.visitDurationMinutes ?? 60;
}
/** The plan with new stop lists for some days (same stop objects), each day's totals and clusters recomputed, and its legs rebuilt. */
function withDayStops(plan: GeneratedPlannerPlan, changes: ReadonlyMap<number, PlannerDay["stops"]>): { plan: GeneratedPlannerPlan; legsByDay: PlannerRouteLeg[][] } {
  const days = plan.days.map((day) => {
    const stops = changes.get(day.dayNumber);
    if (!stops) return day;
    const clusters = [...new Set(stops.map((s) => getBudapestPlannerMetadataById(s.placeId)?.cluster).filter((c): c is string => !!c))];
    return { ...day, stops, totalVisitMinutes: stops.reduce((sum, s) => sum + stopMinutes(s), 0), clusters };
  });
  return { plan: { ...plan, days }, legsByDay: days.map((day) => day.stops.slice(0, -1).map((stop, i) => budapestLeg(stop.placeId, day.stops[i + 1].placeId))) };
}
const reorder = (day: PlannerDay, ids: readonly string[]) => {
  const byId = new Map(day.stops.map((s) => [s.placeId, s]));
  return ids.map((id) => byId.get(id)!);
};

type Reviewed = { plan: GeneratedPlannerPlan; legsByDay: PlannerRouteLeg[][]; data: V2Plan };
type Judged = { q: FinalDayQuality; problems: number; day: V2Day };
/** The day measure the review judges with (set for the duration of one review; "program" unless a test module asks for "legacy"). */
let reviewMeasure: DayQualityMeasure = "program";
function judgeAll(data: V2Plan): Map<number, Judged> {
  return new Map(data.days.map((d) => [d.dayNumber, { q: finalDayQuality(d, reviewMeasure), problems: scheduleProblems(d).size, day: d }]));
}

/**
 * Review rules (round 3, TEST-ONLY switches; the defaults are the round-2 behaviour of 8e8a309).
 * - travel "A": a day's travel may grow by 15 min at most. "B" / "C": the A review first, then a second pass that allows MORE only on days with lost time (first visit
 *   60+ min after 09:00, or one wait of 60+ min): at most the recovered minutes (morning + waits) / k (B: 4, C: 3), 45 at most, the
 *   day's total travel 90 at most; and then the trip's travel share (travel / (visits + travel)) may not grow by more than 2 points.
 *   Restaurant transfers always count in full; a lunch break has no point, so its food access is unknown (never counted as 0 proof).
 * - meals "tolerance": a day NOT reordered may get worse by 10 cost points (round 2). "explicit": instead, each changed meal is checked:
 *   same meal categories, not served on another day of the trip, its walk at most 10 min longer, and no new wait of 30+ min that day.
 *   No dietary claim either way (the request has no dietary preference; tags are data, not proof of suitability). The day itself may
 *   not get more than 10 min of extra idle (round 4: found when the timing guard rebuilt such a day in a worse order). A restaurant lunch that becomes a lunch break is a loss in every mode.
 * - areas (datedAreas): see reviewDatedAreas.
 * Policies that are NOT changed here: one restaurant per trip (variety), evening places last, the accommodation day.
 */
export type TravelRuleName = "A" | "B" | "C" | "B1" | "A1";
/**
 * B1 (round 4 candidate): B's allowance (recovered / 4, at most 45, day total at most 90) with NO trip-share rejection (the share is
 * reported only), and the allowance counted CUMULATIVELY against the fixed baseline (the day as it came into the review), so a day
 * cannot collect +15 per stage silently: once a day is more than 15 above its baseline, the whole increase must fit the allowance.
 */
const TRAVEL_RULES: Record<TravelRuleName, { k: number; maxIncrease: number; dayCeiling: number; tripSharePoints: number; cumulative?: boolean }> = {
  A: { k: Infinity, maxIncrease: ORDER_MAX_TRAVEL_INCREASE, dayCeiling: Infinity, tripSharePoints: Infinity },
  B: { k: 4, maxIncrease: 45, dayCeiling: 90, tripSharePoints: 2 },
  C: { k: 3, maxIncrease: 45, dayCeiling: 90, tripSharePoints: 2 },
  B1: { k: 4, maxIncrease: 45, dayCeiling: 90, tripSharePoints: Infinity, cumulative: true },
  /** Pass 1 under B1: rule A (+15) counted against the same fixed baseline, so two stages cannot add +15 each. */
  A1: { k: Infinity, maxIncrease: ORDER_MAX_TRAVEL_INCREASE, dayCeiling: Infinity, tripSharePoints: Infinity, cumulative: true },
};
const LOST_TIME_MINUTES = 60;
const MEAL_WALK_MORE_AT_MOST = 10;
const NEW_WAIT_AT_MOST = 30;
const UNCHANGED_DAY_IDLE_MORE_AT_MOST = 10;
export type ReviewReportEntry = { stage: "order" | "move" | "areas" | "lunch" | "long-wait" | "cohesion" | "held-out" | "nature-after-sunset" | "holiday-days"; decision: "accepted" | "rejected" | "kept" | "skipped"; day?: number; reasons: string[]; detail?: Record<string, unknown> };
type ReviewRules = { travel: TravelRuleName; meals: "tolerance" | "explicit"; report?: (entry: ReviewReportEntry) => void; baseline?: ReadonlyMap<number, Judged>; tripLevelLongWaits?: boolean; lostTimeFromBaseline?: boolean };
const DEFAULT_RULES: ReviewRules = { travel: "A", meals: "tolerance" };

const hadLostTime = (q: FinalDayQuality) => q.morningGap >= LOST_TIME_MINUTES || q.longestWait >= LOST_TIME_MINUTES;
/** Why a day's travel increase is not allowed (null = allowed). */
function travelRefusal(rules: ReviewRules, stageBase: FinalDayQuality, trial: FinalDayQuality, dayNumber?: number): string | null {
  const r = TRAVEL_RULES[rules.travel];
  // Cumulative rules: the allowance is judged against the day's fixed baseline, never only against the last stage.
  const origin = r.cumulative && dayNumber !== undefined ? rules.baseline?.get(dayNumber)?.q : undefined;
  const base = origin ?? stageBase;
  const increase = trial.travel - base.travel;
  if (increase <= ORDER_MAX_TRAVEL_INCREASE) return null;
  if (rules.travel === "A") return `travel +${increase} (more than 15)`;
  if (rules.travel === "A1") return `travel +${increase} since the baseline (more than 15)`;
  if (!hadLostTime(base)) return `travel +${increase} (more than 15, no lost morning or long wait)`;
  const recovered = base.morningGap + base.waits - (trial.morningGap + trial.waits);
  const allowed = Math.min(recovered / r.k, r.maxIncrease);
  if (increase > allowed) return `travel +${increase}${origin ? " since the baseline" : ""} (allowed ${Math.floor(allowed)}: recovered ${recovered} / ${r.k}, at most ${r.maxIncrease})`;
  if (trial.travel > r.dayCeiling) return `day travel ${trial.travel} (above ${r.dayCeiling})`;
  return null;
}
const proposalTravelLimit = (rules: ReviewRules, base: FinalDayQuality | undefined) =>
  rules.travel !== "A" && base && hadLostTime(base) ? TRAVEL_RULES[rules.travel].maxIncrease : ORDER_MAX_TRAVEL_INCREASE;
const tripShare = (judged: ReadonlyMap<number, Judged>) => {
  let travel = 0;
  let visits = 0;
  for (const j of judged.values()) { travel += j.q.travel; visits += j.q.visits; }
  return travel + visits > 0 ? (100 * travel) / (travel + visits) : 0;
};
/** The trip's travel share, checked only when some day uses the larger allowance (more than +15): B / C extend A, never restrict it. */
function tripShareRefusal(rules: ReviewRules, base: ReadonlyMap<number, Judged>, trial: ReadonlyMap<number, Judged>): string | null {
  const points = TRAVEL_RULES[rules.travel].tripSharePoints;
  if (!Number.isFinite(points)) return null;
  if (![...trial].some(([n, j]) => j.q.travel - (base.get(n)?.q.travel ?? j.q.travel) > ORDER_MAX_TRAVEL_INCREASE)) return null;
  const before = tripShare(base);
  const after = tripShare(trial);
  return after - before > points ? `trip travel share ${before.toFixed(1)}% -> ${after.toFixed(1)}% (more than +${points} points)` : null;
}

/** A restaurant lunch that becomes a lunch break is a loss for the customer, whatever the clock says. */
const losesRestaurant = (base: Judged, trial: Judged) => base.q.lunch !== "break" && base.q.lunch !== "none" && (trial.q.lunch === "break" || trial.q.lunch === "none");
/** Why one day's change is not a clear gain on the FINAL schedule (empty = accepted). */
function gainRefusals(rules: ReviewRules, base: Judged, trial: Judged): string[] {
  const reasons: string[] = [];
  if (trial.problems > base.problems) reasons.push("new schedule problem");
  if (losesRestaurant(base, trial)) reasons.push(`restaurant lunch lost (${base.q.lunch})`);
  const travel = travelRefusal(rules, base.q, trial.q, trial.day.dayNumber);
  if (travel) reasons.push(travel);
  const gain = base.q.cost - trial.q.cost;
  if (gain < ORDER_MIN_GAIN) reasons.push(`gain ${gain} (less than ${ORDER_MIN_GAIN})`);
  else if (trial.q.travel - base.q.travel > gain / 2) reasons.push(`added travel ${trial.q.travel - base.q.travel} more than half the gain ${gain}`);
  return reasons;
}
const clearGain = (rules: ReviewRules, base: Judged, trial: Judged) => gainRefusals(rules, base, trial).length === 0;

const FOOD_BY_ID = new Map<string, FoodPlace>(BUDAPEST_PLACES.foodPlaces.map((p) => [p.id, p]));
const midLegMinutes = (leg: PlannerRouteLeg | undefined) => {
  const o = leg && leg.sourceStatus !== "unresolved" ? leg.options.find((x) => x.mode === leg.recommendedMode) : undefined;
  return o ? Math.round((o.durationMinutesMin + o.durationMinutesMax) / 2) : 0;
};
/** Minutes of the walks to and from one meal of a day (its meal legs). */
function mealWalk(day: V2Day, mealId: string): number {
  let sum = 0;
  for (const [key, leg] of Object.entries(day.mealLegs ?? {})) if (key.startsWith(`${mealId}::`) || key.endsWith(`::${mealId}`)) sum += midLegMinutes(leg);
  return sum;
}
/** Why the meals of a day whose places did not change are worse (explicit meal criteria; empty = fine). */
function mealRefusals(base: Judged, trial: Judged, servedElsewhere: (placeId: string, dayNumber: number) => boolean): string[] {
  const reasons: string[] = [];
  for (const type of ["lunch", "dinner"] as const) {
    const before = base.day.timeline?.meals.find((m) => m.mealType === type);
    const after = trial.day.timeline?.meals.find((m) => m.mealType === type);
    if (!before || before.placeId === after?.placeId) continue;
    // An optional dinner is a suggestion (2026-11-21, owner): another suggestion in its place does not make a day weaker.
    if (type === "dinner" && before.optional) continue;
    if (!after) { reasons.push(`${type} lost (${before.placeId})`); continue; }
    if (after.placeId === "lunch-break" || before.placeId === "lunch-break") continue;
    const a = FOOD_BY_ID.get(before.placeId);
    const b = FOOD_BY_ID.get(after.placeId);
    if (!b) { reasons.push(`${type} ${after.placeId}: unknown place`); continue; }
    const allowed = type === "lunch" ? ["local", "restaurants"] : ["local", "restaurants"];
    if (!allowed.includes(b.categoryId)) reasons.push(`${type} ${b.id}: category ${b.categoryId}`);
    // No dietary judgement here: the planner request carries no dietary preference, the previous restaurant's tags are not the
    // customer's preference, and a missing warning tag proves nothing. Dietary information stays as the project's data shows it.
    void a;
    if (servedElsewhere(b.id, trial.day.dayNumber)) reasons.push(`${type} ${b.id}: served on another day too`);
    const walk = mealWalk(trial.day, after.placeId) - mealWalk(base.day, before.placeId);
    if (walk > MEAL_WALK_MORE_AT_MOST) reasons.push(`${type} ${before.placeId} -> ${b.id}: walk +${walk} min (more than ${MEAL_WALK_MORE_AT_MOST})`);
  }
  if (trial.q.longestWait >= NEW_WAIT_AT_MOST && trial.q.longestWait > base.q.longestWait) reasons.push(`new wait of ${trial.q.longestWait} min`);
  return reasons;
}
function servedElsewhereIn(judged: ReadonlyMap<number, Judged>) {
  // An optional dinner is a suggestion, not a meal the customer chose (2026-11-21): it does not make a restaurant "served" on its day.
  return (placeId: string, dayNumber: number) => [...judged.values()].some((j) => j.day.dayNumber !== dayNumber && !!j.day.timeline?.meals.some((m) => m.placeId === placeId && !m.optional));
}
/** Why a day whose PLACES did not change got worse through a change elsewhere (e.g. its restaurant taken by another day). */
function unchangedDayRefusals(rules: ReviewRules, base: Judged, trial: Judged, judged: ReadonlyMap<number, Judged>, tolerance: number): string[] {
  const reasons: string[] = [];
  if (trial.problems > base.problems) reasons.push("new schedule problem");
  if (losesRestaurant(base, trial)) reasons.push(`restaurant lunch lost (${base.q.lunch})`);
  // Cumulative rules: against the day's fixed baseline (a day whose places did not change never uses the larger allowance).
  const ref = TRAVEL_RULES[rules.travel].cumulative ? (rules.baseline?.get(trial.day.dayNumber)?.q ?? base.q) : base.q;
  // A day whose places did not change refuses only travel it GAINS here: travel it already had at the start of this stage (an
  // allowance accepted earlier, e.g. a lost-time day of the extension pass) is not this change's doing (local fix 2026-11-22: such a day
  // blocked every later lunch stage of the trip with "travel +16 since the baseline" while its own travel did not move).
  if (trial.q.travel > ref.travel + ORDER_MAX_TRAVEL_INCREASE && trial.q.travel > base.q.travel) reasons.push(`travel +${trial.q.travel - ref.travel}${ref === base.q ? "" : " since the baseline"} (more than 15)`);
  if (rules.meals === "tolerance") {
    if (trial.q.cost > base.q.cost + tolerance) reasons.push(`cost +${trial.q.cost - base.q.cost} (tolerance ${tolerance})`);
  } else {
    // Explicit mode: the meals are judged one by one, and the day as a whole may not lose more than 10 min to idle (a day with the
    // same places can still be rebuilt in another order by the timing guard when restaurants move between days).
    if (trial.q.idle > base.q.idle + UNCHANGED_DAY_IDLE_MORE_AT_MOST) reasons.push(`idle +${trial.q.idle - base.q.idle} on a day whose places did not change`);
    reasons.push(...mealRefusals(base, trial, servedElsewhereIn(judged)));
  }
  return reasons;
}
/** Why a day whose places DID change (stage 2) is weaker: it may not get worse at all; its travel follows the travel rule. */
function changedDayRefusals(rules: ReviewRules, base: Judged, trial: Judged): string[] {
  const reasons: string[] = [];
  if (trial.problems > base.problems) reasons.push("new schedule problem");
  if (losesRestaurant(base, trial)) reasons.push(`restaurant lunch lost (${base.q.lunch})`);
  if (trial.q.cost > base.q.cost) reasons.push(`cost +${trial.q.cost - base.q.cost}`);
  const travel = travelRefusal(rules, base.q, trial.q, trial.day.dayNumber);
  if (travel) reasons.push(travel);
  return reasons;
}
const brief = (j: Judged) => ({ order: j.q.order, idle: j.q.idle, morning: j.q.morningGap, waits: j.q.waits, travel: j.q.travel, stopTravel: j.q.stopTravel, mealTravel: j.q.mealTravel, foodAccessUnknown: j.q.foodAccessUnknown, lunch: j.q.lunch, cost: j.q.cost });

/** Stage 1: each day's order, proposed by the clock and accepted on the final schedule. Bounded: at most REVIEW_MAX_BUILDS rebuilds. */
function reviewDayOrders(input: Reviewed, context: DayGeographyRepairContext, build: (plan: GeneratedPlannerPlan, legs: PlannerRouteLeg[][]) => V2Plan, lunchAfterLastStop: boolean, lockedDays: ReadonlySet<number>, rules: ReviewRules = DEFAULT_RULES, onlyLostTime = false): Reviewed {
  const onClock = budapestDayOnClock(context, lunchAfterLastStop);
  const base = judgeAll(input.data);
  const proposals = new Map<number, string[][]>();
  for (const day of input.plan.days) {
    if (lockedDays.has(day.dayNumber)) continue;
    // Under a cumulative rule the larger allowance belongs to a day that had lost time at the BASELINE (travelRefusal judges it there);
    // local test 2026-11-22 (rules.lostTimeFromBaseline): the second pass looks at the same days, not only at days that still have a
    // single 60+ min wait after pass 1 (found: a day whose 60-min morning became two waits of 54 + 47 was never looked at again).
    const lostTimeQ = rules.lostTimeFromBaseline && TRAVEL_RULES[rules.travel].cumulative ? (rules.baseline?.get(day.dayNumber)?.q ?? base.get(day.dayNumber)!.q) : base.get(day.dayNumber)!.q;
    if (onlyLostTime && !hadLostTime(lostTimeQ)) continue;
    const list = clockOrderProposals(day, context, onClock, day.stops.map((s) => s.placeId), ORDER_MIN_GAIN / 2, ORDER_PROPOSALS_PER_DAY, proposalTravelLimit(rules, lostTimeQ));
    if (list.length) proposals.set(day.dayNumber, list);
  }
  if (proposals.size === 0) return input;
  const accepted = new Map<number, string[]>();
  const nextTry = new Map<number, number>([...proposals.keys()].map((n) => [n, 0]));
  let builds = 0;
  let current = input;
  while (builds < REVIEW_MAX_BUILDS) {
    const trialOrders = new Map(accepted);
    for (const [n, i] of nextTry) trialOrders.set(n, proposals.get(n)![i]);
    if (trialOrders.size === 0) break;
    const changes = new Map([...trialOrders].map(([n, ids]) => [n, reorder(input.plan.days.find((d) => d.dayNumber === n)!, ids)]));
    const trial = withDayStops(input.plan, changes);
    const data = build(trial.plan, trial.legsByDay);
    builds++;
    const judged = judgeAll(data);
    let stable = true;
    for (const n of [...trialOrders.keys()]) {
      const refusals = gainRefusals(rules, base.get(n)!, judged.get(n)!);
      if (nextTry.has(n)) rules.report?.({ stage: "order", day: n, decision: refusals.length ? "rejected" : "accepted", reasons: refusals, detail: { base: brief(base.get(n)!), trial: brief(judged.get(n)!) } });
      if (refusals.length === 0) {
        if (nextTry.has(n)) { accepted.set(n, trialOrders.get(n)!); nextTry.delete(n); stable = false; }
      } else {
        stable = false;
        if (accepted.has(n)) accepted.delete(n);
        const i = nextTry.get(n);
        if (i !== undefined && i + 1 < proposals.get(n)!.length) nextTry.set(n, i + 1);
        else nextTry.delete(n);
      }
    }
    const otherRefusals = [...judged].flatMap(([n, j]) => (trialOrders.has(n) ? [] : unchangedDayRefusals(rules, base.get(n)!, j, judged, NO_WEAKER_TOLERANCE).map((r) => `day ${n}: ${r}`)));
    const share = tripShareRefusal(rules, base, judged);
    const othersOk = otherRefusals.length === 0 && !share;
    if (!othersOk && accepted.size > 0) {
      rules.report?.({ stage: "order", decision: "rejected", reasons: [...otherRefusals, ...(share ? [share] : [])], detail: { dropping: "the accepted change with the smallest gain" } });
      // Drop the accepted change with the smallest gain and try again.
      const weakest = [...accepted.keys()].sort((a, b) => base.get(a)!.q.cost - judged.get(a)!.q.cost - (base.get(b)!.q.cost - judged.get(b)!.q.cost))[0];
      accepted.delete(weakest);
      stable = false;
    }
    if (stable && nextTry.size === 0 && othersOk) { current = { ...trial, data }; return current; }
    if (nextTry.size === 0 && accepted.size === 0) return input;
  }
  if (accepted.size === 0) return input;
  // Out of tries: keep only what the last check accepted, and verify it once more.
  const changes = new Map([...accepted].map(([n, ids]) => [n, reorder(input.plan.days.find((d) => d.dayNumber === n)!, ids)]));
  const final = withDayStops(input.plan, changes);
  const data = build(final.plan, final.legsByDay);
  const judged = judgeAll(data);
  const ok = [...judged].every(([n, j]) => (accepted.has(n) ? clearGain(rules, base.get(n)!, j) : unchangedDayRefusals(rules, base.get(n)!, j, judged, NO_WEAKER_TOLERANCE).length === 0)) && !tripShareRefusal(rules, base, judged);
  return ok ? { ...final, data } : input;
}

/** The earliest opening of a place on a day (planning hours of that date), minutes; null when unknown or closed. */
function openingOnDay(context: DayGeographyRepairContext, placeId: string, dayNumber: number): number | null {
  const weekday = context.weekdayForDayNumber?.(dayNumber);
  if (!weekday) return null;
  const hours = planningHoursOf(context.hoursForPlaceOnDay?.(placeId, dayNumber) ?? context.hoursForPlace?.(placeId));
  if (!hours) return 9 * 60;
  if (hours.type !== "fixed") return 9 * 60;
  const ranges = hours.schedule[weekday] ?? [];
  if (ranges.length === 0) return null;
  return Math.min(...ranges.map((r) => Number(r.open.slice(0, 2)) * 60 + Number(r.open.slice(3, 5))));
}

/**
 * Stage 2: a place whose opening on its day is at least 2 hours later than on another day of the trip (e.g. St Stephen's on a Sunday,
 * 13:00) may move to that day, alone or swapped with one place of that day (not an evening place, open on the first day). Each move is
 * judged on the WHOLE trip's final schedule: total gain >= 30, no day worse (the two changed days: not at all, travel by the travel rule;
 * the other days: as in stage 1 with no tolerance), no new problem, at least 2 places left on each day. Same places and lengths in the
 * trip. Dated plans only. Bounded: MOVE_MAX_BUILDS rebuilds.
 */
function reviewDayMoves(input: Reviewed, context: DayGeographyRepairContext, build: (plan: GeneratedPlannerPlan, legs: PlannerRouteLeg[][]) => V2Plan, lunchAfterLastStop: boolean, lockedDays: ReadonlySet<number>, rules: ReviewRules = DEFAULT_RULES): Reviewed {
  if (context.weekdayForDayNumber?.(1) == null) return input;
  const onClock = budapestDayOnClock(context, lunchAfterLastStop);
  const candidates: { placeId: string; from: number; to: number; delta: number }[] = [];
  for (const day of input.plan.days) {
    if (lockedDays.has(day.dayNumber)) continue;
    for (const stop of day.stops) {
      if (isEveningPlace(stop.placeId)) continue;
      const here = openingOnDay(context, stop.placeId, day.dayNumber);
      if (here === null) continue;
      for (const other of input.plan.days) {
        if (other.dayNumber === day.dayNumber || lockedDays.has(other.dayNumber)) continue;
        if (context.isPlaceEligibleForDay && !context.isPlaceEligibleForDay(stop.placeId, other.dayNumber)) continue;
        const there = openingOnDay(context, stop.placeId, other.dayNumber);
        if (there !== null && here - there >= MOVE_OPENING_LATER_BY) candidates.push({ placeId: stop.placeId, from: day.dayNumber, to: other.dayNumber, delta: here - there });
      }
    }
  }
  candidates.sort((a, b) => b.delta - a.delta || a.from - b.from || a.to - b.to);
  return applyMoveCandidates(input, context, build, onClock, rules, candidates.slice(0, 4), MOVE_MAX_BUILDS);
}

/**
 * Long waits (2026-11-21): a day with one wait of LONG_WAIT_MINUTES or more (dated or not; e.g. one 20-minute square in the morning and
 * nothing until lunch) gets a place from another day of a linked area, or a swap with it; the same acceptance as the moves above (both
 * changed days judged on the final schedule, no other day weaker, a clear gain for the trip). Bounded: LONG_WAIT_MAX_BUILDS rebuilds.
 */
const LONG_WAIT_MINUTES = 90;
const LONG_WAIT_CANDIDATES = 6;
const LONG_WAIT_MAX_BUILDS = 8;
function reviewLongWaits(input: Reviewed, context: DayGeographyRepairContext, build: (plan: GeneratedPlannerPlan, legs: PlannerRouteLeg[][]) => V2Plan, lunchAfterLastStop: boolean, lockedDays: ReadonlySet<number>, rules: ReviewRules): Reviewed {
  const base = judgeAll(input.data);
  const longDays = [...base.values()].filter((j) => j.q.longestWait >= LONG_WAIT_MINUTES && !lockedDays.has(j.day.dayNumber)).sort((a, b) => b.q.longestWait - a.q.longestWait);
  if (longDays.length === 0) return input;
  const clusterOf = (id: string) => getBudapestPlannerMetadataById(id)?.cluster ?? null;
  // 2026-12-01 (owner review: geography before filling a wait): only the same area or a STRONG link. A "medium" link crosses the river
  // or a park (Lipótváros-Castle Hill, Belváros-Gellért Hill, ...): filling a wait that way put the National Gallery into a Pest day and
  // the Basilica into the Castle Hill day (two days across the river instead of one wait).
  const linked = (a: string | null, b: string | null) => !!a && !!b && (a === b || BUDAPEST_CLUSTER_COMPATIBILITY[a]?.[b] === "strong");
  const candidates: { placeId: string; from: number; to: number; near: number; wait: number; fills: number }[] = [];
  for (const target of longDays) {
    const to = input.plan.days.find((d) => d.dayNumber === target.day.dayNumber)!;
    const toClusters = to.stops.map((s) => clusterOf(s.placeId));
    for (const other of input.plan.days) {
      if (other.dayNumber === to.dayNumber || lockedDays.has(other.dayNumber) || other.stops.length < 3) continue;
      for (const stop of other.stops) {
        if (isEveningPlace(stop.placeId)) continue;
        if (context.isPlaceEligibleForDay && !context.isPlaceEligibleForDay(stop.placeId, to.dayNumber)) continue;
        if (!toClusters.some((c) => linked(c, clusterOf(stop.placeId)))) continue;
        const near = Math.min(...to.stops.map((s) => legMidMinutes(s.placeId, stop.placeId)));
        // How much of the wait the place can fill (its visit, at most the wait): a 15-minute bridge does not fill a 3-hour hole.
        const fills = Math.min(getBudapestPlannerMetadataById(stop.placeId)?.visitDurationMinutes ?? 0, target.q.longestWait);
        candidates.push({ placeId: stop.placeId, from: other.dayNumber, to: to.dayNumber, near, wait: target.q.longestWait, fills });
      }
    }
  }
  candidates.sort((a, b) => b.wait - a.wait || b.fills - a.fills || a.near - b.near || a.placeId.localeCompare(b.placeId));
  return applyMoveCandidates(input, context, build, budapestDayOnClock(context, lunchAfterLastStop), rules, candidates.slice(0, LONG_WAIT_CANDIDATES), LONG_WAIT_MAX_BUILDS, "long-wait");
}

// ── Area cohesion (2026-12-01, owner review of the 7-day samples; trips of LONG_TRIP_FROM_DAYS+ days) ─────────────────────────────
// One-place moves between days, each judged on the final schedule (built, restaurants, every transfer, timing guard). No place is added,
// removed or lengthened; geography comes before the visit count (the day a place leaves may fall below the minimum).
//  - ISOLATED: a stop COHESION_ISOLATED_MINUTES+ from every other stop of its day (middle of the leg estimate) moves to a day where it
//    is closer than that (e.g. Vajdahunyad Castle on a day of the Buda cave). Accepted when the trip has fewer isolated stops, no new
//    early day, and the trip's travel grows by COHESION_ISOLATED_TRAVEL_MORE at most.
//  - EARLY DAY: the earliest-ending day whose program ends by COHESION_EARLY_END with less than COHESION_EARLY_VISITS of visits (e.g. the
//    Normafa loop 09:00-11:00 alone) takes one stop of a linked area (weak links count: one ride away) that is isolated on its day, comes
//    from a heavy day (5+ stops or two big museums), or is of the early day's own area. Accepted when the trip has fewer early days, no
//    new isolated stop on the other days (the early day's own ride is left out only when it held one place: a lone far area such as
//    Normafa, 36-60 min from every other place), and the trip's travel grows by COHESION_EARLY_TRAVEL_MORE at most.
// Always: no new schedule problem, no restaurant lunch lost, no new wait of 60+ min, every day's travel within the day ceiling. Among
// accepted moves: fewer isolated stops, then fewer early days, then fewer two-museum days, then less travel. Bounded by
// COHESION_MAX_BUILDS builds (COHESION_PER_ROUND per round).
const COHESION_EARLY_END = 12 * 60 + 30;
const COHESION_EARLY_VISITS = 180;
const COHESION_EARLY_MAX_STOPS = 2;
const COHESION_EARLY_TRAVEL_MORE = 75;
const COHESION_ISOLATED_MINUTES = 30;
const COHESION_MAX_BUILDS = 60;
const COHESION_PER_ROUND = 6;
const COHESION_SPLIT_MAX_VISIT_MINUTES = 300;
const COHESION_JOIN_FROM_STOPS = 5;
const COHESION_RELIEVE_TRAVEL_MORE = 30;
const COHESION_FROM_ORDERS = 3;
const COHESION_FROM_WAIT_RETRY = 30;
/** A giving day may start this much later than 09:00 (a place opening by 11:00, e.g. the House of Music at 10:15), not more unless it already did. */
const ALIGN_GIVING_MORNING_MINUTES = 120;
const COHESION_ISOLATED_TRAVEL_MORE = 15;
function reviewCohesion(input: Reviewed, context: DayGeographyRepairContext, build: (plan: GeneratedPlannerPlan, legs: PlannerRouteLeg[][]) => V2Plan, lunchAfterLastStop: boolean, lockedDays: ReadonlySet<number>, rules: ReviewRules): Reviewed {
  if (input.plan.days.length < LONG_TRIP_FROM_DAYS) return input;
  const onClock = budapestDayOnClock(context, lunchAfterLastStop);
  const areasOf = (id: string): readonly string[] => BUDAPEST_CONNECTORS[id] ?? [getBudapestPlannerMetadataById(id)?.cluster ?? ""];
  const level = (a: string, b: string) => (a === b ? "same" : BUDAPEST_CLUSTER_COMPATIBILITY[a]?.[b] ?? null);
  const near = (x: string, y: string, levels: readonly string[]) => areasOf(x).some((a) => areasOf(y).some((b) => levels.includes(level(a, b) ?? "")));
  const movable = (s: { placeId: string; visitMode?: "outside" }) => !isEveningPlace(s.placeId) && s.visitMode !== "outside";
  // Isolated = 30+ min (middle of the estimate) from every other stop of its day: the area labels alone are too strict on the Buda side.
  const nearestOn = (stops: readonly { placeId: string }[], id: string) => Math.min(Infinity, ...stops.filter((s) => s.placeId !== id).map((s) => legMidMinutes(s.placeId, id)));
  const isolatedIn = (stops: readonly { placeId: string }[], id: string) => stops.length > 1 && nearestOn(stops, id) >= COHESION_ISOLATED_MINUTES;
  const isolatedCount = (plan: GeneratedPlannerPlan, exceptDay?: number) => plan.days.reduce((n, d) => (d.dayNumber === exceptDay ? n : n + d.stops.filter((s) => movable(s) && isolatedIn(d.stops, s.placeId)).length), 0);
  // An early day: the program ends by COHESION_EARLY_END with less than COHESION_EARLY_VISITS of visits (e.g. Normafa alone, 09:00-11:00).
  // (owner review 2026-12-01, round 3: a day of four or five places that ends at 12:30 before lunch is a half day by design, not a gap)
  const isEarly = (x: Judged) => x.q.stops > 0 && x.q.stops <= COHESION_EARLY_MAX_STOPS && x.q.visitsEnd <= COHESION_EARLY_END && x.q.visits < COHESION_EARLY_VISITS;
  const earlyCount = (j: ReadonlyMap<number, Judged>) => [...j.values()].filter(isEarly).length;
  const heavy = (day: PlannerDay) => day.stops.length >= 5 || day.stops.filter((s) => BIG_MUSEUMS.includes(s.placeId)).length >= 2;
  const travelOf = (j: ReadonlyMap<number, Judged>) => [...j.values()].reduce((s, x) => s + x.q.travel, 0);
  const museumDays = (plan: GeneratedPlannerPlan) => plan.days.filter((d) => d.stops.filter((s) => BIG_MUSEUMS.includes(s.placeId)).length >= 2).length;
  const eligibleOn = (id: string, day: number) => !context.isPlaceEligibleForDay || context.isPlaceEligibleForDay(id, day);
  // Split areas (owner review 2026-12-01): an area visited on two or more days. A connector (the Chain Bridge) belongs to no area here.
  const areaOf = (id: string) => (BUDAPEST_CONNECTORS[id] ? null : getBudapestPlannerMetadataById(id)?.cluster ?? null);
  const areaCount = (day: PlannerDay, area: string) => day.stops.filter((s) => movable(s) && areaOf(s.placeId) === area).length;
  // Split = for every area, the days it is visited on beyond the first (an area on three days counts 2); plus every crossing (the Chain
  // Bridge) on a day that visits neither of its banks.
  const splitCount = (plan: GeneratedPlannerPlan) => {
    const days = new Map<string, Set<number>>();
    let orphanCrossings = 0;
    for (const d of plan.days) for (const s of d.stops) {
      if (!movable(s)) continue;
      const banks = BUDAPEST_CONNECTORS[s.placeId];
      if (banks) { if (!d.stops.some((o) => o !== s && banks.includes(areaOf(o.placeId) ?? ""))) orphanCrossings++; continue; }
      const a = areaOf(s.placeId);
      if (a) (days.get(a) ?? days.set(a, new Set()).get(a)!).add(d.dayNumber);
    }
    return [...days.values()].reduce((n, set) => n + set.size - 1, 0) + orphanCrossings;
  };
  // A lone far day: one place 30+ min from every other place of the trip (the Normafa loop). Only such a day may take a place that has
  // neighbours on a heavy day, or split one area, to be filled.
  const farLone = (plan: GeneratedPlannerPlan, day: PlannerDay) => day.stops.length === 1 && plan.days.every((d) => d === day || d.stops.every((s) => legMidMinutes(s.placeId, day.stops[0].placeId) >= COHESION_ISOLATED_MINUTES));
  // A thin far day: at most COHESION_EARLY_MAX_STOPS places, one of them 30+ min from every place of the other days (the Normafa loop and
  // the Castle Museum after it). It may take one more place of an area it already visits from a full day (round 3: Várkert after the
  // Castle Museum; the castle day keeps four places and starts at the Gallery's opening).
  const thinFar = (plan: GeneratedPlannerPlan, day: PlannerDay) => day.stops.length > 0 && day.stops.length <= COHESION_EARLY_MAX_STOPS && day.stops.some((x) => plan.days.every((d) => d === day || d.stops.every((s) => legMidMinutes(s.placeId, x.placeId) >= COHESION_ISOLATED_MINUTES)));
  let current = input;
  let builds = 0;
  // Candidates already judged on the current plan; cleared when a move is accepted (the plan changed). A round that judged
  // COHESION_PER_ROUND candidates without accepting one goes on with the next ones (round 4: a refused move no longer ends the stage).
  let tried = new Set<string>();
  while (builds < COHESION_MAX_BUILDS) {
    const plan = current.plan;
    const base = judgeAll(current.data);
    const baseIsolated = isolatedCount(plan), baseEarly = earlyCount(base), baseTravel = travelOf(base), baseSplit = splitCount(plan);
    // Candidates are tried again after every accepted move (the plan changed); the build cap bounds the stage.
    type Cand = { placeId: string; from: number; to: number; kind: "isolated" | "early" | "split" | "join" | "relieve"; rank: number; group?: readonly string[] };
    const cands: Cand[] = [];
    for (const from of plan.days) {
      if (lockedDays.has(from.dayNumber)) continue;
      for (const stop of from.stops) {
        if (!movable(stop) || !isolatedIn(from.stops, stop.placeId)) continue;
        for (const to of plan.days) {
          if (to === from || lockedDays.has(to.dayNumber) || to.stops.length >= OWNER_MIN_VISITS.maxStops || !eligibleOn(stop.placeId, to.dayNumber)) continue;
          const there = nearestOn([...to.stops, stop], stop.placeId);
          if (there < COHESION_ISOLATED_MINUTES) cands.push({ placeId: stop.placeId, from: from.dayNumber, to: to.dayNumber, kind: "isolated", rank: there });
        }
      }
    }
    for (const from of plan.days) {
      if (lockedDays.has(from.dayNumber)) continue;
      for (const stop of from.stops) {
        const banks = movable(stop) ? BUDAPEST_CONNECTORS[stop.placeId] : undefined;
        if (banks) {
          if (from.stops.some((o) => o !== stop && banks.includes(areaOf(o.placeId) ?? ""))) continue;
          for (const to of plan.days) {
            if (to === from || lockedDays.has(to.dayNumber) || to.stops.length >= OWNER_MIN_VISITS.maxStops || !eligibleOn(stop.placeId, to.dayNumber)) continue;
            if (to.stops.some((o) => banks.includes(areaOf(o.placeId) ?? ""))) cands.push({ placeId: stop.placeId, from: from.dayNumber, to: to.dayNumber, kind: "split", rank: 4000 + nearestOn([...to.stops, stop], stop.placeId) });
          }
          continue;
        }
        const area = movable(stop) ? areaOf(stop.placeId) : null;
        if (!area || BALANCE_PROTECTED.has(stop.placeId) && !isolatedIn(from.stops, stop.placeId) && areaCount(from, area) > 1) continue;
        for (const to of plan.days) {
          if (to === from || lockedDays.has(to.dayNumber) || to.stops.length >= OWNER_MIN_VISITS.maxStops || !eligibleOn(stop.placeId, to.dayNumber)) continue;
          // The area's places on this day move together (round 3: Várkert and the Gallery of a cross-river day join the castle day).
          const group = from.stops.filter((s) => movable(s) && areaOf(s.placeId) === area && !(BALANCE_PROTECTED.has(s.placeId) && s !== stop) && eligibleOn(s.placeId, to.dayNumber)).map((s) => s.placeId);
          if (areaCount(to, area) > areaCount(from, area) && group[0] === stop.placeId) cands.push({ placeId: stop.placeId, from: from.dayNumber, to: to.dayNumber, kind: "split", rank: 5000 - 100 * areaCount(to, area) + nearestOn([...to.stops, stop], stop.placeId), group });
        }
      }
    }
    for (const to of plan.days) {
      if (lockedDays.has(to.dayNumber) || !thinFar(plan, to)) continue;
      for (const from of plan.days) {
        if (from === to || lockedDays.has(from.dayNumber) || from.stops.length < COHESION_JOIN_FROM_STOPS) continue;
        for (const stop of from.stops) {
          const area = movable(stop) ? areaOf(stop.placeId) : null;
          if (!area || BALANCE_PROTECTED.has(stop.placeId) || BIG_MUSEUMS.includes(stop.placeId) || areaCount(to, area) === 0 || !eligibleOn(stop.placeId, to.dayNumber)) continue;
          cands.push({ placeId: stop.placeId, from: from.dayNumber, to: to.dayNumber, kind: "join", rank: 6000 + nearestOn([...to.stops, stop], stop.placeId) });
        }
      }
    }
    // Relieve (owner review 2026-12-01, round 4): a day with two big museums gives one of them to a half day (less than
    // COHESION_EARLY_VISITS of visits, ending by COHESION_EARLY_END, no big museum), after its lunch. Judged on both days below.
    for (const from of plan.days) {
      if (lockedDays.has(from.dayNumber) || from.stops.filter((s) => BIG_MUSEUMS.includes(s.placeId)).length < 2) continue;
      for (const stop of from.stops) {
        if (!movable(stop) || !BIG_MUSEUMS.includes(stop.placeId)) continue;
        for (const to of plan.days) {
          if (to === from || lockedDays.has(to.dayNumber) || to.stops.length === 0 || to.stops.length >= OWNER_MIN_VISITS.maxStops || !eligibleOn(stop.placeId, to.dayNumber)) continue;
          const q = base.get(to.dayNumber)!.q;
          if (q.visits >= COHESION_EARLY_VISITS || q.visitsEnd > COHESION_EARLY_END || to.stops.some((s) => BIG_MUSEUMS.includes(s.placeId))) continue;
          cands.push({ placeId: stop.placeId, from: from.dayNumber, to: to.dayNumber, kind: "relieve", rank: 7000 + nearestOn([...to.stops, stop], stop.placeId) });
        }
      }
    }
    // Only the EARLIEST-ending early day in a round: it is filled first, then the next round looks again.
    const earlyDays = plan.days.filter((d) => !lockedDays.has(d.dayNumber) && d.stops.length > 0 && isEarly(base.get(d.dayNumber)!)).sort((a, b) => base.get(a.dayNumber)!.q.visitsEnd - base.get(b.dayNumber)!.q.visitsEnd).slice(0, 1);
    for (const to of earlyDays) {
      for (const from of plan.days) {
        if (from === to || lockedDays.has(from.dayNumber)) continue;
        for (const stop of from.stops) {
          if (!movable(stop) || BALANCE_PROTECTED.has(stop.placeId) || !eligibleOn(stop.placeId, to.dayNumber)) continue;
          const isolatedThere = isolatedIn(from.stops, stop.placeId);
          const sameArea = to.stops.some((s) => near(s.placeId, stop.placeId, ["same"]));
          // From a heavy day, only a place that is out of its area there (round 3: the House of Terror stays with Andrássy and the Opera).
          const offAreaThere = !from.stops.some((s) => s !== stop && areaOf(s.placeId) !== null && areaOf(s.placeId) === areaOf(stop.placeId));
          // A one-place day in a far area (Normafa) may take a place of a heavy day even with neighbours there (the Castle Museum).
          // A far one-place day (Normafa) may also take a big museum of any day of COHESION_JOIN_FROM_STOPS - 1+ places (round 3: the Castle
          // Museum of a four-place castle day, as in round 2 when that day was heavier).
          const farMuseum = farLone(plan, to) && BIG_MUSEUMS.includes(stop.placeId) && from.stops.length >= COHESION_JOIN_FROM_STOPS - 1;
          if (!isolatedThere && !(heavy(from) && (offAreaThere || farLone(plan, to))) && !farMuseum && !sameArea) continue;
          if (!to.stops.some((s) => near(s.placeId, stop.placeId, ["same", "strong", "medium", "weak"]))) continue;
          // The earliest-ending day first; an isolated stop before a stop of a heavy day; then the nearest.
          cands.push({ placeId: stop.placeId, from: from.dayNumber, to: to.dayNumber, kind: "early", rank: 10000 + base.get(to.dayNumber)!.q.visitsEnd * 10 + (isolatedThere ? 0 : 1000) + Math.min(...to.stops.map((s) => legMidMinutes(s.placeId, stop.placeId))) });
        }
      }
    }
    cands.sort((a, b) => a.rank - b.rank || a.placeId.localeCompare(b.placeId));
    let best: { reviewed: Reviewed; key: number[] } | null = null;
    let evaluated = 0;
    for (const cand of cands) {
      const id = `${cand.kind}:${cand.placeId}:${cand.from}>${cand.to}`;
      if (tried.has(id)) continue;
      if (builds >= COHESION_MAX_BUILDS || evaluated >= COHESION_PER_ROUND) break;
      tried.add(id);
      const from = plan.days.find((d) => d.dayNumber === cand.from)!;
      const to = plan.days.find((d) => d.dayNumber === cand.to)!;
      const moving = from.stops.find((s) => s.placeId === cand.placeId)!;
      const movingAll = cand.group ? from.stops.filter((s) => cand.group!.includes(s.placeId)) : [moving];
      // A crossing (the Chain Bridge) that served only this place's bank on its day goes with it: to the new day when that day has the
      // bank and room, otherwise to the nearest other day with room that visits one of its banks (round 3: Várkert joins a full castle
      // day, the bridge goes to the Parliament day). Without such a day it stays, and the split count judges the move.
      const movingArea = areaOf(moving.placeId);
      const servesOnly = (s: PlannerDay["stops"][number]) => !movingAll.includes(s) && movable(s) && !!movingArea && !!BUDAPEST_CONNECTORS[s.placeId]?.includes(movingArea) && !from.stops.some((o) => o !== s && !movingAll.includes(o) && BUDAPEST_CONNECTORS[s.placeId]!.includes(areaOf(o.placeId) ?? ""));
      const onBank = (day: PlannerDay, s: PlannerDay["stops"][number]) => day.stops.some((o) => BUDAPEST_CONNECTORS[s.placeId]!.includes(areaOf(o.placeId) ?? ""));
      const companionTo = new Map<number, PlannerDay["stops"]>();
      let toRoom = OWNER_MIN_VISITS.maxStops - to.stops.length - movingAll.length;
      if (toRoom < 0) continue;
      for (const c of from.stops.filter(servesOnly)) {
        // First choice: a day that visits BOTH banks (the bridge is its crossing, e.g. the Parliament and the Castle Museum after lunch).
        const banks = BUDAPEST_CONNECTORS[c.placeId]!;
        const both = plan.days.filter((d) => d !== from && !lockedDays.has(d.dayNumber) && eligibleOn(c.placeId, d.dayNumber) && banks.every((b) => (d === to ? [...d.stops, ...movingAll] : d.stops).some((o) => areaOf(o.placeId) === b)) && (d === to ? toRoom > 0 : d.stops.length + (companionTo.get(d.dayNumber)?.length ?? 0) < OWNER_MIN_VISITS.maxStops))[0];
        if (both) { if (both === to) toRoom--; companionTo.set(both.dayNumber, [...(companionTo.get(both.dayNumber) ?? []), c]); continue; }
        if (toRoom > 0) { toRoom--; companionTo.set(cand.to, [...(companionTo.get(cand.to) ?? []), c]); continue; }
        const other = plan.days.filter((d) => d !== from && d !== to && !lockedDays.has(d.dayNumber) && d.stops.length + (companionTo.get(d.dayNumber)?.length ?? 0) < OWNER_MIN_VISITS.maxStops && eligibleOn(c.placeId, d.dayNumber) && onBank(d, c))
          .sort((a, b) => nearestOn([...a.stops, c], c.placeId) - nearestOn([...b.stops, c], c.placeId) || a.dayNumber - b.dayNumber)[0];
        if (other) companionTo.set(other.dayNumber, [...(companionTo.get(other.dayNumber) ?? []), c]);
      }
      const companions = [...companionTo.values()].flat();
      const fromDay = { ...from, stops: from.stops.filter((s) => !movingAll.includes(s) && !companions.includes(s)) };
      const toDay = { ...to, stops: [...to.stops, ...movingAll, ...(companionTo.get(cand.to) ?? [])] };
      const thirdDays = [...companionTo.keys()].filter((n) => n !== cand.to).map((n) => { const d = plan.days.find((x) => x.dayNumber === n)!; return { ...d, stops: [...d.stops, ...companionTo.get(n)!] }; });
      // The best order on the clock; clockOrderProposals leaves out the order the day already has, so that order is kept when it holds.
      const bestOrder = (day: PlannerDay): string[] | undefined => {
        const ids = day.stops.map((s) => s.placeId);
        const outside = new Set(day.stops.filter((s) => s.visitMode === "outside").map((s) => s.placeId));
        const month = context.monthForDayNumber?.(day.dayNumber) ?? null;
        const other = clockOrderProposals(day, context, onClock, ids, -Infinity, 1)[0];
        const own = onClock(ids, day.dayNumber, outside);
        if (own.failing.length > 0) return other;
        if (!other) return ids;
        return dayClockQuality(onClock(other, day.dayNumber, outside), month).cost < dayClockQuality(own, month).cost ? other : ids;
      };
      if (fromDay.stops.length === 0) continue;
      const orderFrom = bestOrder(fromDay);
      // A join or a relief keeps the taking day as it is and adds the place after it (Várkert after the Castle Museum; a museum after a
      // half day's lunch) when that order holds on the clock.
      const appended = toDay.stops.map((s) => s.placeId);
      const orderTo = (cand.kind === "join" || cand.kind === "relieve") && onClock(appended, toDay.dayNumber, new Set(toDay.stops.filter((s) => s.visitMode === "outside").map((s) => s.placeId))).failing.length === 0 ? appended : bestOrder(toDay);
      const orderThird = thirdDays.map((d) => bestOrder(d));
      if (!orderFrom || !orderTo || orderThird.some((o) => !o)) continue;
      // The day that gives the place is tried in its best orders on the clock (COHESION_FROM_ORDERS at most, round 4: the House of
      // Terror at its 10:00 opening before Andrássy, instead of a wait before the 15:00 OperaTour). Of the orders that pass, the one with
      // the shortest longest wait on that day is used. A candidate counts once in the round however many orders it tries.
      const fromOrders = [orderFrom, ...clockOrderProposals(fromDay, context, onClock, fromDay.stops.map((s) => s.placeId), -Infinity, COHESION_FROM_ORDERS)]
        .filter((o, i, all) => all.findIndex((x) => x.join() === o.join()) === i).slice(0, COHESION_FROM_ORDERS);
      let outcome: { trial: ReturnType<typeof withDayStops>; data: V2Plan; reasons: string[]; isolated: number; split: number; early: number; travel: number; fromWait: number } | null = null;
      for (const orderFromTry of fromOrders) {
        if (builds >= COHESION_MAX_BUILDS) break;
        const trial = withDayStops(plan, new Map([[cand.from, reorder(fromDay, orderFromTry)], [cand.to, reorder(toDay, orderTo)], ...thirdDays.map((d, k) => [d.dayNumber, reorder(d, orderThird[k]!)] as [number, PlannerDay["stops"]])]));
        const data = build(trial.plan, trial.legsByDay);
        builds++;
        const judged = judgeAll(data);
        const reasons: string[] = [];
        for (const [n, j] of judged) {
          const b = base.get(n)!;
          if (j.problems > b.problems) reasons.push(`day ${n}: new schedule problem`);
          if (losesRestaurant(b, j)) reasons.push(`day ${n}: restaurant lunch lost`);
          if (j.q.longestWait >= LOST_TIME_MINUTES && j.q.longestWait > b.q.longestWait) reasons.push(`day ${n}: new wait of ${j.q.longestWait} min`);
          if (j.q.travel > TRAVEL_RULES.B1.dayCeiling && j.q.travel > b.q.travel) reasons.push(`day ${n}: travel ${j.q.travel} above ${TRAVEL_RULES.B1.dayCeiling}`);
        }
        if (!judged.get(cand.to)!.day.stops.some((s) => s.id === cand.placeId)) reasons.push("the place did not stay on the new day");
        // The shortage is not moved (owner review, round 4): the day that gives a place may not become a short day (under
        // COHESION_EARLY_VISITS of visits) when it was not one, nor start later than before by more than an opening wait.
        {
          const gb = base.get(cand.from)!, gj = judged.get(cand.from)!;
          if (gj.q.visits < COHESION_EARLY_VISITS && gb.q.visits >= COHESION_EARLY_VISITS) reasons.push(`day ${cand.from}: left with ${gj.q.visits} visit min`);
          if (gj.q.morningGap > Math.max(gb.q.morningGap, ALIGN_GIVING_MORNING_MINUTES)) reasons.push(`day ${cand.from}: starts ${gj.q.morningGap} min later`);
        }
        const isolated = isolatedCount(trial.plan), early = earlyCount(judged), travel = travelOf(judged), split = splitCount(trial.plan);
        // The trip must get better as a whole. Isolated move: fewer isolated places, no new early day (travel +COHESION_ISOLATED_TRAVEL_MORE
        // at most). Early day: fewer early days and no new isolated place on the OTHER days; the early day's own ride to a far area (e.g.
        // Normafa, 36-60 min from every other place) is the cost of filling it (travel +COHESION_EARLY_TRAVEL_MORE at most).
        // Filling a ONE-place day in a far area (Normafa) may split one area (e.g. the Castle Museum after the Normafa loop).
        const loneTarget = cand.kind === "early" && farLone(plan, plan.days.find((d) => d.dayNumber === cand.to)!);
        if (cand.kind !== "isolated" && split > baseSplit + (loneTarget || cand.kind === "relieve" ? 1 : 0)) reasons.push(`split areas ${baseSplit} -> ${split}`);
        if (cand.kind === "isolated") {
          if (!(isolated < baseIsolated)) reasons.push(`no trip gain (isolated ${baseIsolated} -> ${isolated})`);
          if (early > baseEarly) reasons.push(`early days ${baseEarly} -> ${early}`);
          if (travel - baseTravel > COHESION_ISOLATED_TRAVEL_MORE) reasons.push(`trip travel +${travel - baseTravel}`);
        } else if (cand.kind === "relieve") {
          // Both days are judged: one two-museum day fewer; the day that gives keeps COHESION_EARLY_VISITS+ of visits (the shortage is not
          // moved to it); the day that takes stays at COHESION_SPLIT_MAX_VISIT_MINUTES at most, with no new after-dark time; no new isolated
          // place or early day; travel +COHESION_RELIEVE_TRAVEL_MORE at most (the museum is often across the river).
          const tb = base.get(cand.to)!, tj = judged.get(cand.to)!, fj = judged.get(cand.from)!;
          if (!(museumDays(trial.plan) < museumDays(plan))) reasons.push("no two-museum day fewer");
          if (fj.q.visits < COHESION_EARLY_VISITS) reasons.push(`day ${cand.from}: left with ${fj.q.visits} visit min`);
          if (tj.q.visits > COHESION_SPLIT_MAX_VISIT_MINUTES) reasons.push(`day ${cand.to}: ${tj.q.visits} visit min above ${COHESION_SPLIT_MAX_VISIT_MINUTES}`);
          if (tj.q.afterDarkEstimate > tb.q.afterDarkEstimate) reasons.push(`day ${cand.to}: after dark ${tb.q.afterDarkEstimate} -> ${tj.q.afterDarkEstimate} min`);
          if (isolated > baseIsolated) reasons.push(`isolated ${baseIsolated} -> ${isolated}`);
          if (early > baseEarly) reasons.push(`early days ${baseEarly} -> ${early}`);
          if (travel - baseTravel > COHESION_RELIEVE_TRAVEL_MORE) reasons.push(`trip travel +${travel - baseTravel}`);
        } else if (cand.kind === "join") {
          // The thin far day gets a short place of its own area; nothing else may get worse: no more split areas, isolated places or early days,
          // no new after-dark time on that day, travel +COHESION_ISOLATED_TRAVEL_MORE at most.
          const tb = base.get(cand.to)!, tj = judged.get(cand.to)!;
          if (isolated > baseIsolated) reasons.push(`isolated ${baseIsolated} -> ${isolated}`);
          if (early > baseEarly) reasons.push(`early days ${baseEarly} -> ${early}`);
          if (tj.q.afterDarkEstimate > tb.q.afterDarkEstimate) reasons.push(`day ${cand.to}: after dark ${tb.q.afterDarkEstimate} -> ${tj.q.afterDarkEstimate} min`);
          if (travel - baseTravel > COHESION_ISOLATED_TRAVEL_MORE) reasons.push(`trip travel +${travel - baseTravel}`);
        } else if (cand.kind === "split") {
          // An area comes together: fewer split areas, no new isolated place, no new early day, travel +COHESION_ISOLATED_TRAVEL_MORE at most.
          if (!(split < baseSplit)) reasons.push(`no trip gain (split areas ${baseSplit} -> ${split})`);
          if (isolated > baseIsolated) reasons.push(`isolated ${baseIsolated} -> ${isolated}`);
          if (early > baseEarly) reasons.push(`early days ${baseEarly} -> ${early}`);
          if (travel - baseTravel > COHESION_ISOLATED_TRAVEL_MORE) reasons.push(`trip travel +${travel - baseTravel}`);
          // The day that takes the area must stay a sound day (owner review 2026-12-01, round 3: Várkert to a castle day that already holds
          // two big museums made it 6 visits / 335 min, ending after dark at the Fisherman's Bastion): visits at most
          // COHESION_SPLIT_MAX_VISIT_MINUTES, and no more daylight place time after sunset. The cap gives way only when the trip has a far
          // one-place early day (the Normafa loop) that can take one of that day's big museums in a next round (the all-interests trip: Várkert
          // joins the castle day, then the Castle Museum goes after the Normafa loop).
          const tb = base.get(cand.to)!, tj = judged.get(cand.to)!;
          const relief = plan.days.some((d) => d !== to && farLone(plan, d) && isEarly(base.get(d.dayNumber)!) && to.stops.some((s) => BIG_MUSEUMS.includes(s.placeId) && eligibleOn(s.placeId, d.dayNumber)));
          if (!relief && tj.q.visits > COHESION_SPLIT_MAX_VISIT_MINUTES && tj.q.visits > tb.q.visits) reasons.push(`day ${cand.to}: ${tj.q.visits} visit min above ${COHESION_SPLIT_MAX_VISIT_MINUTES}`);
          if (tj.q.afterDarkEstimate > tb.q.afterDarkEstimate) reasons.push(`day ${cand.to}: after dark ${tb.q.afterDarkEstimate} -> ${tj.q.afterDarkEstimate} min`);
        } else {
          // The early day's own isolation is left out only when it held ONE place (a lone far area such as Normafa); otherwise every day counts.
          const lone = plan.days.find((d) => d.dayNumber === cand.to)!.stops.length === 1 ? cand.to : undefined;
          const otherBefore = isolatedCount(plan, lone), otherAfter = isolatedCount(trial.plan, lone);
          if (!(early < baseEarly)) reasons.push(`early days ${baseEarly} -> ${early}`);
          if (otherAfter > otherBefore) reasons.push(`isolated on other days ${otherBefore} -> ${otherAfter}`);
          if (travel - baseTravel > COHESION_EARLY_TRAVEL_MORE) reasons.push(`trip travel +${travel - baseTravel}`);
        }
        const fromWait = judged.get(cand.from)!.q.longestWait;
        if (!outcome || (reasons.length === 0 && (outcome.reasons.length > 0 || fromWait < outcome.fromWait))) outcome = { trial, data, reasons, isolated, split, early, travel, fromWait };
        // Another order is tried only when this one fails or leaves the giving day a wait of COHESION_FROM_WAIT_RETRY+ min.
        if (outcome.reasons.length === 0 && outcome.fromWait < COHESION_FROM_WAIT_RETRY) break;
      }
      evaluated++;
      if (!outcome) continue;
      {
        const { reasons, isolated, early, travel } = outcome;
        rules.report?.({ stage: "cohesion", decision: reasons.length ? "rejected" : "accepted", reasons, detail: { kind: cand.kind, place: cand.placeId, from: cand.from, to: cand.to, isolated: [baseIsolated, isolated], early: [baseEarly, early], travel: [baseTravel, travel] } });
      }
      if (outcome.reasons.length) continue;
      const { trial, data, split, early, travel } = outcome;
      // The choice between accepted moves leaves out the days anchored by a far place (the Normafa loop is 30+ min from every other
      // place by nature), as the early-day check does; otherwise filling such a day could never win (round 4).
      const farAnchored = (p: GeneratedPlannerPlan, day: PlannerDay) => day.stops.some((x) => p.days.every((d) => d === day || d.stops.every((s) => legMidMinutes(s.placeId, x.placeId) >= COHESION_ISOLATED_MINUTES)));
      const isolatedNear = trial.plan.days.reduce((n, d) => (farAnchored(trial.plan, d) ? n : n + d.stops.filter((s) => movable(s) && isolatedIn(d.stops, s.placeId)).length), 0);
      const key = [isolatedNear, split, early, museumDays(trial.plan), travel];
      const better = (a: number[], b: number[]) => { for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return a[k] < b[k]; return false; };
      if (!best || better(key, best.key)) best = { reviewed: { ...trial, data }, key };
    }
    if (!best) {
      if (evaluated < COHESION_PER_ROUND) break;
      continue;
    }
    current = best.reviewed;
    tried = new Set<string>();
  }
  return current;
}

/** A refusal that comes only from the per-day travel rule (not the 90-min day ceiling) of one of the given days. */
function isTravelRuleRefusalOf(reason: string, days: readonly number[]): boolean {
  return days.some((n) => reason.startsWith(`day ${n}: travel +`));
}
/**
 * The whole-trip limits for a long-wait move refused only by the per-day travel rule (local test 2026-11-22). Empty = accepted. The move
 * must remove the long wait (the target day's longest wait under LONG_WAIT_MINUTES), create no new wait of LOST_TIME_MINUTES or more, keep
 * every visit, every restaurant lunch and the schedule clean; each moved day stays within the larger travel allowance (+maxIncrease) and
 * the day ceiling; the trip's travel share follows the travel rule (B1: reported only); the waiting removed (whole trip) is at least
 * twice the travel added (whole trip).
 */
function tripLevelLongWaitRefusals(rules: ReviewRules, base: ReadonlyMap<number, Judged>, judged: ReadonlyMap<number, Judged>, from: number, to: number): string[] {
  const reasons: string[] = [];
  const r = TRAVEL_RULES[rules.travel];
  const target = judged.get(to)!;
  if (target.q.longestWait >= LONG_WAIT_MINUTES) reasons.push(`day ${to}: still a wait of ${target.q.longestWait} min`);
  let visitsBefore = 0, visitsAfter = 0, waitsBefore = 0, waitsAfter = 0, travelBefore = 0, travelAfter = 0;
  for (const [n, j] of judged) {
    const b = base.get(n)!;
    visitsBefore += b.q.visits; visitsAfter += j.q.visits; waitsBefore += b.q.morningGap + b.q.waits; waitsAfter += j.q.morningGap + j.q.waits; travelBefore += b.q.travel; travelAfter += j.q.travel;
    if (j.problems > b.problems) reasons.push(`day ${n}: new schedule problem`);
    if (losesRestaurant(b, j)) reasons.push(`day ${n}: restaurant lunch lost`);
    if (j.q.longestWait >= LOST_TIME_MINUTES && j.q.longestWait > b.q.longestWait) reasons.push(`day ${n}: new wait of ${j.q.longestWait} min`);
    if (n === from || n === to) {
      const ref = r.cumulative ? (rules.baseline?.get(n)?.q ?? b.q) : b.q;
      if (j.q.travel - ref.travel > r.maxIncrease) reasons.push(`day ${n}: travel +${j.q.travel - ref.travel} (more than ${r.maxIncrease})`);
      if (j.q.travel > r.dayCeiling) reasons.push(`day ${n}: day travel ${j.q.travel} (above ${r.dayCeiling})`);
    }
  }
  if (visitsAfter < visitsBefore) reasons.push(`trip visits ${visitsBefore} -> ${visitsAfter}`);
  // The trip's travel share follows the travel rule in force (B / C: at most +2 points; B1: reported only, as everywhere else in B1).
  const shareBefore = tripShare(base), shareAfter = tripShare(judged);
  if (shareAfter - shareBefore > r.tripSharePoints) reasons.push(`trip travel share ${shareBefore.toFixed(1)}% -> ${shareAfter.toFixed(1)}% (more than +${r.tripSharePoints} points)`);
  const recovered = waitsBefore - waitsAfter, added = travelAfter - travelBefore;
  if (recovered < 2 * Math.max(0, added)) reasons.push(`waiting removed ${recovered} < 2 x travel added ${added}`);
  return reasons;
}

/** Tries each candidate move (alone, or swapped with a nearby place of the target day) on the final schedule; keeps the best accepted one. */
function applyMoveCandidates(input: Reviewed, context: DayGeographyRepairContext, build: (plan: GeneratedPlannerPlan, legs: PlannerRouteLeg[][]) => V2Plan, onClock: ReturnType<typeof budapestDayOnClock>, rules: ReviewRules, candidates: readonly { placeId: string; from: number; to: number }[], maxBuilds: number, stage: "move" | "long-wait" = "move"): Reviewed {
  let current = input;
  let builds = 0;
  for (const cand of candidates) {
    const plan = current.plan;
    const from = plan.days.find((d) => d.dayNumber === cand.from)!;
    const to = plan.days.find((d) => d.dayNumber === cand.to)!;
    const moving = from.stops.find((s) => s.placeId === cand.placeId);
    if (!moving) continue;
    const base = judgeAll(current.data);
    const baseTotal = [...base.values()].reduce((s, j) => s + j.q.cost, 0);
    // Swap partners: places of the target day that can go to the first day (open there, not evening), nearest to the first day first.
    const fromRest = from.stops.filter((s) => s.placeId !== cand.placeId);
    const partners = to.stops
      .filter((s) => !isEveningPlace(s.placeId) && (!context.isPlaceEligibleForDay || context.isPlaceEligibleForDay(s.placeId, cand.from)))
      .map((s) => ({ s, near: fromRest.length ? Math.min(...fromRest.map((f) => legMidMinutes(f.placeId, s.placeId))) : 0 }))
      .sort((a, b) => a.near - b.near)
      .slice(0, 3)
      .map((p) => p.s);
    let best: { reviewed: Reviewed; total: number } | null = null;
    for (const partner of [null, ...partners]) {
      if (builds >= maxBuilds) break;
      const newFrom = [...fromRest, ...(partner ? [partner] : [])];
      const newTo = [...to.stops.filter((s) => s !== partner), moving];
      if (newFrom.length < 2 || newTo.length < 2) continue;
      // Never below the owner's minimum of visits (OWNER_MIN_VISITS; 2026-11-22): a day that the balance step filled stays filled.
      const minOf = (stops: readonly { placeId: string; visitMode?: "outside" }[]) =>
        stops.some((s) => s.visitMode !== "outside" && (getBudapestPlannerMetadataById(s.placeId)?.visitDurationMinutes ?? 0) >= OWNER_MIN_VISITS.longVisitMinutes) ? OWNER_MIN_VISITS.longCount : OWNER_MIN_VISITS.count;
      if ((newFrom.length < minOf(newFrom) && newFrom.length < from.stops.length) || (newTo.length < minOf(newTo) && newTo.length < to.stops.length)) continue;
      const fromDay = { ...from, stops: newFrom };
      const toDay = { ...to, stops: newTo };
      const orderFrom = clockOrderProposals(fromDay, context, onClock, newFrom.map((s) => s.placeId), -Infinity, 1)[0];
      const orderTo = clockOrderProposals(toDay, context, onClock, newTo.map((s) => s.placeId), -Infinity, 1)[0];
      if (!orderFrom || !orderTo) continue;
      const changes = new Map([[cand.from, reorder(fromDay, orderFrom)], [cand.to, reorder(toDay, orderTo)]]);
      const trial = withDayStops(plan, changes);
      const data = build(trial.plan, trial.legsByDay);
      builds++;
      const judged = judgeAll(data);
      const total = [...judged.values()].reduce((s, j) => s + j.q.cost, 0);
      const refusals = [...judged].flatMap(([n, j]) =>
        (n === cand.from || n === cand.to ? changedDayRefusals(rules, base.get(n)!, j) : unchangedDayRefusals(rules, base.get(n)!, j, judged, 0)).map((r) => `day ${n}: ${r}`)
      );
      const share = tripShareRefusal(rules, base, judged);
      if (share) refusals.push(share);
      if (baseTotal - total < ORDER_MIN_GAIN) refusals.push(`trip gain ${baseTotal - total} (less than ${ORDER_MIN_GAIN})`);
      // Local test 2026-11-22 (rules.tripLevelLongWaits): a long-wait move refused ONLY by the per-day travel rule of the two days it
      // touches is judged on the whole trip instead, within explicit limits (tripLevelLongWaitRefusals). Any other refusal stands.
      if (stage === "long-wait" && rules.tripLevelLongWaits && refusals.length > 0 && refusals.every((r) => isTravelRuleRefusalOf(r, [cand.from, cand.to]))) {
        const limits = tripLevelLongWaitRefusals(rules, base, judged, cand.from, cand.to);
        const tripNumbers = { shareBefore: +tripShare(base).toFixed(1), shareAfter: +tripShare(judged).toFixed(1), travelBefore: [...base.values()].reduce((s, j) => s + j.q.travel, 0), travelAfter: [...judged.values()].reduce((s, j) => s + j.q.travel, 0), waitsBefore: [...base.values()].reduce((s, j) => s + j.q.morningGap + j.q.waits, 0), waitsAfter: [...judged.values()].reduce((s, j) => s + j.q.morningGap + j.q.waits, 0) };
        rules.report?.({ stage, decision: limits.length ? "rejected" : "accepted", reasons: limits.length ? limits : [`trip level over the per-day rule: ${refusals.join("; ")}`], detail: { place: cand.placeId, from: cand.from, to: cand.to, partner: partner?.placeId ?? null, tripLevel: true, trip: tripNumbers } });
        if (limits.length === 0) refusals.length = 0;
      }
      rules.report?.({ stage, decision: refusals.length ? "rejected" : "accepted", reasons: refusals, detail: { place: cand.placeId, from: cand.from, to: cand.to, partner: partner?.placeId ?? null, days: Object.fromEntries([...judged].map(([n, j]) => [n, { before: brief(base.get(n)!), after: brief(j) }])) } });
      if (refusals.length === 0 && (!best || total < best.total)) best = { reviewed: { ...trial, data }, total };
    }
    if (best) current = best.reviewed;
    if (builds >= maxBuilds) break;
  }
  return current;
}

// ── Areas by date (round 3, TEST-ONLY switch `datedAreas`) ───────────────────────────────────────────────────
const AREA_MAX_DAYS = 4;
const AREA_MAX_ASSIGNMENTS = 6;
const AREA_MAX_BUILT = 3;
/** Round 5: single swaps of one place between two days, tried on the clock for the best AREA_SWAP_ASSIGNMENTS assignments only. */
const AREA_SWAP_ASSIGNMENTS = 2;
const AREA_MAX_SWAPS = 150;
const AREA_STRONG_RELEVANCE = 7;
const AREA_DAY_TRAVEL_CEILING = 90;
const AREA_DAY_VISITS_CEILING = 380;
const AREA_TRIP_SHARE_POINTS = 2;
const AREA_TRIP_IDLE_MORE_AT_MOST = 30;

/**
 * Places dropped only because of the date their area landed on: the same request without dates (one extra generation, made by the
 * pipeline, never recursive) is a SOURCE of candidates, not a replacement. The current dated plan stays a candidate. Each assignment of
 * the undated plan's day groups to the trip's dates (at most AREA_MAX_ASSIGNMENTS, best AREA_MAX_BUILT on the clock built) keeps every
 * place of the current plan (a timetabled or dated place stays, on a day where it is open) and adds back the strong places (relevance
 * >= 7) that the current plan lacks, each on a date where it is open. Each built candidate gets stage 1 (orders). It replaces the current
 * plan only when, against the current plan's final schedule: no schedule problem; every current place kept; on every date no restaurant
 * lunch lost, travel within 90 min or not above that date's current travel, no new wait of 60+ min, visits within 380 min; trip travel
 * share at most +2 points; trip idle at most +30 min. Otherwise the current plan stays and the reasons are reported.
 * Round 5: the best AREA_SWAP_ASSIGNMENTS assignments also get every single swap of one place between two days (both open on their
 * new date, no evening place, at most AREA_MAX_SWAPS), all ranked on the CLOCK (each day's best order, memoized; no build); only the
 * AREA_MAX_BUILT best are built. Among accepted candidates the one with the least idle + known travel wins. Still a test-only switch.
 */
function reviewDatedAreas(currentFinal: Reviewed, input: ReviewInput, rules: ReviewRules, lunchAfterLastStop: boolean): Reviewed {
  const { context, build, undatedPlan, relevance } = input;
  const report = (decision: ReviewReportEntry["decision"], reasons: string[], detail?: Record<string, unknown>) => rules.report?.({ stage: "areas", decision, reasons, detail });
  if (!undatedPlan || !relevance || context.weekdayForDayNumber?.(1) == null) return currentFinal;
  if (input.accommodationAnchored) { report("skipped", ["day 1 follows the accommodation"]); return currentFinal; }
  const dayNumbers = currentFinal.plan.days.map((d) => d.dayNumber);
  if (dayNumbers.length > AREA_MAX_DAYS || undatedPlan.days.length !== dayNumbers.length) { report("skipped", [`${dayNumbers.length} days (areas by date: ${AREA_MAX_DAYS} at most)`]); return currentFinal; }
  const currentStops = new Map(currentFinal.plan.days.flatMap((d) => d.stops.map((s) => [s.placeId, s] as const)));
  const undatedStops = new Map(undatedPlan.days.flatMap((d) => d.stops.map((s) => [s.placeId, s] as const)));
  const restored = [...undatedStops.keys()].filter((id) => !currentStops.has(id) && relevance(id) >= AREA_STRONG_RELEVANCE);
  if (restored.length === 0) { report("skipped", ["no strong place missing from the dated plan"]); return currentFinal; }
  const open = (placeId: string, dayNumber: number) => (!context.isPlaceEligibleForDay || context.isPlaceEligibleForDay(placeId, dayNumber)) && openingOnDay(context, placeId, dayNumber) !== null;
  const nearest = (placeId: string, days: Map<number, string[]>, allowed: (n: number) => boolean) =>
    [...days.entries()].filter(([n]) => allowed(n) && open(placeId, n)).map(([n, ids]) => ({ n, near: ids.length ? Math.min(...ids.map((id) => legMidMinutes(id, placeId))) : 60 })).sort((a, b) => a.near - b.near || a.n - b.n)[0]?.n;
  const onClock = budapestDayOnClock(context, lunchAfterLastStop);
  const wanted = new Set([...currentStops.keys(), ...restored]);
  type Candidate = { days: Map<number, string[]>; moved: string[]; dropped: string[]; clock: number; label: string };
  const candidates: Candidate[] = [];
  // Each day's best order on the clock (every order, evening places last), memoized per date and set of places.
  const dayMemo = new Map<string, { order: string[]; cost: number } | string>();
  const bestDayOnClock = (n: number, ids: string[]): { order: string[]; cost: number } | string => {
    const key = `${n}|${[...ids].sort().join(",")}`;
    const hit = dayMemo.get(key);
    if (hit !== undefined) return hit;
    let result: { order: string[]; cost: number } | string;
    const day = currentFinal.plan.days.find((d) => d.dayNumber === n)!;
    const stops = ids.map((id) => currentStops.get(id) ?? undatedStops.get(id)!);
    const evening = ids.filter((id) => isEveningPlace(id));
    if (ids.length < 2 || ids.length - evening.length > 6) result = `day ${n}: ${ids.length} places`;
    else {
      const outside = new Set(stops.filter((st) => st.visitMode === "outside").map((st) => st.placeId));
      const month = context.monthForDayNumber?.(n) ?? null;
      const asListed = [...ids.filter((id) => !isEveningPlace(id)), ...evening];
      const options = [asListed, ...clockOrderProposals({ ...day, stops }, context, onClock, asListed, -Infinity, 1, Infinity)]
        .map((order) => ({ order, clock: onClock(order, n, outside) }))
        .filter((o) => o.clock.failing.length === 0)
        .map((o) => ({ order: o.order, cost: dayClockQuality(o.clock, month).cost }))
        .sort((x, y) => x.cost - y.cost);
      result = options.length ? options[0] : `day ${n}: no order fits the hours on the clock`;
    }
    dayMemo.set(key, result);
    return result;
  };
  const scoreOnClock = (days: Map<number, string[]>): { days: Map<number, string[]>; clock: number } | string => {
    const ordered = new Map<number, string[]>();
    let clock = 0;
    for (const [n, ids] of days) {
      const r = bestDayOnClock(n, ids);
      if (typeof r === "string") return r;
      ordered.set(n, r.order);
      clock += r.cost;
    }
    return { days: ordered, clock };
  };
  // LIMIT (documented, round 4): permutations come in lexicographic order, so for a 4-day trip the first 6 all keep the undated plan's
  // FIRST day group on day 1 (only days 2-4 are permuted). The search is bounded, not exhaustive: a rejection proves nothing about
  // better distributions.
  for (const assignment of permutations(undatedPlan.days.map((_, i) => i)).slice(0, AREA_MAX_ASSIGNMENTS)) {
    const days = new Map<number, string[]>(dayNumbers.map((n, i) => [n, undatedPlan.days[assignment[i]].stops.map((s) => s.placeId).filter((id) => wanted.has(id))]));
    const moved: string[] = [];
    const dropped: string[] = [];
    let invalid: string | null = null;
    // A place closed on its date: to the nearest open date of the trip; a current place that cannot move makes the assignment invalid.
    for (const [n, ids] of [...days.entries()]) for (const id of [...ids]) {
      if (open(id, n)) continue;
      days.set(n, days.get(n)!.filter((x) => x !== id));
      const to = nearest(id, days, (m) => m !== n);
      if (to !== undefined) { days.get(to)!.push(id); moved.push(`${id} -> day ${to}`); }
      else if (currentStops.has(id)) invalid = `${id} open on no date of the trip`;
      else dropped.push(id);
    }
    // Current places the undated plan does not have (a timetabled or dated place, e.g. the cruise): on the nearest date where open.
    for (const id of currentStops.keys()) {
      if ([...days.values()].some((ids) => ids.includes(id))) continue;
      const to = nearest(id, days, () => true);
      if (to === undefined) { invalid = `${id} open on no date of the trip`; break; }
      days.get(to)!.push(id);
    }
    const label = dayNumbers.map((n) => `day ${n}: ${days.get(n)!.join(", ")}`).join(" | ");
    if (invalid) { report("rejected", [invalid], { assignment: label }); continue; }
    const scored = scoreOnClock(days);
    if (typeof scored === "string") { report("rejected", [scored], { assignment: label }); continue; }
    candidates.push({ days: scored.days, moved, dropped, clock: scored.clock, label });
  }
  // Round 5: one general swap between two days (one place each way, both open on their new date, no evening place), on the clock only,
  // for the best AREA_SWAP_ASSIGNMENTS assignments; at most AREA_MAX_SWAPS swaps. Only the AREA_MAX_BUILT best of everything are built.
  let swapsTried = 0;
  let swapLimitHit = false;
  for (const base of [...candidates].sort((x, y) => x.clock - y.clock).slice(0, AREA_SWAP_ASSIGNMENTS)) {
    const nums = [...base.days.keys()];
    for (let i = 0; i < nums.length && !swapLimitHit; i++) for (let j = i + 1; j < nums.length && !swapLimitHit; j++) {
      for (const x of base.days.get(nums[i])!) for (const y of base.days.get(nums[j])!) {
        if (isEveningPlace(x) || isEveningPlace(y) || !open(x, nums[j]) || !open(y, nums[i])) continue;
        if (swapsTried >= AREA_MAX_SWAPS) { swapLimitHit = true; break; }
        swapsTried++;
        const days = new Map(base.days);
        days.set(nums[i], base.days.get(nums[i])!.map((id) => (id === x ? y : id)));
        days.set(nums[j], base.days.get(nums[j])!.map((id) => (id === y ? x : id)));
        const scored = scoreOnClock(days);
        if (typeof scored === "string") continue;
        candidates.push({ days: scored.days, moved: [...base.moved, `swap ${x} <-> ${y}`], dropped: base.dropped, clock: scored.clock, label: nums.map((n) => `day ${n}: ${scored.days.get(n)!.join(", ")}`).join(" | ") });
      }
      if (swapLimitHit) break;
    }
  }
  report("skipped", [`search: ${candidates.length} candidates on the clock (${swapsTried} swaps${swapLimitHit ? ", swap limit reached" : ""}), ${Math.min(AREA_MAX_BUILT, candidates.length)} built`]);
  candidates.sort((a, b) => a.clock - b.clock);
  if (candidates.length > AREA_MAX_BUILT) report("skipped", [`not built: ${candidates.length - AREA_MAX_BUILT} candidates (the ${AREA_MAX_BUILT} best on the clock were built)`], { nextOnTheClock: candidates.slice(AREA_MAX_BUILT, AREA_MAX_BUILT + 3).map((c) => ({ assignment: c.label, clock: c.clock })) });
  const baseJudged = judgeAll(currentFinal.data);
  const baseIdle = [...baseJudged.values()].reduce((s, j) => s + j.q.idle, 0);
  let best: { reviewed: Reviewed; cost: number } | null = null;
  for (const cand of candidates.slice(0, AREA_MAX_BUILT)) {
    const changes = new Map([...cand.days].map(([n, ids]) => [n, ids.map((id) => currentStops.get(id) ?? undatedStops.get(id)!)]));
    const trial = withDayStops(currentFinal.plan, changes);
    const built: Reviewed = { ...trial, data: build(trial.plan, trial.legsByDay) };
    const reviewed = reviewDayOrders(built, context, build, lunchAfterLastStop, new Set<number>(), rules);
    const judged = judgeAll(reviewed.data);
    const reasons: string[] = [];
    const ids = new Set(reviewed.plan.days.flatMap((d) => d.stops.map((s) => s.placeId)));
    for (const id of currentStops.keys()) if (!ids.has(id)) reasons.push(`current place lost: ${id}`);
    const back = restored.filter((id) => ids.has(id));
    if (back.length === 0) reasons.push("no place restored");
    for (const [n, j] of judged) {
      const b = baseJudged.get(n)!;
      if (j.problems > 0) reasons.push(`day ${n}: schedule problem`);
      if (losesRestaurant(b, j)) reasons.push(`day ${n}: restaurant lunch lost (${b.q.lunch} -> lunch break)`);
      if (j.q.travel > AREA_DAY_TRAVEL_CEILING && j.q.travel > b.q.travel) reasons.push(`day ${n}: travel ${j.q.travel} (above ${AREA_DAY_TRAVEL_CEILING} and above ${b.q.travel} now)`);
      if (j.q.longestWait >= LOST_TIME_MINUTES && j.q.longestWait > b.q.longestWait) reasons.push(`day ${n}: new wait of ${j.q.longestWait} min`);
      if (j.q.visits > AREA_DAY_VISITS_CEILING && j.q.visits > b.q.visits) reasons.push(`day ${n}: ${j.q.visits} min of visits (above ${AREA_DAY_VISITS_CEILING})`);
    }
    const shareBefore = tripShare(baseJudged);
    const shareAfter = tripShare(judged);
    if (shareAfter - shareBefore > AREA_TRIP_SHARE_POINTS) reasons.push(`trip travel share ${shareBefore.toFixed(1)}% -> ${shareAfter.toFixed(1)}%`);
    const idle = [...judged.values()].reduce((s, j) => s + j.q.idle, 0);
    if (idle > baseIdle + AREA_TRIP_IDLE_MORE_AT_MOST) reasons.push(`trip idle ${baseIdle} -> ${idle}`);
    // Among accepted candidates: the least time NOT spent visiting (idle + known travel), equal weight for waiting and moving.
    const cost = [...judged.values()].reduce((s, j) => s + j.q.idle + j.q.travel, 0);
    report(reasons.length ? "rejected" : "accepted", reasons, {
      assignment: cand.label, moved: cand.moved, dropped: cand.dropped, restored: back,
      days: Object.fromEntries([...judged].map(([n, j]) => [n, { before: { ...brief(baseJudged.get(n)!), visits: baseJudged.get(n)!.q.visits }, after: { ...brief(j), visits: j.q.visits } }])),
      trip: { shareBefore: +shareBefore.toFixed(1), shareAfter: +shareAfter.toFixed(1), idleBefore: baseIdle, idleAfter: idle, travelBefore: [...baseJudged.values()].reduce((s, j) => s + j.q.travel, 0), travelAfter: [...judged.values()].reduce((s, j) => s + j.q.travel, 0), idlePlusTravel: cost },
    });
    if (reasons.length === 0 && (!best || cost < best.cost)) best = { reviewed, cost };
  }
  if (!best) report("kept", ["the current dated plan stays"]);
  return best ? best.reviewed : currentFinal;
}

type ReviewInput = Parameters<NonNullable<CityPlannerModule["reviewResolvedPlan"]>>[0];
/** Budapest's review on the final schedule (CityPlannerModule.reviewResolvedPlan): stage 1 orders, then stage 2 moves between days. */
export function budapestReviewResolvedPlan(input: ReviewInput, options: BudapestQualityOptions = BUDAPEST_QUALITY_DEFAULTS): Reviewed {
  const previous = reviewMeasure;
  reviewMeasure = options.qualityMeasure ?? "program";
  try {
    return reviewWithMeasure(input, options);
  } finally {
    reviewMeasure = previous;
  }
}
function reviewWithMeasure(input: ReviewInput, options: BudapestQualityOptions): Reviewed {
  const travel = options.travelRule ?? "A";
  const meals = options.mealCheck ?? "tolerance";
  // Pass 1 is always rule A (+15). B / C only EXTEND it: a second pass on the days that still have lost time, with the larger allowance
  // (and the trip travel share), so they can never accept less than A. Bounded: pass 1 at most 6 + 12 rebuilds, pass 2 the same again.
  // Under a cumulative rule (B1), pass 1 is A counted against the same fixed baseline (A1).
  const baseline = judgeAll(input.data);
  const rulesA: ReviewRules = TRAVEL_RULES[travel].cumulative ? { travel: "A1", meals, report: options.report, baseline } : { travel: "A", meals, report: options.report };
  const rulesX: ReviewRules = { travel, meals, report: options.report && ((e) => options.report!({ ...e, reasons: e.reasons, detail: { ...e.detail, pass: `extension ${travel}` } })), baseline, tripLevelLongWaits: options.tripLevelLongWaits ?? budapestReviewExperimentsEnabled(), lostTimeFromBaseline: options.lostTimeFromBaseline ?? budapestReviewExperimentsEnabled() };
  const locked = new Set<number>(input.accommodationAnchored ? [1] : []);
  let reviewed: Reviewed = { plan: input.plan, legsByDay: input.legsByDay, data: input.data };
  if (options.clockOrder) reviewed = reviewDayOrders(reviewed, input.context, input.build, options.lunchAfterLastStop, locked, rulesA);
  if (options.crossDay) {
    reviewed = reviewDayMoves(reviewed, input.context, input.build, options.lunchAfterLastStop, locked, rulesA);
  }
  if (travel !== "A") {
    if (options.clockOrder) reviewed = reviewDayOrders(reviewed, input.context, input.build, options.lunchAfterLastStop, locked, rulesX, true);
    if (options.crossDay) reviewed = reviewDayMoves(reviewed, input.context, input.build, options.lunchAfterLastStop, locked, rulesX);
  }
  const rules = rulesX;
  if (options.datedAreas) reviewed = reviewDatedAreas(reviewed, input, rules, options.lunchAfterLastStop);
  if (options.longWaits) reviewed = reviewLongWaits(reviewed, input.context, input.build, options.lunchAfterLastStop, locked, rules);
  if (options.cohesion !== false) reviewed = reviewCohesion(reviewed, input.context, input.build, options.lunchAfterLastStop, locked, rules);
  if (options.lunchRestaurants) reviewed = reviewLunchBreaks(reviewed, input.context, input.build, options.lunchAfterLastStop, locked, rules, options.lunchBreakDetourAllowance !== false);
  if (options.cohesion !== false && options.heldOut !== false) reviewed = reviewHeldOutPlaces(reviewed, input.context, input.build, locked, rules);
  // Trips with a year-end holiday date only: the holiday days first (round 3, owner 2026-12-03).
  reviewed = reviewHolidayDays(reviewed, input.context, input.build, locked, rules);
  // Last, after every stage that can move or add a place.
  reviewed = reviewNatureAfterSunset(reviewed, input.context, input.build, rules);
  reviewed = withHolidayIndoorAlternative(reviewed, input.context, input.build);
  // Again after every stage (a move between days changes a day's areas and so its conditional suggestions).
  const cleaned = withoutHolidayUnconfirmedOptional(reviewed, input.context);
  if (cleaned !== reviewed) reviewed = { ...cleaned, data: input.build(cleaned.plan, cleaned.legsByDay) };
  return reviewed;
}

// ── All-outdoor holiday days: a documented indoor alternative (2026-12-03, owner) ─────────────────────────────────────
// An all-outdoor day is not refused for being outdoor, but it is never presented as fit for any weather. On a year-end holiday date, when
// every visit of the day is outdoor, the nearest indoor museum that is open that date by its CONFIRMED hours (the trip's own eligibility:
// a holiday without a source reads as closed) and not already in the trip is offered as an optional rainy-day alternative, within
// INDOOR_ALTERNATIVE_MAX_MINUTES of a visit of the day. None: the day carries the season's outdoor note (budapestSeason.ts) saying so.
// Nothing on the clock changes.
const INDOOR_ALTERNATIVE_MAX_MINUTES = 30;
const INDOOR_ALTERNATIVE_IDS = [...BIG_MUSEUMS, "mfab-gauguin", "house-of-music"];
/** The indoor suggestions of a trip of `days` days: the 8+-day places only in trips that plan with them. */
function indoorAlternativeIds(days: number): string[] {
  return days >= TEN_DAY_FROM_DAYS ? INDOOR_ALTERNATIVE_IDS : INDOOR_ALTERNATIVE_IDS.filter((id) => !TEN_DAY_PLACE_IDS.has(id));
}
function withHolidayIndoorAlternative(input: Reviewed, context: DayGeographyRepairContext, build: (plan: GeneratedPlannerPlan, legs: PlannerRouteLeg[][]) => V2Plan): Reviewed {
  if (context.weekdayForDayNumber?.(1) == null) return input;
  const inTrip = new Set(input.plan.days.flatMap((day) => [...day.stops.map((s) => s.placeId), ...(day.optionalPlaceIds ?? [])]));
  const conflicts = (placeId: string) => BUDAPEST_EXCLUSIVE_GROUPS.some((group) => group.includes(placeId) && group.some((id) => id !== placeId && inTrip.has(id)));
  let days = input.plan.days;
  for (const day of input.plan.days) {
    const iso = context.isoDateForDayNumber?.(day.dayNumber);
    if (!iso || !isYearEndHoliday(iso) || day.stops.length === 0 || day.stops.some((s) => budapestRoof(s.placeId) !== "outdoor")) continue;
    const options = indoorAlternativeIds(input.plan.days.length).filter((id) => !inTrip.has(id) && !conflicts(id) && getBudapestPlannerMetadataById(id) && (!context.isPlaceEligibleForDay || context.isPlaceEligibleForDay(id, day.dayNumber)))
      .map((id) => ({ id, minutes: Math.min(...day.stops.map((s) => legMidMinutes(s.placeId, id))) }))
      .filter((o) => o.minutes <= INDOOR_ALTERNATIVE_MAX_MINUTES)
      .sort((a, b) => a.minutes - b.minutes || a.id.localeCompare(b.id));
    if (options.length === 0) continue;
    const placeId = options[0].id;
    inTrip.add(placeId);
    days = days.map((d) => (d.dayNumber !== day.dayNumber ? d : { ...d, optionalPlaceIds: [...(d.optionalPlaceIds ?? []), placeId], optionalReasons: { ...d.optionalReasons, [placeId]: "rainAlternative" as const } }));
  }
  if (days === input.plan.days) return input;
  const plan = { ...input.plan, days };
  return { plan, legsByDay: input.legsByDay, data: build(plan, input.legsByDay) };
}

// ── Nature after sunset: the final check (2026-12-03, owner) ────────────────────────────────────────────
// A nature walk with no opening hours of its own is never planned to end after the monthly sunset estimate. Normafa already has a
// daylight window as its planning hours; Margaret Island is a park open at all hours, so earlier stages only PREFER daylight for it
// (BUDAPEST_DAYLIGHT "prefers") and could still leave it after dark (measured: 24 Dec, 16:15-17:45). This stage runs after all the others
// and, on every dated day, catches such a visit: it tries the place at each earlier position of the same day (nothing else changes) and
// keeps the order with the fewest schedule problems and then the least travel, only when no new schedule problem appears; when no
// position ends before the estimate, the place leaves the day and becomes a suggestion ("daylight"), never a visit after dark.
const NATURE_NO_DARK_IDS: ReadonlySet<string> = new Set(["margaret-island", "normafa-loop"]);
/** Customer text (2026-12-03), AI-written, not reviewed by the owner. */
const NATURE_DAYLIGHT_REASON_AR = "اختياري: مشي بالطبيعة، والأفضل بضوّ النهار. بهاليوم ما ضل وقت قبل الغروب، فزوره بيوم تاني بكّير.";
function natureLateIds(day: V2Day, sunset: number): string[] {
  return day.stops.filter((stop, i) => NATURE_NO_DARK_IDS.has(stop.id) && (day.timeline?.stops[i]?.endMinutes ?? 0) > sunset).map((stop) => stop.id);
}
function reviewNatureAfterSunset(input: Reviewed, context: DayGeographyRepairContext, build: (plan: GeneratedPlannerPlan, legs: PlannerRouteLeg[][]) => V2Plan, rules: ReviewRules): Reviewed {
  let current = input;
  for (const planDay of input.plan.days) {
    const iso = context.isoDateForDayNumber?.(planDay.dayNumber);
    const sunset = iso ? budapestSunsetEstimate(Number(iso.slice(5, 7))) : null;
    if (sunset === null) continue;
    const dayOf = (data: V2Plan) => data.days.find((d) => d.dayNumber === planDay.dayNumber);
    for (let guard = 0; guard < NATURE_NO_DARK_IDS.size; guard++) {
      const built = dayOf(current.data);
      const late = built ? natureLateIds(built, sunset) : [];
      if (!built || late.length === 0) break;
      const placeId = late[0];
      // The day's order as built (the timing guard may have reordered the plan's stops), so "earlier" means earlier on the clock.
      const planStops = current.plan.days.find((d) => d.dayNumber === planDay.dayNumber)!.stops;
      const builtRank = (id: string) => { const i = built.stops.findIndex((stop) => stop.id === id); return i < 0 ? built.stops.length : i; };
      const stops = [...planStops].sort((a, b) => builtRank(a.placeId) - builtRank(b.placeId));
      const index = stops.findIndex((stop) => stop.placeId === placeId);
      const problemsBefore = scheduleProblems(built).size;
      let best: { reviewed: Reviewed; problems: number; travel: number } | null = null;
      const tried: string[] = [];
      for (let position = 0; position < index; position++) {
        const order = stops.filter((stop) => stop.placeId !== placeId);
        order.splice(position, 0, stops[index]);
        const trial = withDayStops(current.plan, new Map([[planDay.dayNumber, order]]));
        const data = build(trial.plan, trial.legsByDay);
        const after = dayOf(data);
        const at = after?.timeline?.stops[after.stops.findIndex((stop) => stop.id === placeId)];
        if (!after || natureLateIds(after, sunset).includes(placeId)) {
          tried.push(`position ${position}: ${at ? `ends ${at.endMinutes} min` : "not on the day"}`);
          continue;
        }
        const problems = scheduleProblems(after);
        if (problems.size > problemsBefore) {
          tried.push(`position ${position}: schedule problems ${problemsBefore} -> ${problems.size} (${[...problems].join(", ")})`);
          continue;
        }
        const travel = finalDayQuality(after).travel;
        if (!best || problems.size < best.problems || (problems.size === best.problems && travel < best.travel)) best = { reviewed: { ...trial, data }, problems: problems.size, travel };
      }
      if (best) {
        rules.report?.({ stage: "nature-after-sunset", decision: "accepted", day: planDay.dayNumber, reasons: [], detail: { place: placeId, action: "earlier" } });
        current = best.reviewed;
        continue;
      }
      // Round 3 (item 5): to another day of the trip (alone or swapped) before giving the visit up.
      const elsewhere = natureToAnotherDay(current, context, build, planDay.dayNumber, placeId, stops);
      if (elsewhere.reviewed) {
        rules.report?.({ stage: "nature-after-sunset", decision: "accepted", day: planDay.dayNumber, reasons: [...tried, ...elsewhere.tried], detail: { place: placeId, action: elsewhere.label } });
        current = elsewhere.reviewed;
        continue;
      }
      tried.push(...elsewhere.tried);
      // No earlier position and no other day: a suggestion instead of a visit after dark.
      const without = withDayStops(current.plan, new Map([[planDay.dayNumber, stops.filter((stop) => stop.placeId !== placeId)]]));
      const plan = {
        ...without.plan,
        days: without.plan.days.map((day) =>
          day.dayNumber !== planDay.dayNumber ? day : { ...day, optionalPlaceIds: [...(day.optionalPlaceIds ?? []).filter((id) => id !== placeId), placeId], optionalReasons: { ...day.optionalReasons, [placeId]: "daylight" as const } }
        ),
      };
      rules.report?.({ stage: "nature-after-sunset", decision: "accepted", day: planDay.dayNumber, reasons: tried, detail: { place: placeId, action: "suggestion" } });
      current = { plan, legsByDay: without.legsByDay, data: build(plan, without.legsByDay) };
    }
  }
  return current;
}

// ── Day orders on the clock for whole-day changes (2026-12-03, round 3) ───────────────────────────────────────────
// The best order of a set of places for one date, on the clock (no build): every order of the non-evening places (evening places last),
// the HOLIDAY_ORDERS_ON_CLOCK shortest by travel tried; an order is kept only when every place keeps its hours and `accept` holds;
// least clock cost wins. Memoized per date and set of places. Used to screen many candidates before the few best are built.
const HOLIDAY_ORDERS_ON_CLOCK = 8;
type DayStopList = PlannerDay["stops"];
type DayOrderMemo = Map<string, { stops: DayStopList; clock: DayOnClock } | null>;
function bestDayOrderOnClock(context: DayGeographyRepairContext, onClock: ReturnType<typeof budapestDayOnClock>, memo: DayOrderMemo, dayNumber: number, stops: DayStopList, accept: (clock: DayOnClock) => boolean, tag = ""): { stops: DayStopList; clock: DayOnClock } | null {
  const key = `${tag}|${dayNumber}|${stops.map((s) => s.placeId + (s.visitMode === "outside" ? "~outside" : "")).sort().join(",")}`;
  const hit = memo.get(key);
  if (hit !== undefined) return hit;
  const byId = new Map(stops.map((s) => [s.placeId, s]));
  const rest = stops.filter((s) => !isEveningPlace(s.placeId)).map((s) => s.placeId);
  const evening = stops.filter((s) => isEveningPlace(s.placeId)).map((s) => s.placeId);
  const orders = rest.length === 0 || rest.length > 6
    ? [[...rest, ...evening]]
    : permutations(rest).map((order) => ({ order: [...order, ...evening], travel: routeTravel(order) })).sort((a, b) => a.travel - b.travel).slice(0, HOLIDAY_ORDERS_ON_CLOCK).map((o) => o.order);
  const outside = new Set(stops.filter((s) => s.visitMode === "outside").map((s) => s.placeId));
  const month = context.monthForDayNumber?.(dayNumber) ?? null;
  let best: { stops: DayStopList; clock: DayOnClock } | null = null;
  let bestCost = Infinity;
  for (const order of orders) {
    const clock = onClock(order, dayNumber, outside);
    if (clock.failing.length > 0 || !accept(clock)) continue;
    const cost = dayClockQuality(clock, month).cost;
    if (cost < bestCost) { bestCost = cost; best = { stops: order.map((id) => byId.get(id)!), clock }; }
  }
  memo.set(key, best);
  return best;
}
/** No nature walk (NATURE_NO_DARK_IDS) ends after that date's sunset estimate, on the clock. */
function natureInDaylight(context: DayGeographyRepairContext, dayNumber: number): (clock: DayOnClock) => boolean {
  const iso = context.isoDateForDayNumber?.(dayNumber);
  const sunset = iso ? budapestSunsetEstimate(Number(iso.slice(5, 7))) : null;
  return (clock) => sunset === null || clock.windows.every((w) => !NATURE_NO_DARK_IDS.has(w.placeId) || w.end <= sunset);
}
/** A plan day's stops in the order the built day runs them (the timing guard may have reordered the plan's list). */
function stopsInBuiltOrder(day: PlannerDay, built: V2Day | undefined): DayStopList {
  if (!built) return day.stops;
  const rank = (id: string) => { const i = built.stops.findIndex((stop) => stop.id === id); return i < 0 ? built.stops.length : i; };
  return [...day.stops].sort((a, b) => rank(a.placeId) - rank(b.placeId));
}

// ── Nature after sunset: to another day before a suggestion (2026-12-03, owner round 3, item 5) ───────────────────────
// Measured: 12 Dec (all interests, 7-13 Dec) lost Margaret Island to a suggestion and the day ended 13:00. Before the suggestion, the
// walk may go to ANOTHER day of the trip where it ends before that date's sunset: alone (the day keeps its places) or swapped with one
// place of that day that moves to the walk's day. Screened on the clock, the best of each kind built; kept only when on the
// FINAL schedule no day gets a new schedule problem, a nature walk after sunset, a lost restaurant lunch, travel above 90 (or above its
// own), a new wait or late start of 60+ min, or another day newly ending before NATURE_EARLY_END. Among those: fewest short days, then fewest days
// ending before NATURE_EARLY_END (the owner's case: 12 Dec ended 13:00), then the most visit time on the walk's own day, then least
// travel. Besides the walk alone or swapped, the walk's day may be filled: a matching place not in the trip, or a place of another day
// (not an evening place or a nature walk), within NATURE_FILL_MINUTES of what stays. The best NATURE_ELSEWHERE_PER_KIND of each kind
// on the clock are built (the clock cannot see meal transfers). None: the suggestion, as before.
const NATURE_ELSEWHERE_PER_KIND = 4;
const NATURE_EARLY_END = 14 * 60;
const NATURE_FILL_MINUTES = 45;
const NATURE_MAX_TRAVEL = 90;
function natureToAnotherDay(current: Reviewed, context: DayGeographyRepairContext, build: (plan: GeneratedPlannerPlan, legs: PlannerRouteLeg[][]) => V2Plan, from: number, placeId: string, fromStops: DayStopList): { reviewed: Reviewed; label: string; tried: string[] } | { reviewed: null; tried: string[] } {
  const eligible = (id: string, n: number) => !context.isPlaceEligibleForDay || context.isPlaceEligibleForDay(id, n);
  const onClock = budapestDayOnClock(context);
  const memo: DayOrderMemo = new Map();
  const moving = fromStops.find((s) => s.placeId === placeId)!;
  const fromRest = fromStops.filter((s) => s.placeId !== placeId);
  const clockShort = (clock: DayOnClock) => clock.windows.reduce((sum, w) => sum + (w.end - w.start), 0) < HELD_OUT_SHORT_VISITS && clock.programEnd <= HELD_OUT_SHORT_END;
  const clockEarly = (clock: DayOnClock) => Math.max(0, ...clock.windows.map((w) => w.end)) < NATURE_EARLY_END;
  type Candidate = { changes: Map<number, DayStopList>; label: string; kind: "move" | "swap" | "add" | "fill"; short: number; early: number; fromVisits: number; cost: number };
  const candidates: Candidate[] = [];
  const cfg = context.config.dayBuilderConfig;
  const relevance = cfg.placeRelevance ?? (() => 10);
  const inTrip = new Set(current.plan.days.flatMap((d) => d.stops.map((s) => s.placeId)));
  const exclusiveConflict = (id: string) => BUDAPEST_EXCLUSIVE_GROUPS.some((group) => group.includes(id) && group.some((x) => x !== id && inTrip.has(x)));
  const dayStops = new Map(current.plan.days.map((d) => [d.dayNumber, stopsInBuiltOrder(d, current.data.days.find((x) => x.dayNumber === d.dayNumber))]));
  const near = (id: string) => fromRest.length > 0 && Math.min(...fromRest.map((s) => legMidMinutes(s.placeId, id))) <= NATURE_FILL_MINUTES;
  // What may fill the walk's day once the walk leaves it (the owner's case: 12 Dec ended 13:00): a matching place not in the trip, or a
  // place of another day (not an evening place or a nature walk), within NATURE_FILL_MINUTES of what stays.
  const poolFill = context.config.plannerMetadata.map((m) => m.placeId)
    .filter((id) => !inTrip.has(id) && (!cfg.isPlaceRelevant || cfg.isPlaceRelevant(id)) && !HELD_OUT_PLACE_IDS.includes(id) && !exclusiveConflict(id) && !NATURE_NO_DARK_IDS.has(id) && eligible(id, from) && near(id));
  for (const day of current.plan.days) {
    const e = day.dayNumber;
    if (e === from || !eligible(placeId, e) || day.stops.length === 0) continue;
    const eStops = dayStops.get(e)!;
    const options: { label: string; kind: Candidate["kind"]; e: DayStopList; d: DayStopList; k?: { n: number; stops: DayStopList } }[] = [];
    if (fromRest.length > 0) {
      options.push({ label: `to day ${e}`, kind: "move", e: [...eStops, moving], d: fromRest });
      for (const r of poolFill) options.push({ label: `to day ${e}, add ${r}`, kind: "add", e: [...eStops, moving], d: [...fromRest, { placeId: r, score: relevance(r) }] });
      for (const [k, K] of dayStops) {
        if (k === from || K.length < 2) continue;
        for (const p of K) {
          if (isEveningPlace(p.placeId) || NATURE_NO_DARK_IDS.has(p.placeId) || !eligible(p.placeId, from) || !near(p.placeId)) continue;
          if (k === e) options.push({ label: `to day ${e}, ${p.placeId} from it`, kind: "fill", e: [...eStops.filter((s) => s !== p), moving], d: [...fromRest, p] });
          else options.push({ label: `to day ${e}, ${p.placeId} from day ${k}`, kind: "fill", e: [...eStops, moving], d: [...fromRest, p], k: { n: k, stops: K.filter((s) => s !== p) } });
        }
      }
    }
    for (const q of eStops) {
      if (isEveningPlace(q.placeId) || NATURE_NO_DARK_IDS.has(q.placeId) || !eligible(q.placeId, from) || eStops.length < 2) continue;
      options.push({ label: `swap with ${q.placeId} (day ${e})`, kind: "swap", e: [...eStops.filter((s) => s !== q), moving], d: [...fromRest, q] });
    }
    for (const o of options) {
      const eBest = bestDayOrderOnClock(context, onClock, memo, e, o.e, natureInDaylight(context, e));
      const dBest = bestDayOrderOnClock(context, onClock, memo, from, o.d, natureInDaylight(context, from));
      const kBest = o.k ? bestDayOrderOnClock(context, onClock, memo, o.k.n, o.k.stops, natureInDaylight(context, o.k.n)) : null;
      if (!eBest || !dBest || (o.k && !kBest)) continue;
      const month = (n: number) => context.monthForDayNumber?.(n) ?? null;
      const days = [{ n: e, b: eBest }, { n: from, b: dBest }, ...(o.k && kBest ? [{ n: o.k.n, b: kBest }] : [])];
      candidates.push({ changes: new Map(days.map((d) => [d.n, d.b.stops])), label: o.label, kind: o.kind, fromVisits: dBest.clock.windows.reduce((s, w) => s + (w.end - w.start), 0), short: days.filter((d) => clockShort(d.b.clock)).length, early: days.filter((d) => clockEarly(d.b.clock)).length, cost: days.reduce((s, d) => s + dayClockQuality(d.b.clock, month(d.n)).cost, 0) });
    }
  }
  candidates.sort((a, b) => a.short - b.short || a.early - b.early || b.fromVisits - a.fromVisits || a.cost - b.cost);
  const base = judgeAll(current.data);
  const tried: string[] = [];
  let best: { reviewed: Reviewed; label: string; short: number; early: number; fromVisits: number; travel: number } | null = null;
  // The best of each kind on the clock (plain move, swap, a place added to the walk's day, a place of another day moved to it), so one
  // kind never crowds out another: the clock cannot see meal transfers, and many swaps fail on the final schedule for the same reason.
  const toBuild = (["move", "swap", "add", "fill"] as const).flatMap((kind) => candidates.filter((c) => c.kind === kind).slice(0, kind === "move" ? 1 : NATURE_ELSEWHERE_PER_KIND));
  for (const cand of toBuild) {
    const trial = withDayStops(current.plan, cand.changes);
    const data = build(trial.plan, trial.legsByDay);
    const judged = judgeAll(data);
    const reasons: string[] = [];
    let short = 0;
    let early = 0;
    let travel = 0;
    const fromVisits = judged.get(from)?.q.visits ?? 0;
    for (const [n, j] of judged) {
      const b = base.get(n)!;
      const iso = context.isoDateForDayNumber?.(n);
      const sunset = iso ? budapestSunsetEstimate(Number(iso.slice(5, 7))) : null;
      if (j.problems > b.problems) reasons.push(`day ${n}: schedule problem`);
      if (sunset !== null && natureLateIds(j.day, sunset).length > 0) reasons.push(`day ${n}: nature after sunset`);
      if (losesRestaurant(b, j)) reasons.push(`day ${n}: restaurant lunch lost`);
      if (j.q.travel > NATURE_MAX_TRAVEL && j.q.travel > b.q.travel) reasons.push(`day ${n}: travel ${j.q.travel}`);
      if (j.q.longestWait >= LOST_TIME_MINUTES && j.q.longestWait > b.q.longestWait) reasons.push(`day ${n}: new wait ${j.q.longestWait} min`);
      if (j.q.morningGap >= LOST_TIME_MINUTES && j.q.morningGap > b.q.morningGap) reasons.push(`day ${n}: starts ${j.q.morningGap} min after 09:00`);
      if (j.q.stops > 0 && j.q.visits < HELD_OUT_SHORT_VISITS && j.q.visitsEnd <= HELD_OUT_SHORT_END) short++;
      if (j.q.stops > 0 && j.q.visitsEnd < NATURE_EARLY_END) { early++; if (n !== from && b.q.visitsEnd >= NATURE_EARLY_END) reasons.push(`day ${n}: now ends ${Math.floor(j.q.visitsEnd / 60)}:${String(j.q.visitsEnd % 60).padStart(2, "0")}`); }
      travel += j.q.travel;
    }
    if (!data.days.find((d) => d.dayNumber !== from && d.stops.some((s) => s.id === placeId))) reasons.push("the walk did not stay on the other day");
    tried.push(`${cand.label}: ${reasons.length ? reasons.join("; ") : "valid"}`);
    const better = !best || short < best.short || (short === best.short && (early < best.early || (early === best.early && (fromVisits > best.fromVisits || (fromVisits === best.fromVisits && travel < best.travel)))));
    if (reasons.length === 0 && better) best = { reviewed: { ...trial, data }, label: cand.label, short, early, fromVisits, travel };
  }
  return best ? { reviewed: best.reviewed, label: best.label, tried } : { reviewed: null, tried };
}

// ── Holiday days first (2026-12-03, owner round 3, items 1-3) ─────────────────────────────────────────────────────
// On the five year-end holiday dates few places are open by confirmed hours, and the engine assigns places to days without knowing it
// (measured, mix 28 Dec-3 Jan: the gallery went to 29 Dec, open that day anyway, and 1 Jan was left with outdoor places only). Places are
// distributed by the shared day builder (Prague and Barcelona use it too), so this stage REASSIGNS after the fact, for trips that contain
// a holiday date only: every holiday day is judged by the owner's bar (holidayDayFails, the same as the acceptance check), and bounded
// changes are tried: a matching place not in the trip added to a holiday day; a place of another day moved to it (alone, swapped with
// one of the holiday day's places, or with a matching nearby place added to the donor day in its place); two whole days exchanged (a
// holiday date takes a day whose area is around what is open, e.g. a Christmas market and its square), optionally with one place added;
// within the Fine Arts building, the open exhibition instead of the closed collections. No place is repeated, the request's relevance
// holds for every added place, and every place keeps its hours. All candidates are scored on the clock (a market visit stands for its
// stalls); the HOLIDAY_BUILDS_PER_ROUND best are built and judged on the final schedule. One is kept only when the holiday days get
// better (more days passing, else fewer failures) and on every day: no new schedule problem; a passing holiday day still passes; an
// ordinary day does not become short or empty, keeps its restaurant lunch, gets no travel above 90 (or above its own), no new wait of
// 60+ min, no new late start (first visit 60+ min after 09:00) and does not newly end before NATURE_EARLY_END (14:00) or
// lose visit time below HOLIDAY_ACTIVITY_MINUTES (the holiday bar: a donor day stays a full day); no new day with two big museums. Up to HOLIDAY_ROUNDS rounds; nothing is forced: what still fails is reported as it is.
const HOLIDAY_ROUNDS = 6;
// Up to 10 days (2026-12-03): in a trip of TEN_DAY_FROM_DAYS+ days EVERY day is judged by this same bar (it is the bar the check before
// payment applies to those trips, budapestPlanAcceptance.ts), with more rounds. Shorter trips: holiday days only, as before.
const LONG_TRIP_REVIEW_ROUNDS = 10;
const HOLIDAY_BUILDS_PER_ROUND = 4;
const HOLIDAY_ACTIVITY_MINUTES = 180;
const HOLIDAY_WORTH_MINUTES = 45;
const HOLIDAY_LONG_MINUTES = 120;
const HOLIDAY_WORTH_RELEVANCE = 5;
const HOLIDAY_MAX_TRAVEL = 90;
const HOLIDAY_AFTER_DARK_MINUTES = 30;
const HOLIDAY_COMPENSATION_MINUTES = 25;
const HOLIDAY_COMPENSATIONS = 3;
const HOLIDAY_MARKET_GROUP_MINUTES = 15;
const HOLIDAY_RESTAURANT_NEAR_MINUTES = 20;
const CHRISTMAS_MARKET_IDS: ReadonlySet<string> = new Set(["advent-bazilika", "vorosmarty-xmas"]);
const TWO_MUSEUM_IDS: ReadonlySet<string> = new Set([...BIG_MUSEUMS, "mfab-gauguin"]);
type HolidayDayInput = { dayNumber: number; iso: string | null; visits: { placeId: string; start: number; end: number }[]; food: boolean; problems: number; travel: number };
/** The owner's holiday-day bar (acceptance A, B, C, D, F, H, I); E and G hold by construction (eligibility, no repetition). */
function holidayDayFails(context: DayGeographyRepairContext, input: HolidayDayInput, relevance: (placeId: string) => number, inTrip: ReadonlySet<string>): string[] {
  const fails: string[] = [];
  if (input.visits.length === 0) return ["no visit"];
  const minutes = input.visits.reduce((sum, v) => sum + (v.end - v.start), 0);
  if (minutes < HOLIDAY_ACTIVITY_MINUTES) fails.push(`activities ${minutes} min`);
  const worth = input.visits.filter((v) => v.end - v.start >= HOLIDAY_WORTH_MINUTES && relevance(v.placeId) >= HOLIDAY_WORTH_RELEVANCE).length;
  const long = input.visits.filter((v) => v.end - v.start >= HOLIDAY_LONG_MINUTES && relevance(v.placeId) >= HOLIDAY_WORTH_RELEVANCE).length;
  if (worth < 2 && long < 1) fails.push("not worthwhile");
  if (!input.food) fails.push("no documented meal");
  if (input.visits.every((v) => budapestRoof(v.placeId) === "outdoor")) {
    const areas = new Set(input.visits.map((v) => getBudapestPlannerMetadataById(v.placeId)?.cluster));
    if (!(input.visits.length >= 3 || (input.visits.length >= 2 && areas.size >= 2))) fails.push("all outdoor, too little");
    // The indoor alternative is a holiday-date rule (withHolidayIndoorAlternative); other days of a long trip get the outdoor notice.
    if (input.iso && isYearEndHoliday(input.iso) && !holidayIndoorAlternative(context, input.dayNumber, input.visits.map((v) => v.placeId), inTrip)) fails.push("all outdoor, no indoor alternative");
  }
  if (input.problems > 0) fails.push("timing");
  // Without dates there is no sunset to judge against (the check before payment judges daylight on dated plans only, criterion H).
  const sunset = input.iso ? budapestSunsetEstimate(Number(input.iso.slice(5, 7))) : null;
  if (input.visits.some((v) => NATURE_NO_DARK_IDS.has(v.placeId) && sunset !== null && v.end > sunset)) fails.push("nature after sunset");
  else if (sunset !== null && input.visits.reduce((sum, v) => sum + (DAYLIGHT_PLACES.has(v.placeId) ? Math.max(0, v.end - sunset) : 0), 0) > HOLIDAY_AFTER_DARK_MINUTES) fails.push("outdoor after dark");
  if (input.travel > HOLIDAY_MAX_TRAVEL) fails.push(`travel ${input.travel}`);
  return fails;
}
/** The indoor suggestion withHolidayIndoorAlternative would offer that day, if any (same selection). */
function holidayIndoorAlternative(context: DayGeographyRepairContext, dayNumber: number, ids: readonly string[], inTrip: ReadonlySet<string>): string | null {
  const conflicts = (placeId: string) => BUDAPEST_EXCLUSIVE_GROUPS.some((group) => group.includes(placeId) && group.some((id) => id !== placeId && inTrip.has(id)));
  const options = indoorAlternativeIds(context.plan.days.length).filter((id) => !inTrip.has(id) && !conflicts(id) && getBudapestPlannerMetadataById(id) && (!context.isPlaceEligibleForDay || context.isPlaceEligibleForDay(id, dayNumber)))
    .map((id) => ({ id, minutes: Math.min(...ids.map((s) => legMidMinutes(s, id))) }))
    .filter((o) => o.minutes <= INDOOR_ALTERNATIVE_MAX_MINUTES)
    .sort((a, b) => a.minutes - b.minutes || a.id.localeCompare(b.id));
  return options[0]?.id ?? null;
}
type HolidayFacts = { holiday: boolean; fails: string[]; weak: boolean; problems: number; travel: number; museums: boolean; minutes: number; end: number };
function holidayObjective(facts: ReadonlyMap<number, HolidayFacts>): number[] {
  const all = [...facts.values()];
  const holidays = all.filter((f) => f.holiday);
  // Holiday days passing, their failures, short ordinary days, schedule problems, then the holiday days' own travel (a compact day, e.g.
  // a market with the places around it, beats going back and forth), then the trip's travel.
  return [-holidays.filter((f) => f.fails.length === 0).length, holidays.reduce((s, f) => s + f.fails.length, 0), all.filter((f) => f.weak).length, all.reduce((s, f) => s + f.problems, 0), holidays.reduce((s, f) => s + f.travel, 0), all.reduce((s, f) => s + f.travel, 0)];
}
const lexLess = (a: readonly number[], b: readonly number[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]; return false; };
function reviewHolidayDays(input: Reviewed, context: DayGeographyRepairContext, build: (plan: GeneratedPlannerPlan, legs: PlannerRouteLeg[][]) => V2Plan, lockedDays: ReadonlySet<number>, rules: ReviewRules): Reviewed {
  const isoOf = (n: number) => context.isoDateForDayNumber?.(n) ?? null;
  const longTrip = input.plan.days.length >= TEN_DAY_FROM_DAYS;
  // The days judged ("holiday" below): the year-end holiday days; in a long trip, every day.
  const holidayNumbers = new Set(input.plan.days.map((d) => d.dayNumber).filter((n) => { if (longTrip) return true; const iso = isoOf(n); return !!iso && isYearEndHoliday(iso); }));
  if (holidayNumbers.size === 0) return input;
  // Long trips: the restaurants serving LUNCH on each day of the plan under review (one restaurant, one lunch per trip).
  let lunchTaken = new Map<string, number>();
  const tripLunchIds = LUNCH_RESTAURANT_IDS.filter((id) => longTrip || !TEN_DAY_FOOD_IDS.has(id));
  const cfg = context.config.dayBuilderConfig;
  const relevance = cfg.placeRelevance ?? (() => 10);
  const relevant = (id: string) => !cfg.isPlaceRelevant || cfg.isPlaceRelevant(id);
  // A dated-only place never enters a day without a date (long trips without dates are reviewed here too since 2026-12-03).
  const eligible = (id: string, n: number) => (isoOf(n) !== null || !BUDAPEST_DATED_ONLY_PLACE_IDS.includes(id)) && (!context.isPlaceEligibleForDay || context.isPlaceEligibleForDay(id, n));
  const onClock = budapestDayOnClock(context);
  const memo: DayOrderMemo = new Map();
  const metadataIds = context.config.plannerMetadata.map((m) => m.placeId);
  const stopOf = (placeId: string) => ({ placeId, score: relevance(placeId) });
  const exclusiveConflict = (placeId: string, ids: ReadonlySet<string>) => BUDAPEST_EXCLUSIVE_GROUPS.some((group) => group.includes(placeId) && group.some((id) => id !== placeId && ids.has(id)));
  const twoMuseums = (ids: readonly string[]) => ids.filter((id) => TWO_MUSEUM_IDS.has(id)).length >= 2;
  const weakOf = (visits: number, end: number, stops: number) => stops === 0 || (visits < HELD_OUT_SHORT_VISITS && end <= HELD_OUT_SHORT_END);
  // The stalls are the lunch only when the lunch comes right AFTER the market visit: the meal is judged from the stop before it, and
  // an area not linked to the market's (measured: City Park before Vörösmarty) turns the stalls into an optional dinner.
  const marketLunch = (clock: DayOnClock, ids: readonly string[]) => {
    const i = ids.findIndex((id) => CHRISTMAS_MARKET_IDS.has(id));
    return i >= 0 && clock.lunchAfterIndex === i;
  };
  // A restaurant with published hours that date (BUDAPEST_SEASON_RESTAURANTS, e.g. Posner on 25-26 Dec) near the stop before lunch:
  // on the clock it stands for the meal the builder would plan there (the built day is judged on its real meal). Event food stalls
  // (VarázsLiget) are not planning food (planningFood below): they never move a visit between days.
  const restaurantLunch = (n: number, clock: DayOnClock, ids: readonly string[]) => {
    const iso = isoOf(n);
    const before = clock.lunchAfterIndex === null ? null : ids[clock.lunchAfterIndex];
    if (!!iso && !!before && BUDAPEST_SEASON_RESTAURANTS.some((r) => !r.stalls && r.byDate[iso] && legMidMinutes(before, r.id) <= HOLIDAY_RESTAURANT_NEAR_MINUTES)) return true;
    // Long trips: any lunch restaurant of the trip near the stop before lunch, open that day, not the lunch of another day.
    return longTrip && !!before && tripLunchIds.some((r) => (lunchTaken.get(r) ?? n) === n && eligible(r, n) && legMidMinutes(before, r) <= HOLIDAY_RESTAURANT_NEAR_MINUTES);
  };
  const orderFor = (n: number, stops: DayStopList) => {
    const daylight = natureInDaylight(context, n);
    if (holidayNumbers.has(n) && stops.some((s) => CHRISTMAS_MARKET_IDS.has(s.placeId))) {
      const withLunch = bestDayOrderOnClock(context, onClock, memo, n, stops, (clock) => daylight(clock) && marketLunch(clock, clock.windows.map((w) => w.placeId)), "market-lunch");
      if (withLunch) return withLunch;
    }
    return bestDayOrderOnClock(context, onClock, memo, n, stops, daylight);
  };
  const clockFacts = (n: number, clock: DayOnClock, ids: readonly string[], inTrip: ReadonlySet<string>): HolidayFacts => {
    const visits = clock.windows.map((w) => ({ placeId: w.placeId, start: w.start, end: w.end }));
    const travel = Math.round(routeTravel(ids));
    const minutes = visits.reduce((s, v) => s + (v.end - v.start), 0);
    const holiday = holidayNumbers.has(n);
    const fails = holiday ? holidayDayFails(context, { dayNumber: n, iso: isoOf(n), visits, food: marketLunch(clock, ids) || restaurantLunch(n, clock, ids), problems: clock.failing.length, travel }, relevance, inTrip) : [];
    // The day's end with its evening places too (as the built measure's visitsEnd): a day with an afternoon cruise is not short.
    const end = Math.max(0, ...clock.windows.map((w) => w.end));
    return { holiday, fails, weak: !holiday && weakOf(minutes, end, ids.length), problems: clock.failing.length, travel, museums: twoMuseums(ids), minutes, end };
  };
  const builtFacts = (data: V2Plan): Map<number, HolidayFacts & { j: Judged }> => {
    const inTrip = new Set(data.days.flatMap((d) => d.stops.map((s) => s.id)));
    const judged = judgeAll(data);
    return new Map(data.days.map((day) => {
      const j = judged.get(day.dayNumber)!;
      const visits = (day.timeline?.stops ?? []).map((s) => ({ placeId: s.placeId, start: s.startMinutes, end: s.endMinutes }));
      const holiday = holidayNumbers.has(day.dayNumber);
      const food = (day.timeline?.meals ?? []).some((m) => !m.optional && m.placeId !== LUNCH_BREAK_ID);
      const fails = holiday ? holidayDayFails(context, { dayNumber: day.dayNumber, iso: isoOf(day.dayNumber), visits, food, problems: j.problems, travel: j.q.travel }, relevance, inTrip) : [];
      return [day.dayNumber, { holiday, fails, weak: !holiday && weakOf(j.q.visits, j.q.visitsEnd, j.q.stops), problems: j.problems, travel: j.q.travel, museums: twoMuseums(day.stops.map((s) => s.id)), minutes: j.q.visits, end: j.q.visitsEnd, j }];
    }));
  };
  let current = input;
  for (let round = 0; round < (longTrip ? LONG_TRIP_REVIEW_ROUNDS : HOLIDAY_ROUNDS); round++) {
    if (longTrip) lunchTaken = new Map(current.data.days.flatMap((d) => (d.timeline?.meals ?? []).filter((m) => m.mealType === "lunch" && !m.optional).map((m) => [m.placeId, d.dayNumber] as const)));
    const base = builtFacts(current.data);
    if ([...base.values()].every((f) => !f.holiday || f.fails.length === 0)) break;
    const baseObjective = holidayObjective(base);
    const plan = current.plan;
    const inTrip = new Set(plan.days.flatMap((d) => d.stops.map((s) => s.placeId)));
    const dayStops = new Map(plan.days.map((d) => [d.dayNumber, stopsInBuiltOrder(d, current.data.days.find((x) => x.dayNumber === d.dayNumber))]));
    const baseClock = new Map([...dayStops].map(([n, stops]) => {
      const ids = stops.map((s) => s.placeId);
      const clock = onClock(ids, n, new Set(stops.filter((s) => s.visitMode === "outside").map((s) => s.placeId)));
      return [n, clockFacts(n, clock, ids, inTrip)] as const;
    }));
    const baseClockObjective = holidayObjective(baseClock);
    const pool = metadataIds.filter((id) => !inTrip.has(id) && relevant(id) && !(longTrip ? HELD_OUT_FROM_TEN_DAYS : HELD_OUT_PLACE_IDS).includes(id) && !exclusiveConflict(id, inTrip));
    const open = (n: number) => !lockedDays.has(n);
    const candidates: { changes: Map<number, DayStopList>; label: string }[] = [];
    const nearest = (ids: readonly string[], n: number, without: ReadonlySet<string> = new Set()) =>
      pool.filter((r) => !without.has(r) && eligible(r, n)).map((r) => ({ r, m: ids.length ? Math.min(...ids.map((id) => legMidMinutes(id, r))) : 60 })).filter((o) => o.m <= HOLIDAY_COMPENSATION_MINUTES).sort((a, b) => a.m - b.m).slice(0, HOLIDAY_COMPENSATIONS).map((o) => o.r);
    for (const h of holidayNumbers) {
      if (!open(h) || base.get(h)!.fails.length === 0) continue;
      const H = dayStops.get(h)!;
      for (const r of pool) if (eligible(r, h)) candidates.push({ changes: new Map([[h, [...H, stopOf(r)]]]), label: `add ${r} to day ${h}` });
      for (const [a, A] of dayStops) {
        if (a === h || !open(a)) continue;
        for (const p of A) {
          if (!eligible(p.placeId, h)) continue;
          const aRest = A.filter((s) => s !== p);
          if (aRest.length > 0) {
            candidates.push({ changes: new Map([[a, aRest], [h, [...H, p]]]), label: `move ${p.placeId} day ${a} -> ${h}` });
            for (const r of nearest(aRest.map((s) => s.placeId), a)) candidates.push({ changes: new Map([[a, [...aRest, stopOf(r)]], [h, [...H, p]]]), label: `move ${p.placeId} day ${a} -> ${h}, add ${r} to day ${a}` });
          }
          for (const q of H) if (eligible(q.placeId, a)) candidates.push({ changes: new Map([[a, [...aRest, q]], [h, [...H.filter((s) => s !== q), p]]]), label: `swap ${p.placeId} (day ${a}) <-> ${q.placeId} (day ${h})` });
        }
        if (A.every((s) => eligible(s.placeId, h)) && H.every((s) => eligible(s.placeId, a))) {
          candidates.push({ changes: new Map([[a, H], [h, A]]), label: `exchange days ${a} <-> ${h}` });
          for (const r of nearest(A.map((s) => s.placeId), h)) candidates.push({ changes: new Map([[a, H], [h, [...A, stopOf(r)]]]), label: `exchange days ${a} <-> ${h}, add ${r} to day ${h}` });
        }
      }
      // Item 3: a group around a Christmas market rather than the market forced into a far day. The holiday day keeps its long visits
      // and its places in areas linked to the market's; it takes the market and 1-3 places within HOLIDAY_MARKET_GROUP_MINUTES of it
      // (from other days, or matching places not in the trip); its other short places go to the donor days (or another day where open
      // and linked). Nothing leaves the trip; a candidate that cannot place everything is not tried.
      for (const m of CHRISTMAS_MARKET_IDS) {
        if (inTrip.has(m) || !relevant(m) || !eligible(m, h)) continue;
        const mCluster = getBudapestPlannerMetadataById(m)?.cluster ?? "";
        const linkedToMarket = (id: string) => { const c = getBudapestPlannerMetadataById(id)?.cluster ?? ""; return c === mCluster || ["strong", "medium"].includes(BUDAPEST_CLUSTER_COMPATIBILITY[mCluster]?.[c] ?? ""); };
        const keep = H.filter((s) => linkedToMarket(s.placeId) || stopMinutes(s) >= HOLIDAY_LONG_MINUTES);
        const far = H.filter((s) => !keep.includes(s));
        const near = [
          ...[...dayStops].filter(([a]) => a !== h && open(a)).flatMap(([a, stops]) => stops.map((s) => ({ stop: s, from: a as number | null }))),
          ...pool.filter((r) => r !== m && !CHRISTMAS_MARKET_IDS.has(r)).map((r) => ({ stop: stopOf(r) as DayStopList[number], from: null as number | null })),
        ]
          .filter((x) => !isEveningPlace(x.stop.placeId) && eligible(x.stop.placeId, h) && legMidMinutes(m, x.stop.placeId) <= HOLIDAY_MARKET_GROUP_MINUTES)
          .sort((x, y) => legMidMinutes(m, x.stop.placeId) - legMidMinutes(m, y.stop.placeId));
        for (let k = 1; k <= Math.min(3, near.length); k++) {
          const group = near.slice(0, k);
          const changes = new Map<number, DayStopList>([[h, [...keep, stopOf(m), ...group.map((g) => g.stop)]]]);
          for (const g of group) if (g.from !== null) changes.set(g.from, (changes.get(g.from) ?? dayStops.get(g.from)!).filter((s) => s.placeId !== g.stop.placeId));
          let placed = true;
          for (const s of far) {
            // The closest day (by its nearest place) where it is open, within HOLIDAY_COMPENSATION_MINUTES.
            const to = [...dayStops.keys()]
              .filter((a) => a !== h && open(a) && eligible(s.placeId, a))
              .map((a) => ({ a, m: Math.min(...(changes.get(a) ?? dayStops.get(a)!).map((x) => legMidMinutes(x.placeId, s.placeId))) }))
              .filter((o) => o.m <= HOLIDAY_COMPENSATION_MINUTES)
              .sort((x, y) => x.m - y.m)[0]?.a;
            if (to === undefined) { placed = false; break; }
            changes.set(to, [...(changes.get(to) ?? dayStops.get(to)!), s]);
          }
          if (!placed || [...changes.values()].some((stops) => stops.length === 0)) continue;
          candidates.push({ changes, label: `${m} with ${group.map((g) => `${g.stop.placeId}${g.from !== null ? ` (day ${g.from})` : " (new)"}`).join(", ")} on day ${h}${far.length ? `; ${far.map((s) => s.placeId).join(", ")} to the closest day` : ""}` });
        }
      }
      // One building, one visit (Fine Arts): the open exhibition on the holiday instead of the collections on another day.
      for (const group of BUDAPEST_EXCLUSIVE_GROUPS) for (const p of group) for (const r of group) {
        if (p === r || !inTrip.has(p) || inTrip.has(r) || !relevant(r) || !eligible(r, h)) continue;
        const a = [...dayStops].find(([, stops]) => stops.some((s) => s.placeId === p))?.[0];
        if (a === undefined || !open(a)) continue;
        if (a === h) { candidates.push({ changes: new Map([[h, [...H.filter((s) => s.placeId !== p), stopOf(r)]]]), label: `${r} instead of ${p} on day ${h}` }); continue; }
        const aRest = dayStops.get(a)!.filter((s) => s.placeId !== p);
        if (aRest.length > 0) candidates.push({ changes: new Map([[a, aRest], [h, [...H, stopOf(r)]]]), label: `${r} on day ${h} instead of ${p} on day ${a}` });
        for (const r2 of nearest(aRest.map((s) => s.placeId), a, new Set([r]))) candidates.push({ changes: new Map([[a, [...aRest, stopOf(r2)]], [h, [...H, stopOf(r)]]]), label: `${r} on day ${h} instead of ${p} on day ${a}, add ${r2} to day ${a}` });
      }
    }
    // On the clock: each changed day in its best order (no nature walk after sunset); the trip's other days as they are.
    const scored: { changes: Map<number, DayStopList>; label: string; objective: number[] }[] = [];
    for (const cand of candidates) {
      const ids = new Set([...dayStops].flatMap(([n, stops]) => (cand.changes.get(n) ?? stops).map((s) => s.placeId)));
      if (BUDAPEST_EXCLUSIVE_GROUPS.some((group) => group.filter((id) => ids.has(id)).length > 1)) continue;
      const facts = new Map(baseClock);
      const ordered = new Map<number, DayStopList>();
      let ok = true;
      for (const [n, stops] of cand.changes) {
        const best = orderFor(n, stops);
        if (!best) { ok = false; break; }
        ordered.set(n, best.stops);
        facts.set(n, clockFacts(n, best.clock, best.stops.map((s) => s.placeId), ids));
      }
      if (!ok) continue;
      // Screen: no ordinary day newly short on the clock, no passing holiday day failing, no new two-museum day, and a gain.
      // The ordinary-day floor of the built check, on the clock too (so candidates it would refuse do not take the build slots).
      const belowFloor = (f: HolidayFacts, b: HolidayFacts) => !f.holiday && ((f.minutes < HOLIDAY_ACTIVITY_MINUTES && f.minutes < b.minutes) || (f.end < NATURE_EARLY_END && b.end >= NATURE_EARLY_END));
      if ([...facts].some(([n, f]) => belowFloor(f, baseClock.get(n)!) || (f.weak && !baseClock.get(n)!.weak) || (f.museums && !baseClock.get(n)!.museums) || (f.holiday && f.fails.length > 0 && baseClock.get(n)!.fails.length === 0))) continue;
      const objective = holidayObjective(facts);
      if (lexLess(objective, baseClockObjective)) scored.push({ changes: ordered, label: cand.label, objective });
    }
    scored.sort((a, b) => (lexLess(a.objective, b.objective) ? -1 : lexLess(b.objective, a.objective) ? 1 : 0));
    let best: { reviewed: Reviewed; objective: number[]; label: string } | null = null;
    for (const cand of scored.slice(0, HOLIDAY_BUILDS_PER_ROUND)) {
      const trial = withDayStops(plan, cand.changes);
      const data = build(trial.plan, trial.legsByDay);
      const after = builtFacts(data);
      const reasons: string[] = [];
      for (const [n, f] of after) {
        const b = base.get(n)!;
        if (f.problems > b.problems) reasons.push(`day ${n}: schedule problem`);
        if (f.museums && !b.museums) reasons.push(`day ${n}: two big museums`);
        if (f.holiday) {
          if (b.fails.length === 0 && f.fails.length > 0) reasons.push(`day ${n}: holiday day no longer passes (${f.fails.join(", ")})`);
          // Long trips (every day judged): a change never adds a single wait of LOST_TIME_MINUTES+ (criterion J of the check).
          if (longTrip && f.j.q.longestWait >= LOST_TIME_MINUTES && f.j.q.longestWait > b.j.q.longestWait) reasons.push(`day ${n}: new wait ${f.j.q.longestWait} min`);
        } else {
          if (f.weak && !b.weak) reasons.push(`day ${n}: becomes short`);
          if (losesRestaurant(b.j, f.j)) reasons.push(`day ${n}: restaurant lunch lost`);
          if (f.travel > HOLIDAY_MAX_TRAVEL && f.travel > b.travel) reasons.push(`day ${n}: travel ${f.travel}`);
          if (f.j.q.longestWait >= LOST_TIME_MINUTES && f.j.q.longestWait > b.j.q.longestWait) reasons.push(`day ${n}: new wait ${f.j.q.longestWait} min`);
          if (f.j.q.morningGap >= LOST_TIME_MINUTES && f.j.q.morningGap > b.j.q.morningGap) reasons.push(`day ${n}: starts ${f.j.q.morningGap} min after 09:00`);
          if (f.j.q.visits < HOLIDAY_ACTIVITY_MINUTES && f.j.q.visits < b.j.q.visits) reasons.push(`day ${n}: visits ${b.j.q.visits} -> ${f.j.q.visits} min`);
          if (f.j.q.stops > 0 && f.j.q.visitsEnd < NATURE_EARLY_END && b.j.q.visitsEnd >= NATURE_EARLY_END) reasons.push(`day ${n}: now ends ${Math.floor(f.j.q.visitsEnd / 60)}:${String(f.j.q.visitsEnd % 60).padStart(2, "0")}`);
        }
      }
      const objective = holidayObjective(after);
      if (!lexLess(objective.slice(0, 2), baseObjective.slice(0, 2))) reasons.push(`holiday days not better (${baseObjective.slice(0, 2).join("/")} -> ${objective.slice(0, 2).join("/")})`);
      rules.report?.({ stage: "holiday-days", decision: reasons.length ? "rejected" : "accepted", reasons, detail: { round, change: cand.label, holidayFails: Object.fromEntries([...after].filter(([, f]) => f.holiday).map(([n, f]) => [n, f.fails])), changedDays: Object.fromEntries([...cand.changes.keys()].map((n) => { const d = data.days.find((x) => x.dayNumber === n); return [n, `${(d?.timeline?.stops ?? []).map((s) => `${s.startMinutes}-${s.endMinutes} ${s.placeId}`).join(", ")} | meals: ${(d?.timeline?.meals ?? []).map((m) => `${m.mealType}${m.optional ? "(opt)" : ""} ${m.placeId} ${m.startMinutes}`).join(", ")}`]; })) } });
      if (reasons.length === 0 && (!best || lexLess(objective, best.objective))) best = { reviewed: { ...trial, data }, objective, label: cand.label };
    }
    if (!best) {
      rules.report?.({ stage: "holiday-days", decision: "kept", reasons: [`round ${round}: ${candidates.length} candidates, ${scored.length} better on the clock, none accepted`], detail: { holidayFails: Object.fromEntries([...base].filter(([, f]) => f.holiday).map(([n, f]) => [n, f.fails])) } });
      break;
    }
    current = best.reviewed;
  }
  return current;
}

// ── Lunch at a restaurant instead of a break (2026-11-21) ───────────────────────────────────────────────
// Why: the day cost has no term for the lunch itself, and a lunch break has no walk to a restaurant, so the order review never prefers
// a restaurant lunch on its own (measured: 4-day mixed trips, 9 of 12 lunches were breaks after the 2026-11-21 places). This stage
// looks ONLY at days whose lunch is a break, tries orders of the same places (no place added, removed or moved to another day) whose
// clock lunch comes right after a stop close to a restaurant not used elsewhere in the trip, and keeps one only when the FINAL
// schedule really has a restaurant lunch, no new schedule problem, the travel rule holds, the day's cost grows by at most
// LUNCH_COST_ALLOWANCE, and no other day gets weaker. Bounded: LUNCH_MAX_BUILDS rebuilds per plan.
const LUNCH_MAX_BUILDS = 6;
const LUNCH_PROPOSALS_PER_DAY = 2;
const LUNCH_COST_ALLOWANCE = 25;
const LUNCH_RESTAURANT_IDS = BUDAPEST_PLACES.foodPlaces.filter((p) => p.categoryId === "local" || p.categoryId === "restaurants").map((p) => p.id);
function reviewLunchBreaks(input: Reviewed, context: DayGeographyRepairContext, build: (plan: GeneratedPlannerPlan, legs: PlannerRouteLeg[][]) => V2Plan, lunchAfterLastStop: boolean, lockedDays: ReadonlySet<number>, rules: ReviewRules, detourAllowance = true): Reviewed {
  // A lunch break has no place, so the base day's walk to food was never counted (foodAccessUnknown). Judging the trial's total travel
  // against it charges the restaurant's own detour to the travel rule and refuses a restaurant lunch even when the stops move no further
  // apart (measured 2026-11-22, Castle Hill day of the 7-day reference: stops 16 -> 17 min, refused as "+23"). So, when the BASELINE
  // lunch of a day was a break, the travel rule is judged on the trial's travel minus its lunch restaurant's detour (walk to it + walk
  // from it - the direct leg it replaces), counted up to LUNCH_DETOUR_ALLOWANCE_MINUTES. Every other leg, including the one from the
  // restaurant to the next stop, still counts (a first version that compared stop-to-stop legs only let a long transfer through a
  // restaurant pass unseen: day 4 of the same plan, 59 -> 97 min).
  const lunchDetour = (j: Judged): number => {
    const meal = j.day.timeline?.meals.find((m) => m.mealType === "lunch" && m.placeId !== LUNCH_BREAK_ID);
    if (!meal) return 0;
    const ids = j.day.stops.map((s) => s.id);
    const prev = ids[meal.afterStopIndex];
    const next = ids[meal.afterStopIndex + 1];
    if (!prev) return 0;
    const detour = legMidMinutes(prev, meal.placeId) + (next ? legMidMinutes(meal.placeId, next) - legMidMinutes(prev, next) : 0);
    return Math.min(LUNCH_DETOUR_ALLOWANCE_MINUTES, Math.max(0, detour));
  };
  const lunchFoundSince = (day: number, base: Judged) => {
    const origin = rules.baseline?.get(day)?.q ?? base.q;
    return detourAllowance && (origin.foodAccessUnknown || origin.optionalLunchBreak);
  };
  const withoutDetour = (j: Judged): Judged => ({ ...j, q: { ...j.q, travel: j.q.travel - lunchDetour(j) } });
  const travelRefusalFor = (day: number, base: Judged, trial: Judged) => travelRefusal(rules, base.q, lunchFoundSince(day, base) ? withoutDetour(trial).q : trial.q, day);
  // The same allowance for the OTHER days of a trial: a day whose baseline lunch was a break and whose restaurant lunch was accepted earlier
  // in this stage would otherwise read as "+21 since the baseline" and block every later day's fix.
  const otherDayRefusals = (day: number, base: Judged, trial: Judged, judged: ReadonlyMap<number, Judged>): string[] =>
    unchangedDayRefusals(rules, base, lunchFoundSince(day, base) ? withoutDetour(trial) : trial, judged, NO_WEAKER_TOLERANCE);
  const onClock = budapestDayOnClock(context, lunchAfterLastStop);
  let current = input;
  let base = judgeAll(input.data);
  let builds = 0;
  for (const day of input.plan.days) {
    if (builds >= LUNCH_MAX_BUILDS) break;
    const n = day.dayNumber;
    const before = base.get(n);
    // A day without a restaurant lunch: a scheduled lunch break, or (program measure) an optional lunch break after its program.
    if (!before || lockedDays.has(n) || (before.q.lunch !== "break" && !(before.q.lunch === "none" && before.q.optionalLunchBreak))) continue;
    // Restaurants already serving LUNCH on another day are taken; a restaurant suggested for an optional dinner is not (the final build
    // then picks another dinner, which the other-day check below judges like any meal change).
    const usedForLunch = new Set([...base.values()].filter((j) => j.day.dayNumber !== n).flatMap((j) => (j.day.timeline?.meals ?? []).filter((m) => m.mealType === "lunch").map((m) => m.placeId)));
    // The 8+-day restaurants (TEN_DAY_FOOD_IDS) are no lunch of a shorter trip: they never steer its order either.
    const free = LUNCH_RESTAURANT_IDS.filter((id) => !usedForLunch.has(id) && (input.plan.days.length >= TEN_DAY_FROM_DAYS || !TEN_DAY_FOOD_IDS.has(id)));
    if (free.length === 0) continue;
    const currentDay = current.plan.days.find((d) => d.dayNumber === n)!;
    const ids = currentDay.stops.map((s) => s.placeId);
    const rest = ids.filter((id) => !isEveningPlace(id));
    const evening = ids.filter((id) => isEveningPlace(id));
    if (rest.length < 2 || rest.length > 6) continue;
    const outside = new Set(currentDay.stops.filter((s) => s.visitMode === "outside").map((s) => s.placeId));
    const month = context.monthForDayNumber?.(n) ?? null;
    const baseClock = dayClockQuality(onClock(ids, n, outside), month);
    const baseTravel = routeTravel(ids);
    const proposals = permutations(rest)
      .map((order) => [...order, ...evening])
      .filter((order) => order.some((id, i) => id !== ids[i]))
      .map((order) => ({ order, travel: routeTravel(order) }))
      .filter((c) => c.travel <= baseTravel + ORDER_MAX_TRAVEL_INCREASE)
      .sort((a, b) => a.travel - b.travel)
      .slice(0, ORDER_MAX_CANDIDATES)
      .flatMap((c) => {
        const clock = onClock(c.order, n, outside);
        if (clock.failing.length > 0) return [];
        const lunch = clock.timeline.meals.find((m) => m.mealType === "lunch");
        const prev = lunch ? c.order[lunch.afterStopIndex] : undefined;
        if (!lunch || !prev) return [];
        const next = c.order[lunch.afterStopIndex + 1];
        const detour = Math.min(...free.map((r) => legMidMinutes(prev, r) + (next ? legMidMinutes(r, next) - legMidMinutes(prev, next) : 0)));
        const q = dayClockQuality(clock, month);
        return detour <= LUNCH_DETOUR_ALLOWANCE_MINUTES && q.cost <= baseClock.cost + LUNCH_COST_ALLOWANCE ? [{ order: c.order, detour, cost: q.cost }] : [];
      })
      .sort((a, b) => a.detour - b.detour || a.cost - b.cost)
      .slice(0, LUNCH_PROPOSALS_PER_DAY);
    for (const proposal of proposals) {
      if (builds >= LUNCH_MAX_BUILDS) break;
      const trial = withDayStops(current.plan, new Map([[n, reorder(currentDay, proposal.order)]]));
      const data = build(trial.plan, trial.legsByDay);
      builds++;
      const judged = judgeAll(data);
      const after = judged.get(n)!;
      const reasons: string[] = [];
      if (after.q.lunch === "break" || after.q.lunch === "none") reasons.push("still no restaurant lunch");
      if (after.problems > before.problems) reasons.push("new schedule problem");
      // The day cost carries travel / 2: the same restaurant-detour allowance as the travel rule (local fix 2026-11-22; without it the
      // program measure, which no longer counts the walk to the optional dinner, refused 21 Restaurant on Castle Hill as "cost +28.5").
      const afterCost = lunchFoundSince(n, before) ? after.q.cost - lunchDetour(after) / 2 : after.q.cost;
      if (afterCost > before.q.cost + LUNCH_COST_ALLOWANCE) reasons.push(`cost +${afterCost - before.q.cost} (more than ${LUNCH_COST_ALLOWANCE})`);
      const travel = travelRefusalFor(n, before, after);
      if (travel) reasons.push(travel);
      const others = [...judged].flatMap(([m, j]) => (m === n ? [] : otherDayRefusals(m, base.get(m)!, j, judged).map((r) => `day ${m}: ${r}`)));
      reasons.push(...others);
      rules.report?.({ stage: "lunch", day: n, decision: reasons.length ? "rejected" : "accepted", reasons, detail: { base: brief(before), trial: brief(after) } });
      if (reasons.length === 0) {
        current = { ...trial, data };
        base = judged;
        break;
      }
    }
  }
  return current;
}

/** Budapest's geography repair, day balance, evening order and cruise suggestion (day order and moves: budapestReviewResolvedPlan). */
export function budapestRepairDayGeography(context: DayGeographyRepairContext, options: BudapestQualityOptions = BUDAPEST_QUALITY_DEFAULTS): { plan: GeneratedPlannerPlan; legsByDay: PlannerRouteLeg[][] } {
  const repaired = repairCityDayGeography(context, { compatibility: BUDAPEST_CLUSTER_COMPATIBILITY, connectors: BUDAPEST_CONNECTORS, metadataById: getBudapestPlannerMetadataById, travelMinutes });
  const balanced = balanceCityDays(
    { ...context, plan: repaired.plan, legsByDay: repaired.legsByDay },
    {
      compatibility: BUDAPEST_CLUSTER_COMPATIBILITY,
      connectors: BUDAPEST_CONNECTORS,
      metadataById: getBudapestPlannerMetadataById,
      travelMinutes,
      protectedPlaceIds: BALANCE_PROTECTED,
      gatedPlaceIds: new Set<string>(),
      // 2026-12-03: the Gauguin exhibition and the permanent collections are one building: the balance never adds the second.
      exclusiveGroups: BUDAPEST_EXCLUSIVE_GROUPS,
      outsideMinutes: (placeId) => OUTSIDE_STOP_MINUTES[placeId],
      heavyMinutes: 380,
      tryInDay: budapestTryInDay(context, options.lunchAfterLastStop),
      unmetGoalSuggestions: { maxMinutes: NEARBY_SHOPPING_MAX_MINUTES },
      lightMinutes: 170,
      // 2026-12-01 (owner review of the 7-day samples): on trips of LONG_TRIP_FROM_DAYS+ days the minimum adds only places matching the
      // request, in an area of the day or a linked one (no well-known museum on a nature trip, no second area only for the count).
      // Trips of 1-4 days keep the published rule (measured: the restriction there emptied days, e.g. Citadella alone on a nature day).
      minVisits: context.plan.days.length >= LONG_TRIP_FROM_DAYS ? { ...OWNER_MIN_VISITS, onlyRelevant: true, linkedOnly: true, enoughMinutes: 210, noMoves: true } : OWNER_MIN_VISITS,
      minPriorityToAdd: 5,
      keepInsideRelevance: 9,
      regroup: { splitPenalty: 45, lightWeight: 6, emptyPenalty: 300, comfortStops: 5, crowdPenalty: 25, maxStops: 6, hopPenalty: 60, restoreBonus: 20 },
      walkByStop: { isFreeShort: (placeId) => budapestTicketEstimate(placeId) === 0 && (getBudapestPlannerMetadataById(placeId)?.visitDurationMinutes ?? 999) <= 45, minRelevance: 3 },
      freeTimeIdeas: { minRelevance: 3, nearFree: { minRelevance: 2, maxMinutes: 15 } },
    }
  );
  // Flexible dates: the cruise departure depends on the period (2026 timetable), so it is a suggestion there, never a guessed time.
  return withoutHolidayUnconfirmedOptional(withKindMismatchSuggestions(withHolidayUnconfirmedSuggestions(withCruiseSuggestion(eveningLast(balanced, context.weekdayForDayNumber?.(1) == null), context), context), context), context);
}

// ── Planning food (owner 2026-12-03, food round experiment) ─────────────────────────────────────────────────────────────────────
// The review stages (day orders, moves between days, the holiday stage) plan with the food they had before the food round: a market's
// stalls only on the day that visits that market, no event food stalls. The reviewed visits are then built once more with the full food
// (stalls as a meal of their own, VarázsLiget on 31 Dec / 1 Jan): places, days and order stay, only meals and times within a day change.
const MARKET_STALLS_OF: Readonly<Record<string, string>> = { "advent-bazilika-food": "advent-bazilika", "vorosmarty-xmas-food": "vorosmarty-xmas" };
const EVENT_FOOD_IDS: ReadonlySet<string> = new Set(BUDAPEST_SEASON_RESTAURANTS.filter((r) => r.stalls).map((r) => r.id));
const BUDAPEST_PLANNING_FOOD: NonNullable<CityPlannerModule["planningFood"]> = {
  view: (city) => ({
    ...city,
    places: { ...city.places, foodPlaces: city.places.foodPlaces.filter((place) => !EVENT_FOOD_IDS.has(place.id)) },
    mealStops: { ...city.mealStops, insideStop: { ...city.mealStops.insideStop, ...MARKET_STALLS_OF } },
  }),
  extraOn: (stopIds) => [...EVENT_FOOD_IDS, ...Object.entries(MARKET_STALLS_OF).filter(([, market]) => !stopIds.includes(market)).map(([food]) => food)],
};

function budapestMealRules(options: BudapestQualityOptions): CityPlannerModule["mealStops"] {
  return {
    clusterForFoodPlace: (place: FoodPlace) => FOOD_PLACE_CLUSTER[place.id] ?? null,
    // No breakfast place with verified hours yet: no breakfast suggestion.
    breakfastCategories: [],
    lunchCategories: ["local", "restaurants"],
    lunchByClock: true,
    // 2026-12-12 (owner): before a free lunch hour, the nearest open listed restaurant up to 45 minutes' detour (measured: most free
    // lunch hours had one 21-43 minutes off the route).
    lunchWiderDetour: 45,
    ...(options.cafeLunch ? { lunchFallbackCategories: ["cafes"] } : {}),
    ...(options.lunchAfterLastStop ? { lunchAfterLastStop: true } : {}),
    coffeeBreakCategories: ["cafes"],
    // optionalDinnersApart (2026-11-21, owner): an optional dinner suggestion does not take a restaurant from a later day's lunch.
    flexibleMeals: {
      dinnerEarliest: 18 * 60,
      ...(options.dinnersApart === false ? {} : { optionalDinnersApart: true as const }),
      ...(options.lunchBreakAfterProgram === false ? {} : { optionalLunchBreakAfterProgram: true as const }),
    },
    // Fakanál is on the Great Market Hall's gallery: not the lunch of a day that visits the hall AFTER lunch (measured 2026-11-21: lunch
    // there first pushed the hall's visit past its Saturday 15:00 closing and the timing guard dropped the visit).
    onlyAfterStop: { fakanal: "great-market-hall" },
    // A Christmas market's food stalls are a meal of their own (owner 2026-12-03, food round): on any day their dated hours cover, also
    // when the market is not a visit of that day or was visited on another day. Only the visit is never repeated; a meal is not a visit
    // and never counts as activity time. (Before: insideStop, a meal only on the day that visits that market.)
    eveningSpecialCategory: null,
    dinnerCategories: ["local", "restaurants"],
  };
}

/**
 * Up to 10 days (2026-12-03): the restaurants added for the 8+-day places (budapestPlaces.ts) are planned only in trips of
 * TEN_DAY_FROM_DAYS+ days. A shorter trip gets meal rules where they have no area, so the meal picker never offers them (lunch, dinner
 * or coffee): its meals are exactly the ones it had before. Saved plans are edited with the rules of their own length (savedPlanCity.ts).
 */
export const TEN_DAY_FOOD_IDS: ReadonlySet<string> = new Set(["kiskakukk", "kehli", "puder"]);
function budapestForTripDays(rules: CityPlannerModule["mealStops"]): NonNullable<CityPlannerModule["forTripDays"]> {
  const shortTripRules: CityPlannerModule["mealStops"] = { ...rules, clusterForFoodPlace: (place) => (TEN_DAY_FOOD_IDS.has(place.id) ? null : rules.clusterForFoodPlace(place)) };
  return (days) => (days < LONG_TRIP_FROM_DAYS ? { metadataById: metadataWithoutApproach, mealStops: shortTripRules } : days < TEN_DAY_FROM_DAYS ? { mealStops: shortTripRules } : {});
}

function eveningLast(result: { plan: GeneratedPlannerPlan; legsByDay: PlannerRouteLeg[][] }, flexibleDates: boolean): { plan: GeneratedPlannerPlan; legsByDay: PlannerRouteLeg[][] } {
  const isEvening = (placeId: string) => getBudapestPlannerMetadataById(placeId)?.preferredTime === "evening";
  let changed = false;
  const days = result.plan.days.map((day) => {
    const evening = day.stops.filter((stop) => isEvening(stop.placeId));
    if (evening.length > 0 && flexibleDates && day.stops.length > evening.length) {
      changed = true;
      return { ...day, stops: day.stops.filter((stop) => !isEvening(stop.placeId)), optionalPlaceIds: [...(day.optionalPlaceIds ?? []), ...evening.map((stop) => stop.placeId)] };
    }
    if (evening.length === 0 || day.stops.slice(-evening.length).every((stop) => isEvening(stop.placeId))) return day;
    changed = true;
    return { ...day, stops: [...day.stops.filter((stop) => !isEvening(stop.placeId)), ...evening] };
  });
  if (!changed) return result;
  return { plan: { ...result.plan, days }, legsByDay: days.map((day) => day.stops.slice(0, -1).map((stop, i) => budapestLeg(stop.placeId, day.stops[i + 1].placeId))) };
}

const SHOPPING_COVERAGE_CANDIDATES = ["great-market-hall", "vaci-utca", "andrassy-avenue", "gozsdu-udvar", "arena-mall"];

function shoppingCoverage(interests: readonly V2PlannerInterest[], days: number) {
  if (!interests.includes("shopping")) return [];
  return [{ candidates: SHOPPING_COVERAGE_CANDIDATES, minCoverage: days <= 2 ? 1 : days <= 4 ? 2 : 3, onlyInLinkedDay: true }];
}

export const BUDAPEST_CITY_MODULE: CityPlannerModule = {
  id: "budapest",
  nameAr: "بودابست",
  nameEn: "Budapest",
  places: BUDAPEST_PLACES,
  // Year-end holidays (owner, 2026-12-03): on 24-26 Dec, 31 Dec and 1 Jan a place without a source for that date is not on the clock;
  // a restaurant inside a closed facility is closed with it (budapestHolidays.ts). Ordinary dates: the data object unchanged.
  placesForDates: (places, dates) => withBudapestSeasonPlaces(budapestPlacesForDates(places, dates), dates),
  // Christmas / New Year season (owner, 2026-12-03; dated plans only): market notes, day notes, evening ideas. Its data is empty until
  // the documented research is merged, so plans are unchanged (budapestSeason.ts).
  season: budapestSeason(travelMinutes),
  // 1 January (owner, 2026-12-03): a program-design default start of 11:00 after New Year's Eve, never over a start the customer chose.
  dayStartFloor: budapestDayStartFloor,
  destinationConfig: DESTINATION_CONFIG,
  metadataById: getBudapestPlannerMetadataById,
  clusterCentroids: CLUSTER_CENTROIDS,
  accommodation: {
    center: { lat: 47.5007189, lng: 19.0533363 }, // St. Stephen's Basilica entrance (OSM)
    genericWords: new Set(["hotel", "hotels", "apartment", "apartments", "budapest", "hungary", "the", "spa", "residence", "szálloda", "panzió"]),
    isWithinBounds: (point) => point.lat >= BOUNDS.minLat && point.lat <= BOUNDS.maxLat && point.lng >= BOUNDS.minLng && point.lng <= BOUNDS.maxLng,
    nearestCluster,
    keywordCluster: (text) => {
      const trimmed = text.trim();
      if (!trimmed) return null;
      return KEYWORD_CLUSTERS.find(({ patterns }) => patterns.some((pattern) => pattern.test(trimmed)))?.cluster ?? null;
    },
  },
  supportedInterests: V2_PLANNER_INTERESTS,
  experiencesGatedPlaceIds: new Set<string>(),
  flagshipCoverageGoals: flagshipGoals,
  placeSelectionBonus,
  secondaryCoverageGoals: shoppingCoverage,
  routeLeg: budapestLeg,
  resolveHoursPerTrip: true,
  resolveHoursPerDay: true,
  tripHoursForAddedPlaces: true,
  // The season's places (budapestSeason.ts) exist on their dated entries only.
  datedOnlyPlaceIds: BUDAPEST_DATED_ONLY_PLACE_IDS,
  timingGuard: true,
  timingGuardKeepOrderForMealProblems: true,
  buildDayRouteLegs: (day) => day.stops.slice(0, -1).map((stop, i) => budapestLeg(stop.placeId, day.stops[i + 1].placeId)),
  operationalWarnings: warningsFor,
  mealStops: budapestMealRules(BUDAPEST_QUALITY_DEFAULTS),
  compositionProtectedPlaceIds: [...FLAGSHIP_MUST_SEE, ...FLAGSHIP_TIER_B_IDS],
  repairDayGeography: (context) => budapestRepairDayGeography(context),
  reviewResolvedPlan: (input) => budapestReviewResolvedPlan(input),
  planningFood: BUDAPEST_PLANNING_FOOD,

  mealLegsInTimeline: true,
  ticketEstimate: { currency: "HUF", forPlace: budapestTicketEstimate },
  metadataForInterests: budapestPlannerMetadataForInterests,
  placeRelevance: budapestPlaceRelevance,
  daylight: { lateMinutes: budapestDaylightLateMinutes, noteAr: budapestDaylightNoteAr },
  editedDayText: budapestDayText,
  storedPlanForDisplay: budapestStoredPlanForDisplay,
  relevanceThreshold: 5,
  relevanceThresholdFor: ({ days, relevance }) => {
    // Counted over the places this trip length plans with (1-4 days: the published set), so the 1-4-day thresholds stay as sold.
    const notForTrip = budapestPlacesNotForTrip(days);
    const minutesAt = (level: number) => BUDAPEST_PLANNER_METADATA.filter((m) => m.placeId !== "danube-legend-cruise" && !notForTrip.has(m.placeId) && relevance(m.placeId) >= level).reduce((sum, m) => sum + m.visitDurationMinutes, 0);
    for (const level of [5, 4]) if (minutesAt(level) >= days * 210) return level;
    return 3;
  },
  similarityGroupsFor,
  exclusiveGroups: BUDAPEST_EXCLUSIVE_GROUPS,
  placesNotForTrip: (days, request) => budapestPlacesNotForTrip(days, request),
  forTripDays: budapestForTripDays(budapestMealRules(BUDAPEST_QUALITY_DEFAULTS)),
  // 2026-11-21 (owner: a fix must not leave a worse plan): when a plan still has a wait of LONG_WAIT_MINUTES+, the same request is also planned
  // with the previous meal policy (an optional dinner counted as used, as before this round), and the better plan is kept by plan quality.
  fallbackVariant: {
    module: () => budapestModuleWith({ ...BUDAPEST_QUALITY_DEFAULTS, dinnersApart: false }),
    when: (data) => data.days.some((day) => finalDayQuality(day).longestWait >= LONG_WAIT_MINUTES),
    cost: budapestPlanCost,
    minGain: ORDER_MIN_GAIN,
  },
  outsideVisit: (placeId) => (OUTSIDE_STOP_MINUTES[placeId] ? { visitDurationMinutes: OUTSIDE_STOP_MINUTES[placeId] } : undefined),
  rejectEmptyDays: true,
  capacityWarning: (daysGenerated) => `خطتك فيها ${daysGenerated} أيام مرتّبة؛ باقي الأيام حرّة إلك.`,
};

/**
 * Plan quality for choosing between two whole plans (fallbackVariant): the sum of the day costs the review uses (morning gap, waits, late
 * lunch, after-dark minutes, half the travel), plus PLAN_LUNCH_BREAK_COST per lunch break and PLAN_PROBLEM_COST per schedule problem.
 */
const PLAN_LUNCH_BREAK_COST = 30;
const PLAN_PROBLEM_COST = 1000;
function budapestPlanCost(data: V2Plan, measure: DayQualityMeasure = "program"): number {
  return data.days.reduce((sum, day) => {
    const q = finalDayQuality(day, measure);
    return sum + q.cost + (q.lunch === "break" ? PLAN_LUNCH_BREAK_COST : 0) + scheduleProblems(day).size * PLAN_PROBLEM_COST;
  }, 0);
}

/** TEST-ONLY: the Budapest module with some round-1 switches off, to measure each change alone (review tools; never registered). */
// ── Held-out places on a short day (2026-12-02, owner; trips of LONG_TRIP_FROM_DAYS+ days; last review stage) ───────────────────────
// The plan is complete and kept as it is. Each held-out place (HELD_OUT_PLACE_IDS) that matches the request may be added ONCE, at the END of
// a really short day (under HELD_OUT_SHORT_VISITS of visits, ending by HELD_OUT_SHORT_END) that already has a place of its own or a linked
// area and on whose date it is open. The day's visits keep their times and its lunch keeps its restaurant and time; no other day changes;
// nothing is moved or removed. Among the days that pass, the shortest gets it. The whole plan must pass the same list as the narrowed
// experiment (heldOutRefusals); otherwise the plan stays as it was.
const HELD_OUT_SHORT_VISITS = 180;
const HELD_OUT_SHORT_END = 12 * 60 + 30;
/** A wait of more than 45 min beyond the travel in the plan text = more than 30 on this measure (it leaves the 15-min margin out too). */
const HELD_OUT_WAIT_MINUTES = 30;
const HELD_OUT_TRAVEL_BASE = 15;
const HELD_OUT_TRAVEL_PER_HOUR = 15;
const HELD_OUT_HEAVY_DAY = 300;
type HeldOutFacts = { short: number; waits: number; restaurants: number; travel: number; visits: number; heavy: number; museumDays: number; afterDark: number; problems: number };
function heldOutFacts(data: V2Plan): HeldOutFacts {
  const f: HeldOutFacts = { short: 0, waits: 0, restaurants: 0, travel: 0, visits: 0, heavy: 0, museumDays: 0, afterDark: 0, problems: 0 };
  for (const day of data.days) {
    const q = finalDayQuality(day);
    if (q.stops > 0 && q.visits < HELD_OUT_SHORT_VISITS && q.visitsEnd <= HELD_OUT_SHORT_END) f.short++;
    if (q.longestWait > HELD_OUT_WAIT_MINUTES) f.waits++;
    if (q.lunch !== "break" && q.lunch !== "none") f.restaurants++;
    f.travel += q.travel;
    f.visits += q.visits;
    if (q.visits > HELD_OUT_HEAVY_DAY) f.heavy++;
    if (day.stops.filter((s) => BIG_MUSEUMS.includes(s.id) || HELD_OUT_PLACE_IDS.includes(s.id)).length >= 2) f.museumDays++;
    f.afterDark += q.afterDarkEstimate;
    f.problems += scheduleProblems(day).size;
  }
  return f;
}
/** The owner's list (2026-12-02): empty = the trial may replace the plan. A held-out museum counts as a big museum here. */
function heldOutRefusals(base: V2Plan, trial: V2Plan): string[] {
  const b = heldOutFacts(base), c = heldOutFacts(trial);
  const reasons: string[] = [];
  if (!(c.short < b.short)) reasons.push(`no short day completed (short days ${b.short} -> ${c.short})`);
  if (c.waits > b.waits) reasons.push(`days with a wait over 45 min beyond travel ${b.waits} -> ${c.waits}`);
  if (c.restaurants < b.restaurants) reasons.push(`restaurant lunches ${b.restaurants} -> ${c.restaurants}`);
  const allowed = HELD_OUT_TRAVEL_BASE + (HELD_OUT_TRAVEL_PER_HOUR * Math.max(0, c.visits - b.visits)) / 60;
  if (c.travel - b.travel > allowed) reasons.push(`travel +${c.travel - b.travel} (allowed ${Math.round(allowed)})`);
  if (c.heavy > b.heavy) reasons.push(`days over ${HELD_OUT_HEAVY_DAY} visit min ${b.heavy} -> ${c.heavy}`);
  if (c.museumDays > b.museumDays) reasons.push(`two-museum days ${b.museumDays} -> ${c.museumDays}`);
  if (c.afterDark > b.afterDark) reasons.push(`daylight places after sunset ${b.afterDark} -> ${c.afterDark} min`);
  if (c.problems > b.problems) reasons.push(`schedule problems ${b.problems} -> ${c.problems}`);
  return reasons;
}
function reviewHeldOutPlaces(input: Reviewed, context: DayGeographyRepairContext, build: (plan: GeneratedPlannerPlan, legs: PlannerRouteLeg[][]) => V2Plan, lockedDays: ReadonlySet<number>, rules: ReviewRules): Reviewed {
  if (input.plan.days.length < LONG_TRIP_FROM_DAYS) return input;
  const cfg = context.config.dayBuilderConfig;
  const relevance = cfg.placeRelevance;
  const linked = (a: string, b: string) => a === b || ["strong", "medium"].includes(BUDAPEST_CLUSTER_COMPATIBILITY[a]?.[b] ?? "");
  const clusterOf = (id: string) => getBudapestPlannerMetadataById(id)?.cluster ?? "";
  const lunchOf = (day: V2Day) => day.timeline?.meals.find((m) => m.mealType === "lunch" && !m.optional);
  let current = input;
  const candidates = HELD_OUT_PLACE_IDS.filter((id) => !cfg.isPlaceRelevant || cfg.isPlaceRelevant(id)).sort((a, b) => (relevance?.(b) ?? 0) - (relevance?.(a) ?? 0));
  for (const placeId of candidates) {
    const plan = current.plan;
    if (plan.days.some((d) => d.stops.some((s) => s.placeId === placeId))) continue;
    const days = plan.days
      .map((day) => ({ day, built: current.data.days.find((d) => d.dayNumber === day.dayNumber)! }))
      .filter(({ day, built }) => {
        if (lockedDays.has(day.dayNumber) || day.stops.length === 0) return false;
        const q = finalDayQuality(built);
        return q.visits < HELD_OUT_SHORT_VISITS && q.visitsEnd <= HELD_OUT_SHORT_END && day.stops.some((s) => linked(clusterOf(s.placeId), clusterOf(placeId))) && (!context.isPlaceEligibleForDay || context.isPlaceEligibleForDay(placeId, day.dayNumber));
      })
      .sort((a, b) => finalDayQuality(a.built).visits - finalDayQuality(b.built).visits || a.day.dayNumber - b.day.dayNumber);
    let accepted: Reviewed | null = null;
    for (const { day, built } of days) {
      const trial = withDayStops(plan, new Map([[day.dayNumber, [...day.stops, { placeId, score: relevance?.(placeId) ?? 0 }]]]));
      const data = build(trial.plan, trial.legsByDay);
      const after = data.days.find((d) => d.dayNumber === day.dayNumber)!;
      const reasons: string[] = [];
      const added = after.stops.findIndex((s) => s.id === placeId);
      if (added < 0) reasons.push("the place did not stay on the day");
      else if (after.stops[added].warnings.some((w) => w.textAr === TIMING_WARNING_AR)) reasons.push("the place misses its hours");
      // The day's own visits keep their times; its lunch keeps its restaurant and time; every other day is unchanged.
      if (built.stops.some((s, i) => after.stops[i]?.id !== s.id || after.timeline?.stops[i]?.startMinutes !== built.timeline?.stops[i]?.startMinutes)) reasons.push("a visit of the day moved");
      const l0 = lunchOf(built), l1 = lunchOf(after);
      if ((l0?.placeId ?? null) !== (l1?.placeId ?? null) || (l0?.startMinutes ?? null) !== (l1?.startMinutes ?? null)) reasons.push("the lunch changed");
      if (data.days.some((d) => d.dayNumber !== day.dayNumber && JSON.stringify(d.timeline) !== JSON.stringify(current.data.days.find((x) => x.dayNumber === d.dayNumber)?.timeline))) reasons.push("another day changed");
      reasons.push(...heldOutRefusals(current.data, data));
      rules.report?.({ stage: "held-out", decision: reasons.length ? "rejected" : "accepted", day: day.dayNumber, reasons, detail: { place: placeId } });
      if (reasons.length === 0) {
        accepted = { ...trial, data };
        break;
      }
    }
    if (accepted) current = accepted;
  }
  return current;
}

export function budapestModuleWith(options: BudapestQualityOptions): CityPlannerModule {
  return {
    ...BUDAPEST_CITY_MODULE,
    mealStops: budapestMealRules(options),
    forTripDays: budapestForTripDays(budapestMealRules(options)),
    repairDayGeography: (context) => budapestRepairDayGeography(context, options),
    reviewResolvedPlan: (input) => budapestReviewResolvedPlan(input, options),
    ...(options.datedAreas ? { undatedCandidates: true } : {}),
    // A test module on the legacy measure judges its fallback plan the same way (the product module uses "program").
    ...(options.qualityMeasure === "legacy"
      ? {
          fallbackVariant: {
            module: () => budapestModuleWith({ ...options, dinnersApart: false }),
            when: (data: V2Plan) => data.days.some((day) => finalDayQuality(day, "legacy").longestWait >= LONG_WAIT_MINUTES),
            cost: (data: V2Plan) => budapestPlanCost(data, "legacy"),
            minGain: ORDER_MIN_GAIN,
          },
        }
      : {}),
  };
}
