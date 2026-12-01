import type { PlannerRouteLeg, TransportOption } from "./plannerTransportTypes";

/**
 * Distances shown to the customer come from the legs only (checked, routed or estimated, each says which). Nothing is filled in
 * here: a leg or option without a distance of its own shows no distance (e.g. an estimate to a park, which gives a time only).
 */
type Point = { coordinates?: { lat: number; lng: number } } | undefined;

/** Distance of a leg in km, for display: recommended mode, then walking, then any option with a distance. null when none has one. */
export function legDistanceKm(leg: Pick<PlannerRouteLeg, "recommendedMode" | "options"> | undefined): number | null {
  const options: TransportOption[] = leg?.options ?? [];
  const pick = (mode: string | null | undefined) => options.find((o) => o.mode === mode && o.distanceKm !== undefined)?.distanceKm;
  return pick(leg?.recommendedMode) ?? pick("walking") ?? options.find((o) => o.distanceKm !== undefined)?.distanceKm ?? null;
}

/**
 * The distance shown next to ONE transport option: that option's own distance only. A car or public-transport time never borrows
 * the walking distance or the straight line, which would describe a different trip.
 */
export function optionDistanceKm(option: Pick<TransportOption, "mode" | "distanceKm">): number | null {
  return option.distanceKm ?? null;
}

type DistanceMeal = { id: string; afterStopIndex: number; optional?: boolean; flexible?: boolean };

/**
 * Total distance of the day's PROGRAM along its real route: the places in order, through every scheduled meal at a named place (the
 * direct leg between the two places around it is replaced by the walk to the meal and the walk from it; a meal after the last place adds
 * the walk to it, one before the first adds the walk from it). Optional suggestions (an optional dinner, an optional lunch break) and a
 * lunch break with no place are not part of the route. Shown only when EVERY leg of that route has a distance (a partial sum would read
 * as the whole day). `estimated` = at least one leg is an estimate, shown as "≈". (Before 2026-11-22: direct legs between places only.)
 */
export function dayDistanceKm(day: { stops: (Point & { id?: string })[]; legs: PlannerRouteLeg[]; mealStops?: DistanceMeal[]; mealLegs?: Record<string, PlannerRouteLeg> }): { km: number; estimated: boolean } | null {
  const scheduledMeals = (day.mealStops ?? []).filter((m) => !m.optional && !m.flexible);
  type Node = { kind: "stop"; index: number; id?: string } | { kind: "meal"; id: string };
  const route: Node[] = [];
  for (const meal of scheduledMeals.filter((m) => m.afterStopIndex < 0)) route.push({ kind: "meal", id: meal.id });
  day.stops.forEach((stop, index) => {
    route.push({ kind: "stop", index, id: stop?.id });
    for (const meal of scheduledMeals.filter((m) => m.afterStopIndex === index)) route.push({ kind: "meal", id: meal.id });
  });
  if (route.length < 2) return null;
  let total = 0;
  let estimated = false;
  for (let i = 0; i + 1 < route.length; i++) {
    const a = route[i];
    const b = route[i + 1];
    const leg = a.kind === "stop" && b.kind === "stop" ? day.legs[a.index] : a.id && b.id ? day.mealLegs?.[`${a.id}::${b.id}`] : undefined;
    const km = legDistanceKm(leg);
    if (km === null) return null;
    total += km;
    if (leg?.sourceStatus !== "verified" && leg?.sourceStatus !== "existing-project-data") estimated = true;
  }
  return { km: total, estimated };
}

/** The earlier day distance (direct legs between places only), kept for comparison by the review tools. */
export function dayDistanceKmDirect(day: { stops: Point[]; legs: PlannerRouteLeg[] }): { km: number; estimated: boolean } | null {
  if (day.stops.length < 2) return null;
  let total = 0;
  let estimated = false;
  for (let i = 0; i + 1 < day.stops.length; i++) {
    const leg = day.legs[i];
    const km = legDistanceKm(leg);
    if (km === null) return null;
    total += km;
    if (leg?.sourceStatus !== "verified" && leg?.sourceStatus !== "existing-project-data") estimated = true;
  }
  return { km: total, estimated };
}

/** Idea reasons saved before "free time" was dropped from the plan start with this prefix; show only what follows it. */
export function stripFreeTimePrefix(text: string | undefined): string | undefined {
  if (!text) return text;
  const stripped = text.replace(/^(عندك وقت حر|You have free time|יש לכם זמן חופשי)\s*[:：]\s*/u, "");
  return stripped === text ? text : stripped.charAt(0).toUpperCase() + stripped.slice(1);
}
