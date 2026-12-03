// Time one Budapest generation (the work the pre-payment check adds once per checkout). Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx <this>
process.env.NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS ??= "budapest";
import { pathToFileURL } from "url";
const { generateBarcelonaPlanV2 } = await import(pathToFileURL(process.env.ROOT + "/app/smart-planner/barcelona-v2/actions.ts").href);
const reqs = [
  { arrivalDate: "2027-02-03", departureDate: "2027-02-09", interests: ["popular", "cultureHistory", "natureViews", "food"] },
  { arrivalDate: "2026-12-28", departureDate: "2027-01-03", interests: ["popular", "cultureHistory", "natureViews", "food"] },
  { arrivalDate: "2027-07-06", departureDate: "2027-07-12", interests: ["popular", "cultureHistory", "natureViews", "food", "shopping", "beachRelax", "footballExperiences", "nightlife"] },
];
await generateBarcelonaPlanV2({ destinationId: "budapest", dateMode: "flexible", durationDays: 1, interests: ["popular"], accommodation: { booked: false } });
for (const r of reqs) for (let k = 0; k < 3; k++) {
  const t0 = performance.now();
  const out = await generateBarcelonaPlanV2({ destinationId: "budapest", dateMode: "specific", ...r, accommodation: { booked: false } });
  console.log(`${r.arrivalDate}..${r.departureDate} ${r.interests.length} interests: ${Math.round(performance.now() - t0)} ms ok=${out.ok}`);
}
