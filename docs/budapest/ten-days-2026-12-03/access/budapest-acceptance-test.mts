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
const CANDIDATES = [
  raw({ durationDays: 9, interests: ["food", "shopping", "footballExperiences", "nightlife"] }),
  raw({ durationDays: 8, interests: ["shopping"] }),
  raw({ durationDays: 9, surpriseMe: true }),
  raw({ durationDays: 9, interests: ALL }),
];
// Allowed by the length limits (9 days in general) but failing a day in the measurements (popular + culture + nature, 8 days).
const REFUSED = raw({ durationDays: 8, interests: ["popular", "cultureHistory", "natureViews", "beachRelax"] });
// Over the limits: refused by the answers check itself, before any plan is built.
// 10 days only with every interest chosen: 10 days with fewer interests, or with "surprise me", is over the limits; 11 days always.
const OVER_LIMIT = [raw({ durationDays: 8, interests: ["cultureHistory"] }), raw({ durationDays: 10, interests: ["food", "shopping", "footballExperiences", "nightlife"] }), raw({ durationDays: 10, surpriseMe: true }), raw({ durationDays: 11, interests: ALL }), raw({ durationDays: 2, interests: ["natureViews", "beachRelax"] })];
let accepted: any = null;
const verdicts: string[] = [];
for (const c of CANDIDATES) {
  const n = normalized("budapest", c);
  const r = await preflight.preflightPersonalizedPlan("budapest", n.answers, { acknowledgedNotices: true });
  verdicts.push(`${c.durationDays}d ${c.surpriseMe ? "surprise" : c.interests.join("+")}: ${r.ok ? "accepted" : r.code}`);
  if (r.ok && !accepted) accepted = c;
}
console.log(`candidates: ${verdicts.join("; ")}`);
if (!accepted) throw new Error("no accepted candidate: cannot test the accepted path");

// ── A. deploy order ──────────────────────────────────────────────────────────────────────────────────
console.log("\nA. deploy order and the table");
const uA = await user("before-migration");
signIn(uA);
let orders0 = await count("orders");
let pay0 = G.__payCalls.length;
const beforeMigration = await checkout("budapest", accepted, { acknowledgeNotices: true });
expect("A1 code before the migration, a request that needs acceptance: refused before the payment page", beforeMigration.code ?? "ok", "plan_check_unavailable");
expect("A1 no payment page", G.__payCalls.length - pay0, 0);
expect("A1 its order stays pending and unpaid (no payment page was created)", (await q("select status from public.orders where user_id = $1", [uA.id])).map((r) => r.status), ["pending"]);
const shortBefore = await checkout("budapest", raw({ durationDays: 3, interests: ["popular"] }));
expect("A2 code before the migration, a 3-day request (no acceptance needed): reaches the payment page", shortBefore.ok, true);
// The deployed path before the migration: a 1-7-day Budapest purchase is paid and delivered as before (no table to read or write).
const markPaid = (orderId: string) => q("update public.orders set status = 'paid', provider = 'allpay', provider_order_id = id::text, paid_at = now() where id = $1", [orderId]);
const directOrder = async (u: any, answers: any) => {
  const o = (await q("select * from public.create_personalized_plan_order($1, $2, $3::jsonb, null, null)", [u.id, "budapest", JSON.stringify(normalized("budapest", answers).answers)]))[0];
  return { orderId: o.id, requestId: (await q("select id from public.personalized_plan_requests where order_id = $1", [o.id]))[0].id };
};
const savedCount = async (u: any) => (await q("select count(*)::int as n from public.smart_planner_saved_plans where user_id = $1", [u.id]))[0].n;
const leaseFree = async (requestId: string) => (await q("select generating_started_at is null and generated_at is null as ok from public.personalized_plan_requests where id = $1", [requestId]))[0].ok;
await markPaid(shortBefore.orderId);
const shortReq = (await q("select id from public.personalized_plan_requests where order_id = $1", [shortBefore.orderId]))[0].id;
const shortDelivered = await actions.generatePersonalizedPlanAction(shortReq);
const shortSaved = shortDelivered.ok ? (await q("select generated_plan_json from public.smart_planner_saved_plans where id = $1", [shortDelivered.planId]))[0] : null;
expect("A2 before the migration, the paid 3-day request: delivered as before (3 days)", [shortDelivered.ok, shortSaved?.generated_plan_json?.plan?.days?.length], [true, 3]);
// A paid request that needs acceptance but has no stored plan (here made directly), with no table: never an unchecked plan.
const lost = await directOrder(uA, accepted);
await markPaid(lost.orderId);
const lostBefore = await actions.generatePersonalizedPlanAction(lost.requestId);
expect("A2 before the migration, a paid 8+-day request without an accepted plan: not delivered, retry possible", [lostBefore.code ?? "ok", await leaseFree(lost.requestId)], ["plan_check_pending", true]);
// Supabase's own default privileges (every new public table: ALL to anon, authenticated, service_role), as in a Supabase project.
await pg.exec("alter default privileges in schema public grant all on tables to anon, authenticated, service_role;");
expect("A3 migration applied", await applyMigration(), "applied");
expect("A3 migration applied a second time", await applyMigration(), "applied");
const rls = await q("select relrowsecurity from pg_class where oid = 'public.personalized_plan_accepted_plans'::regclass");
expect("A4 row level security on", rls[0].relrowsecurity, true);
for (const role of ["anon", "authenticated"]) {
  const tryAs = async (sql: string) => {
    try { await pg.exec(`set role ${role}; ${sql}; reset role;`); return "allowed"; } catch (e: any) { await pg.exec("reset role;").catch(() => {}); return /permission denied/.test(e.message) ? "permission denied" : e.message; }
  };
  expect(`A4 ${role} cannot read`, await tryAs("select * from public.personalized_plan_accepted_plans"), "permission denied");
  expect(`A4 ${role} cannot write`, await tryAs(`insert into public.personalized_plan_accepted_plans (request_id, answers_hash, check_version, plan_json) values (gen_random_uuid(), repeat('a', 64), 'x', '{}'::jsonb)`), "permission denied");
}
const privileges = await q(`select privilege_type from information_schema.role_table_grants where table_name = 'personalized_plan_accepted_plans' and grantee = 'service_role' order by 1`);
expect("A4 service_role: select and insert only", privileges.map((r) => r.privilege_type), ["INSERT", "SELECT"]);

