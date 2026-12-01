/* eslint-disable -- review script (not shipped). */
// Catalog depth per interest (2026-11-21): for Budapest and Prague, how many planner places (and visit minutes) reach each relevance
// level for each single interest set, and how many days of ~210 visit minutes that holds. Read-only.
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-catalog-depth.mts
import { pathToFileURL } from "url";
const imp = async (p: string) => { const x: any = await import(pathToFileURL(process.env.ROOT + p).href); return x.default ?? x; };
const B = await imp("/app/lib/planner/budapest/budapestMetadata.ts");
const P = await imp("/app/lib/planner/prague/pragueMetadata.ts").catch(() => null);
const N = ["natureViews", "beachRelax"], E = ["footballExperiences", "nightlife"];
const SETS: Record<string, string[]> = { mixed: ["popular", "cultureHistory", ...N], culture: ["cultureHistory"], popular: ["popular"], nature: N, food: ["food"], shopping: ["shopping"], experiences: E, surprise: [] };
function table(name: string, meta: any[], rel: (i: string[], s: boolean) => (id: string) => number) {
  console.log(`\n${name}: ${meta.length} planner places, ${meta.reduce((a, m) => a + m.visitDurationMinutes, 0)} visit minutes in all`);
  console.log("set          >=7 (n/min)    >=5 (n/min)    >=4 (n/min)    >=3 (n/min)    days@210 at >=5 / >=4 / >=3");
  for (const [s, ints] of Object.entries(SETS)) {
    const r = rel(ints, s === "surprise");
    const at = (lv: number) => { const xs = meta.filter((m) => r(m.placeId) >= lv); return [xs.length, xs.reduce((a, m) => a + m.visitDurationMinutes, 0)]; };
    const c = [7, 5, 4, 3].map(at);
    console.log(`${s.padEnd(12)} ${c.map(([n, m]) => `${String(n).padStart(3)}/${String(m).padStart(5)}`.padEnd(14)).join(" ")} ${c.slice(1).map(([, m]) => (m / 210).toFixed(1)).join(" / ")}`);
  }
}
table("Budapest", B.BUDAPEST_PLANNER_METADATA, B.budapestPlaceRelevance);
if (P) {
  const meta = P.PRAGUE_PLANNER_METADATA ?? Object.values(P).find((v: any) => Array.isArray(v) && v[0]?.visitDurationMinutes);
  const rel = P.praguePlaceRelevance;
  if (meta && rel) table("Prague", meta, rel);
}
