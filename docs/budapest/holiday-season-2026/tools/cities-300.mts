/* eslint-disable -- review script (not shipped): loose JSON typing on generated plans is intended. */
// Ordinary dates in all three cities: 300 plans per city (no dates, February 2027, July 2027; 1-7 days for Budapest, 1-10 for Prague and
// Barcelona; rotating interest sets). Run once in each checkout and compare the files plan by plan (same index = same request).
// Usage (Git Bash, checkout root):
//   ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS=budapest,prague npx tsx <this file> <out.json>
import { writeFileSync } from "fs";
import { pathToFileURL } from "url";
const imp = async (p: string) => await import(pathToFileURL(process.env.ROOT + "/app/" + p).href);
const { generateBarcelonaPlanV2 } = await imp("smart-planner/barcelona-v2/actions.ts");
const SETS: { interests: string[]; surpriseMe?: boolean; oneDay?: boolean }[] = [
  { interests: ["popular"] },
  { interests: ["cultureHistory"] },
  { interests: ["food"] },
  { interests: ["shopping"] },
  { interests: ["footballExperiences"] },
  { interests: ["nightlife"] },
  { interests: ["popular", "cultureHistory", "natureViews", "food"] },
  { interests: ["popular", "cultureHistory", "natureViews", "food", "shopping", "beachRelax", "footballExperiences", "nightlife"] },
  { interests: ["popular", "cultureHistory", "natureViews"], surpriseMe: true },
  { interests: ["natureViews"], oneDay: true },
];
const addDays = (iso: string, n: number) => new Date(Date.parse(iso + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const STARTS = ["2027-02-03", "2027-02-11", "2027-07-06", "2027-07-15"];
const out: any[] = [];
for (const city of ["budapest", "prague", "barcelona"]) {
  const maxDays = city === "budapest" ? 7 : 10;
  for (let i = 0; i < 300; i++) {
    const set = SETS[i % SETS.length];
    const days = set.oneDay && city === "budapest" ? 1 : 1 + (Math.floor(i / SETS.length) % maxDays);
    const mode = i % 3 === 0 ? "flexible" : "specific";
    const start = STARTS[Math.floor(i / 3) % STARTS.length];
    const input: any = { destinationId: city, interests: set.interests, accommodation: { booked: false } };
    if (set.surpriseMe) input.surpriseMe = true;
    if (mode === "flexible") Object.assign(input, { dateMode: "flexible", durationDays: days });
    else Object.assign(input, { dateMode: "specific", arrivalDate: start, departureDate: addDays(start, days - 1) });
    const r: any = await generateBarcelonaPlanV2(input);
    out.push({ city, i, input, ok: r.ok, plan: r.ok ? r.data : r.error });
  }
}
writeFileSync(process.argv[2], JSON.stringify(out));
console.log(`${out.length} plans, ${out.filter((x) => x.ok).length} ok`);
