/* eslint-disable */
// Re-runnable checkout simulation (2026-12-09): the REAL startPersonalizedPlanCheckout, preflight and judgeBudapestPlan; order creation,
// plan storage, Allpay and cookies are in-memory stubs. No database, no payment provider, no environment values needed.
// Run from the repository root:  NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/checkout-sim/checkout-sim.mts
// Exit code 1 if any expectation fails.
import "./hooks.mts";
import { log, state } from "./log.mjs";
process.env.NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS ??= "";
const ROOT = new URL("../../../../", import.meta.url).href;
const act: any = await import(ROOT + "app/planner/actions.ts");
const P: any = await import(ROOT + "app/lib/planner/planPreflight.ts");
const A: any = await import(ROOT + "app/lib/planner/budapest/budapestPlanAcceptance.ts");
const NZ: any = await import(ROOT + "app/lib/planner/personalizedPlanAnswers.ts");
const COOKIE = "ts_plan_alternative";
const hotel = { booked: true, text: "Hotel Clark Budapest" };
const dated = (interests: string[], start: string, end: string, acc: any = hotel) => ({ v: 1, interests, surpriseMe: false, accommodation: acc, dateMode: "specific", arrivalDate: start, departureDate: end });
const flex = (interests: string[], days: number) => ({ v: 1, interests, surpriseMe: false, accommodation: { booked: false }, dateMode: "flexible", durationDays: days });
let failures = 0;
const expect = (label: string, cond: boolean, got: unknown) => { if (!cond) { failures++; console.log(`  FAIL ${label}: ${JSON.stringify(got)}`); } };

type Want = { result: "payment" | "plan_day_refused"; check?: "alt" | "direct"; judged?: boolean; cookieAfter: "present" | "none"; suggestedDays?: number | null };
async function pay(label: string, destinationId: string, answers: any, extra: any, want: Want) {
  log.length = 0; state.stored.length = 0; state.orders.length = 0;
  const r = await act.startPersonalizedPlanCheckout({ destinationId, answers, email: state.user ? undefined : "test@example.com", ...extra });
  const steps = log.map((x: any) => x[0]);
  console.log(`${label}: ${r.ok ? "payment page" : r.code}${r.suggestedDays ? " (suggests " + r.suggestedDays + ")" : ""} | ${log.map((x: any) => x.join(":")).join(" > ")}`);
  expect(label + " result", (want.result === "payment") === r.ok && (r.ok || r.code === want.result), r);
  if (want.suggestedDays !== undefined) expect(label + " suggestion", (r.suggestedDays ?? null) === want.suggestedDays, r.suggestedDays);
  const pre = log.find((x: any) => x[0] === "preflight");
  if (want.check && destinationId === "budapest") expect(label + " check kind", pre?.[3] === want.check, pre);
  if (r.ok) {
    // order only after the check; storage after the order; the payment page last
    const iP = steps.indexOf("preflight"), iO = steps.indexOf("order"), iA = steps.indexOf("allpay");
    expect(label + " order after check", iP >= 0 && iO > iP && iA > iO, steps);
    const s = state.stored[0];
    if (destinationId === "budapest") {
      expect(label + " plan stored", !!s && steps.indexOf("store") > iO && steps.indexOf("store") < iA, steps);
      if (s) {
        const a = NZ.normalizePersonalizedAnswers(answers, destinationId).answers;
        expect(label + " stored plan required", s.accepted.required === !!want.judged, s.accepted.required);
        if (want.judged) expect(label + " stored plan passes judge", A.judgeBudapestPlan(s.accepted.plan, { interests: a.interests, surpriseMe: a.surpriseMe }).ok, false);
        const fresh = await P.preflightPersonalizedPlan(destinationId, a, { judgeAsAlternative: s.accepted.required });
        expect(label + " stored plan = fresh build", fresh.ok && JSON.stringify(fresh.accepted.plan) === JSON.stringify(s.accepted.plan), "differs");
        expect(label + " hash = order answers", s.accepted.answersHash === P.personalizedAnswersHash(destinationId, state.orders[0].input.answers), "differs");
      }
    }
  } else {
    expect(label + " no order on refusal", !steps.includes("order") && !steps.includes("allpay"), steps);
  }
  expect(label + " cookie after", (state.cookies.has(COOKIE) ? "present" : "none") === want.cookieAfter, state.cookies.has(COOKIE));
}

