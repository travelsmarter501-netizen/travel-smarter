/* eslint-disable -- review script (not shipped): loose JSON typing on generated plan files is intended. */
// 2026-11-21: one table per trip-length group (1-4 served today, 5-7 proposed, 8-10 trial) and interest set, from bud-long.mts files.
// Per cell (averages per day): visit minutes, known travel (meal transfers included), morning gap (09:00 -> first visit), waits (beyond
// the transfer + 15-minute margin), lunch breaks, first visit start, last visit end. Worst cases per group: the day with the fewest visit
// minutes, the latest first visit, the earliest last visit, the longest single wait, the most travel (plan id and day number).
// Same day definitions as the planner (budapestDayQuality.ts finalDayQuality).
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-groups.mts <plans.json> [label] [--md out.md]
import { readFileSync, writeFileSync, appendFileSync } from "fs";
import { pathToFileURL } from "url";
const Q: any = await import(pathToFileURL(process.env.ROOT + "/app/lib/planner/budapest/budapestDayQuality.ts").href);
const q = Q.default ?? Q;
const args = process.argv.slice(2);
const plans: any[] = JSON.parse(readFileSync(args[0], "utf8"));
const label = args[1] && !args[1].startsWith("--") ? args[1] : args[0];
const mdAt = args.indexOf("--md");
const md = mdAt >= 0 ? args[mdAt + 1] : null;
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.round(m % 60)).padStart(2, "0")}`;
const GROUPS: [string, number, number][] = [["1-4 days (served today)", 1, 4], ["5-7 days (proposed)", 5, 7], ["8-10 days (trial)", 8, 10]];
const SETS = ["mixed", "culture", "popular", "nature", "food", "shopping", "experiences", "fse", "surprise"];
const out: string[] = [`## ${label}`];
for (const [name, lo, hi] of GROUPS) {
  const inGroup = plans.filter((p) => { const len = Number(p.id.split("-")[1]); return len >= lo && len <= hi; });
  if (!inGroup.length) continue;
  const lengths = [...new Set(inGroup.map((p) => Number(p.id.split("-")[1])))].sort((a, b) => a - b);
  out.push(`\n### ${name} — lengths ${lengths.join(", ")}; ${inGroup.length} plans, ${inGroup.reduce((s, p) => s + p.plan.days.length, 0)} days`);
  out.push("| interests | plans | days | visit min/day | travel min/day | morning gap/day | waits/day | lunch breaks | first visit (avg) | last visit end (avg) |");
  out.push("|---|---|---|---|---|---|---|---|---|---|");
  const worst = { minVisits: null as any, lateFirst: null as any, earlyEnd: null as any, longWait: null as any, maxTravel: null as any };
  for (const set of SETS) {
    const ps = inGroup.filter((p) => p.id.split("-")[0] === set);
    if (!ps.length) continue;
    let days = 0, visits = 0, travel = 0, morning = 0, waits = 0, breaks = 0, first = 0, end = 0;
    for (const p of ps) for (const d of p.plan.days) {
      const m = q.finalDayQuality(d);
      const firstStart = d.timeline?.stops?.[0]?.startMinutes ?? 0;
      days++; visits += m.visits; travel += m.travel; morning += m.morningGap; waits += m.waits; if (m.lunch === "break") breaks++; first += firstStart; end += m.visitsEnd;
      const ref = `${p.id} day ${d.dayNumber}`;
      if (!worst.minVisits || m.visits < worst.minVisits.v) worst.minVisits = { v: m.visits, ref, n: d.stops.length };
      if (!worst.lateFirst || firstStart > worst.lateFirst.v) worst.lateFirst = { v: firstStart, ref };
      if (!worst.earlyEnd || m.visitsEnd < worst.earlyEnd.v) worst.earlyEnd = { v: m.visitsEnd, ref };
      if (!worst.longWait || m.longestWait > worst.longWait.v) worst.longWait = { v: m.longestWait, ref };
      if (!worst.maxTravel || m.travel > worst.maxTravel.v) worst.maxTravel = { v: m.travel, ref };
    }
    out.push(`| ${set} | ${ps.length} | ${days} | ${Math.round(visits / days)} | ${Math.round(travel / days)} | ${Math.round(morning / days)} | ${Math.round(waits / days)} | ${breaks}/${days} | ${hm(first / days)} | ${hm(end / days)} |`);
  }
  out.push(`\nWorst cases: fewest visit minutes ${worst.minVisits.v} min (${worst.minVisits.n} place(s), ${worst.minVisits.ref}); latest first visit ${hm(worst.lateFirst.v)} (${worst.lateFirst.ref}); earliest last visit end ${hm(worst.earlyEnd.v)} (${worst.earlyEnd.ref}); longest single wait ${worst.longWait.v} min (${worst.longWait.ref}); most travel ${worst.maxTravel.v} min (${worst.maxTravel.ref}).`);
}
console.log(out.join("\n"));
if (md) appendFileSync(md, out.join("\n") + "\n\n");
