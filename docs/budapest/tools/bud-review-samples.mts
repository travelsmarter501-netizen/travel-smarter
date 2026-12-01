/* eslint-disable -- review script (not shipped): loose JSON typing on generated plans is intended. */
// Review samples (2026-12-01, owner + external review): three 7-day Budapest plans, 7-13 Dec 2026, the same central accommodation,
// generated through the production entry point (generateBarcelonaPlanV2 -> the Budapest city module), exactly as a paid request would be.
// Interest sets as the questionnaire sends them: "all" = the six groups (8 keys); "nature" = the nature group (natureViews + beachRelax,
// shown for Budapest as «طبيعة وإطلالات»); "culture" = cultureHistory.
// The accommodation is a typed text, as a customer types it. GEOAPIFY_API_KEY is NOT set here, so no external geocoding call is made: the
// text is placed by the city's own keyword list (Deák -> Belváros cluster). On the site the same text would go to Geoapify first.
// Usage (repo root, Git Bash): GEOAPIFY_API_KEY= ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-review-samples.mts <out.json>
import { writeFileSync } from "fs";
import { pathToFileURL } from "url";
process.env.NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS ??= "";
delete process.env.GEOAPIFY_API_KEY;
const actions = await import(pathToFileURL(process.env.ROOT + "/app/smart-planner/barcelona-v2/actions.ts").href);
const generate: (input: any) => Promise<any> = actions.generateBarcelonaPlanV2;
const [outFile] = process.argv.slice(2);
const ACCOMMODATION = { booked: true, text: "Deák Ferenc tér" };
const DATES = { dateMode: "specific", arrivalDate: "2026-12-07", departureDate: "2026-12-13" };
const REQUESTS: Record<string, string[]> = {
  "all-7": ["popular", "cultureHistory", "natureViews", "beachRelax", "food", "shopping", "footballExperiences", "nightlife"],
  "nature-7": ["natureViews", "beachRelax"],
  "culture-7": ["cultureHistory"],
};
const out: any[] = [];
for (const [id, interests] of Object.entries(REQUESTS)) {
  const c = { destinationId: "budapest", interests, surpriseMe: false, accommodation: ACCOMMODATION, ...DATES };
  const t = Date.now();
  const r: any = await generate(c);
  if (!r.ok) { console.log(id, "FAILED", r.error); process.exitCode = 1; continue; }
  out.push({ id, c, ms: Date.now() - t, plan: r.data });
  console.log(id, "ok", Date.now() - t, "ms");
}
writeFileSync(outFile, JSON.stringify(out));
