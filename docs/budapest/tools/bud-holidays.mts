/* eslint-disable -- review script (not shipped): loose JSON typing on generated plans is intended. */
// Year-end holidays (2026-12-03, owner): any failure exits 1.
//  1. On 24-26 Dec, 31 Dec and 1 Jan no stop or meal is on the clock unless its own data confirms that date (or it has no hours:
//     outdoor, always open). A place confirmed closed that day is never offered; Fakanál closes with the Great Market Hall.
//  2. 1 January: no default start before 11:00, with its note; a start the customer chose is kept, with the reminder when earlier.
//  3. Ordinary dates: the per-trip place data is the very same object (nothing added).
//  4. The season layer (sample data, NOT real): an event that ends after midnight is an evening idea on the day it starts only, its
//     text says so and translates; market notes follow confirmed / unpublished / closed dates.
// The date block itself is untouched: these plans are generated straight through the planner, as the other review tools do.
// Usage (Git Bash, repository root): ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-holidays.mts [out.json]
import { writeFileSync } from "fs";
import { pathToFileURL } from "url";
process.env.NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS ??= "budapest";
const R = process.env.ROOT + "/app/";
const imp = async (p: string) => await import(pathToFileURL(R + p).href);
const { generateBarcelonaPlanV2 } = await imp("smart-planner/barcelona-v2/actions.ts");
const { BUDAPEST_PLACES } = await imp("lib/planner/budapest/budapestPlaces.ts");
const H = await imp("lib/planner/budapest/budapestHolidays.ts");
const S = await imp("lib/planner/budapest/budapestSeason.ts");
const { applyPlanCustomizations, dayValidStarts } = await imp("lib/planner/planCustomizations.ts");
const { getCityPlannerModule } = await imp("lib/planner/cityPlannerRegistry.ts");
const { budapestTemplate } = await imp("lib/i18n/budapestCatalog.ts");
const { hasDatedHours, placeHoursOnDate } = await imp("lib/guideOpeningToday.ts");

