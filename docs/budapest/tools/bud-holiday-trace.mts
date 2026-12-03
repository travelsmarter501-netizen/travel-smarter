/* eslint-disable -- review script (not shipped): loose JSON typing on generated plans is intended. */
// Holiday-day trace (owner 2026-12-03, item 2c): for one request, every planner place, seasonal place and food place that could suit a
// holiday day of the trip, and why it is not on that day: repetition (already elsewhere in the trip, or its building / market is),
// interest (relevance under the request's threshold), time (closed / unconfirmed that date, or no valid position in the day), area
// (not in or next to the day's areas), policy (held out / not for this trip length / dated only), or "fits: engine did not choose it"
// (the add check accepts it: a candidate the engine left out). Nothing is forced into the plan.
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-holiday-trace.mts <arrival> <departure> <interest,...> [dates,...]
process.env.NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS ??= "budapest";
import { pathToFileURL } from "url";
const R = process.env.ROOT + "/app/";
const imp = async (p: string) => await import(pathToFileURL(R + p).href);
const { generateBarcelonaPlanV2 } = await imp("smart-planner/barcelona-v2/actions.ts");
const { BUDAPEST_PLACES } = await imp("lib/planner/budapest/budapestPlaces.ts");
const H = await imp("lib/planner/budapest/budapestHolidays.ts");
const S = await imp("lib/planner/budapest/budapestSeason.ts");
const MD = await imp("lib/planner/budapest/budapestMetadata.ts");
const C = await imp("lib/planner/planCustomizations.ts");
const SC = await imp("lib/planner/savedPlanCity.ts");
const CM = await imp("lib/planner/budapest/budapestCityModule.ts");

const [arrival = "2026-12-28", departure = "2027-01-03", interestArg = "popular,cultureHistory,natureViews,food", datesArg = "2026-12-31,2027-01-01"] = process.argv.slice(2);
const interests = interestArg.split(",");
const internal: any[] = [];
CM.setBudapestHolidayUnconfirmedSink((e: any) => internal.push(e));
const r: any = await generateBarcelonaPlanV2({ destinationId: "budapest", dateMode: "specific", arrivalDate: arrival, departureDate: departure, interests, accommodation: { booked: false } });
if (!r.ok) { console.log("generation refused:", r.error); process.exit(0); }
const plan = r.data;
const city = SC.cityForSavedPlan(plan);
const rel = MD.budapestPlaceRelevance(interests, false);
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const ALL: any[] = [...BUDAPEST_PLACES.attractions, ...BUDAPEST_PLACES.experiences, ...BUDAPEST_PLACES.foodPlaces, ...S.BUDAPEST_SEASON_PLACES];
const byId = new Map(ALL.map((p) => [p.id, p]));
const SEASON_IDS = new Set(S.BUDAPEST_SEASON_PLACE_IDS);
function status(placeId: string, date: string): string {
  const h = byId.get(placeId)?.hours;
  if (!h || (h.type !== "fixed" && h.type !== "variable")) return "no hours (outdoor)";
  const ex = (h.dateExceptions ?? []).filter((e: any) => e.from <= date && date <= e.to);
  if (SEASON_IDS.has(placeId)) return ex.some((e: any) => e.hours && !e.closed) ? `open ${ex.find((e: any) => e.hours).hours.map((x: any) => `${x.open}-${x.close}`).join(",")}` : "closed / not on the clock that date";
  if (ex.length === 0) return H.isYearEndHoliday(date) && !H.hasPublishedDatedTimetable(placeId) ? "unconfirmed (holiday hours, no source)" : "open (weekly hours)";
  if (ex.some((e: any) => e.note?.startsWith("PLANNING EXCLUSION"))) return "unconfirmed (holiday hours, no source)";
  if (ex.some((e: any) => e.closed)) return "closed (confirmed)";
  return `open ${ex.find((e: any) => e.hours)?.hours?.map((x: any) => `${x.open}-${x.close}`).join(",") ?? ""}`;
}
const adjacency = city.destinationConfig.routeOptimizationConfig.clusterAdjacency;
const tripStops = new Map<string, number[]>();
for (const d of plan.days) for (const s of d.stops) tripStops.set(s.id, [...(tripStops.get(s.id) ?? []), d.dayNumber]);
const tripMeals = new Map<string, string[]>();
for (const d of plan.days) for (const m of d.timeline?.meals ?? []) if (!m.optional) tripMeals.set(m.placeId, [...(tripMeals.get(m.placeId) ?? []), `${d.actualDate} ${m.mealType}`]);

console.log(`Request: ${arrival}..${departure}, interests ${interests.join(", ")}`);
for (const d of plan.days) console.log(`  ${d.actualDate}: ${d.stops.map((s: any) => s.id).join(", ")} | meals ${(d.timeline?.meals ?? []).map((m: any) => `${m.mealType}${m.optional ? "(opt)" : ""} ${m.placeId} ${hm(m.startMinutes)}`).join("; ") || "none"}`);

