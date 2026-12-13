import type { DestinationConfig } from "./destinationConfig";
import type { FlagshipCoverageGoal, GeneratedPlannerPlan, PlannerDay, SecondaryCoverageGoal, SimilarityGroup } from "./plannerDayBuilder";
import type { PlannerPlaceMetadata } from "./plannerTypes";
import type { PlannerRouteLeg } from "./plannerTransportTypes";
import type { PlannerOperationalWarning } from "./barcelonaPlannerOperationalWarnings";
import type { V2PlannerInterest } from "./v2PlannerTypes";
import type { GeoPoint } from "./geoDistance";
import type { V2Plan } from "./barcelonaV2Resolve";
import type { HoursInfo, Weekday } from "../hours";
import type { Area, Attraction, Beach, Experience, FoodCategory, FoodPlace, NightlifeVenue, ShoppingArea } from "../guideTypes";

/**
 * Multi-city planner foundation: EVERYTHING the Personalized Planner V2 pipeline needs to know about one city, in one object.
 *
 * The pipeline itself (lib/planner/v2CityPipeline.ts: generation passes, place resolution, meal stops, suggestions, timeline)
 * never names a city; it only reads a module like this. Barcelona's module (barcelonaCityModule.ts) wraps the existing Barcelona
 * data and rules unchanged; a new city supplies its own data files and this same shape. Modules are looked up by destination id
 * in cityPlannerRegistry.ts.
 *
 * Data vs logic: place content (names, hours, prices, booking, coordinates, sources) lives in `places`; planning data (interest
 * weights, clusters, visit lengths) in `destinationConfig.plannerMetadata`; transport in `routeLeg` / `destinationConfig.buildPlanRouteLegs`.
 */

/** The place content a city provides for planning (a subset of a destination guide; it is NOT a sold guide). */
export type CityPlaceData = {
  attractions: Attraction[];
  experiences: Experience[];
  areas: Area[];
  foodPlaces: FoodPlace[];
  foodCategories: FoodCategory[];
  nightlifeVenues: NightlifeVenue[];
  shoppingAreas: ShoppingArea[];
  beaches?: Beach[];
};

