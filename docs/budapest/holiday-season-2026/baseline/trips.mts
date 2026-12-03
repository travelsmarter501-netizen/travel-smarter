/* eslint-disable */
import { writeFileSync } from "fs";
import { pathToFileURL } from "url";
const R = process.env.ROOT + "/app/";
const { generateBarcelonaPlanV2 } = await import(pathToFileURL(R + "smart-planner/barcelona-v2/actions.ts").href);
const MIX = ["popular", "cultureHistory", "natureViews", "food"];
const trips = [["20-27 Dec", "2026-12-20", "2026-12-27"], ["20-26 Dec (7d)", "2026-12-20", "2026-12-26"], ["24-26 Dec", "2026-12-24", "2026-12-26"], ["28 Dec-3 Jan", "2026-12-28", "2027-01-03"]];
const out: any[] = [];
for (const [label, a, d] of trips) {
  const input = { destinationId: "budapest", dateMode: "specific", arrivalDate: a, departureDate: d, interests: MIX, accommodation: { booked: false } };
  const r: any = await generateBarcelonaPlanV2(input);
  out.push({ label, ok: r.ok, error: r.ok ? undefined : r.error, plan: r.ok ? r.data : null });
  console.log(label, r.ok ? "OK" : "REFUSED: " + JSON.stringify(r.error).slice(0, 200));
}
writeFileSync(process.argv[2], JSON.stringify(out));