// ── B. checkout ──────────────────────────────────────────────────────────────────────────────────────
console.log("\nB. checkout");
const uB = await user("buyer");
signIn(uB);
orders0 = await count("orders");
pay0 = G.__payCalls.length;
const refused = await checkout("budapest", REFUSED);
expect("B1 a request with a failing day: refused", refused.code, "plan_day_refused");
expect("B1 the refusal names a day and a customer reason", typeof refused.dayRefusal?.dayNumber === "number" && ["content", "closed", "food", "schedule", "daylight"].includes(refused.dayRefusal?.reason), true);
console.log(`      (refused day ${refused.dayRefusal?.dayNumber}, reason ${refused.dayRefusal?.reason})`);
expect("B1 no order, no payment page", [await count("orders") - orders0, G.__payCalls.length - pay0], [0, 0]);
for (const o of OVER_LIMIT) {
  const r = await checkout("budapest", o);
  expect(`B1 over the length limits (${o.durationDays} days, ${o.interests.join("+")}): refused, no order`, [r.ok, await count("orders") - orders0, G.__payCalls.length - pay0], [false, 0, 0]);
}
// The year-end dates are no longer blocked: a dated request over 24-26 Dec is CHECKED (accepted, or refused with its day).
const xmas = await checkout("budapest", raw({ dateMode: "specific", arrivalDate: "2026-12-23", departureDate: "2026-12-27", interests: ["popular", "shopping"] }), { acknowledgeNotices: true });
console.log(`      (23-27 Dec 2026, popular + shopping: ${xmas.ok ? "accepted" : `${xmas.code}, day ${xmas.dayRefusal?.dayNumber} ${xmas.dayRefusal?.date} (${xmas.dayRefusal?.reason})`})`);
expect("B1 23-27 Dec: checked, not blocked by date (accepted, or refused with a day)", xmas.ok || (xmas.code === "plan_day_refused" && !!xmas.dayRefusal?.date), true);
// 10 days with every interest: inside the limits, so its ACTUAL plan is judged (accepted -> payment page with the plan stored; refused -> a day).
const ten = await checkout("budapest", raw({ durationDays: 10, interests: ALL }), { acknowledgeNotices: true });
const tenReq = ten.ok ? (await q("select r.id from public.personalized_plan_requests r where r.order_id = $1", [ten.orderId]))[0] : null;
console.log(`      (10 days, all interests, no dates: ${ten.ok ? "accepted" : `${ten.code}, day ${ten.dayRefusal?.dayNumber}`})`);
expect("B1 10 days with all interests: judged on its plan (accepted with its plan stored, or refused with a day)", ten.ok ? !!tenReq && (await q("select 1 from public.personalized_plan_accepted_plans where request_id = $1", [tenReq.id])).length === 1 : ten.code === "plan_day_refused", true);
orders0 = await count("orders");
pay0 = G.__payCalls.length;
const forced = await checkout("budapest", REFUSED, { acknowledgeNotices: true, accepted: true, plan: { days: [] }, verdict: { ok: true } });
expect("B2 the same request with browser flags (acknowledge, accepted, a plan): still refused, no order", [forced.code, await count("orders") - orders0], ["plan_day_refused", 0]);