export type CityMealStopRules = {
  /** The planner cluster a food place belongs to, or null when it should never be suggested as a meal stop. */
  clusterForFoodPlace: (place: FoodPlace) => string | null;
  breakfastCategories: readonly string[];
  lunchCategories: readonly string[];
  /** An optional evening category tried before dinner (Barcelona: "tapas"); null when the city has none. */
  eveningSpecialCategory: string | null;
  dinnerCategories: readonly string[];
  /** Optional: place lunch after the stop that ends closest before 13:45 (estimated from visit lengths), not after the middle stop. */
  lunchByClock?: boolean;
  /** Optional: categories tried for a light lunch when no restaurant of `lunchCategories` fits (Prague: cafés with food). */
  lunchFallbackCategories?: readonly string[];
  /**
   * Optional (Budapest 2026-12-12, owner: a real restaurant rather than a free lunch hour): when no lunch restaurant fits within the usual
   * detour, the open listed restaurant with the smallest real detour up to this many minutes, from any area. Unset = unchanged.
   */
  lunchWiderDetour?: number;
  /**
   * Optional (Barcelona 2026-12-13, owner «كمل»): before a free lunch hour, a listed restaurant near the route that opens up to this many
   * minutes after the estimated lunch start (the timeline waits for its opening). Unset = unchanged.
   */
  lunchOpeningWait?: number;
  /**
   * Optional (Barcelona 2026-12-13, owner «لاقي حل»): last step before a free lunch hour, a listed restaurant near the route already
   * used on ANOTHER day of the trip (never twice the same day), with the same opening-wait limit. Unset = unchanged.
   */
  lunchReuseLastResort?: boolean;
  /**
   * Optional (Barcelona 2026-12-13, owner «اعمل»): restaurants used ONLY as the very last lunch option, before a free lunch hour (never
   * for breakfast, dinner or an ordinary lunch). Unset = unchanged.
   */
  lunchFallbackOnly?: readonly string[];
  /**
   * Optional: lunch may come after the day's last visit when that gives the best lunch time (lunchPlacementFromTimeline). The restaurant
   * must still fit with its walk, hours and full meal; else the city's lunch break. Unset = lunch always has a visit after it.
   */
  lunchAfterLastStop?: boolean;
  /**
   * Optional (Barcelona 2026-12-04): a breakfast on the clock moves later (up to its target latest start) when the day's first visit would
   * otherwise wait for its opening after it (breakfast 08:00, then waiting until a museum opens at 10:00). The visits do not move.
   * Unset = unchanged.
   */
  breakfastNearFirstOpening?: boolean;
  /**
   * Optional (Barcelona 2026-12-04): lunch is placed from the day's real timeline (lunchPlacementFromTimeline, the rule of the cities with
   * mealLegsInTimeline) instead of after the middle stop, and the restaurant must be open at that time. When no restaurant fits, a lunch
   * break in the area, but only when its start is inside the lunch window (never a 17:00 "lunch"). Edits of a saved day re-place such a
   * lunch the same way; a lunch saved before this rule keeps its own position. Unset = unchanged.
   */
  lunchFromTimeline?: boolean;
  /**
   * Optional (2026-12-13, pre-payment review; Barcelona): every customer gets a lunch (a restaurant near the route, or the lunch break),
   * not only "food" / Surprise Me. Breakfast and dinner stay for "food" / Surprise Me. Unset = unchanged.
   */
  lunchForEveryone?: true;
  /**
   * Optional (with lunchFromTimeline): visits that include a real meal (a cooking class, a tapas tour). One that covers most of the lunch
   * window is the day's lunch, one that runs into the dinner window is its dinner: no extra meal is added for it.
   */
  mealActivities?: readonly string[];
  /** Optional: categories offered as one optional coffee break per day near the day's route (Prague: cafés); unset = none. */
  coffeeBreakCategories?: readonly string[];
  /**
   * Optional: lunch for every customer (a restaurant, or a lunch break in the area when none fits), breakfast as a suggestion
   * only (not on the clock), dinner optional from `dinnerEarliest` right after the day's program. Unset = unchanged.
   */
  flexibleMeals?: {
    dinnerEarliest: number;
    /**
     * Optional (2026-11-21, Budapest): the optional dinner is a SUGGESTION the customer has not chosen, so it does not mark its
     * restaurant as used for the scheduled meals of later days (a later lunch there is not "the same restaurant as a previous day").
     * Dinner suggestions still avoid each other and the scheduled lunches. Unset (Prague) = the dinner counts as used, as before.
     */
    optionalDinnersApart?: true;
    /**
     * Optional (local test 2026-11-22, Budapest): a lunch BREAK (no restaurant fits) that comes after the day's LAST visit is optional,
     * after the program, like the optional dinner: same time on the timeline, not counted in the program's end, so the day is not shown
     * as "wait until 12:30 for a break". A restaurant lunch, and any lunch between two visits, are unchanged. Unset (Prague) = unchanged.
     */
    optionalLunchBreakAfterProgram?: true;
  };
  /** Optional: food places that sit inside a ticketed or enclosed place (food place id -> that place's id): offered only on a day that visits it. */
  insideStop?: Readonly<Record<string, string>>;
  /**
   * Optional (2026-11-21, Budapest): food place id -> place id. The food place is not the LUNCH of a day that visits that place after
   * lunch (a restaurant inside a market hall: lunch there first would push the hall's visit past its closing). Other days: unchanged.
   */
  onlyAfterStop?: Readonly<Record<string, string>>;
};

export type CityAccommodationRules = {
  /** Geocoder bias centre for a typed hotel / address. */
  center: GeoPoint;
  /** Words that carry no location meaning when matching a geocoder result to the typed text ("hotel", the city name, ...). */
  genericWords: ReadonlySet<string>;
  isWithinBounds: (point: GeoPoint) => boolean;
  nearestCluster: (point: GeoPoint) => { cluster: string; distanceKm: number };
  /** Offline fallback: a known neighbourhood / landmark name typed by the customer -> planner cluster. */
  keywordCluster: (text: string) => string | null;
};

