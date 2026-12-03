import type { PlannerInterest, PlannerPlaceMetadata, PreferredTime } from "../plannerTypes";
import type { V2PlannerInterest } from "../v2PlannerTypes";
import { mapV2InterestsToLegacy, SURPRISE_ME_LEGACY_INTERESTS } from "../v2InterestAdapter";
import { chosenInterestContentDays } from "../tripLengthLimits";

/**
 * Budapest -- planner metadata (local review prototype, 2026-11-13): which interest each place serves (legacy 6-key weights, 0-10,
 * same scale as Prague), importance, preferred time, planner area and planning visit length. PLANNING judgements, not facts; visit
 * lengths follow the official suggestion where one is published (National Gallery 1.5-3 h -> 120; House of Music "about 2 hours" -> 120).
 *
 * Interest mapping (same as Prague): `beachRelax` = relaxed outdoor time (island, parks); `footballExperiences` = the "experiences"
 * group (river cruise, guided Opera tour, zoo, House of Music); `foodShoppingNightlife` = shopping, adjusted per request below.
 * Conditional activities (thermal baths, Hospital in the Rock, Matthias interior, Parliament interior) have NO metadata on purpose: they
 * are never scheduled and never offered by the "add" button (see budapestPlaces.ts). The Dohány Street Synagogue has metadata since
 * 2026-12-03 (owner's 10-day structure; dated hours to 31 Dec 2026), for trips of 8+ days only.
 *
 * Clusters: lipotvaros, belvaros, castle-hill, gellert-hill, terezvaros, erzsebetvaros, palotanegyed, city-park, margaret-island, kerepes,
 * ferencvaros (added 2026-11-21: Holocaust Memorial Center, ELTE Botanical Garden), ujlipotvaros and obuda (2026-12-03: Pinball Museum, Aquincum).
 */

type W = [popular: number, cultureLocal: number, viewsNature: number, relax: number, experiences: number, shopping: number];

function place(placeId: string, cluster: string, w: W, priority: number, preferredTime: PreferredTime, visitDurationMinutes: number): PlannerPlaceMetadata {
  const [popular, cultureLocal, viewsNature, beachRelax, footballExperiences, foodShoppingNightlife] = w;
  return { placeId, weights: { popular, cultureLocal, viewsNature, beachRelax, footballExperiences, foodShoppingNightlife }, priority, preferredTime, cluster, visitDurationMinutes };
}

