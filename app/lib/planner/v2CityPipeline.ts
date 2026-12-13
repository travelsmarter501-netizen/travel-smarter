import "server-only";

import { generateTravelPlan } from "./travelPlannerEngine";
import { resolveAccommodationLocation } from "./accommodationLocationProvider";
import { buildDateEligibility, findDatedPlanClosureViolations, hoursLookupForPlaces, repairDatedPlanClosureViolations } from "./barcelonaV2DateEligibility";
import { parseIsoDate, inclusiveDayCount, addDaysToIsoDate, weekdayOfIsoDate } from "./dateOnly";
import { V2_PLANNER_INTERESTS } from "./v2PlannerTypes";
import { mapV2InterestsToLegacy, mapSingleV2InterestToLegacy, SURPRISE_ME_LEGACY_INTERESTS } from "./v2InterestAdapter";
import type { V2PlannerInterest } from "./v2PlannerTypes";
import type { PlannerPreferences } from "./plannerTypes";
import { hoursOfPlaceIn, resolveV2Plan, type V2Day, type V2Plan } from "./barcelonaV2Resolve";
import type { DestinationConfig } from "./destinationConfig";
import type { CityPlannerModule, DayGeographyRepairContext } from "./cityPlannerModule";
import { applyCrossDayOptimization } from "./plannerCrossDayOptimizer";
import { applyNaturalClusterReclaim } from "./plannerNaturalClusterReclaim";
import { applyTripCompositionPass } from "./plannerTripCompositionPass";
import { preferAccommodationAnchoredStart } from "./plannerRouteOptimizer";
import { resolvePlannerPlace } from "../readyPlan";
import { resolvePlacesForTrip, tripDates } from "./tripHours";
import { buildWithClosureDayOrder } from "./closureDayOrder";
import { applyTimingGuard } from "./plannerTimingGuard";
import { addAnywhere, addCandidates, applyPlanChange, applyPlanCustomizations, type AddRequest, type PlanCustomizations } from "./planCustomizations";

/**
 * Personalized Planner V2 -- the city-independent generation pipeline (multi-city foundation).
 *
 * This is the body that used to live in app/smart-planner/barcelona-v2/actions.ts, unchanged except that every
 * Barcelona-specific value (place data, destination config, accommodation rules, Teleferic gate, flagship goals,
 * personalization bonus, shopping coverage, cluster centroids, beach timing guard, capacity text) now comes from the
 * `city` module. Barcelona's module (barcelonaCityModule.ts) supplies exactly the old values, so Barcelona output is
 * byte-identical (see docs/PROJECT_PLAN.md for the snapshot proof).
 *
 * Callers: only generateBarcelonaPlanV2 (actions.ts), which picks the module from the destination id. It is not a
 * Server Action; generation is only reachable through lib/commerce/personalizedPlan.ts after its ownership checks.
 *
 * Two-layer interest strategy (see v2InterestAdapter.ts / barcelonaV2Supplementary.ts):
 * - Layer A: V2 interests -> legacy PlannerInterest[] (coarse signal for MAIN VISIT stop selection).
 * - Layer B: food/shopping/nightlife resolved separately from the city's real food/shopping/nightlife lists.
 */

export type GenerateCityPlanV2Input = {
  destinationId: string;
  dateMode: "flexible" | "specific";
  durationDays?: number;
  arrivalDate?: string;
  departureDate?: string;
  interests: string[];
  accommodation: { booked: boolean; text?: string };
  /** Surprise Me: when true, `interests` is ignored and SURPRISE_ME_LEGACY_INTERESTS is used. Omitted = false. */
  surpriseMe?: boolean;
  /**
   * Opt-in (Budapest, 2026-12-12): also plan with the city's extra places (placesNotForTrip). Only the check before payment sets it, on a
   * second build after the normal plan failed the check (planPreflight.ts); every other build leaves it unset.
   */
  withExtraPlaces?: boolean;
  /** With withExtraPlaces: also the city's second group of extra places (Budapest: the baths), on the third build before payment. */
  withBaths?: boolean;
};

export type GenerateCityPlanV2Result = { ok: true; data: V2Plan } | { ok: false; error: string };

function isV2PlannerInterest(value: unknown): value is V2PlannerInterest {
  return typeof value === "string" && (V2_PLANNER_INTERESTS as readonly string[]).includes(value);
}

export const MAX_SUPPORTED_DAYS = 10;
const MIN_SUPPORTED_DAYS = 1;

/**
 * Opt-in (city.fallbackVariant, Budapest 2026-11-21): when the plan shows the city's quality signal, the same request is also planned with
 * the city's previous valid variant, and the plan with the lower cost is returned (the variant must win by its minGain). Unset: one plan.
 */
export async function generateCityPlanV2(baseCity: CityPlannerModule, input: GenerateCityPlanV2Input): Promise<GenerateCityPlanV2Result> {
  const result = await generateCityPlanV2Chosen(baseCity, input);
  // Opt-in (city.rejectEmptyDays): a plan with a day without any visit is not a valid plan.
  if (baseCity.rejectEmptyDays && result.ok && result.data.days.some((day) => day.stops.length === 0)) return { ok: false, error: EMPTY_DAY_ERROR_AR };
  if (!result.ok || baseCity.rejectEmptyDays) return result;
  const request: AddRequest = { interests: input.surpriseMe === true ? [] : (input.interests.filter(isV2PlannerInterest) as V2PlannerInterest[]), surpriseMe: input.surpriseMe === true };
  let data = result.data;
  if (data.days.some((day) => day.stops.length < MIN_DAY_STOPS)) data = fillNearlyEmptyDays(baseCity, data, request);
  if (baseCity.fillLongWaits) data = fillLongWaits(baseCity, data, request);
  return data === result.data ? result : { ok: true, data };
}

