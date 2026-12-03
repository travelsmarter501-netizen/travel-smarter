/* eslint-disable -- review script (not shipped): loose JSON typing on generated plan files is intended. */
// Long-trip sample (2026-11-21): interest set x trip length x date case, generated straight through the planner (the questionnaire's
// trip-length and date rules are NOT applied here, so lengths the product does not offer yet can be measured).
// Usage (repo root, Git Bash): ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-long.mts <out.json> [city] [lengths] [sets]
//   city: budapest (default) | barcelona | prague; lengths: comma list (default 1,3,4,5,7,10); sets: comma list of the SETS keys below.
import { writeFileSync } from "fs";
import { pathToFileURL } from "url";
process.env.NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS ??= "";
const actions = await import(pathToFileURL(process.env.ROOT + "/app/smart-planner/barcelona-v2/actions.ts").href);
const generateBarcelonaPlanV2: (input: any) => Promise<any> = actions.generateBarcelonaPlanV2;
const [outFile, city = "budapest", lengthsArg = "1,3,4,5,7,10", setsArg] = process.argv.slice(2);
const N = ["natureViews", "beachRelax"], E = ["footballExperiences", "nightlife"];
export const SETS: Record<string, string[]> = {
  mixed: ["popular", "cultureHistory", ...N],
  culture: ["cultureHistory"],
  popular: ["popular"],
  nature: N,
  food: ["food"],
  shopping: ["shopping"],
  experiences: E,
  fse: ["food", "shopping", ...E],
  surprise: [],
  // 2026-11-22 (independent review): all eight interests together.
  all: ["popular", "cultureHistory", "natureViews", "beachRelax", "food", "shopping", "footballExperiences", "nightlife"],
};
// Date cases: flexible, a winter weekday start (Thu), a summer weekend start (Sat). Lengths up to 10 stay clear of the year-end dates.
const DATES: [string, string | null][] = [["flex", null], ["feb", "2027-02-11"], ["jul", "2027-07-17"]];
// 2026-12-03 (up to 10 days): BUD_DATES="tag:YYYY-MM-DD,..." (tag "flex" = no dates) replaces the cases above; BUD_HOTEL="text" books a stay.
const DATE_CASES: [string, string | null][] = process.env.BUD_DATES ? process.env.BUD_DATES.split(",").map((x) => { const [tag, d] = x.split(":"); return [tag, tag === "flex" ? null : d]; }) : DATES;
const lengths = lengthsArg.split(",").map(Number);
const sets = setsArg ? setsArg.split(",") : Object.keys(SETS);
const addDays = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const out: any[] = []; const failed: any[] = []; const t0 = Date.now();
for (const s of sets) for (const len of lengths) for (const [tag, start] of DATE_CASES) {
  const base: any = { destinationId: city, interests: SETS[s], surpriseMe: s === "surprise", accommodation: process.env.BUD_HOTEL ? { booked: true, text: process.env.BUD_HOTEL } : { booked: false } };
  const input = start ? { ...base, dateMode: "specific", arrivalDate: start, departureDate: addDays(start, len - 1) } : { ...base, dateMode: "flexible", durationDays: len };
  const id = `${s}-${len}-${tag}`;
  const t = Date.now();
  const r: any = await generateBarcelonaPlanV2(input);
  if (!r.ok) { failed.push({ id, error: r.error }); continue; }
  out.push({ id, c: input, ms: Date.now() - t, plan: r.data });
}
writeFileSync(outFile, JSON.stringify(out));
console.log(JSON.stringify({ city, plans: out.length, failed, seconds: Math.round((Date.now() - t0) / 1000) }));
