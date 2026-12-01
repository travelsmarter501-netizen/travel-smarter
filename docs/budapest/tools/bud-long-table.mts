/* eslint-disable -- review script (not shipped): loose JSON typing on generated plan files is intended. */
// Table for a bud-long.mts file (2026-11-21): one row per interest set x length (all date cases together).
// Columns: days generated / requested, places per day, days with 1 place, days with 2, places repeated in a trip, share of visits that
// strongly match (relevance >= 7, Budapest / Prague only), visit minutes per day, idle per day (09:00 -> first visit + waits beyond
// transfer + 15 min), first visit at 11:00 or later, lunch breaks (no named restaurant), visits end (average), days whose visits end
// before 15:00. Per-plan detail with --plans.
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-long-table.mts <plans.json> [--plans] [out.csv]
import { readFileSync, writeFileSync } from "fs";
import { pathToFileURL } from "url";
const imp = async (p: string) => { const x: any = await import(pathToFileURL(process.env.ROOT + p).href); return x.default ?? x; };
const Q = await imp("/app/lib/planner/budapest/budapestDayQuality.ts");
const args = process.argv.slice(2);
const plans: any[] = JSON.parse(readFileSync(args[0], "utf8"));
const perPlan = args.includes("--plans");
const csvOut = args.find((a, i) => i > 0 && a.endsWith(".csv"));
const city = plans[0]?.c.destinationId;
const relMod = city === "budapest" ? await imp("/app/lib/planner/budapest/budapestMetadata.ts") : city === "prague" ? await imp("/app/lib/planner/prague/pragueMetadata.ts") : null;
const relOf = relMod ? (relMod.budapestPlaceRelevance ?? relMod.praguePlaceRelevance) : null;
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.round(m % 60)).padStart(2, "0")}`;
const rows: Record<string, any> = {};
const detail: string[] = [];
for (const p of plans) {
  const [set, len] = p.id.split("-");
  const key = `${set} ${len}`;
  const interests = p.c.surpriseMe ? [] : p.c.interests;
  const rel = relOf ? relOf(interests, !!p.c.surpriseMe) : null;
  const r = (rows[key] ??= { set, len: Number(len), plans: 0, gen: 0, req: 0, days: 0, places: 0, one: 0, two: 0, rep: 0, strong: 0, visits: 0, visitMin: 0, idle: 0, late: 0, breaks: 0, end: 0, early: 0, ms: [] as number[] });
  r.plans++; r.req += Number(len); r.gen += p.plan.days.length; r.ms.push(p.ms ?? 0);
  const seen = new Map<string, number>();
  const dayStr: string[] = [];
  for (const d of p.plan.days) {
    const m = Q.finalDayQuality(d);
    r.days++; r.places += d.stops.length; if (d.stops.length === 1) r.one++; if (d.stops.length === 2) r.two++;
    r.visitMin += m.visits; r.idle += m.idle; if (m.morningGap >= 120) r.late++; if (m.lunch === "break") r.breaks++;
    r.end += m.visitsEnd; if (m.visitsEnd < 15 * 60) r.early++;
    for (const s of d.stops) { r.visits++; if (rel && rel(s.id) >= 7) r.strong++; seen.set(s.id, (seen.get(s.id) ?? 0) + 1); }
    dayStr.push(`${d.stops.length}p/${m.visits}m/end ${hm(m.visitsEnd)}`);
  }
  r.rep += [...seen.values()].filter((n) => n > 1).length;
  if (perPlan) detail.push(`${p.id.padEnd(22)} ${p.plan.days.length}/${len} days  ${dayStr.join(" | ")}`);
}
const header = "set,len,plans,daysGenerated/requested,placesPerDay,days1place,days2places,repeated,strong%,visitMinPerDay,idlePerDay,lateStarts,lunchBreaks,avgVisitsEnd,visitsEndBefore15,medianMs";
const lines = [header];
console.log(`${city}: set/len  plans  days gen/req  places/day  1-place  2-place  repeated  strong%  visit-min/day  idle/day  late  lunch-breaks  visits-end  ends<15:00  median ms`);
for (const r of Object.values(rows) as any[]) {
  const ms = [...r.ms].sort((a: number, b: number) => a - b)[Math.floor(r.ms.length / 2)];
  const strong = relOf ? `${Math.round((100 * r.strong) / Math.max(1, r.visits))}%` : "-";
  const cells = [r.set, r.len, r.plans, `${r.gen}/${r.req}`, (r.places / r.days).toFixed(1), r.one, r.two, r.rep, strong, Math.round(r.visitMin / r.days), Math.round(r.idle / r.days), `${r.late}/${r.days}`, `${r.breaks}/${r.days}`, hm(r.end / r.days), `${r.early}/${r.days}`, ms];
  lines.push(cells.join(","));
  console.log(`${(r.set + " " + r.len).padEnd(16)} ${String(r.plans).padStart(3)} ${String(`${r.gen}/${r.req}`).padStart(9)} ${(r.places / r.days).toFixed(1).padStart(8)} ${String(r.one).padStart(8)} ${String(r.two).padStart(8)} ${String(r.rep).padStart(8)} ${strong.padStart(7)} ${String(Math.round(r.visitMin / r.days)).padStart(10)} ${String(Math.round(r.idle / r.days)).padStart(9)} ${`${r.late}/${r.days}`.padStart(6)} ${`${r.breaks}/${r.days}`.padStart(12)} ${hm(r.end / r.days).padStart(10)} ${`${r.early}/${r.days}`.padStart(10)} ${String(ms).padStart(8)}`);
}
if (perPlan) console.log("\n" + detail.join("\n"));
if (csvOut) writeFileSync(csvOut, lines.join("\n") + "\n");
