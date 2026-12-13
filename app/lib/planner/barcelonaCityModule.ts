import "server-only";
import { barcelonaGuide } from "../barcelona-guide";
import { BARCELONA_V2_DESTINATION_CONFIG } from "./barcelonaV2DestinationConfig";
import { getBarcelonaV2PlannerMetadataById } from "./barcelonaV2Metadata";
import { BARCELONA_CLUSTER_CENTROIDS } from "./barcelonaClusterCentroids";
import { BARCELONA_ACCOMMODATION_RULES } from "./accommodationLocationProvider";
import { getBarcelonaFlagshipCoverageGoals } from "./barcelonaMustSeePolicy";
import { buildBarcelonaV2PlaceSelectionBonus, buildBarcelonaV2ShoppingCoverageGoals } from "./barcelonaV2PersonalizationScoring";
import { getBarcelonaRouteLeg } from "./barcelona-planner-route-legs";
import { getBarcelonaPlannerOperationalWarnings } from "./barcelonaPlannerOperationalWarnings";
import { BARCELONA_MEAL_STOP_RULES } from "./barcelonaV2MealStops";
import { applyBeachTimingGuard } from "./plannerBeachTimingGuard";
import { V2_PLANNER_INTERESTS } from "./v2PlannerTypes";
import type { CityPlannerModule } from "./cityPlannerModule";
import { balanceCityDays, OWNER_MIN_VISITS } from "./cityDayBalance";
import { BARCELONA_CLUSTER_COMPATIBILITY } from "./barcelona-planner-day-builder";
import { barcelonaDaylightLateMinutes, barcelonaStartsAfterDark } from "./barcelonaDaylight";

/** Minutes of a Barcelona leg on its recommended mode (middle of its range); null when the leg has no time. */
function barcelonaLegMinutes(fromPlaceId: string, toPlaceId: string): number | null {
  const leg = getBarcelonaRouteLeg(fromPlaceId, toPlaceId);
  const option = leg.options.find((o) => o.mode === leg.recommendedMode) ?? leg.options[0];
  return option ? Math.round((option.durationMinutesMin + option.durationMinutesMax) / 2) : null;
}

/**
 * Barcelona as a CityPlannerModule (multi-city foundation). Pure wiring: every value below is the exact data / rule the
 * Barcelona V2 pipeline used before the refactor, so Barcelona plans are unchanged (proven by the before/after snapshot of
 * 87 generated plans, see docs/PROJECT_PLAN.md).
 */
