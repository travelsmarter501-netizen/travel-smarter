/* eslint-disable -- review script (not shipped). */
// Which planner places and food places are open on each year-end holiday date by CONFIRMED hours (the planner's own day eligibility
// for a dated trip that contains the date), and which are outdoor (no hours). Usage:
// ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/holiday-season-2026/tools/holiday-availability.mts
process.env.NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS ??= "budapest";
import { pathToFileURL } from "url";
const R = process.env.ROOT + "/app/";
const imp = async (p: string) => await import(pathToFileURL(R + p).href);
const { BUDAPEST_PLACES } = await imp("lib/planner/budapest/budapestPlaces.ts");
const H = await imp("lib/planner/budapest/budapestHolidays.ts");
const S = await imp("lib/planner/budapest/budapestSeason.ts");
const MD = await imp("lib/planner/budapest/budapestMetadata.ts");
const HOLIDAYS = ["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-31", "2027-01-01"];
const ALL: any[] = [...BUDAPEST_PLACES.attractions, ...BUDAPEST_PLACES.experiences, ...BUDAPEST_PLACES.foodPlaces, ...BUDAPEST_PLACES.shoppingAreas, ...S.BUDAPEST_SEASON_PLACES];
const byId = new Map(ALL.map((p) => [p.id, p]));
const SEASON_IDS = new Set(S.BUDAPEST_SEASON_PLACE_IDS);
function status(placeId: string, date: string): string {
  const h = byId.get(placeId)?.hours;
  if (!h || (h.type !== "fixed" && h.type !== "variable")) return "outdoor/no hours";
  const ex = (h.dateExceptions ?? []).filter((e: any) => e.from <= date && date <= e.to);
  if (SEASON_IDS.has(placeId)) return ex.some((e: any) => e.hours && !e.closed) ? `open ${ex.find((e: any) => e.hours).hours.map((x: any) => `${x.open}-${x.close}`).join(",")}` : "closed";
  if (ex.length === 0) return H.hasPublishedDatedTimetable(placeId) ? "open (timetable)" : H.isYearEndHoliday(date) ? "unconfirmed" : "open (weekly)";
  if (ex.some((e: any) => e.note?.startsWith("PLANNING EXCLUSION"))) return "unconfirmed";
  if (ex.some((e: any) => e.closed)) return "closed";
  return `open ${ex.find((e: any) => e.hours)?.hours?.map((x: any) => `${x.open}-${x.close}`).join(",") ?? ""}`;
}
const visitIds = [...new Set([...MD.BUDAPEST_PLANNER_METADATA.map((m: any) => m.placeId), ...S.BUDAPEST_SEASON_PLACE_IDS.filter((id: string) => !id.endsWith("-food"))])] as string[];
for (const date of HOLIDAYS) {
  const rows = visitIds.map((id) => ({ id, st: status(id, date), roof: H.budapestRoof(id), meta: MD.getBudapestPlannerMetadataById(id) }));
  const open = rows.filter((r) => r.st.startsWith("open"));
  const outdoor = rows.filter((r) => r.st.startsWith("outdoor"));
  console.log(`\n=== ${date} ===`);
  console.log(`with hours, confirmed open (${open.length}): ${open.map((r) => `${r.id} [${r.st}, ${r.roof}, ${r.meta?.cluster ?? "?"}, ${r.meta?.visitDurationMinutes ?? "?"} min]`).join("; ")}`);
  console.log(`outdoor, no hours (${outdoor.length}): ${outdoor.map((r) => r.id).join(", ")}`);
  console.log(`closed: ${rows.filter((r) => r.st === "closed").map((r) => r.id).join(", ")}`);
  console.log(`unconfirmed: ${rows.filter((r) => r.st === "unconfirmed").map((r) => r.id).join(", ")}`);
  const food = [...BUDAPEST_PLACES.foodPlaces, ...S.BUDAPEST_SEASON_PLACES.filter((p: any) => p.id.endsWith("-food"))].map((f: any) => `${f.id} [${status(f.id, date)}]`);
  console.log(`food: ${food.join("; ")}`);
}
