/* eslint-disable -- review script (not shipped): loose typing on generated plans is intended. */
// The year-end scope sweep's holiday days that failed on food (criterion C, 2026-12-03): for each, the request, the areas before and
// after lunch, and every food option of the trip's data with the reason it was not the lunch that day. Reads the sweep's plans JSON
// (local, untracked) and writes a small <out>.json / <out>.md. Nothing is generated again.
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-food-failures.mts <plans.json> <report.md> <out-prefix>
import { readFileSync, writeFileSync } from "fs";
import { pathToFileURL } from "url";
process.env.NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS ??= "budapest";
const imp = async (p: string) => await import(pathToFileURL(process.env.ROOT + "/app/" + p).href);
const { BUDAPEST_PLACES } = await imp("lib/planner/budapest/budapestPlaces.ts");
const H = await imp("lib/planner/budapest/budapestHolidays.ts");
const S = await imp("lib/planner/budapest/budapestSeason.ts");
const MD = await imp("lib/planner/budapest/budapestMetadata.ts");
const [plansFile, reportFile, out] = process.argv.slice(2);

const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const plans: any[] = JSON.parse(readFileSync(plansFile, "utf8"));
const report = readFileSync(reportFile, "utf8");
// The failing days: "### <date> · <set> · <trip> — FAIL" followed by "- fails: ... C food ...", holiday dates only.
const failing = [...report.matchAll(/^### (2026-12-31|2027-01-01) · (\S+) · (\S+) — FAIL[^\n]*\n- fails: ([^\n]*)/gm)].filter((m) => m[4].includes("C food"));

const coords: Record<string, { lat: number; lng: number }> = { ...S.budapestSeasonCoordinates() };
for (const list of [BUDAPEST_PLACES.attractions, BUDAPEST_PLACES.experiences, BUDAPEST_PLACES.foodPlaces, BUDAPEST_PLACES.shoppingAreas]) for (const p of list) if (p.coordinates) coords[p.id] = p.coordinates;
const km = (a?: { lat: number; lng: number }, b?: { lat: number; lng: number }) => {
  if (!a || !b) return null;
  const r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r;
  return Math.round(Math.sqrt(x * x + y * y) * 6371 * 10) / 10;
};
const cluster = (id: string) => MD.getBudapestPlannerMetadataById(id)?.cluster ?? S.BUDAPEST_SEASON_PLACES.find((p: any) => p.id === id)?.area ?? "?";
const MARKET_OF_FOOD: Record<string, string> = { "advent-bazilika-food": "advent-bazilika", "vorosmarty-xmas-food": "vorosmarty-xmas" };
const seasonFood = S.BUDAPEST_SEASON_PLACES.filter((p: any) => p.id.endsWith("-food") || p.id === "posner-bistro");

function foodReasons(plan: any, day: any, before: string | null) {
  const date = day.actualDate;
  const here = new Map<string, any>([...S.withBudapestSeasonPlaces({ experiences: [], foodPlaces: [] }, [date]).foodPlaces].map((p: any) => [p.id, p]));
  const stopIds = (day.timeline?.stops ?? []).map((s: any) => s.placeId);
  const lunch = (day.timeline?.meals ?? []).find((m: any) => m.mealType === "lunch");
  const rows: { id: string; reason: string; kmFromBefore: number | null }[] = [];
  for (const f of BUDAPEST_PLACES.foodPlaces) {
    const ex = (f.hours?.dateExceptions ?? []).filter((e: any) => e.from <= date && date <= e.to);
    const reason = H.holidayHoursUnconfirmed(f.hours, date, f.id)
      ? "holiday hours not confirmed (no source): never planned that date"
      : ex.some((e: any) => e.closed) ? "closed that date (its own data)" : !f.hours ? "no hours in data" : "open by its data that date";
    rows.push({ id: f.id, reason, kmFromBefore: km(before ? coords[before] : undefined, f.coordinates) });
  }
  for (const f of seasonFood) {
    const market = MARKET_OF_FOOD[f.id];
    let reason: string;
    if (!here.has(f.id)) reason = f.id === "posner-bistro" ? "dated hours only 25-26 Dec" : "market season over on this date";
    else if (market) {
      const at = stopIds.indexOf(market);
      const otherDay = plan.days.find((d: any) => d.actualDate !== date && (d.timeline?.stops ?? []).some((s: any) => s.placeId === market));
      if (at < 0) reason = otherDay ? `market visited on ${otherDay.actualDate} (no market on two days)` : "market not a visit of this day (stalls count as lunch only right after the market visit)";
      else {
        const s = day.timeline.stops[at];
        reason = `market visited ${hm(s.startMinutes)}-${hm(s.endMinutes)}, lunch ${lunch ? hm(lunch.startMinutes) : "none"} not right after it`;
      }
    } else reason = "open that date";
    rows.push({ id: f.id, reason, kmFromBefore: km(before ? coords[before] : undefined, coords[f.id] ?? (f as any).coordinates) });
  }
  return rows;
}

const items: any[] = [];
for (const m of failing) {
  const [, date, set, trip] = m;
  const plan = plans.find((p) => p.set === set && p.trip === trip)?.plan;
  if (!plan) continue;
  const day = plan.days.find((d: any) => d.actualDate === date);
  const input = plans.find((p) => p.set === set && p.trip === trip).input;
  const stops = day.timeline?.stops ?? [];
  const meals = (day.timeline?.meals ?? []).filter((x: any) => !x.optional);
  const lunch = meals.find((x: any) => x.mealType === "lunch");
  const pivot = lunch ? lunch.startMinutes : 13 * 60;
  const pivotEnd = lunch ? lunch.endMinutes : 13 * 60;
  const before = [...stops].reverse().find((s: any) => s.endMinutes <= pivot) ?? null;
  const after = stops.find((s: any) => s.startMinutes >= pivotEnd) ?? null;
  const days = plan.days.length;
  items.push({
    date,
    request: { interests: set, arrival: input.arrivalDate, days },
    lunch: lunch ? `${lunch.placeId} ${hm(lunch.startMinutes)}-${hm(lunch.endMinutes)}` : "no lunch in the schedule",
    day: stops.map((s: any) => `${hm(s.startMinutes)}-${hm(s.endMinutes)} ${s.placeId} [${cluster(s.placeId)}]`),
    beforeLunch: before ? `${before.placeId} [${cluster(before.placeId)}]` : "none",
    afterLunch: after ? `${after.placeId} [${cluster(after.placeId)}]` : "none",
    food: foodReasons(plan, day, before?.placeId ?? null),
  });
}

writeFileSync(`${out}.json`, JSON.stringify(items, null, 1));
const md: string[] = [
  "# Year-end scope sweep: the holiday days that failed on food (2026-12-03)",
  "",
  `Source: \`scope-2026-12-03-yearend\` (local plans JSON). ${items.length} days. Generated by \`docs/budapest/tools/bud-food-failures.mts\`.`,
  "Distances are straight-line km from the stop before lunch (not walking routes).",
  "",
  "| # | Date | Interests | Arrival | Days | Lunch | Before lunch | After lunch |",
  "|---|---|---|---|---|---|---|---|",
  ...items.map((x, i) => `| ${i + 1} | ${x.date} | ${x.request.interests} | ${x.request.arrival} | ${x.request.days} | ${x.lunch} | ${x.beforeLunch} | ${x.afterLunch} |`),
  "",
  "## Food options per day and why each was not the lunch",
  "",
];
for (const [i, x] of items.entries()) {
  md.push(`### ${i + 1}. ${x.date} · ${x.request.interests} · arrival ${x.request.arrival}, ${x.request.days} days`, "", `Day: ${x.day.join(" · ")}`, "");
  const groups = new Map<string, string[]>();
  for (const f of x.food) groups.set(f.reason, [...(groups.get(f.reason) ?? []), `${f.id}${f.kmFromBefore != null ? ` (${f.kmFromBefore} km)` : ""}`]);
  for (const [reason, ids] of groups) md.push(`- ${reason}: ${ids.join(", ")}`);
  md.push("");
}
writeFileSync(`${out}.md`, md.join("\n"));
console.log(`${items.length} days`);
