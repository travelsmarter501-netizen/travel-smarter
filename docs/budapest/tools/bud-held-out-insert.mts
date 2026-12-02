/* eslint-disable -- review script (not shipped): loose JSON typing on generated plans is intended. */
// Test (exit 1 on failure), 2026-12-02: the held-out places (HELD_OUT_PLACE_IDS) and the last review stage that may add one to a short day.
// Requests: 7-13 Dec 2026 (culture 7 days, nature 5 and 7 days, all interests 7 days), 5-7 Dec (culture 3 days), «Deák Ferenc tér». Each is
// planned twice through the planner pipeline: with the stage (the product default) and without it (budapestModuleWith({ heldOut: false })).
//   1. Culture 7 days: the Museum of Ethnography is added once, to the House of Music day, AFTER that day's lunch; the day's visits keep
//      their times and its lunch keeps its restaurant and time; every other day is identical to the plan without the stage; no schedule
//      problem and no timing warning on the day; the museum's hours hold (Tue-Sun 10:00-18:00, entry by 17:30).
//   2. Plans where no short, linked, open day exists (nature 5 and 7, all 7) are identical with and without the stage.
//   3. 1-4 days: no held-out place is ever planned (culture 3 days).
// Usage (repo root, Git Bash): ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-held-out-insert.mts
import { pathToFileURL } from "url";
process.env.NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS ??= "";
delete process.env.GEOAPIFY_API_KEY;
const imp = async (p: string) => { const x: any = await import(pathToFileURL(process.env.ROOT + p).href); return x.default ?? x; };
const P = await imp("/app/lib/planner/v2CityPipeline.ts");
const M = await imp("/app/lib/planner/budapest/budapestCityModule.ts");
const G = await imp("/app/lib/planner/plannerTimingGuard.ts");
let passed = 0, failed = 0;
const expect = (label: string, got: string, want: string) => { const ok = got === want; ok ? passed++ : failed++; console.log(`${ok ? "PASS" : "FAIL"}  ${label}: ${got}${ok ? "" : `  (expected ${want})`}`); };
const plan = async (interests: string[], arrival: string, departure: string, heldOut: boolean) => {
  const r: any = await P.generateCityPlanV2(M.budapestModuleWith({ ...M.BUDAPEST_QUALITY_DEFAULTS, heldOut }), { destinationId: "budapest", interests, surpriseMe: false, accommodation: { booked: true, text: "Deák Ferenc tér" }, dateMode: "specific", arrivalDate: arrival, departureDate: departure });
  if (!r.ok) throw new Error(r.error);
  return r.data;
};
const HELD = ["museum-of-ethnography", "buda-arboretum"];
const ids = (data: any) => data.days.flatMap((d: any) => d.stops.map((s: any) => s.id));
const lunchOf = (day: any) => day.timeline.meals.find((m: any) => m.mealType === "lunch" && !m.optional);

// 1. Culture 7 days.
const CULTURE = ["cultureHistory"];
const withStage = await plan(CULTURE, "2026-12-07", "2026-12-13", true);
const without = await plan(CULTURE, "2026-12-07", "2026-12-13", false);
const ETH = "museum-of-ethnography";
expect("1 the museum is planned once", String(ids(withStage).filter((x: string) => x === ETH).length), "1");
const dayNo = withStage.days.find((d: any) => d.stops.some((s: any) => s.id === ETH))?.dayNumber;
const homDay = without.days.find((d: any) => d.stops.some((s: any) => s.id === "house-of-music"))?.dayNumber;
expect("1 on the House of Music day", String(dayNo === homDay), "true");
const before = without.days.find((d: any) => d.dayNumber === homDay), after = withStage.days.find((d: any) => d.dayNumber === homDay);
const keep = before.stops.every((s: any, i: number) => after.stops[i].id === s.id && after.timeline.stops[i].startMinutes === before.timeline.stops[i].startMinutes);
expect("1 the day's visits keep their times", String(keep), "true");
const l0 = lunchOf(before), l1 = lunchOf(after);
expect("1 the lunch keeps its restaurant and time", `${l1?.placeId} ${l1?.startMinutes}`, `${l0?.placeId} ${l0?.startMinutes}`);
const k = after.stops.findIndex((s: any) => s.id === ETH), w = after.timeline.stops[k];
expect("1 the museum comes after the lunch", String(!!l1 && w.startMinutes >= l1.endMinutes), "true");
expect("1 the museum's hours hold (from 10:00, entry by 17:30, ends by 18:00)", String(w.startMinutes >= 600 && w.startMinutes <= 1050 && w.endMinutes <= 1080), "true");
expect("1 the day has no schedule problem and no timing warning", String(G.scheduleProblems(after).size === 0 && !after.stops.some((s: any) => s.warnings.some((x: any) => x.textAr === G.TIMING_WARNING_AR))), "true");
const others = withStage.days.filter((d: any) => d.dayNumber !== homDay).every((d: any) => JSON.stringify(d) === JSON.stringify(without.days.find((x: any) => x.dayNumber === d.dayNumber)));
expect("1 every other day is identical", String(others), "true");

// 2. No short, linked, open day: the plan is identical with and without the stage.
for (const [label, interests, departure] of [["nature 5 days", ["natureViews", "beachRelax"], "2026-12-11"], ["nature 7 days", ["natureViews", "beachRelax"], "2026-12-13"], ["all interests 7 days", ["popular", "cultureHistory", "natureViews", "beachRelax", "food", "shopping", "footballExperiences", "nightlife"], "2026-12-13"]] as [string, string[], string][]) {
  const a = await plan(interests, "2026-12-07", departure, true), b = await plan(interests, "2026-12-07", departure, false);
  expect(`2 ${label}: identical with and without the stage`, String(JSON.stringify(a) === JSON.stringify(b)), "true");
}
// 3. 1-4 days.
const short = await plan(CULTURE, "2026-12-07", "2026-12-09", true);
expect("3 culture 3 days: no held-out place planned", String(ids(short).filter((x: string) => HELD.includes(x)).length), "0");
console.log(`${failed === 0 ? "ALL PASS" : "FAILURES"}: ${passed} pass, ${failed} fail`);
if (failed) process.exitCode = 1;