/** Context handed to a city's optional geography repair (every plan, dated or not). */
export type DayGeographyRepairContext = {
  plan: GeneratedPlannerPlan;
  legsByDay: PlannerRouteLeg[][];
  /** The request's engine config (metadata, route optimizer, legs builder). */
  config: DestinationConfig;
  /** Dated plans: whether a place is open on that day number; undefined for flexible plans. */
  isPlaceEligibleForDay?: (placeId: string, dayNumber: number) => boolean;
  /** The place's hours as planned for this trip (seasonal / dated, cities with resolveHoursPerTrip), for trying a day on the clock. */
  hoursForPlace?: (placeId: string) => HoursInfo | undefined;
  /** Cities with resolveHoursPerDay: the place's hours for THAT day's date (dated exceptions, sessions, last entry of that date only). */
  hoursForPlaceOnDay?: (placeId: string, dayNumber: number) => HoursInfo | undefined;
  /** Dated plans: the weekday and month of a day number (null for flexible plans). */
  weekdayForDayNumber?: (dayNumber: number) => Weekday | null;
  monthForDayNumber?: (dayNumber: number) => number | null;
  /** Optional: the ISO date of a day number (dated plans; null without dates). Budapest: timetables bound to a published year. */
  isoDateForDayNumber?: (dayNumber: number) => string | null;
};

/** Context handed to a city's optional post-processing step for dated plans (Barcelona: the beach timing guard). */
export type DatedPlanPostProcessContext = {
  plan: GeneratedPlannerPlan;
  legsByDay: PlannerRouteLeg[][];
  config: DestinationConfig;
  arrivalDate: string;
  resolveHoursForPlace: (placeId: string) => HoursInfo | undefined;
  weekdayForDayNumber: (dayNumber: number) => Weekday | null;
};

/** One dated day as the season rules see it (seasonal notes and suggestions; see CityPlannerModule.season). */
export type SeasonDay = { dayNumber: number; date: string; stopIds: readonly string[]; lastStopId: string | null; programEnd: number | null };

/**
 * Optional seasonal layer (Prague, 2026-11-25: Christmas markets, New Year's Eve). DATED days only; it never changes the schedule.
 * - stopNote: a note on a stop for that date (e.g. the market on the square), or null.
 * - seasonNoteTexts: every text stopNote can return (an edited day drops them before adding the current one, so a note never repeats).
 * - dayNotes: notes shown at the top of a day for that date (stopIds: the day's stops at creation, for a note about a nearby place;
 *   optionalIds: the day's optional suggestions at creation).
 * - eveningSuggestions: optional evening ideas for the trip's days, by day number (the city applies its own limits).
 * - isSeasonalSuggestion / stillSuggested: on an edited day, a seasonal suggestion stays only while it still fits the day.
 */
export type CitySeason = {
  stopNote: (placeId: string, date: string) => string | null;
  seasonNoteTexts: readonly string[];
  dayNotes: (date: string, stopIds?: readonly string[], optionalIds?: readonly string[]) => string[];
  eveningSuggestions: (days: readonly SeasonDay[]) => Map<number, { placeId: string; reason: string }>;
  isSeasonalSuggestion: (placeId: string) => boolean;
  stillSuggested: (placeId: string, day: SeasonDay) => boolean;
};

