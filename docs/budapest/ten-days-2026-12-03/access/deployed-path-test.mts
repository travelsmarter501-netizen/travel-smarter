// Deployed-path check (2026-12-03): run with ROOT pointing at a checkout of the DEPLOYED commit (a398f58), BEFORE the accepted-plans
// migration. The setup (lines below up to `normalized`) is the same as budapest-acceptance-test.mts; only ordinary 1-7-day Budapest
// purchases are exercised (8 days is over the deployed limits).
/* eslint-disable -- review script (not shipped): loose typing of query rows is intended. */
// The check before payment and the accepted plan (2026-12-03), tested on a LOCAL database only: PGlite (PostgreSQL in WebAssembly, in
// this process, in memory) with every migration in supabase/migrations/ applied in order on a minimal Supabase shim, and the site's own
// server actions (app/planner/actions.ts) running against it through a Supabase-shaped test double (fake-supabase/, from the Prague guide
// test, plus insert(...).select()). The payment page (Allpay) is a stub that only counts calls: no network, no real order or payment.
// Test data only: made-up users (label@test.local); no id, token or email is printed.
//
//   A  deploy order: the code before the migration (a request that needs acceptance is refused before any payment page; others pass);
//      the migration applied twice; the table is closed to anon / authenticated; an accepted plan cannot be changed.
//   B  checkout: a refused request creates no order and no payment page; an accepted one reaches the payment page with its plan stored
//      against its request and bound to its inputs; a hotel change and a date change re-run the check; a browser flag never turns a
//      refusal into an acceptance; the outdoor-day notice; a guest; Barcelona and Prague unchanged (no build, nothing stored).
//   C  after payment: the delivered plan is the accepted plan; an unpaid order gets nothing; a stored plan whose inputs differ is not used.
//   D  owners' free plans: a plan that fails a day is not saved.
//
// Usage (from a folder that has @electric-sql/pglite installed, e.g. a scratch folder):
//   ROOT=<repo> NODE_OPTIONS=--conditions=react-server NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS=budapest <repo>/node_modules/.bin/tsx <this file>
import { pathToFileURL } from "url";
import { createRequire } from "node:module";
import * as nodeModule from "node:module";
import * as fs from "node:fs";
import * as path from "node:path";
import { randomUUID } from "node:crypto";

const ROOT = process.env.ROOT!;
const here = (p: string) => new URL(p, import.meta.url).href;
const FAKES: Record<string, string> = {
  "/utils/supabase/server": here("./fake-supabase/server.mjs"),
  "/utils/supabase/service-role": here("./fake-supabase/service-role.mjs"),
};
const PAYMENT_STUB = here("./fake-supabase/allpay-stub.mjs");
(nodeModule as any).registerHooks({
  resolve(specifier: string, context: any, nextResolve: any) {
    if (specifier === "next/headers") return { url: here("./fake-supabase/next-headers.mjs"), shortCircuit: true };
    if (/\/lib\/allpay\/createPayment(\.ts)?$/.test(specifier)) return { url: PAYMENT_STUB, shortCircuit: true };
    for (const [suffix, url] of Object.entries(FAKES)) if (specifier.endsWith(suffix) || specifier.endsWith(suffix + ".ts")) return { url, shortCircuit: true };
    return nextResolve(specifier, context);
  },
});
(globalThis as any).fetch = async () => {
  throw new Error("network disabled in this test");
};
const G = globalThis as any;
G.__payCalls = [];

const req = createRequire(path.join(process.cwd(), "x.js"));
const { PGlite } = await import(pathToFileURL(req.resolve("@electric-sql/pglite")).href);
const imp = async (p: string) => await import(pathToFileURL(path.join(ROOT, p)).href);