const ok1 = await checkout("budapest", accepted, { acknowledgeNotices: true });
expect("B3 an accepted request reaches the payment page", [ok1.ok, G.__payCalls.length - pay0], [true, 1]);
const req1 = (await q("select r.id, r.answers from public.personalized_plan_requests r where r.order_id = $1", [ok1.orderId]))[0];
const row1 = (await q("select answers_hash, check_version, plan_json from public.personalized_plan_accepted_plans where request_id = $1", [req1.id]))[0];
const n1 = normalized("budapest", accepted);
expect("B3 its plan is stored against its request before payment", !!row1, true);
expect("B3 bound to its inputs (hash of the destination and the stored answers)", row1.answers_hash, preflight.personalizedAnswersHash("budapest", req1.answers));
expect("B3 the same hash as the answers the server normalized", row1.answers_hash, preflight.personalizedAnswersHash("budapest", n1.answers));
expect("B3 check version", row1.check_version, "budapest-accept-2026-12-03");
expect("B3 the stored plan has the request's length", row1.plan_json.plan.days.length, n1.answers.days);
try {
  await q("update public.personalized_plan_accepted_plans set check_version = 'changed' where request_id = $1", [req1.id]);
  expect("B3 an accepted plan cannot be changed", "changed", "refused");
} catch (e: any) {
  expect("B3 an accepted plan cannot be changed", /immutable/.test(e.message) ? "refused" : e.message, "refused");
}

const withHotel = { ...accepted, accommodation: { booked: true, text: "Budavár" } };
const ok2 = await checkout("budapest", withHotel, { acknowledgeNotices: true });
const req2 = ok2.ok ? (await q("select id, answers from public.personalized_plan_requests where order_id = $1", [ok2.orderId]))[0] : null;
const row2 = req2 ? (await q("select answers_hash, plan_json from public.personalized_plan_accepted_plans where request_id = $1", [req2.id]))[0] : null;
expect("B4 hotel changed (Budavár): the check runs again for the new inputs", ok2.ok ? (row2 && row2.answers_hash !== row1.answers_hash ? "new check, new binding" : "no new binding") : `refused (${ok2.code}, day ${ok2.dayRefusal?.dayNumber})`, ok2.ok ? "new check, new binding" : `refused (${ok2.code}, day ${ok2.dayRefusal?.dayNumber})`);
console.log(`      (hotel change: ${ok2.ok ? "accepted" : `refused, ${ok2.code}`}; plan ${row2 && JSON.stringify(row2.plan_json) !== JSON.stringify(row1.plan_json) ? "differs from" : "equals"} the first)`);
const dated = { ...accepted, dateMode: "specific", durationDays: undefined, arrivalDate: "2027-03-04", departureDate: addDays("2027-03-04", accepted.durationDays - 1) };
const ok3 = await checkout("budapest", dated, { acknowledgeNotices: true });
const req3 = ok3.ok ? (await q("select id from public.personalized_plan_requests where order_id = $1", [ok3.orderId]))[0] : null;
const row3 = req3 ? (await q("select answers_hash from public.personalized_plan_accepted_plans where request_id = $1", [req3.id]))[0] : null;
console.log(`      (dates 4 March 2027: ${ok3.ok ? "accepted" : `refused, ${ok3.code} day ${ok3.dayRefusal?.dayNumber} (${ok3.dayRefusal?.reason})`})`);
expect("B5 dates changed: checked again (accepted with a new binding, or refused with its day)", ok3.ok ? !!row3 && row3.answers_hash !== row1.answers_hash : ok3.code === "plan_day_refused", true);

