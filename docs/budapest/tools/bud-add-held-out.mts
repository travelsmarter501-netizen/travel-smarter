/* eslint-disable -- review script (not shipped): loose JSON typing on generated plan files is intended. */
// Integration test (exit 1 on failure), 2026-12-02: adding a HELD-OUT place (the Museum of Ethnography) by hand through the REAL saved-plan
// action (customizeSavedPlan). SUPABASE IS A TEST DOUBLE: the two Supabase client modules are swapped for the in-memory stand-ins in
// fake-supabase/ (as bud-action-save.mts does); no real database and never the production database is contacted. Test data only: a plan
// generated here (culture, 7-13 Dec 2026, made WITHOUT the held-out stage, like a plan saved before it), a made-up user and plan id.
//   1. On Monday (the museum is closed): add_unavailable, no save call, the stored row unchanged.
//   2. On the House of Music day: saved with ONE save call; reading the row back gives the museum on that day with no timing warning and
//      no schedule problem, and the same day the action returned.
//   3. The same place again on another day: refused, no save.
// The add button's checks are the same for every Budapest place; a held-out place is not exempt.
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-add-held-out.mts
import { pathToFileURL } from "url";
import * as nodeModule from "node:module";
// registerHooks exists in the Node runtime used here (24.x); the project's @types/node does not declare it yet.
const registerHooks = (nodeModule as any).registerHooks as (hooks: any) => void;
// Synchronous resolution hook (covers import AND require): ONLY the two Supabase client modules the action imports are swapped for the
// in-memory test doubles in fake-supabase/. Everything else, the action included, is the product code.
const FAKES: Record<string, string> = {
  "/utils/supabase/server": new URL("./fake-supabase/server.mjs", import.meta.url).href,
  "/utils/supabase/service-role": new URL("./fake-supabase/service-role.mjs", import.meta.url).href,
};
registerHooks({
  resolve(specifier: string, context: any, nextResolve: any) {
    for (const [suffix, url] of Object.entries(FAKES)) if (specifier.endsWith(suffix) || specifier.endsWith(suffix + ".ts")) return { url, shortCircuit: true };
    return nextResolve(specifier, context);
  },
});
process.env.NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS ??= "budapest";
const imp = async (p: string) => { const x: any = await import(pathToFileURL(process.env.ROOT + p).href); return x.default ?? x; };
const db: any = { user: { id: "00000000-0000-4000-8000-0000000000aa" }, rows: [], calls: [] };
(globalThis as any).__fakeDb = db;
const A = await imp("/app/smart-planner/barcelona-v2/saved/[id]/actions.ts");
const C = await imp("/app/lib/planner/planCustomizations.ts");
const SC = await imp("/app/lib/planner/savedPlanCity.ts");
const SP = await imp("/app/lib/planner/smartPlannerV2SavedPlans.ts");
const G = await imp("/app/lib/planner/plannerTimingGuard.ts");
const FAKE = await import(new URL("./fake-supabase/server.mjs", import.meta.url).href);
const { generateBarcelonaPlanV2 } = await imp("/app/smart-planner/barcelona-v2/actions.ts");
const P = await imp("/app/lib/planner/v2CityPipeline.ts");
const M = await imp("/app/lib/planner/budapest/budapestCityModule.ts");

let passed = 0, failed = 0;
function expect(label: string, got: string, want: string) {
  const ok = got === want;
  if (ok) passed++; else failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}: ${got}${ok ? "" : `  (expected ${want})`}`);
}
const PLAN_ID = "22222222-3333-4444-8555-666666666666";
const rpcCalls = () => db.calls.filter((c: string) => c.startsWith("rpc ")).length;
const input = { destinationId: "budapest", dateMode: "specific", arrivalDate: "2026-12-07", departureDate: "2026-12-13", interests: ["cultureHistory"], surpriseMe: false, accommodation: { booked: true, text: "Deák Ferenc tér" } };
const r: any = await P.generateCityPlanV2(M.budapestModuleWith({ ...M.BUDAPEST_QUALITY_DEFAULTS, heldOut: false }), input);
if (!r.ok) throw new Error(r.error);
const plan = r.data;
db.rows.push({ id: PLAN_ID, user_id: db.user.id, product_slug: SP.V2_SAVED_PLAN_PRODUCT_SLUG, destination_slug: "budapest", created_at: "2026-12-02T00:00:00Z",
  preferences_json: { plannerVersion: "v2", dateMode: "specific", arrivalDate: input.arrivalDate, departureDate: input.departureDate, interests: input.interests, accommodation: input.accommodation },
  generated_plan_json: { plan } });
expect("seeded row is a valid saved plan", String(SP.isValidSmartPlannerV2SavedPlanRow(db.rows[0])), "true");
const snapshot = () => JSON.stringify(db.rows[0]);
const ETH = "museum-of-ethnography";
expect("the seeded plan does not have the museum", String(plan.days.some((d: any) => d.stops.some((s: any) => s.id === ETH))), "false");
// 1. Monday (closed).
const b1 = snapshot(), r1 = rpcCalls();
const mon = await A.customizeSavedPlan(PLAN_ID, { kind: "add", dayNumber: 1, placeId: ETH });
expect("1 add on Monday (closed)", `${mon.ok ? "SAVED" : mon.code} / save calls +${rpcCalls() - r1} / row ${snapshot() === b1 ? "unchanged" : "CHANGED"}`, "add_unavailable / save calls +0 / row unchanged");
// 2. The House of Music day.
const hom = plan.days.find((d: any) => d.stops.some((s: any) => s.id === "house-of-music")).dayNumber;
const r2 = rpcCalls();
const res = await A.customizeSavedPlan(PLAN_ID, { kind: "add", dayNumber: hom, placeId: ETH });
expect(`2 add to the House of Music day (day ${hom})`, `${res.ok ? "ok" : res.code} / save calls +${rpcCalls() - r2}`, "ok / save calls +1");
const client = await FAKE.createClient();
const { data: row } = await client.from("smart_planner_saved_plans").select("*").eq("id", PLAN_ID).maybeSingle();
const reread = C.applyPlanCustomizations(SC.cityForSavedPlan(row.generated_plan_json.plan), row.generated_plan_json.plan, C.sanitizeCustomizations(row.generated_plan_json.customizations));
const day = reread.days.find((d: any) => d.dayNumber === hom);
expect("2 re-read: the museum is on that day, no timing warning, no schedule problem", String(day.stops.some((s: any) => s.id === ETH) && !day.stops.some((s: any) => s.warnings.some((w: any) => w.textAr === G.TIMING_WARNING_AR)) && G.scheduleProblems(day).size === 0), "true");
expect("2 re-read: the same day as the action returned", String(res.ok && JSON.stringify(res.day.timeline) === JSON.stringify(day.timeline)), "true");
// 3. Again, on another day.
const b3 = snapshot(), r3 = rpcCalls();
const again = await A.customizeSavedPlan(PLAN_ID, { kind: "add", dayNumber: hom === 7 ? 6 : 7, placeId: ETH });
expect("3 the same place again on another day", `${again.ok ? "SAVED" : again.code} / save calls +${rpcCalls() - r3} / row ${snapshot() === b3 ? "unchanged" : "CHANGED"}`, "add_unavailable / save calls +0 / row unchanged");
console.log(`${failed === 0 ? "ALL PASS" : "FAILURES"}: ${passed} pass, ${failed} fail`);
if (failed) process.exitCode = 1;