let failures = 0;
const log: string[] = [];
const check = (name: string, ok: boolean, detail = "") => {
  log.push(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
};
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

// Raw data status of a place on a date (the guide's data, before the planner rule).
// The season's places (markets, their food stalls, the Gauguin exhibition) are judged by their own dated entries too.
const ALL: any[] = [...BUDAPEST_PLACES.attractions, ...BUDAPEST_PLACES.experiences, ...BUDAPEST_PLACES.foodPlaces, ...BUDAPEST_PLACES.shoppingAreas, ...S.BUDAPEST_SEASON_PLACES];
const byId = new Map(ALL.map((p) => [p.id, p]));
function status(placeId: string, date: string): "no-hours" | "confirmed-open" | "confirmed-closed" | "unconfirmed" {
  const h = byId.get(placeId)?.hours;
  if (!h || (h.type !== "fixed" && h.type !== "variable")) return "no-hours";
  const ex = (h.dateExceptions ?? []).filter((e: any) => e.from <= date && date <= e.to);
  if (ex.length === 0) return H.hasPublishedDatedTimetable(placeId) ? "confirmed-open" : "unconfirmed";
  if (ex.some((e: any) => e.note?.startsWith("PLANNING EXCLUSION"))) return "unconfirmed";
  if (ex.some((e: any) => e.closed)) return "confirmed-closed";
  return "confirmed-open";
}
const hallClosed = (date: string) => status("great-market-hall", date) === "confirmed-closed";

// ── 1. Holiday days of generated trips ───────────────────────────────────────────────────────────────────────────────
const SETS: Record<string, string[]> = {
  mix: ["popular", "cultureHistory", "natureViews", "food"],
  culture: ["cultureHistory"],
  food: ["food"],
  all: ["popular", "cultureHistory", "natureViews", "food", "shopping", "footballExperiences", "nightlife"],
};
const TRIPS: [string, string, string][] = [["20-27 Dec (8 days, length test only)", "2026-12-20", "2026-12-27"], ["24-26 Dec", "2026-12-24", "2026-12-26"], ["28 Dec-3 Jan", "2026-12-28", "2027-01-03"]];
const plans: any[] = [];
for (const [setName, interests] of Object.entries(SETS)) {
  for (const [label, a, d] of TRIPS) {
    const input = { destinationId: "budapest", dateMode: "specific", arrivalDate: a, departureDate: d, interests, accommodation: { booked: false } };
    const r: any = await generateBarcelonaPlanV2(input);
    plans.push({ set: setName, label, input, ok: r.ok, plan: r.ok ? r.data : null });
    check(`${setName} ${label}: generated`, r.ok, r.ok ? "" : JSON.stringify(r.error).slice(0, 120));
  }
}
let holidayDays = 0, stopsChecked = 0, mealsChecked = 0, extras = 0;
for (const p of plans) {
  for (const day of p.plan?.days ?? []) {
    const date = day.actualDate;
    if (!date || !H.isYearEndHoliday(date)) continue;
    holidayDays++;
    const where = `${p.set} ${p.label} ${date}`;
    for (const s of day.timeline?.stops ?? []) {
      stopsChecked++;
      const st = status(s.placeId, date);
      check(`${where}: stop ${s.placeId} confirmed or outdoor`, st === "no-hours" || st === "confirmed-open", st);
    }
    for (const m of day.timeline?.meals ?? []) {
      if (m.placeId === "lunch-break") continue;
      mealsChecked++;
      const st = status(m.placeId, date);
      check(`${where}: meal ${m.placeId} confirmed`, st === "confirmed-open", st);
      if (m.placeId === "fakanal") check(`${where}: Fakanál only when the hall is open`, !hallClosed(date));
    }
    for (const o of day.optionalNearby ?? []) {
      extras++;
      const closed = status(o.id, date) === "confirmed-closed" || (o.id === "fakanal" && hallClosed(date));
      check(`${where}: suggestion ${o.id} not confirmed closed`, !closed);
    }
    for (const f of day.foodSuggestions ?? []) {
      const closed = status(f.id, date) === "confirmed-closed" || (f.id === "fakanal" && hallClosed(date));
      check(`${where}: food suggestion ${f.id} not confirmed closed`, !closed);
    }
    // The details opened from this day: a place whose hours that date are unconfirmed reads as "not confirmed" (OpeningHours with
    // plannedDate), never as "closed this day".
    const details = { ...(p.plan.placeDetails ?? {}), ...(p.plan.dayPlaceDetails?.[String(day.dayNumber)] ?? {}) };
    for (const x of [...(day.optionalNearby ?? []), ...(day.foodSuggestions ?? []), ...(day.shoppingSuggestions ?? [])]) {
      if (status(x.id, date) !== "unconfirmed") continue;
      const h = details[x.id]?.place?.hours;
      if (!h || h.type !== "fixed") continue;
      check(`${where}: details of ${x.id} read "hours not confirmed"`, hasDatedHours(h) && placeHoursOnDate(h, date).unconfirmed);
    }
  }
}
log.push(`INFO holiday days ${holidayDays}, stops ${stopsChecked}, restaurant meals ${mealsChecked}, optional extras ${extras}`);

// ── 2. 1 January start ──────────────────────────────────────────────────────────────────────────────────────────────
const city = getCityPlannerModule("budapest");
for (const p of plans.filter((x) => x.label.startsWith("28 Dec"))) {
  const plan = p.plan;
  const day = plan?.days.find((d: any) => d.actualDate === "2027-01-01");
  if (!day) { check(`${p.set}: 1 Jan day exists`, false); continue; }
  const first = Math.min(...[...(day.timeline?.stops ?? []), ...(day.timeline?.meals ?? [])].map((x: any) => x.startMinutes));
  check(`${p.set}: 1 Jan starts no earlier than 11:00`, first >= 660, hm(first));
  check(`${p.set}: 1 Jan default note`, (day.notes ?? []).includes(H.NEW_YEARS_DAY_START_NOTE_AR));
  const n = String(day.dayNumber);
  const order = day.stops.map((s: any) => s.id);
  const early = applyPlanCustomizations(city, plan, { [n]: { startMinutes: 9 * 60 + 30, order } }).days[day.dayNumber - 1];
  const earlyFirst = early.timeline.stops[0]?.startMinutes ?? 0;
  // The first visit starts at 09:30, or at the first place's opening that date when it opens later (round 3: the gallery, open from 12:00
  // on 1 Jan, may now come first on that day).
  const firstId = early.timeline.stops[0]?.placeId;
  const firstHours = { ...(plan.placeDetails ?? {}), ...(plan.dayPlaceDetails?.[n] ?? {}) }[firstId]?.place?.hours;
  const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  const dated = (firstHours?.dateExceptions ?? []).find((e: any) => e.from <= "2027-01-01" && "2027-01-01" <= e.to && e.hours?.length);
  const opensAt = dated ? Math.min(...dated.hours.map((r: any) => toMin(r.open))) : firstHours?.type === "fixed" ? Math.min(...placeHoursOnDate(firstHours, "2027-01-01").intervals.map((r: any) => toMin(r.open))) : 570;
  check(`${p.set}: customer start 09:30 kept (first visit at max(09:30, its opening))`, earlyFirst === Math.max(570, opensAt) || (earlyFirst >= 570 && earlyFirst < 660), `${hm(earlyFirst)} ${firstId} opens ${hm(opensAt)}`);
  check(`${p.set}: customer start earlier -> reminder, not the default note`, (early.notes ?? []).includes(H.NEW_YEARS_DAY_EARLY_START_NOTE_AR) && !(early.notes ?? []).includes(H.NEW_YEARS_DAY_START_NOTE_AR));
  // A later start the day can hold (12:00 may push a visit past closing, e.g. the Basilica market closes 18:00 on 1 Jan: such a start
  // is not applied at all, which is the edit rule, not this check's subject).
  const laterStart = dayValidStarts(city, plan, { [n]: { order } }, day.dayNumber).find((m: number) => m > 660) ?? null;
  if (laterStart === null) { log.push(`INFO ${p.set}: no later start fits 1 Jan (skipped)`); continue; }
  const later = applyPlanCustomizations(city, plan, { [n]: { startMinutes: laterStart, order } }).days[day.dayNumber - 1];
  check(`${p.set}: customer start ${hm(laterStart)} -> no start note`, !(later.notes ?? []).some((t: string) => t === H.NEW_YEARS_DAY_START_NOTE_AR || t === H.NEW_YEARS_DAY_EARLY_START_NOTE_AR));
  const reordered = applyPlanCustomizations(city, plan, { [n]: { order: [...order].reverse() } }).days[day.dayNumber - 1];
  const reFirst = Math.min(...reordered.timeline.stops.map((x: any) => x.startMinutes));
  check(`${p.set}: edited without a start keeps 11:00 and the note`, reFirst >= 660 && (reordered.notes ?? []).includes(H.NEW_YEARS_DAY_START_NOTE_AR), hm(reFirst));
  const other = plan.days.find((d: any) => d.actualDate === "2026-12-31");
  check(`${p.set}: 31 Dec has no start note`, !(other?.notes ?? []).some((t: string) => t === H.NEW_YEARS_DAY_START_NOTE_AR));
}

// ── 3. Ordinary dates: same object ──────────────────────────────────────────────────────────────────────────────────
const ordinary = ["2026-12-07", "2026-12-08", "2026-12-23", "2026-12-27", "2026-12-30", "2027-01-02", "2027-07-17"];
for (const d of ordinary) check(`ordinary ${d}: place data unchanged (same object)`, H.budapestPlacesForDates(BUDAPEST_PLACES, [d]) === BUDAPEST_PLACES);
check("no dates: place data unchanged", H.budapestPlacesForDates(BUDAPEST_PLACES, null) === BUDAPEST_PLACES);
check("25 Dec: planner copy", H.budapestPlacesForDates(BUDAPEST_PLACES, ["2026-12-25"]) !== BUDAPEST_PLACES);
const cruiseOn = (d: string) => H.budapestPlacesForDates(BUDAPEST_PLACES, [d]).experiences.find((x: any) => x.id === "danube-legend-cruise");
check("cruise: 25, 26, 31 Dec 2026 keep the published 2026 timetable (nothing added)", ["2026-12-25", "2026-12-26", "2026-12-31"].every((d) => cruiseOn(d) === byId.get("danube-legend-cruise")));
check("guide data untouched (Gundel has no holiday entry)", !(byId.get("gundel")?.hours?.dateExceptions ?? []).some((e: any) => e.from === "2026-12-25"));
// Since the research (2026-12-03) the season has real data: a trip outside it gets the very same object back.
check("season: July 2027 / no dates -> place data unchanged", S.withBudapestSeasonPlaces(BUDAPEST_PLACES, ["2027-07-17"]) === BUDAPEST_PLACES && S.withBudapestSeasonPlaces(BUDAPEST_PLACES, null) === BUDAPEST_PLACES);
check("season: stage 1, no timed event", S.BUDAPEST_SEASON_EVENTS.length === 0);

// ── 4. Season layer with SAMPLE data (not real places or events) ────────────────────────────────────────────────────
const sample = {
  markets: [{ id: "sample-market", name: "Sample market", onPlaceId: "st-stephens-basilica", area: "x", address: "x", description: "x", from: "2026-11-20", to: "2027-01-01", weekly: { all: { open: "10:00", close: "22:00" } }, food: { id: "sample-food", name: "x", whyAr: "x", sourceUrl: "https://example.org/x" }, coordinates: { lat: 47.5, lng: 19.05 }, displayAr: "x", byDate: { "2026-12-24": { open: "10:00", close: "14:00" }, "2026-12-25": "closed" }, unpublishedDates: ["2026-12-31"], sourceUrl: "https://example.org/x", checked: "2026-12-03" }],
  events: [{ id: "sample-nye", name: "Sample NYE event", date: "2026-12-31", start: "22:00", end: "00:30", coordinates: { lat: 47.5, lng: 19.05 }, area: "x", address: "x", description: "x", priceText: "x", priceType: "paid", bookingRequired: true, sourceUrl: "https://example.org/y", checked: "2026-12-03" }],
  dayNotes: [{ date: "2026-12-24", textAr: "ملاحظة تجريبية", sourceUrl: "https://example.org/z", checked: "2026-12-03" }],
};
const season = S.budapestSeason(() => 10, sample);
const days = [
  { dayNumber: 1, date: "2026-12-30", stopIds: ["vaci-utca"], lastStopId: "vaci-utca", programEnd: 15 * 60 },
  { dayNumber: 2, date: "2026-12-31", stopIds: ["heroes-square"], lastStopId: "heroes-square", programEnd: 14 * 60 + 30 },
  { dayNumber: 3, date: "2027-01-01", stopIds: ["liberty-square"], lastStopId: "liberty-square", programEnd: 16 * 60 },
];
const picks = season.eveningSuggestions(days);
check("sample: the NYE event is an idea on 31 Dec (the day it starts)", picks.get(2)?.placeId === "sample-nye");
check("sample: the event is never an idea on 1 Jan", ![...picks.values()].some((x: any, i) => x.placeId === "sample-nye" && [...picks.keys()][i] !== 2));
const reason = picks.get(2)?.reason ?? "";
check("sample: the event text states the end after midnight", reason.includes("22:00–00:30") && reason.includes("بعد منتصف الليل"), reason);
check("sample: the event text translates (en, he)", !!budapestTemplate(reason, "en") && !!budapestTemplate(reason, "he"));
check("sample: an idea on another day is the market (30 Dec)", picks.get(1)?.placeId === "sample-market");
check("sample: event stillSuggested only on its date", season.stillSuggested("sample-nye", days[1]) && !season.stillSuggested("sample-nye", days[2]));
check("sample: market note with the day's own hours (24 Dec)", season.stopNote("st-stephens-basilica", "2026-12-24") === S.marketOnSquareNote("10:00", "14:00"));
check("sample: market closed that day -> no note (25 Dec)", season.stopNote("st-stephens-basilica", "2026-12-25") === null);
check("sample: hours not published -> never open (31 Dec)", season.stopNote("st-stephens-basilica", "2026-12-31") === S.MARKET_HOURS_NOT_PUBLISHED_NOTE_AR);
check("sample: market note translates", !!budapestTemplate(S.marketOnSquareNote("10:00", "14:00"), "en"));
check("sample: day note only on its date", season.dayNotes("2026-12-24").length === 1 && season.dayNotes("2026-12-25").length === 0);

if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(plans));
console.log(log.filter((l) => !l.startsWith("PASS")).join("\n"));
console.log(`${log.filter((l) => l.startsWith("PASS")).length} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
