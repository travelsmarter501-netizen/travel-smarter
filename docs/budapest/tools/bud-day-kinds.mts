/* eslint-disable -- review script (not shipped): loose JSON typing on generated plan files is intended. Read-only. */
// 2026-11-21: what kind of day each plan day is, so that one place or an early end is not called a failure by itself:
//   - "wait"        a single wait of 60+ minutes between two items (beyond the transfer and the 15-minute margin): time lost on the day;
//   - "incomplete"  under 120 visit minutes and no single visit of 90+ minutes: the day has little in it (not a choice of a long visit);
//   - "quiet"       not the above, and under 180 visit minutes or at most 2 places: a light day whose content stands (e.g. Normafa's 2-hour
//                   forest loop, the Zoo, a big museum), ending early by design;
//   - "full"        everything else.
// Visit lengths are the planner's own; nothing is lengthened. Also the generation time per plan (median / p90 / slowest) per group.
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-day-kinds.mts <plans.json> [lengths] [sets] [--list]
import { readFileSync } from "fs";
import { pathToFileURL } from "url";
const Q: any = await import(pathToFileURL(process.env.ROOT + "/app/lib/planner/budapest/budapestDayQuality.ts").href);
const q = Q.default ?? Q;
const args = process.argv.slice(2);
const plans: any[] = JSON.parse(readFileSync(args[0], "utf8"));
const range = (args[1] && !args[1].startsWith("--") ? args[1] : "1-10").split("-").map(Number);
const sets = args[2] && !args[2].startsWith("--") ? args[2].split(",") : null;
const list = args.includes("--list");
const kindOf = (d: any) => {
  const m = q.finalDayQuality(d);
  const longest = Math.max(0, ...(d.timeline?.stops ?? []).map((s: any) => s.endMinutes - s.startMinutes));
  if (m.longestWait >= 60) return { kind: "wait", m };
  if (m.visits < 120 && longest < 90) return { kind: "incomplete", m };
  if (m.visits < 180 || d.stops.length <= 2) return { kind: "quiet", m };
  return { kind: "full", m };
};
const groups: Record<string, any> = {};
const lines: string[] = [];
for (const p of plans) {
  const [set, len] = p.id.split("-"); const n = Number(len);
  if (n < range[0] || n > (range[1] ?? range[0]) || (sets && !sets.includes(set))) continue;
  const g = (groups[set] ??= { days: 0, wait: 0, incomplete: 0, quiet: 0, full: 0, ms: [] as number[] });
  g.ms.push(p.ms ?? 0);
  for (const d of p.plan.days) {
    const { kind, m } = kindOf(d);
    g.days++; g[kind]++;
    if (list && kind !== "full") lines.push(`${p.id} day ${d.dayNumber}: ${kind} — ${d.stops.length} place(s), ${m.visits} visit min, longest wait ${m.longestWait}, last visit ends ${String(Math.floor(m.visitsEnd / 60)).padStart(2, "0")}:${String(m.visitsEnd % 60).padStart(2, "0")} [${d.stops.map((s: any) => s.id).join(", ")}]`);
  }
}
const pct = (a: number[], f: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(f * s.length))]; };
console.log(`lengths ${range.join("-")}: set | days | full | quiet | incomplete | wait 60+ | generation ms median / p90 / slowest`);
for (const [set, g] of Object.entries(groups) as any) console.log(`${set} | ${g.days} | ${g.full} | ${g.quiet} | ${g.incomplete} | ${g.wait} | ${pct(g.ms, 0.5)} / ${pct(g.ms, 0.9)} / ${Math.max(...g.ms)}`);
if (list) console.log(lines.join("\n"));