export type CityPlannerModule = {
  id: string;
  nameAr: string;
  nameEn: string;
  places: CityPlaceData;
  /** Base engine config (metadata, day builder, route optimizer, route legs, presentation); per-request fields are added by the pipeline. */
  destinationConfig: DestinationConfig;
  metadataById: (placeId: string) => PlannerPlaceMetadata | undefined;
  clusterCentroids: Record<string, GeoPoint>;
  accommodation: CityAccommodationRules;
  /** Interests the questionnaire may offer for this city (e.g. no beaches -> no "beachRelax"). */
  supportedInterests: readonly V2PlannerInterest[];
  /** Places that may only appear when the customer chose an experiences / nightlife interest. */
  experiencesGatedPlaceIds: ReadonlySet<string>;
  flagshipCoverageGoals: (context: { surpriseMe: boolean; days: number; interests?: readonly V2PlannerInterest[] }) => FlagshipCoverageGoal[];
  placeSelectionBonus: (interests: readonly V2PlannerInterest[]) => (placeId: string) => number;
  secondaryCoverageGoals: (interests: readonly V2PlannerInterest[], days: number) => SecondaryCoverageGoal[];
  /** One leg between any two place ids (meal-adjacent legs); never invents data -- unknown pairs come back "unresolved" or "estimated". */
  routeLeg: (fromPlaceId: string, toPlaceId: string) => PlannerRouteLeg;
  /**
   * Optional: resolve seasonal schedules and dated exceptions for each trip before planning (tripHours.ts), so the engine
   * checks opening / closing times of seasonal places too. Cities without structured seasons leave it unset (unchanged).
   */
  resolveHoursPerTrip?: boolean;
  /**
   * Optional, with resolveHoursPerTrip: in a plan WITHOUT dates, fixed schedules are planned as stored (not narrowed to the window
   * shared by every open day); only seasonal ("variable") places with `seasonalSchedules` get a planning window. Barcelona, 2026-12-04:
   * narrowing every fixed place dropped visits from plans without dates. Unset = every place is resolved (Prague, Budapest: unchanged).
   */
  undatedKeepsFixedHours?: boolean;
  /**
   * Optional, with resolveHoursPerDay (Barcelona, 2026-12-04): a dated trip's CONTENT is built with the weekly / seasonal hours of
   * its dates (dated closures left out), then each built day is placed on a trip date where every one of its places is open, keeping
   * as many days in place as possible. A dated closure (25 Dec, 1 Jan...) then changes the ORDER of the days, not what the trip
   * visits. Used only when that content has a place closed on its own date and a full placement exists; otherwise the date-aware
   * build is kept. Unset: unchanged (Prague, Budapest).
   */
  closureDayOrder?: boolean;
  /**
   * Optional, with resolveHoursPerTrip: the city's place data for a trip with these dates, BEFORE its hours are resolved (Budapest,
   * 2026-12-03: year-end holidays without a source are not on the clock). It must return the same object when the dates need nothing,
   * so ordinary trips stay identical. Unset: the place data as it is.
   */
  placesForDates?: (places: CityPlaceData, dates: readonly string[] | null) => CityPlaceData;
  /**
   * Optional: a dated day's earliest default start (minutes after midnight) and the notes that explain it (Budapest, 1 January). Used
   * only when the customer chose no start; a chosen start is kept, with `noteCustomerEarlier` when it is earlier. Unset / null: unchanged.
   */
  dayStartFloor?: (isoDate: string) => { minutes: number; noteDefault: string; noteCustomerEarlier: string } | null;
  /**
   * Optional, with resolveHoursPerTrip: every day of a dated trip is planned with ITS OWN date's hours (opening, last entry, dated
   * exceptions, sessions) in selection, the day check, the timeline, the final check and the stop's details; a closure or last entry
   * of one trip day never applies to another. Unset = trip-level hours (unchanged).
   */
  resolveHoursPerDay?: boolean;
  /**
   * Optional, with `resolveHoursPerTrip`: a place the customer adds to a saved plan (planCustomizations.ts) gets the hours planned for
   * that day's date, like the places the planner chose (Budapest: the cruise's published departures). Unset = the stored hours (unchanged).
   */
  tripHoursForAddedPlaces?: boolean;
  /**
   * Optional: places that run only at timetabled departures (Budapest: the evening cruise). In a plan WITHOUT dates they are left out of
   * this request's place list before any pass runs, so no departure time ever shapes which places are chosen or how days are balanced;
   * the city may still show them as a suggestion. Unset = unchanged.
   */
  datedOnlyPlaceIds?: readonly string[];
  /**
   * Optional (Barcelona 2026-12-04): on a dated day, the day's optional nearby suggestions leave out a place known to be closed that day
   * (weekly or dated closure, from the hours resolved for that date). The place stays in the guide. Unset = unchanged.
   */
  optionalNearbyOpenThatDay?: boolean;
  /**
   * Optional: after the plan is built (meals included), re-order a day whose visits or meals would start before opening,
   * run past closing or start after the last entry (plannerTimingGuard.ts). Unset = unchanged behaviour.
   */
  timingGuard?: boolean;
  /**
   * Opt-in, with `timingGuard` (Budapest 2026-12-01): a day whose ONLY problems are meals (a restaurant that closes before the meal
   * ends) keeps its order; the guard's meal step chooses another restaurant instead. Found: a day re-ordered only because its first
   * lunch pick closed early (the National Gallery moved to 10:00 first, a 60-min empty morning) although the meal step alone fixes it.
   * Unset = unchanged (every problem re-orders the day first).
   */
  timingGuardKeepOrderForMealProblems?: boolean;
  /**
   * With `timingGuard`: also choose every restaurant so that the WHOLE meal fits inside its opening hours (a stricter selection that
   * can change days that had no problem). Default = the value of `timingGuard`; false keeps the selection as it was and lets the
   * guard repair only the days that end up with a violation.
   */
  strictMealSelection?: boolean;
  /**
   * Optional: a restaurant is chosen for DINNER only when the whole dinner (from its representative time, MEAL_ASSUMED_DURATION_MINUTES)
   * fits inside its verified opening hours, also in an undated plan: on the plan date, or else on at least one weekday. Hours that
   * cannot be verified still never exclude a place. Narrower than strictMealSelection (dinner only, no other meal changes).
   */
  dinnerFitsServiceHours?: boolean;
  /**
   * Optional: count the trip to and from each meal on the day's clock, place lunch from the real timeline, check each
   * restaurant against the meal's estimated start, and reuse another day's restaurant rather than leave a meal slot empty.
   * Unset = unchanged behaviour (Barcelona).
   */
  mealLegsInTimeline?: boolean;
  /**
   * Optional, the clock part of `mealLegsInTimeline` only: the trip to and from each meal is counted on the day's clock with the
   * real (or estimated) leg instead of a flat margin, and the walk to the next stop starts at the meal. Meal choice and lunch
   * position are unchanged. Implied by `mealLegsInTimeline`.
   */
  mealTransfersInTimeline?: boolean;
  /**
   * Optional, the timing-guard part of `mealLegsInTimeline` only: a stop that still runs past closing or starts after the last entry
   * once the day is re-ordered leaves the day and becomes its optional suggestion (plannerTimingGuard.ts), instead of staying as a
   * cut-short visit with a warning. Barcelona, 2026-12-04. Implied by `mealLegsInTimeline`. Unset = unchanged.
   */
  dropLateStops?: boolean;
  /**
   * Optional, with timingGuard (Barcelona, 2026-12-04): the guard also repairs days that have no violation, and repairs before it drops.
   * - Order: a day is re-ordered when another order of the same stops waits less (an empty morning before a late opening, a gap before
   *   a midday opening) or keeps more daylight visits before the sunset estimate (`daylightLateMinutes`), with no new problem.
   * - A late stop that must leave a day: the removal that keeps the most visit time (a small garden rather than a 3-hour museum), then
   *   another day of the trip where it fits within that day's own hours, and only then an optional suggestion of its day, which is
   *   offered only when some position of that day really fits its hours. Otherwise it is not offered on that day.
   * - `startsAfterDark`: a daylight-only place (a garden, park or beach, not a viewpoint visited for the sunset) whose visit would START
   *   after the sunset estimate leaves its day the same way (another day, else a real daylight slot as a suggestion, else not offered).
   * Unset = the guard as before (Prague, Budapest).
   */
  guardDayRepair?: {
    daylightLateMinutes?: (placeId: string, endMinutes: number, month: number | null) => number;
    startsAfterDark?: (placeId: string, startMinutes: number, month: number | null) => boolean;
  };
  /**
   * Optional: the planner metadata for this request's interests (Prague: "food" no longer scores shopping places, which share
   * the legacy foodShoppingNightlife key). Unset = the city's metadata unchanged (Barcelona).
   */
  metadataForInterests?: (v2Interests: readonly V2PlannerInterest[], surpriseMe: boolean) => PlannerPlaceMetadata[];
  /**
   * Optional: how well a place matches this request's interests (0-10). The day builder and the day balance only ADD places
   * that reach the city's threshold (flagships and must-visits excepted), and a strong match is never cut to an outside stop.
   */
  placeRelevance?: (v2Interests: readonly V2PlannerInterest[], surpriseMe: boolean) => (placeId: string) => number;
  /** With `placeRelevance`: the lowest match (0-10) a place needs to be added; default 5. */
  relevanceThreshold?: number;
  /**
   * Optional, with `placeRelevance`: the threshold for THIS request (trip length, interests). A city may lower it for a trip
   * that is longer than its strongly matching places can fill, instead of leaving days nearly empty.
   */
  relevanceThresholdFor?: (context: { days: number; relevance: (placeId: string) => number }) => number;
  /**
   * Optional (2026-11-21, Budapest): places that a NEW plan of `days` days is not built with (still offered by the "add" button). Lets a
   * city add places for longer trips without changing the plans of the lengths it already sells. Unset = every place.
   */
  placesNotForTrip?: (days: number, request?: { relevance: ((placeId: string) => number) | null; surpriseMe: boolean; withExtraPlaces?: boolean; withBaths?: boolean; dates?: readonly string[] | null }) => ReadonlySet<string>;
  /**
   * Optional (2026-12-01, Budapest): module fields for a trip of `days` days, applied once per new plan (v2CityPipeline) and per saved plan
   * (savedPlanCity), so an edit is timed like the plan was built. Lets a city change timing for longer trips without changing the plans of
   * the lengths it already sells. Unset = the module as it is.
   */
  forTripDays?: (days: number) => Partial<Pick<CityPlannerModule, "metadataById" | "mealStops">>;
  /**
   * Optional (2026-11-21, Budapest): a previous, valid planning variant of this city, tried only when the plan shows the quality signal
   * `when` (e.g. a long wait). The plan with the lower `cost` is returned; the variant must beat this plan by `minGain`. The variant itself
   * has no fallback (no recursion). Unset = one plan, as before.
   */
  fallbackVariant?: { module: () => CityPlannerModule; when: (data: V2Plan) => boolean; cost: (data: V2Plan) => number; minGain: number };
  /**
   * Opt-in (Budapest 2026-12-03, owner): a plan with a day that has no visit is never returned as a valid plan; generation fails with
   * EMPTY_DAY_ERROR_AR instead. The same check refuses such a request before payment (planPreflight.ts). Unset: unchanged.
   */
  rejectEmptyDays?: boolean;
  /**
   * Opt-in (2026-12-13, Barcelona, owner «اعمل الثلاثة»): a day that waits more than an hour before something that starts before 19:00
   * (most often a fixed session: the tapas tour, the paella class) gets a nearby visit in that time, added like «إضافة مكان» (every add
   * rule kept), only when the wait gets shorter and the day keeps its lunch and its end. Unset: unchanged.
   */
  fillLongWaits?: boolean;
  /** Optional (2026-11-21, Budapest): the trip-wide similarity caps for a trip of `days` days. Unset = the city's fixed caps. */
  similarityGroupsFor?: (days: number) => SimilarityGroup[];
  /** One day's legs, used by the reclaim / cross-day / trip-composition passes when they test a changed day. Omit to use
   * Barcelona's checked route table (Barcelona omits it, so those passes behave exactly as before). */
  buildDayRouteLegs?: (day: PlannerDay) => PlannerRouteLeg[];
  operationalWarnings: (placeId: string, weekday?: Weekday | null) => PlannerOperationalWarning[] | undefined;
  mealStops: CityMealStopRules;
  /** Optional extra pass for dated plans after the closure repair (Barcelona: beach timing). */
  postProcessDatedPlan?: (context: DatedPlanPostProcessContext) => { plan: GeneratedPlannerPlan; legsByDay: PlannerRouteLeg[][] };
  /**
   * Optional: flagships the Surprise Me composition pass must never move, for a city other than Barcelona. When set, that pass also
   * classifies places from this city's own `places` (Barcelona omits it: Barcelona's guide and Must-See policy, unchanged).
   */
  compositionProtectedPlaceIds?: readonly string[];
  /**
   * Optional last geography repair for every plan, run after the day passes and before the accommodation Day-1 order and the
   * date safety net. It may reorder stops and swap stops between days but must keep the trip's set of places (Barcelona omits it).
   */
  repairDayGeography?: (context: DayGeographyRepairContext) => { plan: GeneratedPlannerPlan; legsByDay: PlannerRouteLeg[][] };
  /**
   * Optional, with repairDayGeography: after the plan is resolved, the city may change day orders or move places between days. `data`
   * and every `build` result are the schedule the customer gets: resolved (restaurants, meals, every transfer) AND passed through the
   * timing guard; the returned `data` is used as is. It must keep the trip's places and their lengths. `accommodationAnchored`: day 1's
   * order follows the accommodation (keep it). Unset = unchanged.
   */
  reviewResolvedPlan?: (input: {
    context: DayGeographyRepairContext;
    plan: GeneratedPlannerPlan;
    legsByDay: PlannerRouteLeg[][];
    data: V2Plan;
    build: (plan: GeneratedPlannerPlan, legsByDay: PlannerRouteLeg[][]) => V2Plan;
    accommodationAnchored: boolean;
    /** With `undatedCandidates` on a dated request: the same request planned without dates (a source of candidates, not a replacement). */
    undatedPlan?: GeneratedPlannerPlan;
    /** This request's place relevance (0-10), when the city has `placeRelevance`. */
    relevance?: (placeId: string) => number;
  }) => { plan: GeneratedPlannerPlan; legsByDay: PlannerRouteLeg[][]; data: V2Plan };
  /**
   * Optional, with reviewResolvedPlan (Budapest, owner 2026-12-03, food round): the food the review stages plan with. Every build inside
   * the review uses `view(city)`, so food added later never moves a visit between days. The reviewed visits (places, days, order) are
   * then built once more with the full food: meals may change, times within a day may move. A day whose visits would change in that last
   * build keeps the planning food (`extraOn` of its visits is excluded on that day; at most 3 rounds, else the reviewed plan as is).
   * Unset: one food for every build.
   */
  planningFood?: {
    view: (city: CityPlannerModule) => CityPlannerModule;
    extraOn: (stopIds: readonly string[]) => readonly string[];
  };
  /**
   * Optional, with reviewResolvedPlan (Budapest test-only experiments): on a dated request of up to 4 days the pipeline also plans the
   * same request without dates ONCE (that inner run never does this again) and passes its plan as `undatedPlan`. Unset = never.
   */
  undatedCandidates?: boolean;
  /**
   * Optional daylight policy (Budapest): minutes a "prefers daylight" visit ending at endMinutes runs after the city's monthly sunset
   * ESTIMATE (0 when the place has no such preference or the day has no date), and the note shown on such a stop. Applied alike when a
   * plan is created and when it is edited (the note; adding such a place picks the position that keeps it before the estimate). Never a
   * closure: places that truly need daylight are held by their own hours. Unset: no daylight rule.
   */
  daylight?: { lateMinutes: (placeId: string, endMinutes: number, month: number | null) => number; noteAr: (month: number) => string };
  /** Optional seasonal layer for dated plans (see CitySeason). Unset: nothing seasonal. */
  season?: CitySeason;
  /**
   * Optional (Prague): a place the customer adds is tried at EVERY position of the day, each trial being the whole day rebuilt (legs,
   * opening hours, meals, fixed sessions, daylight); it is offered only when some position works, and it is added at the best one.
   * Unset: a place is tried and added at the end of the day only (Barcelona; Budapest keeps its daylight positioning).
   */
  addAtBestPosition?: boolean;
  /**
   * Optional (Prague): a customer's move, drag or duration change that would make a place of the day miss its opening hours or last
   * entry (a NEW schedule problem) is refused with "edit_infeasible" and not saved; the screen explains why. Unset: such an edit is
   * saved and the stop shows the "time is tight" warning (Barcelona, Budapest).
   */
  rejectEditsThatBreakHours?: boolean;
  /** Optional (Prague): groups of places that are one kind of visit; a place is not offered for adding while another member is in the trip. */
  exclusiveGroups?: readonly (readonly string[])[];
  /**
   * Optional (Budapest): the day title and summary for the places a day has NOW, the same texts a new plan gets for those places. Used
   * for every day whose places or order the customer changed, so the title and summary never name a removed place. `otherTitles` are
   * the titles of the plan's other days (a repeated title gets the first stop, as when the plan is created). Unset: an edited day keeps
   * the title and summary it was generated with (Prague, Barcelona).
   */
  editedDayText?: (placeIds: readonly string[], dayNumber: number, otherTitles: ReadonlySet<string>) => { title: string; summary: string };
  /**
   * Optional (Budapest): a SAVED plan as it is shown, for texts whose wording changed after it was saved (the day titles of 2026-12-03).
   * Display only: it never changes places, order or times, and nothing is written back. Unset: the saved plan is shown as it is.
   */
  storedPlanForDisplay?: (plan: V2Plan) => V2Plan;
  /** Shown when the content cannot fill every requested day (keeps the existing Barcelona wording for Barcelona). */
  capacityWarning: (daysGenerated: number) => string;
  /** Optional: the short "outside only" visit of a paid place (minutes, and the outside access hours when the outside closes). */
  outsideVisit?: (placeId: string) => { visitDurationMinutes: number; hours?: HoursInfo } | undefined;
  /**
   * Optional: estimated adult entry ticket of a place in the city's currency (0 = free, null = paid but the price is not known,
   * undefined = not an entry place). Shown as an estimate only; unset = no ticket estimates (Barcelona).
   */
  ticketEstimate?: { currency: string; forPlace: (placeId: string) => number | null | undefined };
};
