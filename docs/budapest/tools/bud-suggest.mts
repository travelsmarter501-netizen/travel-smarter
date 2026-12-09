/* eslint-disable -- review script (not shipped). Read-only. 2026-12-09: the checkout check + suggestedPlanLength per interest set and date case.
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-suggest.mts 10,9 */
import { pathToFileURL } from "url";
process.env.NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS ??= "";
const P: any = await import(pathToFileURL(process.env.ROOT + "/app/lib/planner/planPreflight.ts").href);
const N = ["natureViews", "beachRelax"], E = ["footballExperiences", "nightlife"];
const SETS: Record<string, string[]> = { mixed: ["popular", "cultureHistory", ...N], culture: ["cultureHistory"], popular: ["popular"], nature: N, food: ["food"], shopping: ["shopping"], experiences: E, fse: ["food", "shopping", ...E], surprise: [], all: ["popular", "cultureHistory", "natureViews", "beachRelax", "food", "shopping", "footballExperiences", "nightlife"] };
const lens = (process.argv[2] ?? "10").split(",").map(Number);
const dates: [string, string | null][] = [["flex", null], ["jan", "2027-01-14"], ["jul", "2027-07-17"], ["xmas", "2026-12-22"]];
const add = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const rows: string[] = []; let worst = 0;
for (const len of lens) for (const [s, ints] of Object.entries(SETS)) for (const [tag, start] of dates) {
  const answers: any = { v: 1, dateMode: start ? "specific" : "flexible", days: len, interests: ints, surpriseMe: s === "surprise", accommodation: { booked: false } };
  if (start) { answers.arrivalDate = start; answers.departureDate = add(start, len - 1); } else answers.durationDays = len;
  const t = Date.now(); const r = await P.preflightPersonalizedPlan("budapest", answers); const t1 = Date.now() - t;
  if (r.ok) { rows.push(`${s}-${len}-${tag}: accepted${r.accepted?.required ? " (checked)" : ""} ${t1}ms`); continue; }
  const t2 = Date.now(); const sug = await P.suggestedPlanLength("budapest", answers); const ms = Date.now() - t2; worst = Math.max(worst, ms + t1);
  rows.push(`${s}-${len}-${tag}: ${r.code} -> suggest ${sug} (${t1}+${ms}ms)`);
}
console.log(rows.join("\n")); console.log("worst total ms", worst);