for (const date of datesArg.split(",")) {
  const day = plan.days.find((d: any) => d.actualDate === date);
  if (!day) continue;
  const t = day.timeline;
  const clusters = new Set(day.stops.map((s: any) => MD.getBudapestPlannerMetadataById(s.id)?.cluster).filter(Boolean));
  const near = (cluster: string) => clusters.has(cluster) || [...clusters].some((c: any) => ["strong", "medium"].includes(adjacency[c]?.[cluster] ?? ""));
  console.log(`\n=== ${date} (day ${day.dayNumber}) ===`);
  console.log(`stops: ${t.stops.map((s: any) => `${hm(s.startMinutes)}-${hm(s.endMinutes)} ${s.placeId}`).join(", ")}; meals: ${t.meals.map((m: any) => `${m.mealType}${m.optional ? "(optional)" : ""} ${m.placeId} ${hm(m.startMinutes)}`).join(", ") || "none"}`);
  console.log(`areas: ${[...clusters].join(", ")}; internal unconfirmed list: ${internal.filter((e) => e.date === date).map((e) => e.placeId).join(", ") || "none"}`);
  console.log(`-- visits --`);
  const visitIds = [...MD.BUDAPEST_PLANNER_METADATA.map((m: any) => m.placeId), ...S.BUDAPEST_SEASON_PLACE_IDS.filter((id: string) => !id.endsWith("-food"))];
  const rows: [string, string][] = [];
  for (const id of [...new Set(visitIds)] as string[]) {
    if (day.stops.some((s: any) => s.id === id)) continue;
    const meta = MD.getBudapestPlannerMetadataById(id);
    const st = status(id, date);
    const relevance = rel(id);
    let why: string;
    if (tripStops.has(id)) why = `repetition: already on day ${tripStops.get(id)!.join(", ")}`;
    else if ((city.exclusiveGroups ?? []).some((g: string[]) => g.includes(id) && g.some((o) => o !== id && tripStops.has(o)))) why = "repetition: same building already in the trip (Fine Arts)";
    else if (/^closed|unconfirmed/.test(st)) why = `time: ${st}`;
    else if (relevance < 5) why = `interest: relevance ${relevance} (< 5)`;
    else if (meta && !near(meta.cluster)) why = `area: ${meta.cluster} not in or next to ${[...clusters].join("/")}`;
    else {
      const decision = C.decidePlanChange(city, plan, {}, { kind: "add", dayNumber: day.dayNumber, placeId: id }, { interests, surpriseMe: false });
      why = decision.ok ? "FITS: the add check accepts it — the engine did not choose it" : `time/policy: the add check refuses it (${decision.code}: no valid position, or not offered: held out / not for this trip / day full)`;
    }
    rows.push([id, `${why} · ${st} · relevance ${relevance}${meta ? ` · ${meta.cluster} · ${meta.visitDurationMinutes} min` : ""}`]);
  }
  for (const [id, why] of rows.sort((a, b) => a[1].localeCompare(b[1]))) console.log(`  ${id}: ${why}`);
  console.log(`-- food --`);
  for (const f of [...BUDAPEST_PLACES.foodPlaces, ...S.BUDAPEST_SEASON_PLACES.filter((p: any) => p.id.endsWith("-food"))]) {
    const st = status(f.id, date);
    const cluster = CM.BUDAPEST_FOOD_PLACE_CLUSTER?.[f.id] ?? "?";
    const market = f.id === "advent-bazilika-food" ? "advent-bazilika" : f.id === "vorosmarty-xmas-food" ? "vorosmarty-xmas" : null;
    let why: string;
    if (/^closed|unconfirmed/.test(st)) why = `time: ${st}`;
    else if (market && !day.stops.some((s: any) => s.id === market)) why = `rule: stalls only on the day that visits ${market} (insideStop)${tripStops.has(market) ? `, visited on day ${tripStops.get(market)}` : ""}`;
    else if ((tripMeals.get(f.id) ?? []).some((x) => !x.startsWith(date))) why = `repetition: meal already on ${tripMeals.get(f.id)!.join(", ")}`;
    else if ((tripMeals.get(f.id) ?? []).length) why = "on this day already";
    else why = "open that date: see the day's meal window below";
    console.log(`  ${f.id}: ${why} · ${st}`);
  }
  const last = Math.max(...t.stops.map((s: any) => s.endMinutes));
  console.log(`-- meal windows: day ends ${hm(last)}; scheduled meals ${t.meals.length}; a lunch is planned only inside the day's program (the day must still run at lunch time) --`);
}
