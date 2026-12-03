/* eslint-disable -- review script (not shipped): loose typing on generated plans is intended. */
// Year-end scope sweep (2026-12-03): every start and length from 1 to 7 days inside 28 Dec 2026 - 3 Jan 2027 that touches
// 31 Dec or 1 Jan, for popular, culture, mix and all; EVERY day of each trip judged with the acceptance bar (not only the
// holiday days). Copy of bud-holiday-acceptance.mts with the request list and the day filter changed.
// Holiday-day acceptance (owner bar 2026-12-03 + research section 8). For every year-end holiday date (24, 25, 26, 31 Dec 2026, 1 Jan
// 2027) it generates full trips through the planner (the date block is bypassed here, as in the other review tools) and judges every
// holiday day of every trip. A DATE passes only if every one of its days passes, in every interest set and trip shape.
// A holiday day passes when:
//   A. activities (scheduled stops only; meals, transfers and waits excluded) >= 180 min;
//   B. worth it: >= 2 stops of >= 45 min whose relevance to the request is >= 5, or 1 stop of >= 120 min with relevance >= 5;
//   C. food: a scheduled meal at a place confirmed open that date (market stalls included), never only a "lunch break";
//   D. an all-outdoor day is allowed (owner 2026-12-03) when it has enough varied content (3+ stops, or 2+ in different areas), and
//      either a documented indoor alternative (an indoor suggestion confirmed open that date, with the plan's note) or, without one, the
//      statement BEFORE PAYMENT (the questionnaire notice is not built yet, so such a day fails here) and the plan's note;
//   E. every stop and meal is confirmed open that date (or has no hours: outdoor), none confirmed closed;
//   F. timing guard clean (closing / last entry / meal windows);
//   G. no repetition in the trip: no stop twice, a market VISITED once (its stalls as a meal on another day are allowed: owner
//      2026-12-03, food round), Fine Arts building once;
//   H. a nature walk (Margaret Island, Normafa) never ends after the sunset estimate; other daylight places: > 30 min after dark fails;
//   I. transfers reasonable: at most 90 min of travel in the day;
//   J. a day without any visit never exists: such a plan must be refused before payment (counted as a refusal of its date).
// Places whose holiday hours are not confirmed are never in the customer's plan (no suggestion, no text): the planner's internal list
// of them is printed for research (setBudapestHolidayUnconfirmedSink).
// Then the research tests (year rollover, closed collections, crafts, tram, repeated markets, nothing unconfirmed shown open) and the
// 8-day refusal. Writes <out>.json (plans) and <out>.md (the report).
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-holiday-acceptance.mts <out-prefix>
import { writeFileSync } from "fs";
import { pathToFileURL } from "url";
process.env.NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS ??= "budapest";
const R = process.env.ROOT + "/app/";
const imp = async (p: string) => await import(pathToFileURL(R + p).href);
const { generateBarcelonaPlanV2 } = await imp("smart-planner/barcelona-v2/actions.ts");
const { BUDAPEST_PLACES } = await imp("lib/planner/budapest/budapestPlaces.ts");
const H = await imp("lib/planner/budapest/budapestHolidays.ts");
const S = await imp("lib/planner/budapest/budapestSeason.ts");
const MD = await imp("lib/planner/budapest/budapestMetadata.ts");
const { scheduleProblems } = await imp("lib/planner/plannerTimingGuard.ts");
const { finalDayQuality, SUNSET_ESTIMATE_BY_MONTH, DAYLIGHT_PLACES } = await imp("lib/planner/budapest/budapestDayQuality.ts");
const { tripLengthLimit, unavailableTripDates } = await imp("lib/planner/tripLengthLimits.ts");
const { normalizePersonalizedAnswers } = await imp("lib/planner/personalizedPlanAnswers.ts");
const { V2_SURPRISE_ME_PRESET } = await imp("lib/planner/v2PlannerTypes.ts");
const { placeHoursOnDate } = await imp("lib/guideOpeningToday.ts");
const CM = await imp("lib/planner/budapest/budapestCityModule.ts");
const internalUnconfirmed: { request: string; dayNumber: number; date: string; placeId: string }[] = [];
let currentRequest = "";
CM.setBudapestHolidayUnconfirmedSink((e: any) => internalUnconfirmed.push({ request: currentRequest, ...e }));
const NATURE_NO_DARK = new Set(["margaret-island", "normafa-loop"]);
// An "outside only" stop is outdoor and has no hours to keep (holidayStopChecks.mts, 2026-12-03).
const { outsideIdsOf, galleryEntryBreaksHolidayHours } = await import(pathToFileURL(process.env.ROOT + "/docs/budapest/tools/holidayStopChecks.mts").href);
const { budapestTemplate } = await imp("lib/i18n/budapestCatalog.ts");