// The outdoor-day notice: a request whose plan passes with an all-outdoor day.
let noticeCase: any = null;
for (const c of [raw({ durationDays: 8, interests: ["popular", "natureViews", "beachRelax"] }), raw({ durationDays: 9, interests: ["popular", "natureViews", "beachRelax"] }), raw({ durationDays: 8, interests: ["popular"] }), raw({ durationDays: 8, interests: ["shopping"] }), raw({ durationDays: 8, surpriseMe: true })]) {
  const r = await preflight.preflightPersonalizedPlan("budapest", normalized("budapest", c).answers);
  if (!r.ok && r.code === "plan_notice_required") { noticeCase = c; break; }
}
if (noticeCase) {
  orders0 = await count("orders");
  const first = await checkout("budapest", noticeCase);
  expect("B6 an all-outdoor day: the notice first, no order yet", [first.code, (first.notices ?? []).length > 0, await count("orders") - orders0], ["plan_notice_required", true, 0]);
  const second = await checkout("budapest", noticeCase, { acknowledgeNotices: true });
  expect("B6 after the customer's acknowledgment: the payment page", second.ok, true);
} else console.log("      B6 no request with an all-outdoor day was found among the 5 tried: the notice path is not exercised here");

const guestAnswers = accepted;
signIn(null);
const guest = await checkout("budapest", guestAnswers, { email: "guest@test.local", acknowledgeNotices: true });
const guestReq = guest.ok ? (await q("select id from public.personalized_plan_requests where order_id = $1", [guest.orderId]))[0] : null;
expect("B7 guest: accepted request reaches the payment page with its plan stored", [guest.ok, !!guestReq && (await q("select 1 from public.personalized_plan_accepted_plans where request_id = $1", [guestReq.id])).length === 1], [true, true]);
signIn(uB);
for (const [city, answers] of [["barcelona", raw({ durationDays: 10, interests: ["popular"] })], ["prague", raw({ durationDays: 10, interests: ["popular"] })]] as const) {
  const before = await count("personalized_plan_accepted_plans");
  const t = Date.now();
  const r = await checkout(city, answers);
  expect(`B8 ${city} 10 days: payment page as before, nothing stored, no plan built (${Date.now() - t} ms)`, [r.ok, await count("personalized_plan_accepted_plans") - before], [true, 0]);
}

// ── C. after payment ─────────────────────────────────────────────────────────────────────────────────
console.log("\nC. after payment");
const notPaid = await actions.generatePersonalizedPlanAction(req1.id);
expect("C1 before the payment is confirmed: no plan", notPaid.code ?? "ok", "not_paid");
expect("C1 no saved plan", (await q("select count(*)::int as n from public.smart_planner_saved_plans where user_id = $1", [uB.id]))[0].n, 0);
await markPaid(ok1.orderId);
const delivered = await actions.generatePersonalizedPlanAction(req1.id);
expect("C2 paid: the plan is built", delivered.ok, true);
const saved = delivered.ok ? (await q("select generated_plan_json from public.smart_planner_saved_plans where id = $1", [delivered.planId]))[0] : null;
expect("C2 the delivered plan is exactly the accepted plan", JSON.stringify(saved?.generated_plan_json?.plan) === JSON.stringify(row1.plan_json.plan), true);
const again = await actions.generatePersonalizedPlanAction(req1.id);
expect("C3 asked again: the same plan, never a second one", again.ok && again.planId === (delivered as any).planId, true);

