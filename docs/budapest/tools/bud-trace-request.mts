/* eslint-disable -- review script (not shipped): loose typing on generated plans and review reports is intended. */
// Trace one request through the Budapest review stages (2026-12-01): every accepted / rejected move with its reasons, and each day's
// places before and after. Uses the module's own report hook (budapestModuleWith({...defaults, report})); nothing is changed.
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-trace-request.mts '<request json>' [stage filter]
import { pathToFileURL } from "url";
process.env.NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS ??= "";
const imp = async (p: string) => { const x: any = await import(pathToFileURL(process.env.ROOT + p).href); return x.default ?? x; };
const P = await imp("/app/lib/planner/v2CityPipeline.ts");
const M = await imp("/app/lib/planner/budapest/budapestCityModule.ts");
const input = JSON.parse(process.argv[2]);
const filter = process.argv[3];
const log: any[] = [];
const module = M.budapestModuleWith({ ...M.BUDAPEST_QUALITY_DEFAULTS, report: (e: any) => log.push(e) });
const r: any = await P.generateCityPlanV2({ ...module, fallbackVariant: undefined }, input);
if (!r.ok) { console.log("FAILED", r.error); process.exit(1); }
for (const e of log) {
  if (filter && e.stage !== filter) continue;
  if (e.decision !== "accepted" && !process.argv.includes("--all")) continue;
  console.log(`[${e.stage}] day=${e.day ?? "-"} ${e.decision} ${e.detail?.place ?? ""} ${e.detail?.from ?? ""}->${e.detail?.to ?? ""} partner=${e.detail?.partner ?? "-"} | ${e.reasons.join("; ").slice(0, 300)}`);
  if (e.detail?.days) for (const [n, v] of Object.entries(e.detail.days) as any) console.log(`     day ${n}: ${JSON.stringify(v.before)} -> ${JSON.stringify(v.after)}`.slice(0, 400));
}
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
for (const d of r.data.days) console.log(`day ${d.dayNumber}: ${d.timeline.stops.map((s: any) => `${hm(s.startMinutes)} ${s.placeId}`).join(" | ")}`);
