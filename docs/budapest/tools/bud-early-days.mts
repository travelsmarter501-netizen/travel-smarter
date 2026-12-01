/* eslint-disable -- review script (not shipped): loose JSON typing on generated plan files is intended. */
// Day-end and day-shape measure (2026-12-01, owner review). bud-day-kinds counts a day "quiet" when it holds one visit of 90+ min, so a
// Normafa-only day ending at 11:00 was never flagged. This measure looks at what that one misses, per interest set and length range:
//   - early: the program (visits) ends by 12:30 with less than 180 visit minutes (e.g. one 2-hour walk, then nothing);
//   - ends by 13:00: any day whose last visit ends by 13:00;
//   - isolated: visits 30+ min (middle of the leg estimate) from every other visit of their day (not counted on a one-visit day);
//   - outside: visits below the planner's relevance threshold for the request (not matching the chosen interests; surprise = none).
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-early-days.mts <plans.json> [lengths e.g. 5-7] [--list]
import { readFileSync } from "fs";
import { pathToFileURL } from "url";
const imp = async (p: string) => { const x: any = await import(pathToFileURL(process.env.ROOT + p).href); return x.default ?? x; };
const META = await imp("/app/lib/planner/budapest/budapestMetadata.ts");
const M = await imp("/app/lib/planner/budapest/budapestCityModule.ts");
const plans = JSON.parse(readFileSync(process.argv[2], "utf8"));
const [lo, hi] = (process.argv[3] && !process.argv[3].startsWith("--") ? process.argv[3] : "5-7").split("-").map(Number);
const list = process.argv.includes("--list");
const leg = (a: string, b: string) => { const l = M.budapestLeg(a, b); const o = l.options.find((x: any) => x.mode === l.recommendedMode) ?? l.options[0]; return (o.durationMinutesMin + o.durationMinutesMax) / 2; };
const g: Record<string, { days: number; early: number; by13: number; visits: number; isolated: number; outside: number }> = {};
const lines: string[] = [];
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
for (const p of plans) {
  const [set, lenText] = p.id.split("-");
  const len = Number(lenText);
  if (len < lo || len > hi) continue;
  const interests = p.c.surpriseMe ? [] : p.c.interests;
  const rel = META.budapestPlaceRelevance(interests, !!p.c.surpriseMe);
  const threshold = M.BUDAPEST_CITY_MODULE.relevanceThresholdFor({ days: p.plan.days.length, relevance: rel });
  const s = (g[set] ??= { days: 0, early: 0, by13: 0, visits: 0, isolated: 0, outside: 0 });
  for (const d of p.plan.days) {
    const st = d.timeline.stops;
    if (!st.length) continue;
    s.days++;
    const end = Math.max(...st.map((x: any) => x.endMinutes));
    const minutes = st.reduce((n: number, x: any) => n + x.endMinutes - x.startMinutes, 0);
    const ids = st.map((x: any) => x.placeId);
    const early = end <= 12 * 60 + 30 && minutes < 180;
    if (early) s.early++;
    if (end <= 13 * 60) s.by13++;
    s.visits += ids.length;
    const isolated = ids.length > 1 ? ids.filter((id: string) => Math.min(...ids.filter((o: string) => o !== id).map((o: string) => leg(o, id))) >= 30) : [];
    s.isolated += isolated.length;
    const outside = p.c.surpriseMe ? [] : ids.filter((id: string) => rel(id) < threshold);
    s.outside += outside.length;
    if (list && (early || isolated.length || outside.length)) lines.push(`${p.id} day ${d.dayNumber}: ends ${hm(end)}, ${minutes} visit min${early ? " EARLY" : ""}${isolated.length ? ` isolated: ${isolated.join(",")}` : ""}${outside.length ? ` outside: ${outside.join(",")}` : ""} [${ids.join(",")}]`);
  }
}
console.log(`lengths ${lo}-${hi}: set | days | early (ends by 12:30, <180 min) | ends by 13:00 | visits | isolated visits | outside the interests`);
for (const [set, s] of Object.entries(g)) console.log(`${set} | ${s.days} | ${s.early} | ${s.by13} | ${s.visits} | ${s.isolated} | ${s.outside}`);
if (list) console.log(lines.join("\n"));
