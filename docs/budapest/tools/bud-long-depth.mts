/* eslint-disable -- review script (not shipped): loose JSON typing on generated plan files is intended. Read-only. */
// 2026-11-29 (8-10 days): how deep each plan is, per interest set and trip length, from bud-long.mts files.
// Per cell: places per day (scheduled visits), days under the owner's minimum (4 visits, or 3 when one visit is 120+ min; the rule of
// main 12d72ac, cityDayBalance OWNER_MIN_VISITS), days with 0-1 places, distinct places in the plan, visit minutes per day, last visit
// end (average), plans carrying a capacity / density warning, plans that generated fewer days than asked.
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-long-depth.mts <plans.json> [label] [--csv out.csv]
import { readFileSync, writeFileSync } from "fs";
import { pathToFileURL } from "url";
const Q: any = await import(pathToFileURL(process.env.ROOT + "/app/lib/planner/budapest/budapestDayQuality.ts").href);
const q = Q.default ?? Q;
const args = process.argv.slice(2);
const plans: any[] = JSON.parse(readFileSync(args[0], "utf8"));
const label = args[1] && !args[1].startsWith("--") ? args[1] : args[0];
const csvAt = args.indexOf("--csv");
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.round(m % 60)).padStart(2, "0")}`;
const SETS = ["mixed", "culture", "popular", "nature", "food", "shopping", "experiences", "fse", "surprise", "all"];
const belowMin = (d: any) => {
  const visits = (d.timeline?.stops ?? []) as any[];
  const long = visits.some((s) => s.endMinutes - s.startMinutes >= 120);
  return d.stops.length < (long ? 3 : 4);
};
type Cell = { plans: number; days: number; places: number; below: number; thin: number; distinct: number; visits: number; end: number; warn: number; short: number };
const cells = new Map<string, Cell>();
for (const p of plans) {
  const [set, len] = p.id.split("-");
  const key = `${set}|${len}`;
  const c = cells.get(key) ?? { plans: 0, days: 0, places: 0, below: 0, thin: 0, distinct: 0, visits: 0, end: 0, warn: 0, short: 0 };
  c.plans++;
  if (p.plan.capacityWarning || p.plan.densityWarning) c.warn++;
  if ((p.plan.daysGenerated ?? p.plan.days.length) < Number(len)) c.short++;
  const ids = new Set<string>();
  for (const d of p.plan.days) {
    const m = q.finalDayQuality(d);
    c.days++; c.places += d.stops.length; c.visits += m.visits; c.end += m.visitsEnd;
    if (belowMin(d)) c.below++;
    if (d.stops.length <= 1) c.thin++;
    d.stops.forEach((s: any) => ids.add(s.id));
  }
  c.distinct += ids.size;
  cells.set(key, c);
}
const lengths = [...new Set(plans.map((p) => Number(p.id.split("-")[1])))].sort((a, b) => a - b);
const out: string[] = [`## ${label}`, "", "Places per day (average) by interest set and trip length; in brackets: days under the 4-visit minimum / all days.", ""];
out.push(`| set | ${lengths.join(" | ")} |`, `|---|${lengths.map(() => "---").join("|")}|`);
for (const s of SETS) {
  const row = lengths.map((n) => { const c = cells.get(`${s}|${n}`); return c ? `${(c.places / c.days).toFixed(1)} (${c.below}/${c.days})` : "–"; });
  if (row.some((r) => r !== "–")) out.push(`| ${s} | ${row.join(" | ")} |`);
}
out.push("", "Visit minutes per day (average) / last visit end (average) / distinct places per plan (average).", "");
out.push(`| set | ${lengths.join(" | ")} |`, `|---|${lengths.map(() => "---").join("|")}|`);
for (const s of SETS) {
  const row = lengths.map((n) => { const c = cells.get(`${s}|${n}`); return c ? `${Math.round(c.visits / c.days)} / ${hm(c.end / c.days)} / ${(c.distinct / c.plans).toFixed(0)}` : "–"; });
  if (row.some((r) => r !== "–")) out.push(`| ${s} | ${row.join(" | ")} |`);
}
let warn = 0, short = 0; for (const c of cells.values()) { warn += c.warn; short += c.short; }
out.push("", `Plans with a capacity / density warning: ${warn} of ${plans.length}; plans with fewer days than asked: ${short}.`);
console.log(out.join("\n"));
if (csvAt >= 0) {
  const rows = ["set,length,plans,days,places_per_day,days_below_min,days_0_1_place,distinct_places_per_plan,visit_min_per_day,last_visit_end_min,warned_plans"];
  for (const [k, c] of cells) { const [s, n] = k.split("|"); rows.push([s, n, c.plans, c.days, (c.places / c.days).toFixed(2), c.below, c.thin, (c.distinct / c.plans).toFixed(1), Math.round(c.visits / c.days), Math.round(c.end / c.days), c.warn].join(",")); }
  writeFileSync(args[csvAt + 1], rows.join("\n") + "\n");
}