export const BUDAPEST_PLANNER_METADATA: PlannerPlaceMetadata[] = [
  // Lipótváros (Pest riverside)
  place("parliament-exterior", "lipotvaros", [10, 8, 4, 0, 1, 0], 10, "anytime", 20),
  place("st-stephens-basilica", "lipotvaros", [10, 9, 6, 0, 1, 0], 10, "morning", 75),
  place("shoes-on-the-danube", "lipotvaros", [6, 8, 2, 0, 0, 0], 6, "anytime", 10),
  place("chain-bridge", "lipotvaros", [9, 6, 7, 1, 1, 0], 9, "anytime", 15),
  // Castle Hill (Buda)
  place("fishermans-bastion", "castle-hill", [10, 6, 9, 1, 1, 0], 10, "morning", 40),
  place("matthias-church-exterior", "castle-hill", [7, 7, 3, 0, 0, 0], 7, "anytime", 15),
  place("hungarian-national-gallery", "castle-hill", [6, 9, 4, 0, 1, 0], 7, "daytime", 120),
  // Gellért Hill
  place("citadella", "gellert-hill", [7, 5, 9, 2, 1, 0], 7, "afternoon", 45),
  // Terézváros (Andrássy)
  // OperaTour: guided only at 13:30, 15:00, 16:30 = every 90 minutes from midnight; the start is held to a tour slot (wait up to 89 min).
  { ...place("opera-house-tour", "terezvaros", [7, 8, 0, 0, 6, 0], 7, "afternoon", 60), showWindow: { everyMinutes: 90, minutes: 1, maxWaitMinutes: 89, missNoteAr: "الجولات بس 13:30 و15:00 و16:30: احجز الموعد اللي بيناسب خطتك.", listSessions: true } },
  place("andrassy-avenue", "terezvaros", [6, 4, 1, 0, 0, 8], 5, "anytime", 45),
  // Belváros (Pest centre)
  place("great-market-hall", "belvaros", [7, 4, 0, 0, 2, 9], 7, "morning", 60),
  place("vaci-utca", "belvaros", [6, 2, 0, 0, 0, 8], 5, "anytime", 45),
  // No showWindow: the published departures are the place's planning hours (budapestPlaces.ts, startsAtOpening), so the cruise starts exactly at one.
  place("danube-legend-cruise", "belvaros", [8, 3, 8, 2, 9, 0], 8, "evening", 60),
  // Erzsébetváros / Palotanegyed / Kerepes
  place("gozsdu-udvar", "erzsebetvaros", [3, 2, 0, 0, 2, 6], 4, "afternoon", 30),
  place("hungarian-national-museum", "palotanegyed", [5, 9, 0, 0, 1, 0], 6, "daytime", 90),
  place("arena-mall", "kerepes", [2, 0, 0, 0, 0, 8], 3, "anytime", 90),
  // City Park (Városliget)
  place("heroes-square", "city-park", [9, 7, 3, 0, 0, 0], 8, "anytime", 20),
  place("vajdahunyad-castle", "city-park", [5, 5, 5, 3, 0, 0], 5, "anytime", 20),
  place("museum-of-fine-arts", "city-park", [6, 9, 0, 0, 1, 0], 7, "daytime", 120),
  place("budapest-zoo", "city-park", [6, 0, 7, 2, 7, 0], 6, "morning", 150),
  // House of Music: admission in 30-minute slots at :15 and :45 (offset 15); the start is held to the next slot.
  { ...place("house-of-music", "city-park", [5, 7, 0, 0, 7, 0], 6, "daytime", 120), showWindow: { everyMinutes: 30, offsetMinutes: 15, minutes: 1, maxWaitMinutes: 29, missNoteAr: "مواعيد الدخول كل نص ساعة، عند الدقيقة 15 و45. احجز الموعد اللي بناسب خطتك." } },
  // Margaret Island
  place("margaret-island", "margaret-island", [6, 2, 9, 8, 1, 0], 6, "afternoon", 90),

  // ── Added 2026-11-21 (fix/budapest-experience). Visit lengths: the museums' own exhibition sizes as described on their sites (no
  // published suggestion), the outdoor places as the walk through them; planning judgements, like every length above.
  place("house-of-terror", "terezvaros", [7, 9, 0, 0, 2, 0], 7, "daytime", 90),
  place("castle-museum", "castle-hill", [5, 8, 2, 0, 1, 0], 6, "daytime", 90),
  place("buda-castle-terraces", "castle-hill", [8, 6, 9, 3, 0, 0], 8, "afternoon", 40),
  place("varkert-bazar", "castle-hill", [5, 4, 6, 4, 0, 0], 5, "anytime", 30),
  place("liberty-square", "lipotvaros", [6, 7, 2, 1, 0, 0], 6, "anytime", 20),
  place("danube-promenade", "belvaros", [7, 3, 8, 6, 1, 0], 7, "anytime", 30),
  place("liberty-bridge", "belvaros", [6, 3, 7, 2, 0, 0], 6, "anytime", 15),
  place("holocaust-memorial-center", "ferencvaros", [4, 9, 0, 0, 0, 0], 6, "daytime", 75),
  place("fuveszkert", "ferencvaros", [3, 3, 8, 7, 1, 0], 5, "daytime", 60),
  // 2026-12-02 (5+ days only): the Buda Arboretum (lower garden, free) and the Museum of Ethnography (moved from the guide's own list).
  place("buda-arboretum", "gellert-hill", [2, 2, 8, 6, 0, 0], 4, "daytime", 60),
  place("museum-of-ethnography", "city-park", [4, 8, 0, 0, 1, 0], 5, "daytime", 90),
  // Nature inside the city (round 3). Normafa: the official route's own time (6.6 km, 2.0 h). The cave: the official tour length (about 1 h),
  // started on the hour (10:00-16:00), like the Opera tour slots.
  place("normafa-loop", "buda-hills", [5, 1, 10, 7, 1, 0], 6, "morning", 120),
  { ...place("szemlo-hegyi-cave", "szemlohegy", [4, 2, 8, 3, 6, 0], 5, "daytime", 60), showWindow: { everyMinutes: 60, minutes: 1, maxWaitMinutes: 59, missNoteAr: "الجولات كل ساعة من 10:00 لـ16:00.", listSessions: true } },
  // ── 2026-12-03 (owner: up to 10 days; trips of 8+ days only, TEN_DAY_PLACE_IDS). Lengths: the guide's estimate (Dohány, about 1 h), the
  // shorter end of the owner's planning estimates (Ludwig 90-120, Pinball 90-120), Aquincum museum and park (no published suggestion: 2 h).
  // The Pinball Museum is an experience, not culture (owner); its weekday opening is 16:00.
  place("dohany-street-synagogue", "erzsebetvaros", [7, 9, 0, 0, 1, 0], 7, "morning", 60),
  place("ludwig-museum", "ferencvaros", [3, 8, 0, 0, 2, 0], 5, "daytime", 90),
  place("pinball-museum", "ujlipotvaros", [3, 1, 0, 2, 8, 0], 5, "afternoon", 90),
  place("aquincum", "obuda", [4, 9, 3, 2, 2, 0], 5, "morning", 120),
  // Content round 2026-12-03 (owner: up to 10 days for every interest; trips of 8+ days only, TEN_DAY_PLACE_IDS). Lengths: our estimates
  // (no official visit length published). The chairlift and the Children's Railway are nature AND experiences (the Buda hills by lift
  // and train); the Natural History Museum is culture with a nature subject (indoors).
  place("cave-church", "gellert-hill", [5, 8, 2, 0, 1, 0], 5, "daytime", 30),
  place("memento-park", "budateteny", [5, 8, 1, 0, 3, 0], 5, "daytime", 90),
  place("zugliget-chairlift", "buda-hills", [5, 1, 9, 5, 7, 0], 6, "daytime", 45),
  { ...place("childrens-railway", "buda-hills", [4, 3, 8, 4, 8, 0], 5, "daytime", 60), showWindow: { everyMinutes: 60, minutes: 1, maxWaitMinutes: 59, missNoteAr: "القطارات تقريبًا كل ساعة والمواعيد بتتغيّر حسب اليوم: شوف جدول يومك على gyermekvasut.hu." } },
  place("natural-history-museum", "ferencvaros", [3, 7, 5, 0, 3, 0], 5, "daytime", 90),
  place("agriculture-museum", "city-park", [4, 7, 2, 0, 1, 0], 5, "daytime", 75),
];

