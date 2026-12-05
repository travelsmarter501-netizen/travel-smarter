/*
 * Hours coverage check (read-only, no network, no database). Lists the places the planner can schedule as a visit whose opening hours
 * are NOT a schedule the planner can check (a `variable` text without `seasonalSchedules`, an `event`, or no hours), so their visit
 * times are never tested against opening, closing or closed dates. Outdoor places are listed apart, by name, as excluded on purpose:
 * those stored as always open, and those with no hours stored at all (streets, squares, beaches, parks, bridges, exteriors). It only
 * reports names: it changes nothing and researches nothing.
 *
 * Run from the repository root:
 *   NODE_OPTIONS=--conditions=react-server npx tsx scripts/check-hours-coverage.mts [barcelona prague budapest]
 */
import { getCityPlannerModule } from "../app/lib/planner/cityPlannerRegistry";
import { resolvePlannerPlace } from "../app/lib/readyPlan";
import type { HoursInfo, WeeklySchedule } from "../app/lib/hours";

type Verdict = "checkable" | "always-open" | "outdoor-no-hours" | "not-checkable";

const WEEK = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;

/** Every day one interval from midnight to midnight (stored as 00:00-00:00, 00:00-23:59 or 00:00-24:00). */
function openAllDay(schedule: WeeklySchedule): boolean {
  return WEEK.every((day) => {
    const ranges = schedule[day];
    return ranges?.length === 1 && ranges[0].open === "00:00" && ["00:00", "23:59", "24:00"].includes(ranges[0].close);
  });
}

function verdict(hours: HoursInfo | undefined): { verdict: Verdict; why: string } {
  // No hours stored at all: the outdoor places of the guide (streets, squares, beaches, parks, bridges, exteriors seen from outside).
  if (!hours) return { verdict: "outdoor-no-hours", why: "no hours stored" };
  switch (hours.type) {
    case "always-open":
      return { verdict: "always-open", why: "always-open" };
    case "fixed":
      return openAllDay(hours.schedule) ? { verdict: "always-open", why: "fixed, 24 hours every day" } : { verdict: "checkable", why: "fixed" };
    case "variable":
      if (hours.seasonalSchedules?.length) return { verdict: "checkable", why: "variable with seasonalSchedules" };
      if (hours.dateExceptions?.length && hours.unpublishedDateWindow) return { verdict: "checkable", why: "variable with dated hours" };
      return { verdict: "not-checkable", why: hours.closedWeekdays?.length ? "variable text (closed weekdays only)" : "variable text" };
    default:
      return { verdict: "not-checkable", why: hours.type };
  }
}

const cities = process.argv.slice(2).length ? process.argv.slice(2) : ["barcelona", "prague", "budapest"];
let missing = 0;
for (const cityId of cities) {
  const city = getCityPlannerModule(cityId);
  if (!city) {
    console.log(`${cityId}: no planner module`);
    continue;
  }
  const rows = city.destinationConfig.plannerMetadata.map((meta) => {
    const place = resolvePlannerPlace(meta.placeId, city.places)?.place;
    return { id: meta.placeId, name: place?.name ?? meta.placeId, ...verdict(place && "hours" in place ? (place.hours as HoursInfo | undefined) : undefined) };
  });
  const by = (v: Verdict) => rows.filter((r) => r.verdict === v);
  const notCheckable = by("not-checkable");
  missing += notCheckable.length;
  console.log(`\n${cityId}: ${rows.length} schedulable places, ${by("checkable").length} with a checkable schedule`);
  console.log(`  Visit hours without a checkable schedule (${notCheckable.length}):`);
  for (const r of notCheckable) console.log(`    - ${r.name} (${r.id}): ${r.why}`);
  if (notCheckable.length === 0) console.log("    none");
  console.log(`  Excluded, outdoor, stored as always open (${by("always-open").length}): ${by("always-open").map((r) => r.name).join(", ") || "none"}`);
  console.log(`  Excluded, outdoor, no hours stored (${by("outdoor-no-hours").length}): ${by("outdoor-no-hours").map((r) => r.name).join(", ") || "none"}`);
}
console.log(`\nTotal without a checkable schedule: ${missing}`);