/** See CityPlannerModule.fillLongWaits. A wait is the time between two entries of the day, minus the way between them. */
const LONG_WAIT_MINUTES = 60;
const LONG_WAIT_BEFORE = 19 * 60;
const MAX_WAIT_ADDS_PER_DAY = 2;
const MAX_WAIT_CANDIDATES = 12;
const WAIT_FILL_EXTRA_TRAVEL = 30;
function legMinutesIn(day: V2Day, fromId: string, toId: string): number {
  for (const leg of [...day.legs, ...Object.values(day.mealLegs ?? {})]) {
    if (leg.fromPlaceId !== fromId || leg.toPlaceId !== toId) continue;
    const option = leg.options.find((o) => o.mode === leg.recommendedMode) ?? leg.options[0];
    if (option) return option.durationMinutesMax;
  }
  return 15;
}
function longWaitMinutes(day: V2Day): number {
  const timeline = day.timeline;
  if (!timeline) return 0;
  const entries = [
    ...timeline.stops.map((s) => ({ id: s.placeId, start: s.startMinutes, end: s.endMinutes, evening: false })),
    ...timeline.meals.filter((m) => !m.optional).map((m) => ({ id: m.placeId, start: m.startMinutes, end: m.endMinutes, evening: m.mealType === "dinner" || m.mealType === "tapas" })),
  ].sort((a, b) => a.start - b.start);
  let total = 0;
  for (let i = 1; i < entries.length; i++) {
    const next = entries[i];
    if (next.evening || next.start >= LONG_WAIT_BEFORE) continue;
    const wait = next.start - entries[i - 1].end - legMinutesIn(day, entries[i - 1].id, next.id);
    if (wait > LONG_WAIT_MINUTES) total += wait;
  }
  return total;
}
const hasLunch = (day: V2Day) => (day.mealStops ?? []).some((m) => m.mealType === "lunch");
const noteCount = (day: V2Day) => day.stops.reduce((sum, s) => sum + s.warnings.length, 0);
function fillLongWaits(city: CityPlannerModule, plan: V2Plan, request: AddRequest): V2Plan {
  let customizations: PlanCustomizations = {};
  const dayOf = (c: PlanCustomizations, dayNumber: number) => applyPlanCustomizations(city, plan, c).days.find((d) => d.dayNumber === dayNumber)!;
  for (const baseDay of plan.days) {
    if (longWaitMinutes(baseDay) === 0) continue;
    for (let added = 0; added < MAX_WAIT_ADDS_PER_DAY; added++) {
      const before = dayOf(customizations, baseDay.dayNumber);
      const wait = longWaitMinutes(before);
      if (wait === 0) break;
      let accepted: PlanCustomizations | null = null;
      for (const placeId of addCandidates(city, plan, customizations, baseDay.dayNumber, request).slice(0, MAX_WAIT_CANDIDATES)) {
        // The add button's candidates (near the day, the customer's interests), placed where they cost the day least (bestAddOrder via
        // addAnywhere, up to the add button's 30 more minutes of transfers): Barcelona's add button itself puts a place last.
        const next = addAnywhere(city, plan, customizations, baseDay.dayNumber, placeId, WAIT_FILL_EXTRA_TRAVEL);
        if (!next) continue;
        const after = dayOf(next, baseDay.dayNumber);
        if (longWaitMinutes(after) >= wait) continue;
        if (hasLunch(before) && !hasLunch(after)) continue;
        if ((after.timeline?.activityEndMinutes ?? 0) > (before.timeline?.activityEndMinutes ?? 0)) continue;
        if (noteCount(after) > noteCount(before)) continue;
        accepted = next;
        break;
      }
      if (!accepted) break;
      customizations = accepted;
    }
  }
  return Object.keys(customizations).length ? applyPlanCustomizations(city, plan, customizations) : plan;
}

/**
 * 2026-12-13 (pre-payment review; cities without rejectEmptyDays, Barcelona and Prague): a day with fewer than MIN_DAY_STOPS visits (a
 * holiday when most places close) is filled the way the customer's «إضافة مكان» button would fill it: an open, matching place near the
 * day's route (addCandidates + applyPlanChange, every add rule kept), one at a time, until the day has FILL_TARGET_STOPS visits or nothing
 * fits. A day still under MIN_DAY_STOPS (the chosen interests have nothing open that day, e.g. nightlife on 24 Dec) is then filled with
 * the city's general places ("surprise me"). Days that already have enough visits are never touched.
 */
const MIN_DAY_STOPS = 2;
const FILL_TARGET_STOPS = 3;
const EMPTY_DAY_EXTRA_TRAVEL = 45;
function fillNearlyEmptyDays(city: CityPlannerModule, plan: V2Plan, request: AddRequest): V2Plan {
  let customizations: PlanCustomizations = {};
  const stopsOn = (dayNumber: number) => applyPlanCustomizations(city, plan, customizations).days.find((d) => d.dayNumber === dayNumber)?.stops.length ?? 0;
  const fill = (dayNumber: number, asked: AddRequest) => {
    for (let added = 0; added < FILL_TARGET_STOPS; added++) {
      if (stopsOn(dayNumber) >= FILL_TARGET_STOPS) return;
      let next: PlanCustomizations | null = null;
      for (const placeId of addCandidates(city, plan, customizations, dayNumber, asked)) {
        next = applyPlanChange(city, plan, customizations, { kind: "add", dayNumber, placeId }, asked);
        if (next) break;
      }
      if (!next) return;
      customizations = next;
    }
  };
  for (const day of plan.days) {
    if (day.stops.length >= MIN_DAY_STOPS) continue;
    fill(day.dayNumber, request);
    if (stopsOn(day.dayNumber) < MIN_DAY_STOPS && !request.surpriseMe) fill(day.dayNumber, { interests: [], surpriseMe: true });
    // A day with no visit has no route to be "near": the city's best-known places that fit the day's hours, wherever they are.
    if (stopsOn(day.dayNumber) < MIN_DAY_STOPS) {
      const general = city.placeRelevance ? city.placeRelevance([], true) : null;
      const ids = city.destinationConfig.plannerMetadata.map((m) => m.placeId).sort((a, b) => (general ? general(b) - general(a) : 0));
      for (const placeId of ids) {
        if (stopsOn(day.dayNumber) >= FILL_TARGET_STOPS) break;
        const next = addAnywhere(city, plan, customizations, day.dayNumber, placeId, EMPTY_DAY_EXTRA_TRAVEL);
        if (next) customizations = next;
      }
    }
  }
  return Object.keys(customizations).length ? applyPlanCustomizations(city, plan, customizations) : plan;
}