/**
 * 2026-12-01 (owner review: no automatic 20-30 min between two neighbouring places): free places with no ticketed entrance (a square, a
 * bridge, a street, a view, a visit from outside) take a 5-minute margin on the way in and a 5-minute grid, instead of the flat 15 minutes
 * and the quarter hour. The walk itself is counted in full; ticketed entrances, guided tours and timetabled departures keep 15.
 */
const FREE_APPROACH_MINUTES = 5;
const FREE_NO_ENTRANCE: ReadonlySet<string> = new Set([
  "parliament-exterior", "matthias-church-exterior", "shoes-on-the-danube", "liberty-square", "chain-bridge", "liberty-bridge", "heroes-square",
  "vajdahunyad-castle", "danube-promenade", "buda-castle-terraces", "varkert-bazar", "andrassy-avenue", "vaci-utca", "gozsdu-udvar", "citadella",
]);
for (const entry of BUDAPEST_PLANNER_METADATA) if (FREE_NO_ENTRANCE.has(entry.placeId)) entry.approachMarginMinutes = FREE_APPROACH_MINUTES;
// 2026-12-01 (owner review): Fakanál is on the Great Market Hall's gallery: lunch right after the hall, not after leaving it.
for (const entry of BUDAPEST_PLANNER_METADATA) if (entry.placeId === "great-market-hall") entry.lunchInside = true;
// 2026-12-01, round 4 (owner approved the test): a day that waits for the evening cruise starts later (trips of 5+ days, budapestCityModule).
for (const entry of BUDAPEST_PLANNER_METADATA) if (entry.placeId === "danube-legend-cruise") entry.lateStartForDeparture = true;
/**
 * Season 2026/27 (owner research read 2026-12-03, budapestSeason.ts). NOT in BUDAPEST_PLANNER_METADATA: every global use of that list
 * (cluster centroids for the stay, trip sizing, holiday extras) stays exactly as before. These entries join a request's list only
 * (budapestPlannerMetadataForInterests), and the city module lists them as dated-only places, so a trip keeps them only when one of its
 * days can plan them: the markets on the year-end holiday dates, the exhibition on the dates of its published table.
 * Weights (planning judgements): a Christmas market serves popular, local tradition (crafts, food: culture 5), experiences and
 * shopping; the exhibition is culture. Browsing a market: 60 min (the research's estimate is 60-75: the shorter end, never stretched).
 */