let passed = 0;
let failed = 0;
function expect(label: string, got: unknown, want: unknown) {
  const g = typeof got === "string" ? got : JSON.stringify(got);
  const w = typeof want === "string" ? want : JSON.stringify(want);
  const ok = g === w;
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}: ${g.length > 160 ? g.slice(0, 160) + "…" : g}${ok ? "" : `   (expected ${w})`}`);
}

// ── the local database ──────────────────────────────────────────────────────────────────────────────
const MIGRATIONS = path.join(ROOT, "supabase", "migrations");
const NEW_MIGRATION = "20261203120000_personalized_plan_accepted_plans.sql";
const pg = new PGlite();
G.__pg = pg;
await pg.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
`);
const REPAIR_MIGRATION = "20260904130000_create_smart_planner_saved_plans.sql";
let applied = 0;
for (const f of fs.readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql") && f !== NEW_MIGRATION).sort()) {
  try {
    await pg.exec(`begin;\n${fs.readFileSync(path.join(MIGRATIONS, f), "utf8")}\ncommit;`);
    applied++;
  } catch (e: any) {
    await pg.exec("rollback;").catch(() => {});
    if (f === REPAIR_MIGRATION && /already exists/.test(e.message)) continue;
    throw new Error(`migration ${f} failed: ${e.message}`);
  }
}
console.log(`local database: ${(await pg.query("select version()")).rows[0].version.split(" on ")[0]}; ${applied} earlier migrations applied`);
const q = async (sql: string, params: unknown[] = []) => (await pg.query(sql, params)).rows as any[];
const count = async (table: string) => Number((await q(`select count(*)::int as n from public.${table}`))[0].n);
const applyMigration = async () => {
  try {
    await pg.exec(`begin;\n${fs.readFileSync(path.join(MIGRATIONS, NEW_MIGRATION), "utf8")}\ncommit;`);
    return "applied";
  } catch (e: any) {
    await pg.exec("rollback;").catch(() => {});
    return `error: ${e.message}`;
  }
};
async function user(label: string) {
  const id = randomUUID();
  await q("insert into auth.users (id, email) values ($1, $2)", [id, `${label}@test.local`]);
  return { id, email: `${label}@test.local`, user_metadata: {} };
}
const signIn = (u: any) => { G.__authUser = u; };

const actions = await imp("app/planner/actions.ts");
const preflight = await imp("app/lib/planner/planPreflight.ts");
const answersLib = await imp("app/lib/planner/personalizedPlanAnswers.ts");
const checkout = (destinationId: string, answers: any, extra: any = {}) => actions.startPersonalizedPlanCheckout({ destinationId, answers, ...extra });
const raw = (o: any) => ({ dateMode: "flexible", interests: [], surpriseMe: false, accommodation: { booked: false }, ...o });
const normalized = (destinationId: string, answers: any) => answersLib.normalizePersonalizedAnswers(answers, destinationId);

// Requests: found by the server's own check (no plan is hand-picked as accepted).
const ALL = ["popular", "cultureHistory", "natureViews", "beachRelax", "food", "shopping", "footballExperiences", "nightlife"];
// ── Deployed code (a398f58), table NOT created: ordinary 1-7-day Budapest purchases ──────────────────
console.log("\nLIVE a398f58, no personalized_plan_accepted_plans table");
console.log("table exists:", (await q("select to_regclass('public.personalized_plan_accepted_plans') is not null as t"))[0].t);
const markPaid = (orderId: string) => q("update public.orders set status = 'paid', provider = 'allpay', provider_order_id = id::text, paid_at = now() where id = $1", [orderId]);
const cases = [
  { label: "3 days, popular, no dates", a: raw({ durationDays: 3, interests: ["popular"] }), days: 3 },
  { label: "5 days 8-12 Dec 2026, popular + food", a: raw({ dateMode: "specific", arrivalDate: "2026-12-08", departureDate: "2026-12-12", interests: ["popular", "food"] }), days: 5 },
  { label: "7 days, all interests, hotel Deák Ferenc tér", a: raw({ durationDays: 7, interests: ALL, accommodation: { booked: true, text: "Deák Ferenc tér" } }), days: 7 },
  { label: "8 days, all interests (over the live limit)", a: raw({ durationDays: 8, interests: ALL }), days: 0 },
];
for (const [i, c] of cases.entries()) {
  const u = await user(`live-${i}`);
  signIn(u);
  const pay0 = G.__payCalls.length;
  const r = await checkout("budapest", c.a, { acknowledgeNotices: true });
  console.log(`      (${c.label}: ${r.ok ? "ok" : r.code}${r.ok ? "" : " " + JSON.stringify(r).slice(0, 200)})`);
  if (!c.days) { expect(`${c.label}: refused by the answers check, no payment page`, [r.ok, G.__payCalls.length - pay0], [false, 0]); continue; }
  expect(`${c.label}: reaches the payment page`, [r.ok, G.__payCalls.length - pay0], [true, 1]);
  if (!r.ok) continue;
  await markPaid(r.orderId);
  const req = (await q("select id from public.personalized_plan_requests where order_id = $1", [r.orderId]))[0].id;
  const g = await actions.generatePersonalizedPlanAction(req);
  const saved = g.ok ? (await q("select generated_plan_json from public.smart_planner_saved_plans where id = $1", [g.planId]))[0] : null;
  expect(`${c.label}: paid -> delivered`, [g.ok, saved?.generated_plan_json?.plan?.days?.length], [true, c.days]);
  const again = await actions.generatePersonalizedPlanAction(req);
  expect(`${c.label}: asked again -> the same plan`, again.ok && again.planId === g.planId, true);
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