/** Customer text (2026-12-03), AI-written, not reviewed by the owner. */
export const EMPTY_DAY_ERROR_AR = "ما قدرنا نبني برنامج لكل يوم من رحلتك بهالتواريخ والاهتمامات. جرّب تغيّر التواريخ أو تضيف اهتمامات.";

async function generateCityPlanV2Chosen(baseCity: CityPlannerModule, input: GenerateCityPlanV2Input): Promise<GenerateCityPlanV2Result> {
  const first = await generateCityPlanV2Once(baseCity, input);
  const fallback = baseCity.fallbackVariant;
  if (!fallback || !first.ok || !fallback.when(first.data)) return first;
  const alternative = await generateCityPlanV2Once({ ...fallback.module(), fallbackVariant: undefined }, input);
  return alternative.ok && fallback.cost(alternative.data) + fallback.minGain <= fallback.cost(first.data) ? alternative : first;
}

async function generateCityPlanV2Once(baseCity: CityPlannerModule, input: GenerateCityPlanV2Input): Promise<GenerateCityPlanV2Result> {
  try {
    if (!input || typeof input !== "object") {
      return { ok: false, error: "طلب غير صالح." };
    }

    if (input.destinationId !== baseCity.id) {
      return { ok: false, error: "الوجهة غير مدعومة في هذا الإصدار التجريبي." };
    }

    // Seasonal hours / dated exceptions resolved for THIS trip's dates (cities that opt in; see tripHours.ts). Every other city
    // keeps its place data object unchanged.
    const datesOfTrip =
      input.dateMode === "specific" && typeof input.arrivalDate === "string" && typeof input.departureDate === "string" ? tripDates(input.arrivalDate, input.departureDate) : null;
    const placesFor = (dates: readonly string[] | null) => (baseCity.placesForDates ? baseCity.placesForDates(baseCity.places, dates) : baseCity.places);
    let city: CityPlannerModule = baseCity.resolveHoursPerTrip ? { ...baseCity, places: resolvePlacesForTrip(placesFor(datesOfTrip), datesOfTrip, { undatedKeepsFixedHours: baseCity.undatedKeepsFixedHours }) } : baseCity;
    // Opt-in (city.resolveHoursPerDay): every day of a dated trip uses ITS OWN date's hours (opening, last entry, dated exceptions,
    // sessions), never a closure or last entry of another trip day. One resolution per date, cached. Unset: the trip-level data above.
    const perDay = !!baseCity.resolveHoursPerDay && !!datesOfTrip;
    const cityByDate = new Map<string, CityPlannerModule>();
    const cityOnDate = (isoDate: string | null | undefined): CityPlannerModule => {
      if (!perDay || !isoDate) return city;
      let dayCity = cityByDate.get(isoDate);
      if (!dayCity) cityByDate.set(isoDate, (dayCity = { ...city, places: resolvePlacesForTrip(placesFor([isoDate]), [isoDate]) }));
      return dayCity;
    };
    const tripHoursLookup = hoursLookupForPlaces(city.places);
    const lookupByDate = new Map<string, ReturnType<typeof hoursLookupForPlaces>>();
    const getHours: ReturnType<typeof hoursLookupForPlaces> = perDay
      ? (placeId, isoDate) => {
          if (!isoDate) return tripHoursLookup(placeId);
          let lookup = lookupByDate.get(isoDate);
          if (!lookup) lookupByDate.set(isoDate, (lookup = hoursLookupForPlaces(cityOnDate(isoDate).places)));
          return lookup(placeId);
        }
      : tripHoursLookup;

    if (input.dateMode !== "flexible" && input.dateMode !== "specific") {
      return { ok: false, error: "طريقة تحديد الموعد غير صالحة." };
    }

    // ── Derive an authoritative day count + (for specific mode) an eligibility callback ──
    let days: number;
    let arrivalDateForResolution: string | null = null;
    let eligibilityFn: ((placeId: string, dayNumber: number) => boolean) | null = null;

    if (input.dateMode === "flexible") {
      if (
        typeof input.durationDays !== "number" ||
        !Number.isInteger(input.durationDays) ||
        input.durationDays < MIN_SUPPORTED_DAYS ||
        input.durationDays > MAX_SUPPORTED_DAYS
      ) {
        return { ok: false, error: "عدد الأيام لازم يكون رقم صحيح بين 1 و10." };
      }
      days = input.durationDays;
    } else {
      if (typeof input.arrivalDate !== "string" || typeof input.departureDate !== "string") {
        return { ok: false, error: "تاريخ الوصول والمغادرة مطلوبان." };
      }
      const arrivalParts = parseIsoDate(input.arrivalDate);
      const departureParts = parseIsoDate(input.departureDate);
      if (!arrivalParts || !departureParts) {
        return { ok: false, error: "صيغة التاريخ غير صحيحة." };
      }

      const count = inclusiveDayCount(input.arrivalDate, input.departureDate);
      if (count === null) {
        return { ok: false, error: "تاريخ المغادرة لازم يكون بعد أو بنفس تاريخ الوصول." };
      }
      if (count > MAX_SUPPORTED_DAYS) {
        return { ok: false, error: "الخطة بتغطي لحد 10 أيام. اختار تواريخ لحد 10 أيام." };
      }

      days = count;
      arrivalDateForResolution = input.arrivalDate;
      eligibilityFn = buildDateEligibility(input.arrivalDate, getHours);
      // Opt-in (city.datedOnlyPlaceIds, Budapest; 2026-12-03): a dated-only place (season market, exhibition, timetabled cruise) exists
      // only on the dates whose place data carries it. buildDateEligibility reads a missing place as open ("absence of data is not
      // evidence"), so a stage that names such a place directly (the holiday stage's market group, the rainy-day alternative) could put
      // it on a date outside its season (measured: the Vörösmarty market, season to 31 Dec, on 1 Jan 16:30). Here it is not eligible on
      // a day whose data lacks it. Places present that day, and every other city (no datedOnlyPlaceIds), are unchanged.
      const datedOnly = new Set(baseCity.datedOnlyPlaceIds ?? []);
      const byDate = eligibilityFn;
      const tripDays = datesOfTrip;
      if (byDate && tripDays && datedOnly.size > 0) {
        eligibilityFn = (placeId, dayNumber) => {
          if (datedOnly.has(placeId)) {
            const date = tripDays[dayNumber - 1];
            if (!date || getHours(placeId, date) === undefined) return false;
          }
          return byDate(placeId, dayNumber);
        };
      }
    }

    // Opt-in (city.forTripDays): fields for a trip of this length (the per-date cities above are built from `city` when first used).
    if (baseCity.forTripDays) city = { ...city, ...baseCity.forTripDays(days) };

    const surpriseMe = input.surpriseMe === true;

    let v2Interests: V2PlannerInterest[];
    let primaryInterest: PlannerPreferences["primaryInterest"];
    let legacyInterests: PlannerPreferences["interests"];

    if (surpriseMe) {
      // Planner Intelligence Upgrade: a real independent mode now, not a hidden 3-interest
      // selection -- `interests` is ignored entirely (whatever the client sent, even if
      // non-empty from a stale build). Widened to 5 legacy interests for genuine diversity
      // (see SURPRISE_ME_LEGACY_INTERESTS's own doc comment for why footballExperiences is
      // deliberately excluded); no primaryInterest, since no single interest was chosen.
      v2Interests = [];
      primaryInterest = undefined;
      legacyInterests = SURPRISE_ME_LEGACY_INTERESTS;
    } else {
      if (!Array.isArray(input.interests) || input.interests.length === 0 || !input.interests.every(isV2PlannerInterest) || !input.interests.every((interest) => city.supportedInterests.includes(interest as V2PlannerInterest))) {
        return { ok: false, error: "اختر اهتمامًا واحدًا صحيحًا على الأقل." };
      }
      v2Interests = input.interests as V2PlannerInterest[];
      if (new Set(v2Interests).size !== v2Interests.length) {
        return { ok: false, error: "لا يمكن تكرار نفس الاهتمام أكثر من مرة." };
      }

      // No user-facing primaryInterest question in V2 -- derived internally, only when exactly
      // one interest is selected.
      primaryInterest = v2Interests.length === 1 ? mapSingleV2InterestToLegacy(v2Interests[0]) : undefined;
      legacyInterests = mapV2InterestsToLegacy(v2Interests);
    }

    if (!input.accommodation || typeof input.accommodation !== "object" || typeof input.accommodation.booked !== "boolean") {
      return { ok: false, error: "بيانات السكن غير صالحة." };
    }
    let accommodation: PlannerPreferences["accommodation"];
    if (input.accommodation.booked) {
      const trimmedText = typeof input.accommodation.text === "string" ? input.accommodation.text.trim() : "";
      if (trimmedText) {
        // Accommodation Geo Intelligence (Geoapify Live Integration): tries the live Geoapify
        // provider first -- see accommodationLocationProvider.ts's own header -- falls back to
        // the offline keyword matcher, then to fully unresolved. Never guessed.
        const location = await resolveAccommodationLocation(trimmedText, city.accommodation);
        accommodation = {
          text: trimmedText,
          useAsDailyAnchor: true,
          cluster: location.status === "resolved" ? (location.plannerCluster ?? null) : null,
          coordinates: location.latitude !== undefined && location.longitude !== undefined ? { lat: location.latitude, lng: location.longitude } : null,
          formattedAddress: location.formattedAddress ?? null,
          resolutionSource: location.source === "geoapify" || location.source === "google_places" || location.source === "keyword" ? location.source : null,
        };
      }
    }
    // Accommodation Geo Intelligence: true only when the customer actually entered accommodation
    // text but resolution (geocoding + keyword fallback, in that order) still came up empty --
    // never true when no accommodation was entered at all.
    const accommodationResolutionFailed = !!(accommodation && !accommodation.cluster);

    const preferences: PlannerPreferences = { interests: legacyInterests, primaryInterest, accommodation };

    // Teleferic Conditional Eligibility: eligible as a MAIN stop only when the customer
    // explicitly selected "🎟️ تجارب وترفيه" (footballExperiences + nightlife) -- never from
    // popular/natureViews/cultureHistory/beachRelax relevance, proximity, or cluster score, and
    // -- since Surprise Me never sets either of those two V2 keys -- excluded from Surprise Me
    // under the same general rule, with no separate special-case needed.
    const experiencesSelected = v2Interests.includes("footballExperiences") || v2Interests.includes("nightlife");
    const teleferixEligibility = (placeId: string): boolean => !city.experiencesGatedPlaceIds.has(placeId) || experiencesSelected;

    // ── Per-request destination config: the expanded V2 pool, plus the Teleferic gate (always)
    // and specific-date eligibility (when applicable), composed into one callback ──
    const isPlaceEligibleForDay = (placeId: string, dayNumber: number): boolean => {
      if (!teleferixEligibility(placeId)) return false;
      return eligibilityFn ? eligibilityFn(placeId, dayNumber) : true;
    };
    // Fix 3-Day Surprise Me Camp Nou Coverage: per-request flagship goals, identical to the
    // static default for every request except Surprise Me at 3+ days -- see
    // getBarcelonaFlagshipCoverageGoals's own doc comment in barcelonaMustSeePolicy.ts for the
    // full root-cause/evidence. V1 (generateBarcelonaSmartPlan.ts) never calls this and keeps
    // using the static BARCELONA_DAY_BUILDER_CONFIG.flagshipCoverageGoals unchanged.
    // 2026-12-13 (pre-payment review): a dated trip never requires a flagship that is closed on every one of its days (Prague Castle on
    // 24 Dec made a 1-day plan empty). Undated trips and flagships open on any trip day are unchanged.
    const flagshipCoverageGoals = city
      .flagshipCoverageGoals({ surpriseMe, days, interests: v2Interests })
      .map((goal) => {
        if (!eligibilityFn) return goal;
        const candidates = goal.candidates.filter((id) => Array.from({ length: days }, (_, i) => i + 1).some((n) => isPlaceEligibleForDay(id, n)));
        return { ...goal, candidates, minCoverage: Math.min(goal.minCoverage, candidates.length) };
      })
      .filter((goal) => goal.candidates.length > 0);
    // P1 Personalization Fix (Shopping/Nightlife): built from the REAL, un-collapsed v2Interests
    // -- always a no-op (0 for every place) for Surprise Me, which sets v2Interests to `[]`. See
    // barcelonaV2PersonalizationScoring.ts for the full root-cause note and candidate rationale.
    const placeSelectionBonus = city.placeSelectionBonus(v2Interests);
    // Round 2 Fix (Shopping Personalization): a bounded, non-flagship trip-level coverage
    // target -- see barcelonaV2PersonalizationScoring.ts's own doc comment. Always [] for
    // Surprise Me (v2Interests is []) and for any request that didn't select "shopping", so
    // secondaryCoverageGoals is a true no-op (byte-identical to omitting it) in those cases.
    const secondaryCoverageGoals = city.secondaryCoverageGoals(v2Interests, days);
    // Cities with metadataForInterests / placeRelevance (Prague): scores and additions follow this request's interests.
    const metadataForRequest = city.metadataForInterests ? city.metadataForInterests(v2Interests, surpriseMe) : city.destinationConfig.plannerMetadata;
    // Opt-in (city.datedOnlyPlaceIds): a timetabled place stays in this request's list only when at least one day of the trip has a known
    // departure (dated plans, open that day). Without dates, or with no departure on any trip day, no pass ever sees it. Unset: same list.
    // 2026-12-03: the place must also EXIST on that day (a seasonal place exists only in trips of its season; a missing place reads as open).
    const hasKnownDeparture = (placeId: string) =>
      !!datesOfTrip && !!eligibilityFn && datesOfTrip.some((date, i) => i < days && getHours(placeId, date) !== undefined && eligibilityFn!(placeId, i + 1));
    // Opt-in (city.placesNotForTrip, Budapest 2026-11-21): places a trip of this length does not plan with (they can still be added by hand).
    const notForTrip = city.placesNotForTrip?.(days, { relevance: city.placeRelevance ? city.placeRelevance(v2Interests, surpriseMe) : null, surpriseMe, withExtraPlaces: input.withExtraPlaces === true, withBaths: input.withBaths === true, dates: datesOfTrip });
    const metadataForLength = notForTrip?.size ? metadataForRequest.filter((meta) => !notForTrip.has(meta.placeId)) : metadataForRequest;
    const plannerMetadata = city.datedOnlyPlaceIds?.length ? metadataForLength.filter((meta) => !city.datedOnlyPlaceIds!.includes(meta.placeId) || hasKnownDeparture(meta.placeId)) : metadataForLength;
    const relevance = city.placeRelevance ? city.placeRelevance(v2Interests, surpriseMe) : null;
    const relevanceThreshold = relevance && city.relevanceThresholdFor ? city.relevanceThresholdFor({ days, relevance }) : (city.relevanceThreshold ?? 5);
    const configForRequest: DestinationConfig = {
      ...city.destinationConfig,
      plannerMetadata,
      dayBuilderConfig: {
        ...city.destinationConfig.dayBuilderConfig,
        isPlaceEligibleForDay,
        ...(relevance ? { isPlaceRelevant: (placeId: string) => relevance(placeId) >= relevanceThreshold, placeRelevance: relevance } : {}),
        ...(city.similarityGroupsFor ? { similarityGroups: city.similarityGroupsFor(days) } : {}),
        ...(city.mealLegsInTimeline && (city.mealStops.flexibleMeals || surpriseMe || v2Interests.includes("food")) ? { mealMinutesPerDay: 75 } : {}),
        flagshipCoverageGoals,
        placeSelectionBonus,
        secondaryCoverageGoals,
      },
    };

    const dateAwareResult = generateTravelPlan(configForRequest, preferences, days);
    if (!dateAwareResult.ok) {
      return { ok: false, error: dateAwareResult.error };
    }
    const result = baseCity.closureDayOrder && perDay && arrivalDateForResolution
      ? (buildWithClosureDayOrder({
          config: configForRequest,
          preferences,
          days,
          arrivalDate: arrivalDateForResolution,
          placesForDate: (isoDate) => placesFor([isoDate]),
          isEligible: (placeId) => teleferixEligibility(placeId),
          isPlaceEligibleForDay,
        }) ?? dateAwareResult)
      : dateAwareResult;

    const accommodationInfoForRepairPasses =
      accommodation?.useAsDailyAnchor && accommodation.cluster
        ? { cluster: accommodation.cluster, clusterCompatibility: configForRequest.dayBuilderConfig.clusterCompatibility }
        : null;

    // Trip Composition Pass (Surprise Me Quality V2, Part A -- see plannerTripCompositionPass.ts's
    // own doc comment for the full evidence/design). A no-op when the flag is off, when this is
    // not a Surprise Me request, or when no adjacent-day category repetition clears the
    // similarity threshold. Runs strictly AFTER generateTravelPlan and BEFORE Natural Cluster
    // Reclaim, per that task's own explicit ordering -- so Reclaim still gets the final say on
    // thin/veryThin density using whatever this pass produces.
    const compositionCity = city.compositionProtectedPlaceIds ? { guide: city.places, protectedPlaceIds: city.compositionProtectedPlaceIds } : undefined;
    const { plan: composedPlan, legsByDay: composedLegsByDay } = applyTripCompositionPass(
      result.data.plan,
      result.data.legsByDay,
      configForRequest.plannerMetadata,
      configForRequest.routeOptimizationConfig,
      isPlaceEligibleForDay,
      accommodationInfoForRepairPasses,
      surpriseMe,
      city.buildDayRouteLegs,
      compositionCity
    );
    const compositionChangeAlreadyApplied = composedPlan !== result.data.plan;

    // Natural Cluster Reclaim (Phase 6, feature-flagged -- see plannerNaturalClusterReclaim.ts's
    // own doc comment for the audit evidence). A no-op when the flag is off. Runs strictly AFTER
    // generateTravelPlan (Day Builder + within-day Route Optimizer + density repair already
    // done) and BEFORE Cross-Day Route Optimization below: it repairs a late-day greedy-build
    // starvation that the cross-day pass's own travel-time-only trigger cannot reach, and the
    // cross-day pass's existing "never degrade density" gate means it can never undo a reclaim
    // that fixed a thin/veryThin day -- see that audit's own report for why this ordering cannot
    // "fight" the cross-day pass.
    const { plan: reclaimedPlan, legsByDay: reclaimedLegsByDay } = applyNaturalClusterReclaim(
      composedPlan,
      composedLegsByDay,
      configForRequest.plannerMetadata,
      configForRequest.routeOptimizationConfig,
      configForRequest.dayBuilderConfig.clusterCompatibility,
      isPlaceEligibleForDay,
      accommodationInfoForRepairPasses,
      city.buildDayRouteLegs
    );

    // Cross-Day Route Optimization (Phase 5, feature-flagged, off by default -- see
    // plannerCrossDayOptimizer.ts's own doc comment for the audit evidence). A no-op when the
    // flag is off: returns the exact same plan/legsByDay objects untouched. Runs strictly AFTER
    // generateTravelPlan/reclaim and BEFORE presentation/supplementary resolution below, so day
    // titles and food/shopping/nightlife suggestions are always derived from the final geography.
let { plan: optimizedPlan, legsByDay: optimizedLegsByDay } = applyCrossDayOptimization(
      reclaimedPlan,
      reclaimedLegsByDay,
      configForRequest.plannerMetadata,
      configForRequest.routeOptimizationConfig,
      isPlaceEligibleForDay,
      accommodationInfoForRepairPasses,
      city.buildDayRouteLegs
    );

    // Trip Composition Pass -- SECOND, defense-in-depth check (Surprise Me Quality V2, Part A).
    // Root cause this addresses: measured live via surpriseMeTripQualityAudit.debug.ts that the
    // FIRST call above (run where the task explicitly said to -- immediately after
    // generateTravelPlan, before Natural Cluster Reclaim) never actually reaches the audit's own
    // flagship example (Day 5->6 category repetition in 6+ day plans): that specific repetition
    // is only fully formed by Natural Cluster Reclaim's and/or Cross-Day Optimization's own
    // density/travel-time-driven stop moves, which run AFTER the first call already looked and
    // found nothing. Re-running the identical pass here, on the plan those two passes actually
    // produced, catches it. Shares ONE combined budget with the first call via
    // `compositionChangeAlreadyApplied` -- if the first call already made its one allowed change,
    // this call is skipped entirely, so "at most 1 composition adjustment per trip" still holds
    // for the whole request, not per call site.
    if (!compositionChangeAlreadyApplied) {
      const second = applyTripCompositionPass(
        optimizedPlan,
        optimizedLegsByDay,
        configForRequest.plannerMetadata,
        configForRequest.routeOptimizationConfig,
        isPlaceEligibleForDay,
        accommodationInfoForRepairPasses,
        surpriseMe,
        city.buildDayRouteLegs,
        compositionCity
      );
      optimizedPlan = second.plan;
      optimizedLegsByDay = second.legsByDay;
    }

    // City geography repair (multi-city; Prague): the shared passes above accept a day when a new area is linked to ANY area
    // already in it, so a day can end up pairing two areas that are not neighbours. A city may fix that here (reorder / swap
    // stops between days, same places). Barcelona has no such hook, so its plans are unchanged.
    let repairContext: DayGeographyRepairContext | null = null;
    if (city.repairDayGeography) {
      const arrival = arrivalDateForResolution;
      // Memoised (same value per day number; the review passes ask for it many thousands of times).
      const isoByDay = new Map<number, string | null>();
      const isoOf = (dayNumber: number): string | null => {
        if (!arrival) return null;
        if (!isoByDay.has(dayNumber)) isoByDay.set(dayNumber, addDaysToIsoDate(arrival, dayNumber - 1));
        return isoByDay.get(dayNumber)!;
      };
      repairContext = {
        plan: optimizedPlan,
        legsByDay: optimizedLegsByDay,
        config: configForRequest,
        isPlaceEligibleForDay,
        hoursForPlace: (placeId) => {
          const resolved = resolvePlannerPlace(placeId, city.places);
          return resolved && "hours" in resolved.place ? resolved.place.hours : undefined;
        },
        ...(perDay
          ? {
              hoursForPlaceOnDay: (placeId: string, dayNumber: number) => {
                const resolved = resolvePlannerPlace(placeId, cityOnDate(isoOf(dayNumber)).places);
                return resolved && "hours" in resolved.place ? resolved.place.hours : undefined;
              },
            }
          : {}),
        weekdayForDayNumber: (dayNumber) => { const iso = isoOf(dayNumber); return iso ? (weekdayOfIsoDate(iso) ?? null) : null; },
        monthForDayNumber: (dayNumber) => { const iso = isoOf(dayNumber); return iso ? Number(iso.slice(5, 7)) : null; },
        isoDateForDayNumber: (dayNumber) => isoOf(dayNumber) ?? null,
      };
      const repaired = city.repairDayGeography(repairContext);
      optimizedPlan = repaired.plan;
      optimizedLegsByDay = repaired.legsByDay;
    }

    // Accommodation Geo Intelligence (Section 10.C) -- Day 1's within-day stop order is applied
    // here, not inside generateTravelPlan, because Natural Reclaim/Cross-Day above can still
    // change WHICH physical day ends up labeled dayNumber 1 after generateTravelPlan's own
    // accommodation reorder already ran; this must operate on the plan's FINAL Day 1. Only ever
    // runs when a real geocoded coordinate exists (never for the keyword-only fallback, which
    // has no coordinates) and only ever picks between two stop orders `preferAccommodationAnchoredStart`
    // itself already proved are an exact cost tie under the existing, unmodified route-cost
    // model -- see that function's own doc comment for why this can never override interest
    // relevance, Must-See policy, hours, or date eligibility. Never changes which stops are on
    // Day 1, never changes any stop's dayNumber (so the date-safety net below still applies
    // correctly to whatever this produces) -- only ever reverses the direction of Day 1's already
    // -optimized route when doing so is free.
    if (accommodation?.coordinates) {
      const day1Index = optimizedPlan.days.findIndex((day) => day.dayNumber === 1);
      if (day1Index !== -1) {
        const anchoredDay1 = preferAccommodationAnchoredStart(
          optimizedPlan.days[day1Index],
          configForRequest.plannerMetadata,
          configForRequest.routeOptimizationConfig,
          accommodation.coordinates,
          city.clusterCentroids
        );
        if (anchoredDay1 !== optimizedPlan.days[day1Index]) {
          const days = [...optimizedPlan.days];
          days[day1Index] = anchoredDay1;
          optimizedPlan = { days };
          optimizedLegsByDay = configForRequest.buildPlanRouteLegs(optimizedPlan);
        }
      }
    }

    // P0 Exact-Date Safety Fix -- final integrity safety net, run after every day-changing pass
    // (Day Builder, accommodation reorder, Natural Reclaim, Cross-Day) and before Meal Stops/
    // Timeline. Re-derives each stop's real calendar date from the plan's FINAL dayNumber and
    // re-checks it against real Guide hours directly -- independent of whether any upstream pass
    // remembered to call `isPlaceEligibleForDay` correctly. Expected to find 0 violations given
    // the root-cause fix in `orderDaysByAccommodation` (travelPlannerEngine.ts); this is
    // defense-in-depth, not the primary mechanism. Flexible-mode plans have no
    // `arrivalDateForResolution` and are completely unaffected.
    if (arrivalDateForResolution) {
      const violationsBefore = findDatedPlanClosureViolations(optimizedPlan.days, arrivalDateForResolution, getHours);
      if (violationsBefore.length > 0) {
        const repair = repairDatedPlanClosureViolations(optimizedPlan.days, optimizedLegsByDay, arrivalDateForResolution, getHours);
        optimizedPlan = { days: repair.days };
        optimizedLegsByDay = repair.legsByDay;
        if (repair.unrepaired.length > 0) {
          console.error(
            "[dated-plan-closure-integrity] unrepairable known-closed-place violation(s) survived the safety net:",
            repair.unrepaired
          );
        }
      }
    }

    // Beach Timing Guard (Surprise Me Quality V2, Part C) -- runs after the date-safety net so
    // it only ever reorders within the plan's truly final day membership, and before
    // presentation/resolve so the resulting order is what everything downstream (route legs,
    // Timeline, day cards) actually renders. Exact-date mode only (needs a real weekday); a
    // flexible-mode plan is untouched. See plannerBeachTimingGuard.ts's own doc comment for the
    // measured root cause (a Sunday-limited-hours anchor pushing Barceloneta Beach to
    // 19:15-21:15) and the exact single safe reorder this applies.
    if (arrivalDateForResolution && city.postProcessDatedPlan) {
      const arrivalDateForGuard = arrivalDateForResolution;
      const weekdayForDayNumber = (dayNumber: number) => {
        const iso = addDaysToIsoDate(arrivalDateForGuard, dayNumber - 1);
        return iso ? (weekdayOfIsoDate(iso) ?? null) : null;
      };
      const resolveHoursForPlace = (placeId: string) => {
        const resolved = resolvePlannerPlace(placeId, city.places);
        return resolved && "hours" in resolved.place ? resolved.place.hours : undefined;
      };
      const guarded = city.postProcessDatedPlan({ plan: optimizedPlan, legsByDay: optimizedLegsByDay, config: configForRequest, arrivalDate: arrivalDateForGuard, resolveHoursForPlace, weekdayForDayNumber });
      optimizedPlan = guarded.plan;
      optimizedLegsByDay = guarded.legsByDay;
    }

    if (!configForRequest.presentationResolver) {
      return { ok: false, error: "تعذّر تجهيز عرض الخطة." };
    }

    // Sellability audit: only true when accommodation text actually resolved to a real cluster
    // AND was used as a daily anchor -- matches generateTravelPlan's own real condition for
    // calling orderDaysByAccommodation (travelPlannerEngine.ts), never guessed independently.
    const accommodationOrderedTrip = !!(accommodation?.useAsDailyAnchor && accommodation.cluster);

    const presentationResolver = configForRequest.presentationResolver;
    // Opt-in (city.planningFood): the review plans with the city's planning food; one view per city object (cached: the review builds
    // thousands of times). Unset: `forCity` is the identity and every build below is the one it always was.
    const planningFood = baseCity.planningFood;
    const views = new Map<CityPlannerModule, CityPlannerModule>();
    const planningView = (c: CityPlannerModule) => {
      if (!planningFood) return c;
      let view = views.get(c);
      if (!view) views.set(c, (view = planningFood.view(c)));
      return view;
    };
    const buildWith = (forCity: (c: CityPlannerModule) => CityPlannerModule) => (plan: typeof optimizedPlan, legsByDay: typeof optimizedLegsByDay, mealExclusionsByDay?: Readonly<Record<number, readonly string[]>>) =>
      resolveV2Plan(
        forCity(city),
        days,
        plan,
        legsByDay,
        presentationResolver(plan, preferences),
        arrivalDateForResolution,
        v2Interests,
        accommodationOrderedTrip,
        surpriseMe,
        accommodationResolutionFailed,
        mealExclusionsByDay,
        perDay && arrivalDateForResolution ? (dayNumber: number) => forCity(cityOnDate(addDaysToIsoDate(arrivalDateForResolution!, dayNumber - 1))) : undefined
      );
    const build = buildWith((c) => c);
    const planningBuild = planningFood ? buildWith(planningView) : build;
    let data = build(optimizedPlan, optimizedLegsByDay);
    // Opening hours as a hard constraint on the final plan (cities that opt in; see plannerTimingGuard.ts).
    // guardDayRepair only (Barcelona): a place's hours on another day of a dated trip, to move a late stop there (plannerTimingGuard.ts).
    const guardHoursOnDay =
      baseCity.guardDayRepair && perDay && arrivalDateForResolution
        ? (placeId: string, dayNumber: number) => hoursOfPlaceIn(cityOnDate(addDaysToIsoDate(arrivalDateForResolution!, dayNumber - 1)).places, placeId)
        : undefined;
    const finalizeWith = (guardCity: CityPlannerModule, guardBuild: typeof build) => (plan: typeof optimizedPlan, legsByDay: typeof optimizedLegsByDay, built: V2Plan) =>
      city.timingGuard ? applyTimingGuard({ city: guardCity, plan, legsByDay, data: built, build: guardBuild, hoursOnDay: guardHoursOnDay }) : built;
    const finalize = finalizeWith(city, build);
    const finalizePlanning = planningFood ? finalizeWith(planningView(city), planningBuild) : finalize;
    // Opt-in (city.reviewResolvedPlan): the city may change day orders / move places between days. Every version it compares, the
    // current one included, is the schedule the customer would get: built (restaurants, meal lengths, every transfer) AND passed
    // through the timing guard. What it returns is returned as is. Unset: nothing changes.
    if (city.reviewResolvedPlan && repairContext) {
      // Opt-in (city.undatedCandidates): the same request without dates, planned once as a source of candidates. The inner run has the
      // switch off and its own review skipped, so it can never start another one.
      let undatedPlan: typeof optimizedPlan | undefined;
      if (baseCity.undatedCandidates && arrivalDateForResolution && days <= 4) {
        const inner: CityPlannerModule = { ...baseCity, undatedCandidates: false, reviewResolvedPlan: (inp) => { undatedPlan = inp.plan; return { plan: inp.plan, legsByDay: inp.legsByDay, data: inp.data }; } };
        await generateCityPlanV2Once(inner, { ...input, dateMode: "flexible", durationDays: days, arrivalDate: undefined, departureDate: undefined });
      }
      const relevance = city.placeRelevance?.(v2Interests, surpriseMe);
      const reviewed = city.reviewResolvedPlan({ context: repairContext, plan: optimizedPlan, legsByDay: optimizedLegsByDay, data: finalizePlanning(optimizedPlan, optimizedLegsByDay, planningFood ? planningBuild(optimizedPlan, optimizedLegsByDay) : data), build: (plan, legsByDay) => finalizePlanning(plan, legsByDay, planningBuild(plan, legsByDay)), accommodationAnchored: !!accommodation?.coordinates, ...(undatedPlan ? { undatedPlan } : {}), ...(relevance ? { relevance } : {}) });
      if (!planningFood) return { ok: true, data: reviewed.data };
      // The reviewed visits with the full food (city.planningFood): same places, days and order; a day whose visits would change keeps
      // the planning food.
      const visitsOf = (d: V2Plan) => new Map(d.days.map((day) => [day.dayNumber, day.stops.map((stop) => stop.id).join("|")]));
      const reviewedVisits = visitsOf(reviewed.data);
      const exclusions: Record<number, string[]> = {};
      const withExclusions: typeof build = (plan, legsByDay, more) => {
        const merged: Record<number, string[]> = { ...exclusions };
        for (const [n, ids] of Object.entries(more ?? {})) merged[Number(n)] = [...new Set([...(merged[Number(n)] ?? []), ...ids])];
        return build(plan, legsByDay, merged);
      };
      for (let round = 0; round < 3; round++) {
        const full = finalizeWith(city, withExclusions)(reviewed.plan, reviewed.legsByDay, withExclusions(reviewed.plan, reviewed.legsByDay));
        const fullVisits = visitsOf(full);
        const changed = [...reviewedVisits].filter(([n, visits]) => fullVisits.get(n) !== visits).map(([n]) => n);
        if (changed.length === 0 && fullVisits.size === reviewedVisits.size) return { ok: true, data: full };
        for (const n of changed) {
          const stopIds = reviewed.data.days.find((day) => day.dayNumber === n)?.stops.map((stop) => stop.id) ?? [];
          exclusions[n] = [...new Set([...(exclusions[n] ?? []), ...planningFood.extraOn(stopIds)])];
        }
      }
      return { ok: true, data: reviewed.data };
    }
    data = finalize(optimizedPlan, optimizedLegsByDay, data);
    return { ok: true, data };
  } catch {
    return { ok: false, error: "صار في خطأ غير متوقع. حاول مرة أخرى." };
  }
}
