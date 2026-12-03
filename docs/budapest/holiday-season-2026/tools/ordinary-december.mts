/* eslint-disable -- review script (not shipped): loose JSON typing on generated plans is intended. */
// Ordinary December / January dates (no holiday inside the trip): the plans must be byte-identical before and after the holiday work.
// Run once in each checkout and compare the two files (cmp). Usage (Git Bash, checkout root):
//   ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS=budapest npx tsx <this file> out.json
import { writeFileSync } from "fs";
import { pathToFileURL } from "url";
const imp = async (p: string) => await import(pathToFileURL(process.env.ROOT + "/app/" + p).href);
const { generateBarcelonaPlanV2 } = await imp("smart-planner/barcelona-v2/actions.ts");
const SETS: Record<string, string[]> = {
  mix: ["popular", "cultureHistory", "natureViews", "food"],
  culture: ["cultureHistory"],
  food: ["food"],
  shopping: ["shopping"],
  all: ["popular", "cultureHistory", "natureViews", "food", "shopping", "footballExperiences", "nightlife"],
};
const TRIPS: [string, string][] = [["2026-12-07", "2026-12-13"], ["2026-12-27", "2026-12-30"], ["2026-12-21", "2026-12-23"], ["2027-01-02", "2027-01-08"], ["2027-12-27", "2027-12-30"]];
const out: any[] = [];
for (const [name, interests] of Object.entries(SETS)) {
  for (const [a, d] of TRIPS) {
    const r: any = await generateBarcelonaPlanV2({ destinationId: "budapest", dateMode: "specific", arrivalDate: a, departureDate: d, interests, accommodation: { booked: false } });
    out.push({ name, a, d, ok: r.ok, plan: r.ok ? r.data : r.error });
  }
}
writeFileSync(process.argv[2], JSON.stringify(out));
console.log(`${out.length} plans, ${out.filter((x) => x.ok).length} ok`);
