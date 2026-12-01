/* eslint-disable -- review script (not shipped): loose JSON typing on generated plan files is intended. Read-only. */
// 2026-11-21: before vs after on the SAME requests, kept apart: visit minutes, known travel, waits (beyond transfer + 15-min margin),
// morning gap (09:00 -> first visit), longest single wait, lunch kind. (1) per group and interest set: totals per day; (2) every day that got
// WORSE by a fixed test: visits -30 min or more, waits + morning gap +30 or more, travel +15 or more, a restaurant lunch that became a
// lunch break, or a new single wait of 60+ min. Days are matched by plan id and day number (same request, same day count).
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-worse.mts <before.json> <after.json> [lengths e.g. 1-4] [sets] [--list]
import { readFileSync } from "fs";
import { pathToFileURL } from "url";
const Q: any = await import(pathToFileURL(process.env.ROOT + "/app/lib/planner/budapest/budapestDayQuality.ts").href);
const q = Q.default ?? Q;
const args = process.argv.slice(2);
const [bf, af] = args;
const range = (args[2] && !args[2].startsWith("--") ? args[2] : "1-10").split("-").map(Number);
const setsArg = args[3] && !args[3].startsWith("--") ? args[3].split(",") : null;
const list = args.includes("--list");
const load = (f: string) => new Map(JSON.parse(readFileSync(f, "utf8")).map((p: any) => [p.id, p]));
const B = load(bf), A = load(af);
const keep = (id: string) => { const [set, len] = id.split("-"); const n = Number(len); return n >= range[0] && n <= (range[1] ?? range[0]) && (!setsArg || setsArg.includes(set)); };
const agg: Record<string, any> = {};
const worse: string[] = [];
const m = (d: any) => q.finalDayQuality(d);
for (const [id, a] of A as any) {
  if (!keep(id) || !B.has(id)) continue;
  const b: any = B.get(id);
  const set = id.split("-")[0];
  const g = (agg[set] ??= { days: 0, bv: 0, av: 0, bt: 0, at: 0, bw: 0, aw: 0, bm: 0, am: 0, bb: 0, ab: 0, worseDays: 0 });
  a.plan.days.forEach((ad: any, i: number) => {
    const bd = b.plan.days[i];
    if (!bd) return;
    const x = m(bd), y = m(ad);
    g.days++; g.bv += x.visits; g.av += y.visits; g.bt += x.travel; g.at += y.travel; g.bw += x.waits; g.aw += y.waits; g.bm += x.morningGap; g.am += y.morningGap;
    if (x.lunch === "break") g.bb++; if (y.lunch === "break") g.ab++;
    const why: string[] = [];
    if (y.visits - x.visits <= -30) why.push(`visits ${x.visits}->${y.visits}`);
    if (y.waits + y.morningGap - (x.waits + x.morningGap) >= 30) why.push(`waits+morning ${x.waits + x.morningGap}->${y.waits + y.morningGap}`);
    if (y.travel - x.travel >= 15) why.push(`travel ${x.travel}->${y.travel}`);
    if (x.lunch !== "break" && x.lunch !== "none" && y.lunch === "break") why.push(`restaurant lunch lost (${x.lunch})`);
    if (y.longestWait >= 60 && x.longestWait < 60) why.push(`new wait ${y.longestWait} min`);
    if (why.length) { g.worseDays++; worse.push(`${id} day ${ad.dayNumber}: ${why.join("; ")}  [${bd.stops.map((s: any) => s.id).join(",")}] -> [${ad.stops.map((s: any) => s.id).join(",")}]`); }
  });
}
const r = (n: number, d: number) => Math.round(n / d);
console.log(`lengths ${range.join("-")}: per day, before -> after`);
console.log("set | days | visits | travel | waits | morning gap | lunch breaks | days worse");
let T = { days: 0, worse: 0 };
for (const [set, g] of Object.entries(agg) as any) {
  T.days += g.days; T.worse += g.worseDays;
  console.log(`${set} | ${g.days} | ${r(g.bv, g.days)} -> ${r(g.av, g.days)} | ${r(g.bt, g.days)} -> ${r(g.at, g.days)} | ${r(g.bw, g.days)} -> ${r(g.aw, g.days)} | ${r(g.bm, g.days)} -> ${r(g.am, g.days)} | ${g.bb} -> ${g.ab} | ${g.worseDays}`);
}
console.log(`total: ${T.worse} of ${T.days} days worse by the fixed test`);
if (list) console.log(worse.join("\n"));
