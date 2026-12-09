/* eslint-disable -- review script (not shipped). Read-only, builds plans locally; no order, no database.
// 2026-12-09 limited fix: direct requests keep the published scope (8+ days, year-end dates, nature only 3+); every length the site suggests
// is built AND judged by judgeBudapestPlan, and is judged again when paid for (judgeAsAlternative). Usage:
// ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-judge-all-tests.mts */
import { pathToFileURL } from "url";
process.env.NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS ??= "";
const imp = (p: string) => import(pathToFileURL(process.env.ROOT + p).href);
const P: any = await imp("/app/lib/planner/planPreflight.ts");
const A: any = await imp("/app/lib/planner/budapest/budapestPlanAcceptance.ts");
const NZ: any = await imp("/app/lib/planner/personalizedPlanAnswers.ts");
const N = ["natureViews", "beachRelax"];
const ALL = ["popular", "cultureHistory", "natureViews", "beachRelax", "food", "shopping", "footballExperiences", "nightlife"];
const add = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const raw = (interests: string[], days: number, start?: string, hotel?: string): any => ({
  v: 1, interests, surpriseMe: false, accommodation: hotel ? { booked: true, text: hotel } : { booked: false },
  ...(start ? { dateMode: "specific", arrivalDate: start, departureDate: add(start, days - 1) } : { dateMode: "flexible", durationDays: days }),
});
const norm = (r: any) => { const n = NZ.normalizePersonalizedAnswers(r, "budapest"); if (!n.ok) throw new Error("invalid " + JSON.stringify(r)); return n.answers; };
const judgeNow = async (a: any) => { const g = await P.preflightPersonalizedPlan("budapest", a, { judgeAsAlternative: true }); return g.ok ? "PASS" : g.code; };
const run = async (city: string, a: any, alt = false) => {
  const r = await P.preflightPersonalizedPlan(city, a, { judgeAsAlternative: alt });
  if (!r.ok) return { ok: false, code: r.code };
  const stored = r.accepted?.plan && city === "budapest" ? A.judgeBudapestPlan(r.accepted.plan, { interests: a.interests, surpriseMe: a.surpriseMe }).ok : null;
  return { ok: true, judged: r.accepted?.required ?? null, storedPlanPassesJudge: stored };
};
// What the checkout does on «اعتمد خطة N أيام»: rewrite the raw draft, then the server normalizes it. Its hash must equal the hash the
// server put in its cookie when it suggested N (withTripLength on the normalized request).
const sameHash = (r: any, n: number) => {
  const a = norm(r); const rr = { ...r };
  if (a.dateMode === "flexible") rr.durationDays = n; else rr.departureDate = add(a.arrivalDate, n - 1);
  return P.personalizedAnswersHash("budapest", norm(rr)) === P.personalizedAnswersHash("budapest", P.withTripLength(a, n));
};
const out: any[] = [];
const T = async (name: string, f: () => Promise<any>) => { const t = Date.now(); try { out.push({ name, ...(await f()), ms: Date.now() - t }); } catch (e: any) { out.push({ name, error: String(e?.message ?? e) }); } };
const altCase = (label: string, r: any) => T(label, async () => {
  const a = norm(r); const first = await run("budapest", a); const s = await P.suggestedPlanLength("budapest", a);
  const altRaw = s ? (a.dateMode === "flexible" ? { ...r, durationDays: s } : { ...r, departureDate: add(a.arrivalDate, s - 1) }) : null;
  return { direct: first, suggested: s, coverage: altRaw?.arrivalDate ? `${altRaw.arrivalDate}..${altRaw.departureDate}` : undefined,
    paidAsAlternative: altRaw ? await run("budapest", norm(altRaw), true) : null, cookieHashMatchesDraft: s ? sameHash(r, s) : null };
});

// 1. culture 7: directly (published scope: not judged) vs as an alternative (judged) — the judge's verdict on that plan is the same
await T("culture 7 direct", async () => ({ ...(await run("budapest", norm(raw(["cultureHistory"], 7)))), judgeVerdictOnSamePlan: await judgeNow(norm(raw(["cultureHistory"], 7))) }));
await T("culture 7 paid as alternative", () => run("budapest", norm(raw(["cultureHistory"], 7)), true));
await altCase("culture 10 -> alternative", raw(["cultureHistory"], 10));
// 2. nature
await T("nature 2 direct", () => run("budapest", norm(raw(N, 2))));
await altCase("nature 10 -> alternative", raw(N, 10));
// 3. every interest 10 days
await T("all 10 flexible", () => run("budapest", norm(raw(ALL, 10))));
await T("all 10 dated 14 Jan, hotel", () => run("budapest", norm(raw(ALL, 10, "2027-01-14", "Hotel Clark Budapest"))));
// 4. dated alternative keeps arrival, interests and hotel
await altCase("culture 10 dated 14 Jan, hotel -> alternative", raw(["cultureHistory"], 10, "2027-01-14", "Hotel Clark Budapest"));
await altCase("popular 9 dated 11 Feb -> alternative", raw(["popular"], 9, "2027-02-11"));
// 5. no passing alternative
await altCase("nature 1-3 Jan 2027 -> alternative", raw(N, 3, "2027-01-01"));
// 6. every suggestion for refused 10-day requests (no dates) is judged PASS when paid
for (const [set, ints] of Object.entries({ popular: ["popular"], food: ["food"], shopping: ["shopping"], experiences: ["footballExperiences"], mixed: ["popular", "cultureHistory", ...N], surprise: [] as string[] })) {
  const r = set === "surprise" ? { ...raw([], 10), surpriseMe: true } : raw(ints, 10);
  await altCase(`${set} 10 -> alternative`, r);
}
// 7. direct short requests outside the published scope stay as sold today (not judged)
await T("popular 5 direct", () => run("budapest", norm(raw(["popular"], 5))));
await T("food 6 dated 17 Jul direct", () => run("budapest", norm(raw(["food"], 6, "2027-07-17"))));
// 8. Prague and Barcelona: nothing built or judged before payment, also with the alternative flag
await T("prague 10 (flag on)", () => run("prague", norm({ ...raw(["cultureHistory"], 10) }), true).catch(() => run("prague", { ...norm(raw(["cultureHistory"], 10)) }, true)));
await T("barcelona 10 (flag on)", () => run("barcelona", { ...norm(raw(["cultureHistory"], 10)) }, true));
for (const o of out) console.log(JSON.stringify(o));