const s = "2027-01-14";
await pay("1 culture 14-23 Jan, hotel (direct)", "budapest", dated(["cultureHistory"], s, "2027-01-23"), {}, { result: "plan_day_refused", check: "direct", cookieAfter: "present", suggestedDays: 3 });
const want3 = P.personalizedAnswersHash("budapest", NZ.normalizePersonalizedAnswers(dated(["cultureHistory"], s, "2027-01-16"), "budapest").answers);
expect("marker = hash of the 14-16 Jan suggestion", state.cookies.get(COOKIE)?.value === want3, state.cookies.get(COOKIE)?.value);
const jar = new Map(state.cookies);
const restore = () => { state.cookies = new Map(jar); };
await pay("2 interests changed", "budapest", dated(["food"], s, "2027-01-16"), {}, { result: "payment", check: "direct", judged: false, cookieAfter: "present" }); restore();
await pay("3 length changed", "budapest", dated(["cultureHistory"], s, "2027-01-17"), {}, { result: "payment", check: "direct", judged: false, cookieAfter: "present" }); restore();
await pay("4 hotel changed", "budapest", dated(["cultureHistory"], s, "2027-01-16", { booked: false }), {}, { result: "payment", check: "direct", judged: false, cookieAfter: "present" }); restore();
await pay("5 city changed (Prague)", "prague", dated(["cultureHistory"], s, "2027-01-16"), {}, { result: "payment", cookieAfter: "present" }); restore();
await pay("6 other tab, new request", "budapest", flex(["popular"], 5), {}, { result: "payment", check: "direct", judged: false, cookieAfter: "present" }); restore();
await pay("7 questionnaire re-saved unchanged (marker only)", "budapest", dated(["cultureHistory"], s, "2027-01-16"), {}, { result: "payment", check: "alt", judged: true, cookieAfter: "none" }); restore();
await pay("8 chosen plan after refresh (flag + marker)", "budapest", dated(["cultureHistory"], s, "2027-01-16"), { shortenedFrom: 10 }, { result: "payment", check: "alt", judged: true, cookieAfter: "none" });
await pay("9 same answers after that order (no marker, no flag)", "budapest", dated(["cultureHistory"], s, "2027-01-16"), {}, { result: "payment", check: "direct", judged: false, cookieAfter: "none" });
state.cookies.clear();
await pay("10 chosen plan, flag only (marker expired)", "budapest", dated(["cultureHistory"], s, "2027-01-16"), { shortenedFrom: 10 }, { result: "payment", check: "alt", judged: true, cookieAfter: "none" });
state.cookies.clear();
await pay("11 forged flag on a failing length", "budapest", flex(["cultureHistory"], 7), { shortenedFrom: 10 }, { result: "plan_day_refused", check: "alt", cookieAfter: "present" });
state.cookies.clear();
await pay("12 no passing alternative (nature 1-3 Jan)", "budapest", dated(["natureViews", "beachRelax"], "2027-01-01", "2027-01-03", { booked: false }), {}, { result: "plan_day_refused", check: "direct", cookieAfter: "none", suggestedDays: null });
state.user = { id: "test-user", email: null, user_metadata: {} };
await pay("13a signed in: nature 10 days", "budapest", flex(["natureViews", "beachRelax"], 10), {}, { result: "plan_day_refused", check: "direct", cookieAfter: "present", suggestedDays: 2 });
await pay("13b signed in: chosen 2-day plan (marker only)", "budapest", flex(["natureViews", "beachRelax"], 2), {}, { result: "payment", check: "alt", judged: true, cookieAfter: "none" });
console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
