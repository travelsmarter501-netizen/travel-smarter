/*
 * Barcelona meal-hours check (read-only, no network, no database). Guards the 2026-12-05 dinner bug: a rooftop that closes at 19:00
 * (La Terraza del Central, official hours 12:00-19:00) was still chosen for dinner in undated plans, because the weekday was unknown,
 * and then shown as a dinner of zero minutes at closing time.
 *
 * 1. The dinner filter (`dinnerCanFit`) refuses places whose verified hours cannot hold a whole dinner, on any weekday.
 * 2. Generated plans (undated and dated, no hotel, so nothing is looked up): no meal lasts zero minutes or less, and no meal at a
 *    restaurant with verifiable hours that day runs outside one of its opening intervals.
 *
 * Run from the repository root (exit code 1 on any failure):
 *   NODE_OPTIONS=--conditions=react-server npx tsx scripts/check-barcelona-meal-hours.mts
 */
import { barcelonaGuide } from "../app/lib/barcelona-guide";
import { dinnerCanFit } from "../app/lib/planner/barcelonaV2MealStops";
import { findCoveringInterval } from "../app/lib/planner/barcelonaV2Timeline";
import { generateBarcelonaPlanV2 } from "../app/smart-planner/barcelona-v2/actions";
import type { Weekday } from "../app/lib/hours";

const WEEKDAYS: Weekday[] = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const failures: string[] = [];
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const food = new Map(barcelonaGuide.foodPlaces.map((place) => [place.id, place]));

// 1. Filter: closes before a dinner can end (any weekday, and undated).
for (const id of ["sky-bar-grand-central", "kiosko-universal"]) {
  const hours = food.get(id)?.hours;
  if (!hours) { failures.push(`${id}: not in foodPlaces or no hours`); continue; }
  for (const day of [null, ...WEEKDAYS]) if (dinnerCanFit(hours, day)) failures.push(`${id}: dinnerCanFit(${day ?? "undated"}) is true`);
}
// A restaurant open in the evening stays eligible (the filter must not empty the dinner list).
if (!dinnerCanFit(food.get("1881-sagardi")?.hours, null)) failures.push("1881-sagardi: dinnerCanFit(undated) is false");

// 2. Generated plans.
const SETS: Record<string, string[]> = {
  mixed: ["popular", "cultureHistory", "food"],
  all: ["popular", "cultureHistory", "natureViews", "beachRelax", "food", "shopping", "footballExperiences", "nightlife"],
  food: ["food"],
  surprise: [],
};
const DATES: (string | null)[] = [null, "2027-02-11", "2026-12-23"];
let plans = 0, meals = 0;
for (const [set, interests] of Object.entries(SETS)) {
  for (const start of DATES) {
    for (const len of [7, 10]) {
      const base = { destinationId: "barcelona", interests, surpriseMe: set === "surprise", accommodation: { booked: false } };
      const end = start ? new Date(Date.parse(start + "T00:00:00Z") + (len - 1) * 86400000).toISOString().slice(0, 10) : null;
      const input = start ? { ...base, dateMode: "specific", arrivalDate: start, departureDate: end } : { ...base, dateMode: "flexible", durationDays: len };
      const label = `${set}-${len}-${start ?? "undated"}`;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result: any = await generateBarcelonaPlanV2(input as never);
      if (!result.ok) { failures.push(`${label}: generation failed`); continue; }
      plans++;
      for (const day of result.data.days) {
        const weekday: Weekday | null = day.actualDate ? WEEKDAYS[new Date(day.actualDate + "T00:00:00Z").getUTCDay()] : null;
        for (const meal of day.timeline?.meals ?? []) {
          meals++;
          const where = `${label} day ${day.dayNumber} ${meal.mealType} ${meal.placeId} ${hm(meal.startMinutes)}-${hm(meal.endMinutes)}`;
          if (meal.endMinutes <= meal.startMinutes) { failures.push(`${where}: zero length`); continue; }
          const place = food.get(meal.placeId);
          if (!place) continue; // lunch break or a meal activity (class / tour): not a restaurant
          // null = hours not verifiable that day (unknown weekday with a weekday-varying schedule): not judged, same rule as the planner.
          const covering = findCoveringInterval(place.hours, weekday, meal.startMinutes);
          if (covering === null) {
            // Distinguish "closed at the start" from "not verifiable": try every minute of the day for any interval.
            let anyInterval = false;
            for (let m = 0; m < 24 * 60 && !anyInterval; m += 15) anyInterval = findCoveringInterval(place.hours, weekday, m) !== null;
            if (anyInterval) failures.push(`${where}: starts outside the opening hours`);
            continue;
          }
          if (meal.endMinutes > covering.close) failures.push(`${where}: ends after closing ${hm(covering.close % (24 * 60))}`);
        }
      }
    }
  }
}

console.log(`plans ${plans}, meals ${meals}, failures ${failures.length}`);
for (const failure of failures) console.log("  FAIL " + failure);
process.exit(failures.length ? 1 : 0);