export const BUDAPEST_SEASONAL_METADATA: PlannerPlaceMetadata[] = [
  { ...place("advent-bazilika", "lipotvaros", [7, 5, 0, 3, 5, 7], 6, "anytime", 60), approachMarginMinutes: 5 },
  { ...place("vorosmarty-xmas", "belvaros", [7, 5, 0, 3, 5, 7], 6, "anytime", 60), approachMarginMinutes: 5 },
  place("mfab-gauguin", "city-park", [5, 9, 0, 0, 3, 0], 6, "daytime", 90),
];
const BY_ID = new Map([...BUDAPEST_PLANNER_METADATA, ...BUDAPEST_SEASONAL_METADATA].map((entry) => [entry.placeId, entry]));

// Per request (same rule as Prague): the shared legacy key foodShoppingNightlife carries only what the customer chose.
const FOOD_WEIGHT: Record<string, number> = { "great-market-hall": 8, "advent-bazilika": 7, "vorosmarty-xmas": 7 };
const NIGHTLIFE_WEIGHT: Record<string, number> = { "danube-legend-cruise": 7, "gozsdu-udvar": 4 };

export function budapestPlannerMetadataForInterests(v2Interests: readonly V2PlannerInterest[], surpriseMe: boolean): PlannerPlaceMetadata[] {
  const food = surpriseMe || v2Interests.includes("food");
  const shopping = v2Interests.includes("shopping");
  const nightlife = v2Interests.includes("nightlife");
  return [...BUDAPEST_PLANNER_METADATA, ...BUDAPEST_SEASONAL_METADATA].map((entry) => {
    const weight = Math.max(food ? (FOOD_WEIGHT[entry.placeId] ?? 0) : 0, shopping ? entry.weights.foodShoppingNightlife : 0, nightlife ? (NIGHTLIFE_WEIGHT[entry.placeId] ?? 0) : 0);
    return weight === entry.weights.foodShoppingNightlife ? entry : { ...entry, weights: { ...entry.weights, foodShoppingNightlife: weight } };
  });
}

const SIGHTSEEING: PlannerInterest[] = ["popular", "cultureLocal", "viewsNature", "beachRelax"];

function chosenKeys(v2Interests: readonly V2PlannerInterest[], surpriseMe: boolean): Set<PlannerInterest> {
  const keys = new Set<PlannerInterest>(surpriseMe ? SURPRISE_ME_LEGACY_INTERESTS : mapV2InterestsToLegacy([...v2Interests]));
  if (!SIGHTSEEING.some((key) => keys.has(key))) keys.add("popular");
  return keys;
}

// ── Interest fill (owner 2026-12-03: "interests set the plan's priority, they don't fence it") ───────────────────────────────────────
// A trip longer than the chosen interests fill on their own (chosenInterestContentDays) completes from RELATED interests:
//  - a place of a related interest gets a fill relevance under FILL_CEILING (0.29 x its related weight), below every place of the chosen
//    interests (3+), so it is planned only when the chosen interests run short (the threshold steps down to it: budapestCityModule.ts);
//  - only related weights of FILL_MIN_WEIGHT+ count, so a weak match never fills a day;
//  - never nightlife or alcohol for a request that did not choose it (NEVER_FILL), never the evening program, never the thermal baths (they
//    have no planner metadata at all);
//  - a request with nature completes from OUTDOOR places only (no museum trip for a nature traveller);
//  - no place is repeated and no visit is lengthened (the planner never does either).
// Related interests: planning judgements (Claude, 2026-12-03), to be reviewed by the owner.
const FILL_RELATED: Record<PlannerInterest, readonly PlannerInterest[]> = {
  popular: ["cultureLocal", "viewsNature", "footballExperiences"],
  cultureLocal: ["popular", "footballExperiences"],
  viewsNature: ["popular", "beachRelax"],
  beachRelax: ["popular", "viewsNature"],
  footballExperiences: ["popular", "cultureLocal"],
  foodShoppingNightlife: ["popular", "cultureLocal"],
};
const FILL_FACTOR = 0.29;
export const FILL_MIN_WEIGHT = 4;
/** A fill place whose related weight is this strong is a worthwhile visit in its own right (the check's "worth it", budapestPlanAcceptance.ts). */
export const FILL_STRONG_WEIGHT = 7;
const NEVER_FILL: ReadonlySet<string> = new Set(["gozsdu-udvar", "danube-legend-cruise"]);
/** Outdoor places (a nature request completes from these only): the free outdoor sights and the parks, hills, island and zoo. */
const OUTDOOR: ReadonlySet<string> = new Set([
  "parliament-exterior", "matthias-church-exterior", "shoes-on-the-danube", "liberty-square", "chain-bridge", "liberty-bridge", "heroes-square",
  "vajdahunyad-castle", "danube-promenade", "buda-castle-terraces", "varkert-bazar", "andrassy-avenue", "vaci-utca", "citadella",
  "fishermans-bastion", "margaret-island", "normafa-loop", "fuveszkert", "buda-arboretum", "budapest-zoo", "szemlo-hegyi-cave",
  "zugliget-chairlift", "childrens-railway",
]);