const out = process.argv[2] ?? "bud-holiday-acceptance";
const HOLIDAYS = ["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-31", "2027-01-01"];
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const addDays = (iso: string, n: number) => new Date(Date.parse(iso + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);

// ── Place status on a date (guide data + the season's places) ──────────────────────────────────────────────────────────
const ALL: any[] = [...BUDAPEST_PLACES.attractions, ...BUDAPEST_PLACES.experiences, ...BUDAPEST_PLACES.foodPlaces, ...BUDAPEST_PLACES.shoppingAreas, ...S.BUDAPEST_SEASON_PLACES];
const byId = new Map(ALL.map((p) => [p.id, p]));
const SEASON_IDS = new Set(S.BUDAPEST_SEASON_PLACE_IDS);
function status(placeId: string, date: string): "no-hours" | "confirmed-open" | "confirmed-closed" | "unconfirmed" {
  const h = byId.get(placeId)?.hours;
  if (!h || (h.type !== "fixed" && h.type !== "variable")) return "no-hours";
  const ex = (h.dateExceptions ?? []).filter((e: any) => e.from <= date && date <= e.to);
  if (SEASON_IDS.has(placeId)) return ex.some((e: any) => e.hours && !e.closed) ? "confirmed-open" : "confirmed-closed"; // planned dates only
  if (ex.length === 0) return H.hasPublishedDatedTimetable(placeId) ? "confirmed-open" : H.isYearEndHoliday(date) ? "unconfirmed" : "confirmed-open";
  if (ex.some((e: any) => e.note?.startsWith("PLANNING EXCLUSION"))) return "unconfirmed";
  if (ex.some((e: any) => e.closed)) return "confirmed-closed";
  return "confirmed-open";
}
// Indoor (a roof over the visit): the product's own list (budapestHolidays.ts).
const roof = (id: string) => H.budapestRoof(id);
const MARKET_OF: Record<string, string> = { "advent-bazilika": "advent-bazilika", "advent-bazilika-food": "advent-bazilika", "vorosmarty-xmas": "vorosmarty-xmas", "vorosmarty-xmas-food": "vorosmarty-xmas" };
const MFA = new Set(["museum-of-fine-arts", "mfab-gauguin"]);

// ── Requests ────────────────────────────────────────────────────────────────────────────────────────────────────────────
const SETS: Record<string, { interests: string[]; surpriseMe?: boolean; oneDay?: boolean }> = {
  popular: { interests: ["popular"] },
  culture: { interests: ["cultureHistory"] },
  nature: { interests: ["natureViews"], oneDay: true },
  relax: { interests: ["beachRelax"], oneDay: true },
  natureRelax: { interests: ["natureViews", "beachRelax"], oneDay: true },
  food: { interests: ["food"] },
  shopping: { interests: ["shopping"] },
  experiences: { interests: ["footballExperiences"] },
  nightlife: { interests: ["nightlife"] },
  mix: { interests: ["popular", "cultureHistory", "natureViews", "food"] },
  all: { interests: ["popular", "cultureHistory", "natureViews", "food", "shopping", "beachRelax", "footballExperiences", "nightlife"] },
  surprise: { interests: [...V2_SURPRISE_ME_PRESET], surpriseMe: true },
};
for (const k of Object.keys(SETS)) if (!["popular", "culture", "mix", "all"].includes(k)) delete SETS[k];
const TRIPS: { label: string; a: string; d: string; owner?: boolean }[] = [];
for (let a = "2026-12-28"; a <= "2027-01-03"; a = addDays(a, 1)) for (let d = a; d <= "2027-01-03"; d = addDays(d, 1)) if (a <= "2027-01-01" && d >= "2026-12-31") TRIPS.push({ label: `${a}..${d}`, a, d });
const _ORIGINAL_TRIPS = [
  ...HOLIDAYS.map((h) => ({ label: `1 day ${h}`, a: h, d: h })),
  ...HOLIDAYS.map((h) => ({ label: `3 days ${addDays(h, -1)}..${addDays(h, 1)}`, a: addDays(h, -1), d: addDays(h, 1) })),
  { label: "owner 20-26 Dec", a: "2026-12-20", d: "2026-12-26", owner: true },
  { label: "owner 24-26 Dec", a: "2026-12-24", d: "2026-12-26", owner: true },
  { label: "owner 28 Dec-3 Jan", a: "2026-12-28", d: "2027-01-03", owner: true },
];

const plans: any[] = [];
for (const [set, spec] of Object.entries(SETS)) {
  for (const t of TRIPS) {
    if (spec.oneDay && t.a !== t.d) continue;
    // SCOPE_ONLY="<set> <a>..<d>|..." regenerates only those requests (a targeted re-check, e.g. the food cases).
    if (process.env.SCOPE_ONLY && !process.env.SCOPE_ONLY.split("|").includes(`${set} ${t.label}`)) continue;
    const input: any = { destinationId: "budapest", dateMode: "specific", arrivalDate: t.a, departureDate: t.d, interests: spec.interests, accommodation: { booked: false } };
    if (spec.surpriseMe) input.surpriseMe = true;
    currentRequest = `${set} ${t.label}`;
    const r: any = await generateBarcelonaPlanV2(input);
    plans.push({ set, trip: t.label, owner: !!t.owner, input, ok: r.ok, error: r.ok ? null : r.error, plan: r.ok ? r.data : null });
  }
}

// ── Judge every holiday day ─────────────────────────────────────────────────────────────────────────────────────────────
type DayResult = { set: string; trip: string; date: string; pass: boolean; fails: string[]; lines: string[]; minutes: number };
const dayResults: DayResult[] = [];
const genFailures: string[] = [];
const refusals: { set: string; trip: string; dates: string[] }[] = [];
const tripDates = (a: string, d: string) => { const out: string[] = []; for (let x = a; x <= d; x = addDays(x, 1)) out.push(x); return out; };
for (const p of plans) {
  if (!p.ok && String(p.error).includes("ما قدرنا نبني برنامج لكل يوم")) { refusals.push({ set: p.set, trip: p.trip, dates: tripDates(p.input.arrivalDate, p.input.departureDate).filter(H.isYearEndHoliday) }); continue; }
  if (!p.ok) { genFailures.push(`${p.set} ${p.trip}: ${JSON.stringify(p.error).slice(0, 160)}`); continue; }
  const spec = SETS[p.set];
  const rel = MD.budapestPlaceRelevance(spec.interests, !!spec.surpriseMe);
  // Trip-level repetition.
  const stopSeen = new Map<string, string[]>();
  const marketDays = new Map<string, Set<string>>();
  let mfaVisits = 0;
  for (const day of p.plan.days) {
    for (const s of day.timeline?.stops ?? []) {
      stopSeen.set(s.placeId, [...(stopSeen.get(s.placeId) ?? []), day.actualDate]);
      if (MFA.has(s.placeId)) mfaVisits++;
    }
    // A market's stalls as a meal are not a visit (owner 2026-12-03, food round): only visits and suggestions count as "market on two days".
    for (const id of [...(day.timeline?.stops ?? []).map((s: any) => s.placeId), ...(day.optionalNearby ?? []).map((o: any) => o.id)]) {
      const market = MARKET_OF[id];
      if (market) marketDays.set(market, new Set([...(marketDays.get(market) ?? []), day.actualDate]));
    }
  }
  const repeated = [...stopSeen].filter(([, d]) => d.length > 1).map(([id]) => id);
  const marketTwice = [...marketDays].filter(([, d]) => d.size > 1).map(([m, d]) => `${m} (${[...d].join(", ")})`);

  for (const day of p.plan.days) {
    const date = day.actualDate;
    const fails: string[] = [];
    const lines: string[] = [];
    const stops = day.timeline?.stops ?? [];
    const outside = outsideIdsOf(day);
    const roofHere = (id: string) => (outside.has(id) ? "outdoor" : roof(id));
    const statusHere = (id: string) => (outside.has(id) ? "no-hours" : status(id, date));
    const meals = (day.timeline?.meals ?? []).filter((m: any) => !m.optional);
    const minutes = stops.reduce((sum: number, s: any) => sum + (s.endMinutes - s.startMinutes), 0);
    if (minutes < 180) fails.push(`A activities ${minutes} min < 180`);
    const worth = stops.filter((s: any) => s.endMinutes - s.startMinutes >= 45 && rel(s.placeId) >= 5);
    const long = stops.filter((s: any) => s.endMinutes - s.startMinutes >= 120 && rel(s.placeId) >= 5);
    if (worth.length < 2 && long.length < 1) fails.push(`B worthwhile ${worth.length} (>=45 min, relevance >=5), long ${long.length}`);
    const foodOk = meals.filter((m: any) => m.placeId !== "lunch-break" && status(m.placeId, date) === "confirmed-open");
    if (foodOk.length === 0) fails.push(`C food: ${meals.map((m: any) => m.placeId).join(", ") || "no meal"}`);
    if (stops.length > 0 && stops.every((s: any) => roofHere(s.placeId) === "outdoor")) {
      const areas = new Set(stops.map((s: any) => MD.getBudapestPlannerMetadataById(s.placeId)?.cluster));
      if (!(stops.length >= 3 || (stops.length >= 2 && areas.size >= 2))) fails.push(`D all-outdoor content: ${stops.length} stops in ${areas.size} areas`);
      const indoorAlt = (day.optionalNearby ?? []).filter((o: any) => roof(o.id) === "indoor" && status(o.id, date) === "confirmed-open");
      const noted = (day.notes ?? []).some((n: string) => n.startsWith("كل محطات هاليوم بالخارج"));
      if (!noted) fails.push("D all-outdoor without the plan's note");
      if (indoorAlt.length === 0) fails.push("D all-outdoor, no documented indoor alternative: pre-payment notice not built");
    }
    for (const x of [...stops, ...meals.filter((m: any) => m.placeId !== "lunch-break")]) {
      const st = statusHere(x.placeId);
      if (st === "confirmed-closed" || st === "unconfirmed") fails.push(`E ${x.placeId} ${st}`);
    }
    const problems = [...scheduleProblems(day)];
    if (problems.length) fails.push(`F timing ${problems.join(", ")}`);
    const repeatedHere = stops.filter((s: any) => repeated.includes(s.placeId)).map((s: any) => s.placeId);
    if (repeatedHere.length) fails.push(`G stop repeated in trip: ${repeatedHere.join(", ")}`);
    const marketHere = marketTwice.filter((m) => stops.some((x: any) => m.startsWith(MARKET_OF[x.placeId] ?? "-")));
    if (marketHere.length) fails.push(`G market on two days: ${marketHere.join("; ")}`);
    if (mfaVisits > 1 && stops.some((s: any) => MFA.has(s.placeId))) fails.push("G Fine Arts building twice in trip");
    const sunset = SUNSET_ESTIMATE_BY_MONTH[Number(date.slice(5, 7))];
    const afterDark = stops.reduce((sum: number, s: any) => sum + (DAYLIGHT_PLACES.has(s.placeId) ? Math.max(0, s.endMinutes - sunset) : 0), 0);
    const natureLate = stops.filter((s: any) => NATURE_NO_DARK.has(s.placeId) && s.endMinutes > sunset).map((s: any) => `${s.placeId} to ${hm(s.endMinutes)}`);
    if (natureLate.length) fails.push(`H nature after sunset ${natureLate.join(", ")}`);
    else if (afterDark > 30) fails.push(`H outdoor after dark ${afterDark} min`);
    const q: any = finalDayQuality(day);
    if (q.travel > 90) fails.push(`I transfers ${q.travel} min > 90`);
    for (const s of stops) lines.push(`  ${hm(s.startMinutes)}–${hm(s.endMinutes)} ${s.placeId} (${s.endMinutes - s.startMinutes} min, relevance ${rel(s.placeId)}, ${roofHere(s.placeId)}, ${statusHere(s.placeId)})`);
    for (const m of meals) lines.push(`  meal ${m.mealType} ${hm(m.startMinutes)}–${hm(m.endMinutes)} ${m.placeId}${m.placeId === "lunch-break" ? " (no documented place)" : ` (${byId.get(m.placeId)?.hours?.sourceUrl ?? byId.get(m.placeId)?.officialUrl ?? "?"})`}`);
    lines.push(`  transfers ${q.travel} min, waits ${q.waits} min, after dark ${afterDark} min; extras: ${(day.optionalNearby ?? []).map((o: any) => o.id).join(", ") || "none"}; notes ${(day.notes ?? []).length}`);
    for (const n of day.notes ?? []) lines.push(`  note: ${n}`);
    dayResults.push({ set: p.set, trip: p.trip, date, pass: fails.length === 0, fails, lines, minutes });
  }
}

// ── Research tests ─────────────────────────────────────────────────────────────────────────────────────────────────────
const tests: [string, boolean, string?][] = [];
const t = (name: string, ok: boolean, detail = "") => tests.push([name, ok, detail]);
const season = S.budapestSeason(() => 10);
const advent = S.BUDAPEST_SEASON_MARKETS.find((m: any) => m.id === "advent-bazilika");
const voros = S.BUDAPEST_SEASON_MARKETS.find((m: any) => m.id === "vorosmarty-xmas");
// Year rollover.
t("rollover: 31 Dec Basilica market closes 03:00 the NEXT day", S.marketHoursOn(advent, "2026-12-31")?.nextDay === true);
t("rollover: the square note says after midnight", season.stopNote("st-stephens-basilica", "2026-12-31") === S.marketOnSquareNoteNextDay("11:00", "03:00"));
t("rollover: after-midnight texts translate (en, he)", ["en", "he"].every((l) => !!budapestTemplate(S.marketOnSquareNoteNextDay("11:00", "03:00"), l) && !!budapestTemplate(S.marketEveningReasonNextDay("03:00"), l)));
const advPlanned = byId.get("advent-bazilika").hours.dateExceptions.find((e: any) => e.from === "2026-12-31");
t("rollover: 31 Dec planned only to 23:59 (nothing on the clock past midnight)", advPlanned?.hours?.[0]?.close === "23:59");
t("rollover: no Vörösmarty market on 1 Jan", S.marketHoursOn(voros, "2027-01-01") === null);
t("rollover: 2026 season not carried into 2027/28", S.withBudapestSeasonPlaces(BUDAPEST_PLACES, ["2027-12-24", "2027-12-25"]) === BUDAPEST_PLACES);
t("rollover: zoo 2026 holiday hours not carried to 25 Dec 2027", status("budapest-zoo", "2027-12-25") === "unconfirmed");
t("rollover: no cruise on 1 Jan 2027 (2026 timetable only)", plans.every((p) => !(p.plan?.days ?? []).some((d: any) => d.actualDate === "2027-01-01" && d.timeline?.stops.some((s: any) => s.placeId === "danube-legend-cruise"))));
const jan1Firsts = plans.flatMap((p) => (p.plan?.days ?? []).filter((d: any) => d.actualDate === "2027-01-01").map((d: any) => Math.min(...[...d.timeline.stops, ...d.timeline.meals].map((x: any) => x.startMinutes))));
t("1 Jan: every default day starts at 11:00 or later", jan1Firsts.every((m) => m >= 660), jan1Firsts.map(hm).join(" "));
// Permanent collections.
const mfaHours = byId.get("museum-of-fine-arts").hours;
const closedDays = ["2026-12-21", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27", "2026-12-31", "2027-01-01"];
t("collections: closed on 21, 24-27, 31 Dec, 1 Jan (card)", closedDays.every((d) => placeHoursOnDate(mfaHours, d).intervals.length === 0));
t("collections: never a stop on those days", plans.every((p) => !(p.plan?.days ?? []).some((d: any) => closedDays.includes(d.actualDate) && d.timeline?.stops.some((s: any) => s.placeId === "museum-of-fine-arts"))));
t("collections: open 22-23, 28-30 Dec, 2-3 Jan 10-18 (card)", ["2026-12-22", "2026-12-28", "2027-01-02"].every((d) => placeHoursOnDate(mfaHours, d).intervals.length > 0));
t("Gauguin: never on 24/25 Dec", plans.every((p) => !(p.plan?.days ?? []).some((d: any) => ["2026-12-24", "2026-12-25"].includes(d.actualDate) && d.timeline?.stops.some((s: any) => s.placeId === "mfab-gauguin"))));
t("Gauguin + collections never in one trip", plans.every((p) => (p.plan?.days ?? []).flatMap((d: any) => d.timeline?.stops ?? []).filter((s: any) => MFA.has(s.placeId)).length <= 1));
// Crafts.
t("crafts: note on the Vörösmarty stop until 28 Dec", season.stopNote("vorosmarty-xmas", "2026-12-28") === voros.stopNoteUntil.textAr);
t("crafts: no note from 29 Dec", ["2026-12-29", "2026-12-30", "2026-12-31"].every((d) => season.stopNote("vorosmarty-xmas", d) === null));
const craftsAfter = plans.flatMap((p) => (p.plan?.days ?? []).filter((d: any) => d.actualDate > "2026-12-28").flatMap((d: any) => [...(d.notes ?? []), ...d.stops.flatMap((s: any) => s.warnings ?? [])])).filter((x: any) => JSON.stringify(x).includes("الحرف اليدوية"));
t("crafts: no plan shows crafts after 28 Dec", craftsAfter.length === 0, String(craftsAfter.length));
// Tram.
const tramRunning = (notes: string[]) => notes.some((n) => n.includes("الترام المضيء") && n.includes("بيشتغل"));
t("tram: no running-tram note on 24/31 Dec (data)", !tramRunning(season.dayNotes("2026-12-24", [])) && !tramRunning(season.dayNotes("2026-12-31", [])));
t("tram: no running-tram note on 24/31 Dec (plans)", plans.every((p) => !(p.plan?.days ?? []).some((d: any) => ["2026-12-24", "2026-12-31"].includes(d.actualDate) && tramRunning(d.notes ?? []))));
// Markets.
const marketRepeats = plans.flatMap((p) => {
  const seen = new Map<string, Set<string>>();
  for (const d of p.plan?.days ?? []) for (const id of [...(d.timeline?.stops ?? []).map((s: any) => s.placeId), ...(d.optionalNearby ?? []).map((o: any) => o.id)]) {
    const m = MARKET_OF[id]; if (m) seen.set(m, new Set([...(seen.get(m) ?? []), d.actualDate]));
  }
  return [...seen].filter(([, s]) => s.size > 1).map(([m, s]) => `${p.set} ${p.trip}: ${m} on ${[...s].join(", ")}`);
});
t("markets: no market visited on two days of a trip (visit or suggestion; a stall meal is not a visit)", marketRepeats.length === 0, marketRepeats.slice(0, 12).join(" | "));
// Nothing unconfirmed shown as open now: seasonal places carry text hours (no open-now badge); unconfirmed fixed places read "not confirmed".
t("open-now: every seasonal place has text hours (no open-now badge)", S.BUDAPEST_SEASON_PLACES.every((p: any) => p.hours?.type === "variable"));
const unconfirmedShownOpen = plans.flatMap((p) => (p.plan?.days ?? []).filter((d: any) => H.isYearEndHoliday(d.actualDate)).flatMap((d: any) => {
  const details = { ...(p.plan.placeDetails ?? {}), ...(p.plan.dayPlaceDetails?.[String(d.dayNumber)] ?? {}) };
  return [...(d.optionalNearby ?? []), ...(d.foodSuggestions ?? []), ...(d.shoppingSuggestions ?? [])].filter((x: any) => {
    if (status(x.id, d.actualDate) !== "unconfirmed") return false;
    const h = details[x.id]?.place?.hours;
    return h?.type === "fixed" && !placeHoursOnDate(h, d.actualDate).unconfirmed;
  }).map((x: any) => `${x.id} ${d.actualDate}`);
}));
t("open-now: no unconfirmed place reads as open on its holiday", unconfirmedShownOpen.length === 0, unconfirmedShownOpen.slice(0, 8).join(", "));
// Unconfirmed places never in the customer's plan (2026-12-03).
const unconfirmedInPlan = plans.flatMap((p) => (p.plan?.days ?? []).filter((d: any) => H.isYearEndHoliday(d.actualDate)).flatMap((d: any) =>
  [...(d.optionalNearby ?? []), ...(d.foodSuggestions ?? []), ...(d.timeline?.stops ?? []).map((s: any) => ({ id: s.placeId })), ...(d.timeline?.meals ?? []).filter((m: any) => m.placeId !== "lunch-break").map((m: any) => ({ id: m.placeId }))]
    .filter((x: any) => status(x.id, d.actualDate) === "unconfirmed").map((x: any) => `${p.set} ${p.trip} ${d.actualDate} ${x.id}`)));
t("unconfirmed: no place with unconfirmed holiday hours in any plan (visit, meal, suggestion)", unconfirmedInPlan.length === 0, unconfirmedInPlan.slice(0, 8).join(" | "));
const holidayReasonText = plans.filter((p) => JSON.stringify(p.plan ?? {}).includes("مواعيد العطلة لهاليوم مش مؤكدة")).length;
t("unconfirmed: the old suggestion text appears in no plan", holidayReasonText === 0, String(holidayReasonText));
// Nature after sunset, every day of every plan (not only holidays).
const natureLateAll = plans.flatMap((p) => (p.plan?.days ?? []).flatMap((d: any) => (d.timeline?.stops ?? []).filter((s: any) => NATURE_NO_DARK.has(s.placeId) && s.endMinutes > SUNSET_ESTIMATE_BY_MONTH[Number(d.actualDate.slice(5, 7))]).map((s: any) => `${p.set} ${p.trip} ${d.actualDate} ${s.placeId} ${hm(s.endMinutes)}`)));
t("nature: no Margaret Island / Normafa visit ends after the sunset estimate (any day)", natureLateAll.length === 0, natureLateAll.slice(0, 8).join(" | "));
// Empty days.
const emptyShown = plans.filter((p) => p.ok && p.plan.days.some((d: any) => d.stops.length === 0)).map((p) => `${p.set} ${p.trip}`);
t("empty day: no plan with a day without visits is returned as valid", emptyShown.length === 0, emptyShown.slice(0, 8).join(" | "));
// Tram across its season, never 24/31 Dec.
t("tram: note on ordinary season days (27 Nov, 20 Dec, 28 Dec, 10 Jan), none on 26 Nov / 11 Jan", ["2026-11-27", "2026-12-20", "2026-12-28", "2027-01-10"].every((d) => tramRunning(season.dayNotes(d, []))) && !tramRunning(season.dayNotes("2026-11-26", [])) && !tramRunning(season.dayNotes("2027-01-11", [])));
// National Gallery and Castle Museum data (2026-12-03).
const ngHours = byId.get("hungarian-national-gallery").hours;
const ngEx = (d: string) => (ngHours.dateExceptions ?? []).find((e: any) => e.from <= d && d <= e.to);
t("gallery: closed 24-25 Dec, open Monday 28 Dec (override), 31 Dec planned to 15:30, 1 Jan from 12:00 (data)", ["2026-12-24", "2026-12-25"].every((d) => status("hungarian-national-gallery", d) === "confirmed-closed") && ngEx("2026-12-28")?.override === true && ngEx("2026-12-31")?.hours?.[0]?.close === "15:30" && ngEx("2027-01-01")?.hours?.[0]?.open === "12:00");
const ngDays = plans.flatMap((p) => (p.plan?.days ?? []).flatMap((d: any) => (d.timeline?.stops ?? []).filter((s: any) => s.placeId === "hungarian-national-gallery").map((s: any) => ({ date: d.actualDate, s, outside: outsideIdsOf(d) }))));
const ngBad = ngDays.filter(({ date, s, outside }) => galleryEntryBreaksHolidayHours(date, s, outside)).map(({ date, s }) => `${date} ${hm(s.startMinutes)}-${hm(s.endMinutes)}`);
t("gallery: plans keep its holiday hours", ngBad.length === 0, `${ngDays.length} visits; bad: ${ngBad.join(", ")}`);
t("gallery: 2027/28 holidays unconfirmed", status("hungarian-national-gallery", "2027-12-26") === "unconfirmed");
const cmHours = byId.get("castle-museum").hours;
t("castle museum: closed 10 Dec and 24-26 Dec 2026, 31 Dec / 1 Jan unconfirmed", ["2026-12-10", "2026-12-24", "2026-12-26"].every((d) => status("castle-museum", d) === "confirmed-closed") && status("castle-museum", "2026-12-31") === "unconfirmed" && status("castle-museum", "2026-12-11") === "confirmed-open");
// 8-day refusal (length), also on dates without the block.
const answers = (a: string, d: string) => ({ dateMode: "specific", arrivalDate: a, departureDate: d, interests: ["popular"], accommodation: { booked: false } });
t("8 days: 20-27 Dec refused", normalizePersonalizedAnswers(answers("2026-12-20", "2026-12-27"), "budapest").ok === false);
t("8 days: refused by the length limit itself (Feb 2027, no holiday)", normalizePersonalizedAnswers(answers("2027-02-01", "2027-02-08"), "budapest").ok === false && tripLengthLimit("budapest", ["popular"], false)?.maxDays === 7);
t("7 days in Feb still accepted (control)", normalizePersonalizedAnswers(answers("2027-02-01", "2027-02-07"), "budapest").ok === true);

// ── Report ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const md: string[] = ["# Budapest year-end holidays: acceptance (generated by bud-holiday-acceptance.mts)", ""];
md.push("| Date | Holiday days judged | Passed | Requests refused (empty day) | Verdict |", "|---|---|---|---|---|");
const verdict: Record<string, boolean> = {};
for (const date of HOLIDAYS) {
  const all = dayResults.filter((r) => r.date === date);
  const passed = all.filter((r) => r.pass).length;
  const refused = refusals.filter((r) => r.dates.includes(date)).length;
  verdict[date] = all.length > 0 && passed === all.length && refused === 0 && genFailures.length === 0;
  md.push(`| ${date} | ${all.length} | ${passed} | ${refused} | ${verdict[date] ? "PASS" : "FAIL"} |`);
}
md.push("", "## Failure reasons by date (count of days)", "");
for (const date of HOLIDAYS) {
  const counts = new Map<string, number>();
  for (const r of dayResults.filter((x) => x.date === date)) for (const f of r.fails) { const k = f.split(":")[0].replace(/ \d+.*$/, "").slice(0, 60); counts.set(k, (counts.get(k) ?? 0) + 1); }
  md.push(`- **${date}**: ${[...counts].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ×${n}`).join("; ") || "none"}`);
}
md.push("", "## Requests refused before payment (a day without visits)", "", ...(refusals.length ? refusals.map((r) => `- ${r.set} · ${r.trip}`) : ["- none"]));
md.push("", "## Internal list: places with unconfirmed holiday hours (never in the plan)", "");
const internalCounts = new Map<string, number>();
for (const e of internalUnconfirmed) internalCounts.set(`${e.date} ${e.placeId}`, (internalCounts.get(`${e.date} ${e.placeId}`) ?? 0) + 1);
md.push(...[...internalCounts].sort((a, b) => a[0].localeCompare(b[0])).map(([k, n]) => `- ${k} ×${n}`));
md.push("", "## Research tests", "");
for (const [name, ok, detail] of tests) md.push(`- ${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
if (genFailures.length) md.push("", "## Generation failures", "", ...genFailures.map((g) => `- ${g}`));
md.push("", "## Every holiday day", "");
for (const r of dayResults) {
  md.push(`### ${r.date} · ${r.set} · ${r.trip} — ${r.pass ? "PASS" : "FAIL"} (${r.minutes} min)`);
  if (r.fails.length) md.push(`- fails: ${r.fails.join(" · ")}`);
  md.push("```", ...r.lines, "```");
}
const byReq = new Map<string, DayResult[]>();
for (const r of dayResults) byReq.set(`${r.set} ${r.trip}`, [...(byReq.get(`${r.set} ${r.trip}`) ?? []), r]);
const reqLines = [...byReq].map(([k, rs]) => { const ok = rs.every((r) => r.pass); return `- ${ok ? "PASS" : "FAIL"} ${k}${ok ? "" : ": " + rs.filter((r) => !r.pass).map((r) => `${r.date} [${r.fails.join("; ")}]`).join(" | ")}`; });
md.splice(1, 0, "", `## Requests: ${reqLines.filter((l) => l.startsWith("- PASS")).length} of ${byReq.size} pass on every day (refused ${refusals.length}, generation failures ${genFailures.length})`, "", ...reqLines, "");
console.log(reqLines.join("\n"));
writeFileSync(`${out}.md`, md.join("\n"));
writeFileSync(`${out}.json`, JSON.stringify(plans));
const testFails = tests.filter(([, ok]) => !ok);
console.log(md.slice(0, 2 + 2 + HOLIDAYS.length + 3 + HOLIDAYS.length + 3 + tests.length).join("\n"));
console.log(`\nresearch tests: ${tests.length - testFails.length} passed, ${testFails.length} failed; generation failures ${genFailures.length}; refused (empty day) ${refusals.length}; plans ${plans.length}; holiday days ${dayResults.length}`);
process.exit(testFails.length || genFailures.length ? 1 : 0);
