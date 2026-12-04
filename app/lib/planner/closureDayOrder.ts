import { generateTravelPlan } from "./travelPlannerEngine";
import { buildDateEligibility, hoursLookupForPlaces } from "./barcelonaV2DateEligibility";
import { resolvePlacesForTrip } from "./tripHours";
import type { CityPlaceData } from "./cityPlannerModule";
import type { HoursInfo } from "../hours";

type Config = Parameters<typeof generateTravelPlan>[0];
type Preferences = Parameters<typeof generateTravelPlan>[1];
type Days = Parameters<typeof generateTravelPlan>[2];
type Result = Extract<ReturnType<typeof generateTravelPlan>, { ok: true }>;
type PlanDays = Result["data"]["plan"]["days"];

/** The place data without dated exceptions (closures, short days): the weekly / seasonal hours only. */
function withoutDateExceptions(places: CityPlaceData): CityPlaceData {
  const strip = <T>(list: readonly T[] | undefined): T[] | undefined =>
    list?.map((item) => {
      const hours = (item as { hours?: HoursInfo }).hours;
      if (!hours || typeof hours !== "object" || !hours.dateExceptions) return item;
      const rest: HoursInfo = { ...hours };
      delete rest.dateExceptions;
      return { ...item, hours: rest };
    });
  return {
    ...places,
    attractions: strip(places.attractions)!,
    experiences: strip(places.experiences)!,
    foodPlaces: strip(places.foodPlaces)!,
    nightlifeVenues: strip(places.nightlifeVenues)!,
    shoppingAreas: strip(places.shoppingAreas)!,
    ...(places.beaches ? { beaches: strip(places.beaches) } : {}),
  };
}

/** Search budget of the placement (nodes); past it the date-aware build is kept. */
const PLACEMENT_NODE_LIMIT = 200_000;

/**
 * The placement of built days on trip dates (newIndex -> built day index) where every place of every day is open on its date, with
 * as many days as possible left where they were built; null when there is none.
 */
export function placeDaysOnOpenDates(days: PlanDays, isOpen: (placeId: string, dayNumber: number) => boolean): number[] | null {
  const n = days.length;
  const fits = days.map((day) => Array.from({ length: n }, (_, j) => day.stops.every((stop) => isOpen(stop.placeId, j + 1))));
  let best: number[] | null = null;
  let bestKept = -1;
  let nodes = 0;
  const used = new Array<boolean>(n).fill(false);
  const current: number[] = [];
  const visit = (position: number, kept: number): void => {
    if (++nodes > PLACEMENT_NODE_LIMIT) return;
    if (kept + (n - position) <= bestKept) return;
    if (position === n) {
      best = [...current];
      bestKept = kept;
      return;
    }
    const candidates = [position, ...Array.from({ length: n }, (_, i) => i).filter((i) => i !== position)];
    for (const i of candidates) {
      if (used[i] || !fits[i][position]) continue;
      used[i] = true;
      current.push(i);
      visit(position + 1, kept + (i === position ? 1 : 0));
      current.pop();
      used[i] = false;
    }
  };
  visit(0, 0);
  return nodes > PLACEMENT_NODE_LIMIT ? null : best;
}

/**
 * CityPlannerModule.closureDayOrder: the trip built with weekly hours (dated closures left out), each day then placed on a date where
 * all its places are open. Null (keep the date-aware build) when that build has no place closed on its own date, or when no full
 * placement exists.
 */
export function buildWithClosureDayOrder(params: {
  config: Config;
  preferences: Preferences;
  days: Days;
  arrivalDate: string;
  /** The city's place data for one date, before its hours are resolved. */
  placesForDate: (isoDate: string) => CityPlaceData;
  /** Request gates that do not depend on the date (e.g. the Teleferic gate). */
  isEligible: (placeId: string) => boolean;
  /** The full, date-aware eligibility (dated closures included). */
  isPlaceEligibleForDay: (placeId: string, dayNumber: number) => boolean;
}): Result | null {
  const lookups = new Map<string, ReturnType<typeof hoursLookupForPlaces>>();
  const weeklyHours = (placeId: string, isoDate?: string | null) => {
    const date = isoDate ?? params.arrivalDate;
    let lookup = lookups.get(date);
    if (!lookup) lookups.set(date, (lookup = hoursLookupForPlaces(resolvePlacesForTrip(withoutDateExceptions(params.placesForDate(date)), [date]))));
    return lookup(placeId);
  };
  const weekly = buildDateEligibility(params.arrivalDate, weeklyHours);
  const config: Config = {
    ...params.config,
    dayBuilderConfig: {
      ...params.config.dayBuilderConfig,
      isPlaceEligibleForDay: (placeId, dayNumber) => params.isEligible(placeId) && (weekly ? weekly(placeId, dayNumber) : true),
    },
  };
  const built = generateTravelPlan(config, params.preferences, params.days);
  if (!built.ok) return null;
  const builtDays = built.data.plan.days;
  if (builtDays.every((day) => day.stops.every((stop) => params.isPlaceEligibleForDay(stop.placeId, day.dayNumber)))) return null;
  const placement = placeDaysOnOpenDates(builtDays, params.isPlaceEligibleForDay);
  if (!placement) return null;
  const plan = { ...built.data.plan, days: placement.map((index, newIndex) => ({ ...builtDays[index], dayNumber: newIndex + 1 })) };
  return { ok: true, data: { ...built.data, plan, legsByDay: params.config.buildPlanRouteLegs(plan) } };
}