// A stored plan whose inputs differ from the request's stored answers is not used (here written by hand with another hash).
const uC = await user("mismatch");
const order = (await q("select * from public.create_personalized_plan_order($1, $2, $3::jsonb, null, null)", [uC.id, "budapest", JSON.stringify(normalized("budapest", raw({ durationDays: 3, interests: ["popular"] })).answers)]))[0];
const reqC = (await q("select id from public.personalized_plan_requests where order_id = $1", [order.id]))[0];
await q("insert into public.personalized_plan_accepted_plans (request_id, answers_hash, check_version, plan_json) values ($1, $2, 'test', $3::jsonb)", [reqC.id, "0".repeat(64), JSON.stringify({ plan: { ...row1.plan_json.plan, title: "NOT THIS PLAN" } })]);
await markPaid(order.id);
signIn(uC);
const rebuilt = await actions.generatePersonalizedPlanAction(reqC.id);
const savedC = rebuilt.ok ? (await q("select generated_plan_json from public.smart_planner_saved_plans where id = $1", [rebuilt.planId]))[0] : null;
expect("C4 a 1-7-day request (no acceptance needed) whose stored plan is for other inputs: a fresh 3-day plan, as before", [rebuilt.ok, savedC?.generated_plan_json?.plan?.title !== "NOT THIS PLAN", savedC?.generated_plan_json?.plan?.days?.length], [true, true, 3]);

// Requests that need acceptance (8+ days): never an unchecked plan after payment.
signIn(uA);
const lostAfter = await actions.generatePersonalizedPlanAction(lost.requestId);
const lostRow = (await q("select answers_hash, plan_json from public.personalized_plan_accepted_plans where request_id = $1", [lost.requestId]))[0];
const lostSaved = lostAfter.ok ? (await q("select generated_plan_json from public.smart_planner_saved_plans where id = $1", [lostAfter.planId]))[0] : null;
expect("C5 the same paid request retried after the migration (no new purchase): judged again, stored, delivered", [lostAfter.ok, !!lostRow], [true, true]);
expect("C5 the delivered plan is the plan stored as accepted", JSON.stringify(lostSaved?.generated_plan_json?.plan) === JSON.stringify(lostRow?.plan_json?.plan), true);
const lostAgain = await actions.generatePersonalizedPlanAction(lost.requestId);
expect("C5 asked again: the same plan", lostAgain.ok && lostAgain.planId === (lostAfter as any).planId, true);

const uE = await user("missing-refused");
signIn(uE);
const missingRefused = await directOrder(uE, REFUSED);
await markPaid(missingRefused.orderId);
const mr1 = await actions.generatePersonalizedPlanAction(missingRefused.requestId);
const mr2 = await actions.generatePersonalizedPlanAction(missingRefused.requestId);
expect("C6 paid 8+-day request, no stored plan, fails when judged again: not delivered (twice), nothing saved, retry possible", [mr1.code, mr2.code, await savedCount(uE), await leaseFree(missingRefused.requestId)], ["plan_check_pending", "plan_check_pending", 0, true]);
expect("C6 nothing stored as accepted for it", (await q("select count(*)::int as n from public.personalized_plan_accepted_plans where request_id = $1", [missingRefused.requestId]))[0].n, 0);

const uF = await user("required-mismatch");
signIn(uF);
const mism = await directOrder(uF, accepted);
await q("insert into public.personalized_plan_accepted_plans (request_id, answers_hash, check_version, plan_json) values ($1, $2, 'test', $3::jsonb)", [mism.requestId, "0".repeat(64), JSON.stringify({ plan: { ...row1.plan_json.plan, title: "NOT THIS PLAN" } })]);
await markPaid(mism.orderId);
const mm1 = await actions.generatePersonalizedPlanAction(mism.requestId);
const mm2 = await actions.generatePersonalizedPlanAction(mism.requestId);
expect("C7 paid 8+-day request whose stored plan has another hash: not delivered (twice), nothing saved, retry possible", [mm1.code, mm2.code, await savedCount(uF), await leaseFree(mism.requestId)], ["plan_check_pending", "plan_check_pending", 0, true]);

// ── D. owners ────────────────────────────────────────────────────────────────────────────────────────
console.log("\nD. owners' free plans");
signIn(uB); // owns the Personalized Plan now (C2)
const ownerRefused = await actions.generateOwnerPlanAction({ destinationId: "budapest", answers: REFUSED });
expect("D1 owner, an 8-day request with a failing day: not saved", ownerRefused.code ?? "ok", "plan_not_accepted");
const ownerOk = await actions.generateOwnerPlanAction({ destinationId: "budapest", answers: accepted });
expect("D2 owner, an accepted request: saved", ownerOk.ok, true);
const ownerShort = await actions.generateOwnerPlanAction({ destinationId: "budapest", answers: raw({ durationDays: 4, interests: ["cultureHistory"] }) });
expect("D3 owner, 4 days (no acceptance needed): saved as before", ownerShort.ok, true);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);

function addDays(iso: string, n: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
