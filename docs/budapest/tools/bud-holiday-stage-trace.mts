/* eslint-disable -- review script (not shipped): loose typing on generated plans and review reports is intended. */
// The "holiday days first" and "nature after sunset" review stages for one request (round 3, 2026-12-03): every change tried on the
// final schedule, accepted or rejected with its reasons, then the plan. Uses the module's own report hook; nothing is changed.
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-holiday-stage-trace.mts <arrival> <departure> <interest,...>
import { pathToFileURL } from "url";
process.env.NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS ??= "";
const imp = async (p: string) => { const x: any = await import(pathToFileURL(process.env.ROOT + p).href); return x.default ?? x; };
const P = await imp("/app/lib/planner/v2CityPipeline.ts");
const M = await imp("/app/lib/planner/budapest/budapestCityModule.ts");
const [arrivalDate, departureDate, interestArg] = process.argv.slice(2);
const log: any[] = [];
const module = M.budapestModuleWith({ ...M.BUDAPEST_QUALITY_DEFAULTS, report: (e: any) => log.push(e) });
const input = { destinationId: "budapest", dateMode: "specific", arrivalDate, departureDate, interests: interestArg.split(","), accommodation: { booked: false } };
const r: any = await P.generateCityPlanV2({ ...module, fallbackVariant: undefined }, input);
if (!r.ok) { console.log("REFUSED", r.error); process.exit(0); }
for (const e of log) {
  if (e.stage !== "holiday-days" && e.stage !== "nature-after-sunset") continue;
  console.log(`[${e.stage}] ${e.decision} ${e.detail?.change ?? e.detail?.action ?? ""} ${e.detail?.place ?? ""} | ${e.reasons.join("; ").slice(0, Number(process.env.TRACE_CHARS ?? 400))}`);
  if (e.detail?.holidayFails) console.log(`     holiday fails: ${JSON.stringify(e.detail.holidayFails)}`);
  for (const [n, v] of Object.entries(e.detail?.changedDays ?? {})) console.log(`     day ${n}: ${v}`);
}
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
for (const d of r.data.days) {
  const t = d.timeline;
  const items = [...t.stops.map((s: any) => ({ at: s.startMinutes, x: `${hm(s.startMinutes)}-${hm(s.endMinutes)} ${s.placeId}` })), ...t.meals.map((m: any) => ({ at: m.startMinutes, x: `${hm(m.startMinutes)} ${m.mealType}${m.optional ? "(opt)" : ""} ${m.placeId}` }))].sort((a, b) => a.at - b.at);
  console.log(`${d.actualDate}: ${items.map((i) => i.x).join(" | ")}`);
}
