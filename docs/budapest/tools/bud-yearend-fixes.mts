/* eslint-disable -- review script (not shipped): loose typing on generated plans is intended. */
// Two independent checks for the two errors the year-end scope sweep found (2026-12-03, README §14). Exit code 1 when one fails.
//   1. Season places only on their dates: no stop, meal or suggestion of a season place (markets, their stalls, the exhibition,
//      restaurants with dated hours) on a date whose place data does not carry it, and every such stop open that date by its own
//      dated hours. Found: the Vörösmarty market (season to 31 Dec) on 1 Jan 16:30-17:30 in popular / all 1-3 Jan.
//   2. The National Gallery on 1 Jan: the plan's 11:00 stop in popular 31 Dec-1 Jan is an "outside only" look at the building
//      (no entry, no hours), and the holiday checks must not count it as an entry, while still catching a real entry before 12:00.
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-yearend-fixes.mts
import { pathToFileURL } from "url";
process.env.NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS ??= "budapest";
const imp = async (p: string) => await import(pathToFileURL(process.env.ROOT + p).href);
const { generateBarcelonaPlanV2 } = await imp("/app/smart-planner/barcelona-v2/actions.ts");
const S = await imp("/app/lib/planner/budapest/budapestSeason.ts");
const { V2_SURPRISE_ME_PRESET } = await imp("/app/lib/planner/v2PlannerTypes.ts");
const { outsideIdsOf, galleryEntryBreaksHolidayHours } = await imp("/docs/budapest/tools/holidayStopChecks.mts");

const results: [string, boolean, string][] = [];
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const gen = async (a: string, d: string, interests: string[], surpriseMe = false) => {
  const input: any = { destinationId: "budapest", dateMode: "specific", arrivalDate: a, departureDate: d, interests, accommodation: { booked: false } };
  if (surpriseMe) input.surpriseMe = true;
  const r: any = await generateBarcelonaPlanV2(input);
  if (!r.ok) throw new Error(`${interests.join("+")} ${a}..${d}: ${JSON.stringify(r.error).slice(0, 120)}`);
  return r.data;
};

// ── 1. Season places only on their dates ───────────────────────────────────────────────────────────────────────────────────────
const SEASON_IDS = new Set<string>(S.BUDAPEST_SEASON_PLACE_IDS);
const onDate = (date: string) => {
  const data = S.withBudapestSeasonPlaces({ experiences: [], foodPlaces: [] }, [date]);
  return new Map<string, any>([...data.experiences, ...data.foodPlaces].map((p: any) => [p.id, p]));
};
const openOn = (place: any, date: string) => (place?.hours?.dateExceptions ?? []).some((e: any) => e.from <= date && date <= e.to && e.hours && !e.closed);
const SETS: [string, string[], boolean?][] = [
  ["popular", ["popular"]],
  ["culture", ["cultureHistory"]],
  ["mix", ["popular", "cultureHistory", "natureViews", "food"]],
  ["all", ["popular", "cultureHistory", "natureViews", "food", "shopping", "beachRelax", "footballExperiences", "nightlife"]],
  ["food", ["food"]],
  ["surprise", [...V2_SURPRISE_ME_PRESET], true],
];
// The two requests where the error was found, then the trips around the season's last day (31 Dec) and 1 Jan.
// Also live (unblocked) trips across the edges of a season place's data: Gauguin's dated table starts 21 Dec and ends 3 Jan.
const TRIPS: [string, string][] = [["2027-01-01", "2027-01-03"], ["2027-01-01", "2027-01-01"], ["2026-12-31", "2027-01-01"], ["2026-12-30", "2027-01-02"], ["2026-12-18", "2026-12-22"], ["2026-12-19", "2026-12-23"], ["2027-01-02", "2027-01-05"], ["2027-01-03", "2027-01-08"]];
const wrong: string[] = [];
let checked = 0;
for (const [name, interests, surprise] of SETS) {
  for (const [a, d] of TRIPS) {
    const plan = await gen(a, d, interests, !!surprise);
    for (const day of plan.days) {
      const date = day.actualDate;
      const here = onDate(date);
      const ids = [
        ...(day.timeline?.stops ?? []).map((s: any) => ({ id: s.placeId, kind: "stop", at: `${hm(s.startMinutes)}-${hm(s.endMinutes)}` })),
        ...(day.timeline?.meals ?? []).map((m: any) => ({ id: m.placeId, kind: m.optional ? "optional meal" : "meal", at: hm(m.startMinutes) })),
        ...(day.optionalNearby ?? []).map((o: any) => ({ id: o.id, kind: "suggestion", at: "" })),
      ].filter((x) => SEASON_IDS.has(x.id));
      for (const x of ids) {
        checked++;
        const place = here.get(x.id);
        if (!place) wrong.push(`${name} ${a}..${d}: ${x.id} (${x.kind} ${x.at}) on ${date}, not in that date's season data`);
        else if (x.kind === "stop" && !openOn(place, date)) wrong.push(`${name} ${a}..${d}: ${x.id} (stop ${x.at}) on ${date}, not open by its dated hours`);
      }
    }
  }
}
results.push(["1. season places only on their dates", wrong.length === 0, `${SETS.length * TRIPS.length} requests, ${checked} season items; ${wrong.length ? wrong.join(" | ") : "none wrong"}`]);

// ── 2. The National Gallery on 1 Jan ─────────────────────────────────────────────────────────────────────────────────────────
{
  const plan = await gen("2026-12-31", "2027-01-01", ["popular"]);
  const day = plan.days.find((d: any) => d.actualDate === "2027-01-01");
  const outside = outsideIdsOf(day);
  const lines: string[] = [];
  let ok = true;
  for (const [i, s] of (day.timeline?.stops ?? []).entries()) {
    if (s.placeId !== "hungarian-national-gallery") continue;
    const planStop = day.stops[i];
    const isOutside = planStop?.id === s.placeId && planStop.visitMode === "outside" && !planStop.hours;
    lines.push(`${hm(s.startMinutes)}-${hm(s.endMinutes)} ${isOutside ? "outside only (no entry, no hours)" : "entry"}`);
    if (!isOutside && s.startMinutes < 720) ok = false; // a real entry before the 12:00 opening: planner error
    if (galleryEntryBreaksHolidayHours("2027-01-01", s, outside) !== (!isOutside && s.startMinutes < 720)) ok = false; // the check must agree
  }
  // The check must still catch a real entry before 12:00 and accept one from 12:00.
  const early = galleryEntryBreaksHolidayHours("2027-01-01", { placeId: "hungarian-national-gallery", startMinutes: 660, endMinutes: 780 }, new Set());
  const noon = galleryEntryBreaksHolidayHours("2027-01-01", { placeId: "hungarian-national-gallery", startMinutes: 720, endMinutes: 840 }, new Set());
  if (!early || noon) ok = false;
  results.push(["2. National Gallery on 1 Jan: no entry before 12:00, and the check tells an outside look from an entry", ok, `popular 31 Dec-1 Jan: ${lines.join("; ") || "gallery not on 1 Jan"}; synthetic entry 11:00 flagged ${early}, 12:00 flagged ${noon}`]);
}

for (const [name, ok, detail] of results) console.log(`${ok ? "PASS" : "FAIL"} ${name}\n     ${detail}`);
process.exit(results.every(([, ok]) => ok) ? 0 : 1);
