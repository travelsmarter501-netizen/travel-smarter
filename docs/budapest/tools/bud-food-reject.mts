/* eslint-disable -- review script (not shipped): loose typing on generated plans is intended. */
// Why each food place was not the lunch of a given plan day (2026-12-03, food round experiment). For the day's lunch slot (the stop before
// and after the meal on the built day) it applies, in the meal picker's own order (barcelonaV2MealStops.ts pickBestForSlot + the
// Budapest meal rules), the first reason a candidate fails: no hours that date (holiday hours not confirmed, closed, or not in that
// date's data), not a lunch category, no cluster link with the stop before lunch, then the detour against the direct leg (lunch: 20 min).
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-food-reject.mts <plans.json> "<set> <a>..<d>" <date> [...]
import { readFileSync } from "fs";
import { pathToFileURL } from "url";
process.env.NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS ??= "budapest";
const imp = async (p: string) => await import(pathToFileURL(process.env.ROOT + "/app/" + p).href);
const { BUDAPEST_PLACES } = await imp("lib/planner/budapest/budapestPlaces.ts");
const { BUDAPEST_CITY_MODULE, BUDAPEST_CLUSTER_COMPATIBILITY } = await imp("lib/planner/budapest/budapestCityModule.ts");
const S = await imp("lib/planner/budapest/budapestSeason.ts");
const H = await imp("lib/planner/budapest/budapestHolidays.ts");
const MD = await imp("lib/planner/budapest/budapestMetadata.ts");
const [plansFile, ...pairs] = process.argv.slice(2);
const plans: any[] = JSON.parse(readFileSync(plansFile, "utf8"));
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const mid = (a: string, b: string) => { const o = BUDAPEST_CITY_MODULE.routeLeg(a, b)?.options?.[0]; return o ? (o.durationMinutesMin + (o.durationMinutesMax ?? o.durationMinutesMin)) / 2 : null; };
const level = (a: string, b: string) => (a === b ? "same area" : BUDAPEST_CLUSTER_COMPATIBILITY[a]?.[b] ?? null);
const rules = BUDAPEST_CITY_MODULE.mealStops;
for (let i = 0; i < pairs.length; i += 2) {
  const [key, date] = [pairs[i], pairs[i + 1]];
  const plan = plans.find((p) => `${p.set} ${p.trip}` === key)?.plan;
  const day = plan?.days.find((d: any) => d.actualDate === date);
  if (!day) { console.log(`${key} ${date}: no such day`); continue; }
  const meal = (day.timeline?.meals ?? []).find((m: any) => m.mealType === "lunch" && !m.optional);
  const ids = day.stops.map((s: any) => s.id);
  const before = meal ? ids[meal.afterStopIndex] ?? null : null, after = meal ? ids[meal.afterStopIndex + 1] ?? null : null;
  const cluster = (id: string | null) => (id ? MD.getBudapestPlannerMetadataById(id)?.cluster ?? null : null);
  console.log(`\n## ${key} · ${date}`);
  console.log(`visits: ${(day.timeline?.stops ?? []).map((s: any) => `${hm(s.startMinutes)}-${hm(s.endMinutes)} ${s.placeId}`).join(" · ")}`);
  console.log(`lunch: ${meal ? `${meal.placeId} ${hm(meal.startMinutes)}` : "none"}; slot between ${before} [${cluster(before)}] and ${after} [${cluster(after)}]; direct leg ${before && after ? mid(before, after) : "-"} min`);
  const dated = new Map<string, any>(S.withBudapestSeasonPlaces({ ...BUDAPEST_PLACES, foodPlaces: [] }, [date]).foodPlaces.map((p: any) => [p.id, p]));
  const all = [...BUDAPEST_PLACES.foodPlaces, ...S.BUDAPEST_SEASON_PLACES.filter((p: any) => p.id.endsWith("-food") || p.id === "posner-bistro")];
  for (const f of all) {
    const place = dated.get(f.id) ?? f;
    let reason = "";
    const seasonal = S.BUDAPEST_SEASON_PLACES.some((p: any) => p.id === f.id);
    if (seasonal && !dated.has(f.id)) reason = "no hours that date (not in that date's season data)";
    else if (!seasonal && H.holidayHoursUnconfirmed(place.hours, date, f.id)) reason = "holiday hours not confirmed: never planned that date";
    else if (!rules.lunchCategories.includes(place.categoryId)) reason = `not a lunch category (${place.categoryId})`;
    else {
      const c = rules.clusterForFoodPlace(place);
      const link = c && cluster(before) ? level(c, cluster(before)!) : null;
      if (!c) reason = "no area";
      else if (!link) reason = `no link between its area [${c}] and the stop before lunch [${cluster(before)}]`;
      else if (before && after) {
        const a = mid(before, f.id), b = mid(f.id, after), d = mid(before, after);
        const detour = a !== null && b !== null && d !== null ? Math.max(0, a + b - d) : null;
        reason = detour !== null && detour > 20 ? `detour ${detour} min > 20 (to ${a}, on ${b}, direct ${d}; area link ${link})` : `passes the picker's filters (detour ${detour} min, area link ${link})`;
      } else reason = `area link ${link}`;
    }
    console.log(`- ${f.id}: ${reason}`);
  }
}
