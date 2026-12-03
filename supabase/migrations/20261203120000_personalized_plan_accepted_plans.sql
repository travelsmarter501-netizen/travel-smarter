-- Personalized Plan: the plan the customer's request was ACCEPTED with before payment, delivered as is after payment
-- (owner, 2026-12-03: "the accepted plan must be the one delivered; bind it to the order and inputs on the server").
--
-- Additive only. One new table; nothing existing changes: no existing table, column, policy, function, product, price, order,
-- payment or entitlement is touched, and existing requests (with no row here) are generated exactly as before.
--
-- Deploy order: apply this migration BEFORE the code that writes it. Production project: glxdwkcsngpvlmdkiklr (the SQL editor URL
-- must contain /project/glxdwkcsngpvlmdkiklr/). Code deployed without this table refuses only the requests that need an accepted
-- plan (Budapest trips of 8+ days or touching 24-26 Dec / 31 Dec / 1 Jan) before any payment page; every other request works as today.
--
-- Trust model:
--   * service_role only. The browser can neither read nor write this table (RLS on, no policy, privileges revoked), so a customer
--     never sees a plan before paying and can never supply or change the accepted plan.
--   * The server builds the plan from the request's own validated answers, judges it, and stores it right after the order and its
--     request are created (create_personalized_plan_order), before the payment page. answers_hash is the SHA-256 of the destination
--     and the normalized answers: after payment the stored plan is used only when the request's stored answers give the same hash.
--   * Immutable once written (trigger): what was accepted is what is delivered.
--   * Nothing here grants anything. Generation is still authorized only by begin_personalized_plan_generation (a verified user + a
--     PAID order they own + the request not generated yet).

create table if not exists public.personalized_plan_accepted_plans (
  request_id uuid primary key references public.personalized_plan_requests (id) on delete cascade,
  answers_hash text not null check (answers_hash ~ '^[0-9a-f]{64}$'),
  check_version text not null check (char_length(check_version) between 1 and 40),
  plan_json jsonb not null check (jsonb_typeof(plan_json) = 'object' and octet_length(plan_json::text) <= 2097152),
  created_at timestamptz not null default now()
);

create or replace function public.personalized_plan_accepted_plans_guard()
returns trigger
language plpgsql
as $$
begin
  raise exception 'personalized_plan_accepted_plans: an accepted plan is immutable';
end;
$$;

drop trigger if exists personalized_plan_accepted_plans_guard on public.personalized_plan_accepted_plans;
create trigger personalized_plan_accepted_plans_guard
before update on public.personalized_plan_accepted_plans
for each row
execute function public.personalized_plan_accepted_plans_guard();

alter table public.personalized_plan_accepted_plans enable row level security;

-- Supabase's default privileges grant ALL on new public tables to anon, authenticated AND service_role: remove all of it, then give
-- service_role only what the server uses (select, insert). No policy: no client access at all. (Round 2, 2026-12-03: service_role's
-- default ALL is now revoked too; before it kept update/delete/truncate in Supabase. Re-running this file applies the same end state.)
revoke all on table public.personalized_plan_accepted_plans from public;
revoke all on table public.personalized_plan_accepted_plans from anon;
revoke all on table public.personalized_plan_accepted_plans from authenticated;
revoke all on table public.personalized_plan_accepted_plans from service_role;
grant select, insert on table public.personalized_plan_accepted_plans to service_role;

-- Read-only check after applying. Expected: one row; rls_enabled true; rows 0; policies 0; service_role_select true;
-- service_role_insert true; every other column false.
--   select c.relname,
--     c.relrowsecurity as rls_enabled,
--     (select count(*) from public.personalized_plan_accepted_plans) as rows,
--     (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = 'personalized_plan_accepted_plans') as policies,
--     has_table_privilege('service_role', c.oid, 'SELECT') as service_role_select,
--     has_table_privilege('service_role', c.oid, 'INSERT') as service_role_insert,
--     has_table_privilege('service_role', c.oid, 'UPDATE') as service_role_update,
--     has_table_privilege('service_role', c.oid, 'DELETE') as service_role_delete,
--     has_table_privilege('service_role', c.oid, 'TRUNCATE') as service_role_truncate,
--     has_table_privilege('anon', c.oid, 'SELECT') or has_table_privilege('anon', c.oid, 'INSERT') as anon_access,
--     has_table_privilege('authenticated', c.oid, 'SELECT') or has_table_privilege('authenticated', c.oid, 'INSERT') as authenticated_access,
--     not exists (select 1 from pg_trigger t where t.tgrelid = c.oid and t.tgname = 'personalized_plan_accepted_plans_guard' and not t.tgisinternal) as guard_trigger_missing
--   from pg_class c where c.oid = 'public.personalized_plan_accepted_plans'::regclass;