/** The related weight a place brings to a trip that completes from related interests (0 when it may not fill this request). */
function fillWeightFor(v2Interests: readonly V2PlannerInterest[], surpriseMe: boolean): (placeId: string) => number {
  const chosen = chosenKeys(v2Interests, surpriseMe);
  const related = new Set<PlannerInterest>([...chosen].flatMap((key) => FILL_RELATED[key]).filter((key) => !chosen.has(key)));
  // "Surprise me" leaves out the experiences group; it completes from it (the zoo, the House of Music, the Opera tour).
  if (surpriseMe) related.add("footballExperiences");
  // A request with nature keeps an outdoor character: what fills its trip is outdoor (its other chosen interests are planned as chosen).
  const outdoorOnly = !surpriseMe && (chosen.has("viewsNature") || chosen.has("beachRelax"));
  return (placeId) => {
    const entry = BY_ID.get(placeId);
    if (!entry || NEVER_FILL.has(placeId) || entry.preferredTime === "evening") return 0;
    if (outdoorOnly && !OUTDOOR.has(placeId)) return 0;
    const weight = Math.max(0, ...[...related].map((key) => entry.weights[key] ?? 0));
    return weight >= FILL_MIN_WEIGHT ? weight : 0;
  };
}

/** Whether a trip of this length completes from related interests (longer than the chosen interests fill on their own). */
export function budapestTripUsesInterestFill(v2Interests: readonly V2PlannerInterest[], surpriseMe: boolean, days: number | undefined): boolean {
  if (days === undefined) return false;
  const contentDays = chosenInterestContentDays("budapest", v2Interests, surpriseMe);
  return contentDays !== null && days > contentDays;
}

/**
 * How well a place matches the request (0-10). With the trip length: a trip longer than the chosen interests fill (interest fill above)
 * also scores the related places, under the chosen ones. Without it (or a trip within it): exactly the chosen interests, as before.
 */
export function budapestPlaceRelevance(v2Interests: readonly V2PlannerInterest[], surpriseMe: boolean, days?: number): (placeId: string) => number {
  const byId = new Map(budapestPlannerMetadataForInterests(v2Interests, surpriseMe).map((entry) => [entry.placeId, entry]));
  const keys = chosenKeys(v2Interests, surpriseMe);
  const chosen = (placeId: string) => {
    const entry = byId.get(placeId);
    return entry ? Math.max(0, ...[...keys].map((key) => entry.weights[key] ?? 0)) : 0;
  };
  if (!budapestTripUsesInterestFill(v2Interests, surpriseMe, days)) return chosen;
  const fill = fillWeightFor(v2Interests, surpriseMe);
  return (placeId) => {
    const own = chosen(placeId);
    // A weak match of the chosen interests (under 3) is not planned on its own weight: only as a fill place (never gozsdu for culture).
    return own >= 3 ? own : FILL_FACTOR * fill(placeId);
  };
}

/** The fill relevance of a related weight (for the threshold steps and the check). */
export const fillRelevance = (weight: number) => FILL_FACTOR * weight;

/**
 * For the check's "worth it" (budapestPlanAcceptance.ts): on a trip that completes from related interests, a strong place of a related
 * interest (FILL_STRONG_WEIGHT+) counts like a place of the chosen interests (5). Otherwise: the request's relevance.
 */
export function budapestWorthRelevance(v2Interests: readonly V2PlannerInterest[], surpriseMe: boolean, days: number): (placeId: string) => number {
  const relevance = budapestPlaceRelevance(v2Interests, surpriseMe, days);
  if (!budapestTripUsesInterestFill(v2Interests, surpriseMe, days)) return relevance;
  const fill = fillWeightFor(v2Interests, surpriseMe);
  return (placeId) => {
    const own = relevance(placeId);
    return own < 5 && fill(placeId) >= FILL_STRONG_WEIGHT ? 5 : own;
  };
}

export function getBudapestPlannerMetadataById(placeId: string): PlannerPlaceMetadata | undefined {
  return BY_ID.get(placeId);
}