export const BARCELONA_CITY_MODULE: CityPlannerModule = {
  id: "barcelona",
  nameAr: "برشلونة",
  nameEn: "Barcelona",
  places: barcelonaGuide,
  destinationConfig: BARCELONA_V2_DESTINATION_CONFIG,
  metadataById: getBarcelonaV2PlannerMetadataById,
  clusterCentroids: BARCELONA_CLUSTER_CENTROIDS,
  accommodation: BARCELONA_ACCOMMODATION_RULES,
  supportedInterests: V2_PLANNER_INTERESTS,
  // The "🎟️ تجارب وترفيه" gate: Montjuïc cable car only when experiences / nightlife were chosen (see the pipeline).
  experiencesGatedPlaceIds: new Set(["teleferic-montjuic"]),
  flagshipCoverageGoals: getBarcelonaFlagshipCoverageGoals,
  placeSelectionBonus: (interests) => buildBarcelonaV2PlaceSelectionBonus([...interests]),
  secondaryCoverageGoals: (interests, days) => buildBarcelonaV2ShoppingCoverageGoals([...interests], days),
  routeLeg: getBarcelonaRouteLeg,
  operationalWarnings: getBarcelonaPlannerOperationalWarnings,
  mealStops: BARCELONA_MEAL_STOP_RULES,
  // Seasonal hours and dated exceptions (official closures and short hours, 2026-12-04) resolved for each day's own date, as in Budapest
  // (tripHours.ts). Places without seasonalSchedules / dateExceptions keep their stored hours on dated trips. Plans without dates: only the
  // seasonal places are planned on the window shared by their open days. 2026-12-13 (pre-payment review): fixed schedules too, as in Prague
  // and Budapest (undatedKeepsFixedHours removed): a weekly schedule that differs by weekday was not checked at all without dates (breakfast
  // at 08:00 in cafés opening 08:30-09:00, Poble Espanyol at 09:00), now the hours shared by its open days are planned.
  resolveHoursPerTrip: true,
  resolveHoursPerDay: true,
  // Dated trips: a dated closure (25 Dec, 1 Jan...) changes the order of the days, not what the trip visits (closureDayOrder.ts).
  closureDayOrder: true,
  // A place the customer ADDS to a saved plan gets the hours of that day's date (seasons, dated closures, last entry), as the planner.
  tripHoursForAddedPlaces: true,
  // The paella class runs only in two sessions (11:00 / 17:00, Mon-Sat: barcelona-guide.ts, startsAtOpening). Without dates no session
  // is known, so an undated plan never schedules it (it stays in the guide as a booking option).
  datedOnlyPlaceIds: ["cook-and-taste-paella-class"],
  // A dated day never suggests a place that is closed that day (e.g. La Boqueria on 25 Dec); it stays in the guide.
  optionalNearbyOpenThatDay: true,
  // Opening hours as a hard constraint on the final plan: a day whose visit or meal would run past closing is repaired (re-ordered, or
  // the closed restaurant is swapped). Days without a violation are generated exactly as before (no strict restaurant selection).
  timingGuard: true,
  strictMealSelection: false,
  // Dinner only at a restaurant whose verified hours hold the whole dinner, also in undated plans (e.g. a rooftop that closes at 19:00).
  dinnerFitsServiceHours: true,
  // The trip to and from each restaurant counts on the clock (checked, routed or estimated leg), not a flat 15-minute margin.
  mealTransfersInTimeline: true,
  // A visit that still cannot fit before closing / last entry after the re-order is moved to that day's optional suggestions (with its
  // reason), never kept as a cut-short (even 0-minute) stop. Needed since the seasonal hours above are enforced (2026-12-04).
  dropLateStops: true,
  // Day repair before dropping (plannerTimingGuard.ts): re-order to avoid waits and dark garden / viewpoint / beach visits, keep the
  // longest visits, move a late stop to another day; an optional suggestion only where it really fits (owner, 2026-12-04).
  guardDayRepair: { daylightLateMinutes: barcelonaDaylightLateMinutes, startsAfterDark: barcelonaStartsAfterDark },
  fillLongWaits: true,
  // Beach Timing Guard (dated plans only): keeps Barceloneta Beach out of a late-evening slot on limited-hours days.
  postProcessDatedPlan: ({ plan, legsByDay, config, resolveHoursForPlace, weekdayForDayNumber }) =>
    applyBeachTimingGuard(plan, legsByDay, config.plannerMetadata, weekdayForDayNumber, resolveHoursForPlace, config.buildPlanRouteLegs),
  capacityWarning: (daysGenerated) =>
    `خطتك فيها ${daysGenerated} أيام مرتّبة؛ باقي الأيام حرّة إلك.`,
  // The owner's minimum of visits a day (2026-11-22, all cities). For Barcelona only step 6f of the balance runs (heavyMinutes Infinity
  // and lightMinutes 0 leave the other steps off), with a day budget of 7 hours (visits + travel + lunch). A plan whose days all meet
  // the minimum is returned unchanged.
  repairDayGeography: (context) =>
    balanceCityDays(context, {
      compatibility: BARCELONA_CLUSTER_COMPATIBILITY,
      metadataById: getBarcelonaV2PlannerMetadataById,
      travelMinutes: barcelonaLegMinutes,
      protectedPlaceIds: new Set<string>(),
      gatedPlaceIds: new Set(["teleferic-montjuic"]),
      heavyMinutes: Infinity,
      lightMinutes: 0,
      minPriorityToAdd: 6,
      minVisits: { ...OWNER_MIN_VISITS, maxDayMinutes: 420 },
    }),
};
