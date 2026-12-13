-- Per-city purchase (owner decision 2026-12-13): 39 ILS buys ONE city: its personalized plans and its full city guide. One payment per
-- city, no subscription. Earlier buyers keep what they bought under the earlier offer (one payment, every city available then).
--
-- NOT APPLIED ANYWHERE YET. The owner applies it, in the production project glxdwkcsngpvlmdkiklr, only after the tests on the test
-- environment pass (docs/per-city-purchase-2026-12/). It is additive and safe to run BEFORE the new code is deployed: every function the
-- deployed (old) code calls keeps its name, arguments and result, and nobody loses access when it runs.
--
-- What it adds, in short:
--   1. city_access_grants: WHO may use WHICH city, and WHY (purchase / legacy / manual). One row per source, so removing one source (a
--      refund) never removes another. It is the only thing the application asks about ownership; no payment provider is mentioned in it.
--   2. On every order: the city, the offer the customer agreed to when the order was created, and the buyer it belongs to.
--   3. Grants follow the ORDER inside the database (a trigger): paid and owned -> granted; refunded -> that order's grants are revoked.
--      Any provider's webhook only has to mark the order paid.
--   4. One open checkout per buyer and city (a unique index, and one function that reuses or replaces the open payment session).
--   5. settle_paid_order: the one place a verified "paid" notification is applied, including a payment that arrives late.
--   6. Refunds and chargebacks: mark_order_refunded / record_provider_reversal.
--   7. Plans: 30 saved plans PER CITY; a saved plan is readable and editable only while its city is accessible.
--   8. The old offer's functions stay, hardened: they can never open every city to a one-city buyer.

-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- 1. Orders: city, offer, buyer, duplicate marker, session and refund fields
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
alter table public.orders
  add column if not exists city_id text,
  add column if not exists offer_terms text,
  add column if not exists buyer_key text,
  add column if not exists duplicate_of uuid references public.orders (id) on delete set null,
  add column if not exists superseded_at timestamptz,
  add column if not exists refunded_at timestamptz,
  add column if not exists refund_note text;

comment on column public.orders.city_id is 'Per-city purchase: the city this order buys (plan + guide). NULL for every other order.';
comment on column public.orders.offer_terms is
  'The offer the customer agreed to when the order was created. plan_all_cities_v1 = the earlier offer (one payment, the cities available then); plan_city_v1 = one city. NULL = not a Personalized Plan order.';
comment on column public.orders.buyer_key is 'Who the checkout belongs to: u:<user id> for a signed-in buyer, e:<lowercase email> for a guest. Used only to keep one open checkout per buyer and city.';
comment on column public.orders.duplicate_of is 'Set when this PAID order buys a city the same buyer had already paid for: the earlier order. A worklist for refunds; it changes no access.';
comment on column public.orders.superseded_at is 'Set when a pending checkout was replaced by a newer one (status cancelled). A payment that still arrives for it is accepted.';

alter table public.orders drop constraint if exists orders_city_id_chk;
alter table public.orders add constraint orders_city_id_chk check (city_id is null or city_id ~ '^[a-z][a-z0-9-]{1,39}$');
alter table public.orders drop constraint if exists orders_offer_terms_chk;
alter table public.orders add constraint orders_offer_terms_chk check (offer_terms is null or offer_terms in ('plan_all_cities_v1', 'plan_city_v1'));
alter table public.orders drop constraint if exists orders_city_offer_chk;
alter table public.orders add constraint orders_city_offer_chk
  check (offer_terms is distinct from 'plan_city_v1' or (city_id is not null and buyer_key is not null));
alter table public.orders drop constraint if exists orders_refund_note_chk;
alter table public.orders add constraint orders_refund_note_chk check (refund_note is null or char_length(refund_note) <= 300);

-- The hard rule behind "no two payment pages for the same city": at most ONE pending per-city order per buyer and city.
create unique index if not exists orders_one_open_city_checkout
  on public.orders (buyer_key, city_id)
  where status = 'pending' and offer_terms = 'plan_city_v1';
create index if not exists orders_buyer_city_idx on public.orders (buyer_key, city_id) where offer_terms = 'plan_city_v1';

-- Every Personalized Plan order that exists today was created under the earlier offer.
update public.orders o
set offer_terms = 'plan_all_cities_v1'
where o.offer_terms is null
  and exists (
    select 1
    from public.order_items oi
    join public.products p on p.id = oi.product_id
    where oi.order_id = o.id and p.slug = 'travel-smarter-personalized-plan'
  );

-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- 2. The earlier offer: its cities (a fixed list, on purpose) and whether it can still be sold
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- The cities the earlier offer covered: the three that existed when it was sold. A city added later is NOT in this list, so an earlier
-- buyer never receives a future city automatically (owner decision). Changing what earlier buyers have is a new, explicit migration.
create or replace function public.legacy_plan_offer_cities()
returns text[]
language sql
immutable
as $$ select array['barcelona', 'prague', 'budapest']::text[] $$;

create table if not exists public.commerce_flags (
  name text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
comment on table public.commerce_flags is 'Small server-side switches for commerce. No API access: read and written only by the functions of this migration (and by the owner in the SQL editor).';
alter table public.commerce_flags enable row level security;
revoke all on table public.commerce_flags from public, anon, authenticated, service_role;

-- 'open' until the first per-city checkout is created; then 'closed' for good, so an older build of the site (a rollback) can no longer
-- sell "every city for one payment" by mistake. Reopening is an explicit owner action (docs/per-city-purchase-2026-12/ROLLBACK.md).
insert into public.commerce_flags (name, value) values ('plan_all_cities_offer', 'open') on conflict (name) do nothing;

-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- 3. city_access_grants: the ownership record
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
create table if not exists public.city_access_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  city_id text not null check (city_id ~ '^[a-z][a-z0-9-]{1,39}$'),
  -- purchase: a paid per-city order.  legacy: the earlier offer (a paid order of it, or an entitlement from before orders existed).
  -- manual: given by the owner (support, a gift, a correction).
  source text not null check (source in ('purchase', 'legacy', 'manual')),
  order_id uuid references public.orders (id) on delete cascade,
  note text check (note is null or char_length(note) <= 300),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  -- order_not_paid: set and cleared automatically with the order's state (refund, chargeback).  manual: revoked by the owner.
  revoked_reason text check (revoked_reason is null or revoked_reason in ('order_not_paid', 'manual')),
  constraint city_access_grants_purchase_has_order_chk check (source <> 'purchase' or order_id is not null),
  constraint city_access_grants_revoked_chk check ((revoked_at is null) = (revoked_reason is null))
);
comment on table public.city_access_grants is
  'Who may use which city (plans + guide) and from which source. Access = at least one row with revoked_at NULL. Rows are never deleted; a refund revokes only the rows of the refunded order.';

create unique index if not exists city_access_grants_order_city_key on public.city_access_grants (order_id, city_id) where order_id is not null;
create unique index if not exists city_access_grants_orderless_key on public.city_access_grants (user_id, city_id, source) where order_id is null;
create index if not exists city_access_grants_user_city_idx on public.city_access_grants (user_id, city_id) where revoked_at is null;

alter table public.city_access_grants enable row level security;
revoke all on table public.city_access_grants from public, anon, authenticated, service_role;
-- A signed-in customer reads their OWN rows (the site shows which cities are open). Nobody writes through the API: rows change only
-- inside the functions below.
grant select on table public.city_access_grants to authenticated;
grant select on table public.city_access_grants to service_role;
drop policy if exists "Users can view their own city access" on public.city_access_grants;
create policy "Users can view their own city access"
on public.city_access_grants
for select
to authenticated
using (user_id = auth.uid());

create or replace function public.user_has_city_access(p_user_id uuid, p_city_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_user_id is not null and p_city_id is not null
    and exists (
      select 1 from public.city_access_grants g
      where g.user_id = p_user_id and g.city_id = p_city_id and g.revoked_at is null
    );
$$;

-- Makes the grants of ONE order match that order's state. Safe to call any number of times.
create or replace function public.sync_order_city_access(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
  v_cities text[];
  v_source text;
  v_city text;
  v_other uuid;
begin
  select * into v_order from public.orders where id = p_order_id;
  if not found or v_order.offer_terms is null then
    return;
  end if;

  if v_order.offer_terms = 'plan_city_v1' then
    v_cities := array[v_order.city_id];
    v_source := 'purchase';
  else
    v_cities := public.legacy_plan_offer_cities();
    v_source := 'legacy';
  end if;

  if v_order.status = 'paid' then
    -- The same buyer already paid for this city in another order: mark it (the refund worklist). Access is not affected.
    if v_order.offer_terms = 'plan_city_v1' and v_order.duplicate_of is null then
      select o.id into v_other
      from public.orders o
      where o.id <> v_order.id
        and o.offer_terms = 'plan_city_v1'
        and o.city_id = v_order.city_id
        and o.status = 'paid'
        and coalesce(o.paid_at, o.created_at) <= coalesce(v_order.paid_at, v_order.created_at)
        and (
          o.buyer_key = v_order.buyer_key
          or (v_order.user_id is not null and o.user_id = v_order.user_id)
        )
      order by coalesce(o.paid_at, o.created_at), o.id
      limit 1;
      if v_other is not null then
        update public.orders set duplicate_of = v_other where id = v_order.id;
      end if;
    end if;

    if v_order.user_id is not null then
      foreach v_city in array v_cities loop
        insert into public.city_access_grants as g (user_id, city_id, source, order_id)
        values (v_order.user_id, v_city, v_source, v_order.id)
        on conflict (order_id, city_id) where order_id is not null
        do update set revoked_at = null, revoked_reason = null
        where g.revoked_reason = 'order_not_paid';
      end loop;
    end if;
  else
    update public.city_access_grants
    set revoked_at = now(), revoked_reason = 'order_not_paid'
    where order_id = v_order.id and revoked_at is null;
  end if;
end;
$$;

create or replace function public.orders_sync_city_access()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.sync_order_city_access(new.id);
  return null;
end;
$$;

drop trigger if exists orders_sync_city_access on public.orders;
create trigger orders_sync_city_access
after insert or update of status, user_id on public.orders
for each row
execute function public.orders_sync_city_access();

-- Given by the owner (support, a gift). Independent of any order: a refund of an order never touches it.
create or replace function public.grant_city_access_manually(p_user_id uuid, p_city_id text, p_note text default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_user_id is null or p_city_id is null or p_city_id !~ '^[a-z][a-z0-9-]{1,39}$' then
    return false;
  end if;
  insert into public.city_access_grants as g (user_id, city_id, source, note)
  values (p_user_id, p_city_id, 'manual', left(p_note, 300))
  on conflict (user_id, city_id, source) where order_id is null
  do update set revoked_at = null, revoked_reason = null, note = coalesce(excluded.note, g.note), granted_at = now();
  return true;
end;
$$;

create or replace function public.revoke_manual_city_access(p_user_id uuid, p_city_id text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_changed integer;
begin
  update public.city_access_grants
  set revoked_at = now(), revoked_reason = 'manual'
  where user_id = p_user_id and city_id = p_city_id and source = 'manual' and order_id is null and revoked_at is null;
  get diagnostics v_changed = row_count;
  return v_changed > 0;
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- 4. Payment sessions and the log of payment notifications (provider-neutral)
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- One payment page per order, kept so a second attempt for the same city gets the SAME page instead of a second one. Allpay allows one
-- successful payment per payment page, so one order can be charged once.
create table if not exists public.payment_sessions (
  order_id uuid primary key references public.orders (id) on delete cascade,
  provider text not null check (char_length(provider) between 1 and 40),
  payment_url text not null check (char_length(payment_url) between 1 and 2000),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
alter table public.payment_sessions enable row level security;
revoke all on table public.payment_sessions from public, anon, authenticated, service_role;

-- Append-only: what each verified provider notification did. No personal data.
create table if not exists public.payment_events (
  id bigint generated always as identity primary key,
  order_id uuid references public.orders (id) on delete cascade,
  provider text not null check (char_length(provider) between 1 and 40),
  -- The provider's own id of the money movement, when it sends one (Allpay does not; kept for another provider).
  provider_ref text check (provider_ref is null or char_length(provider_ref) <= 200),
  kind text not null check (kind in ('payment', 'chargeback', 'chargeback_revert', 'refund')),
  amount numeric,
  outcome text not null check (outcome in (
    'paid', 'late_paid', 'redelivery', 'amount_mismatch', 'currency_mismatch', 'order_not_found',
    'refunded', 'partial_no_change', 'restored', 'no_change'
  )),
  received_at timestamptz not null default now()
);
create index if not exists payment_events_order_idx on public.payment_events (order_id);

-- The test-only "mock" payment provider (a payment page with buttons, for Preview testing) is refused by the DATABASE unless this
-- database says it is a test database: commerce_flags.mock_payments = 'allowed'. No migration writes that row -- only the Preview setup
-- file does -- so in production a "mock" payment can never mark an order paid, whatever the site's settings say.
create or replace function public.assert_payment_provider_allowed(p_provider text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if lower(coalesce(p_provider, '')) = 'mock'
     and not exists (select 1 from public.commerce_flags where name = 'mock_payments' and value = 'allowed') then
    raise exception 'the mock payment provider is not enabled in this database';
  end if;
end;
$$;

-- Has the payment page of this order passed its own end time? (The provider decides how long a page lives; the site stores that time.)
create or replace function public.payment_session_expired(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.payment_sessions s where s.order_id = p_order_id and s.expires_at < now());
$$;
create unique index if not exists payment_events_provider_ref_key on public.payment_events (provider, provider_ref) where provider_ref is not null and kind = 'payment';
alter table public.payment_events enable row level security;
revoke all on table public.payment_events from public, anon, authenticated, service_role;

-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- 5. Starting a per-city checkout
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- The ONE entry point for buying a city. Everything is decided here, under a lock per buyer and city, so two requests at the same moment
-- cannot both get a new payment page.
--
--   state            meaning                                                                      order_id / payment_url
--   created          a new pending order (with its stored answers) exists; open a payment page    order / null
--   reuse            the buyer already has an open payment page for this city and these answers   order / the same page
--   in_progress      another request is opening the payment page right now                        order / null
--   already_owned    signed-in buyer who already has this city: never charged again               null
--   claimable        a PAID purchase of this city is waiting under this buyer's own email         null
--   sign_in_required a guest must sign in to continue with this email (never says why)            null
--   ok               p_dry_run only: nothing blocks a checkout                                    null
--
-- Guests: nothing about ownership is revealed. "sign_in_required" is returned both when the email belongs to an account and when a
-- paid purchase of this city is waiting under it; the wording on the site is the same and names neither.
create or replace function public.create_city_plan_order(
  p_user_id uuid,
  p_city_id text,
  p_answers jsonb,
  p_claim_token_hash text default null,
  p_guest_email text default null,
  p_account_email text default null,
  p_dry_run boolean default false,
  p_reuse_minutes integer default 15
)
returns table (state text, order_id uuid, payment_url text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_account_email text;
  v_buyer_key text;
  v_open record;
  v_order public.orders;
begin
  if p_city_id is null or p_city_id !~ '^[a-z][a-z0-9-]{1,39}$' then
    raise exception 'create_city_plan_order: invalid city';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    raise exception 'create_city_plan_order: answers must be a JSON object';
  end if;

  if p_user_id is not null then
    v_buyer_key := 'u:' || p_user_id::text;
    v_account_email := nullif(lower(trim(coalesce(p_account_email, ''))), '');
  else
    v_email := nullif(lower(left(trim(coalesce(p_guest_email, '')), 254)), '');
    if v_email is null then
      raise exception 'create_city_plan_order: a guest checkout requires an email';
    end if;
    v_buyer_key := 'e:' || v_email;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_buyer_key || '|' || p_city_id, 0));

  if p_user_id is not null then
    if public.user_has_city_access(p_user_id, p_city_id) then
      return query select 'already_owned'::text, null::uuid, null::text;
      return;
    end if;
    -- The caller passes the account email only when it is CONFIRMED: a paid guest purchase of this city under it is theirs to attach.
    if v_account_email is not null and exists (
      select 1 from public.orders o
      where o.offer_terms = 'plan_city_v1' and o.city_id = p_city_id and o.status = 'paid'
        and o.user_id is null and o.buyer_key = 'e:' || v_account_email
    ) then
      return query select 'claimable'::text, null::uuid, null::text;
      return;
    end if;
  else
    if exists (select 1 from auth.users u where lower(u.email) = v_email)
       or exists (
         select 1 from public.orders o
         where o.offer_terms = 'plan_city_v1' and o.city_id = p_city_id and o.status = 'paid' and o.buyer_key = v_buyer_key
       ) then
      return query select 'sign_in_required'::text, null::uuid, null::text;
      return;
    end if;
  end if;

  if p_dry_run then
    return query select 'ok'::text, null::uuid, null::text;
    return;
  end if;

  select o.id, o.created_at, s.payment_url, s.expires_at, r.answers
    into v_open
  from public.orders o
  left join public.payment_sessions s on s.order_id = o.id
  left join public.personalized_plan_requests r on r.order_id = o.id
  where o.buyer_key = v_buyer_key and o.city_id = p_city_id and o.status = 'pending' and o.offer_terms = 'plan_city_v1'
  for update of o;

  if found then
    if v_open.answers = p_answers and v_open.payment_url is not null and v_open.expires_at > now()
       and v_open.created_at > now() - make_interval(mins => greatest(p_reuse_minutes, 0)) then
      return query select 'reuse'::text, v_open.id, v_open.payment_url;
      return;
    end if;
    if v_open.answers = p_answers and v_open.payment_url is null and v_open.created_at > now() - interval '20 seconds' then
      return query select 'in_progress'::text, v_open.id, null::text;
      return;
    end if;
    -- Different answers, an expired page, or a page that never opened: this checkout is replaced. If its page is still paid later, the
    -- payment is accepted (settle_paid_order).
    update public.orders set status = 'cancelled', superseded_at = now() where id = v_open.id;
  end if;

  v_order := public.create_pending_order(p_user_id, array['travel-smarter-personalized-plan'], p_claim_token_hash, p_guest_email);
  update public.orders
  set city_id = p_city_id, offer_terms = 'plan_city_v1', buyer_key = v_buyer_key
  where id = v_order.id;
  insert into public.personalized_plan_requests (order_id, destination_id, answers)
  values (v_order.id, p_city_id, p_answers);

  -- From the first per-city checkout on, the earlier "every city" offer can no longer be sold (see section 2).
  update public.commerce_flags set value = 'closed', updated_at = now() where name = 'plan_all_cities_offer' and value <> 'closed';

  return query select 'created'::text, v_order.id, null::text;
end;
$$;

-- Stores the payment page of an order. The FIRST page wins: an order never has two.
create or replace function public.record_payment_session(p_order_id uuid, p_provider text, p_payment_url text, p_expires_at timestamptz)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text;
begin
  if p_order_id is null or p_provider is null or p_payment_url is null or p_expires_at is null then
    return null;
  end if;
  perform public.assert_payment_provider_allowed(p_provider);
  insert into public.payment_sessions (order_id, provider, payment_url, expires_at)
  values (p_order_id, p_provider, p_payment_url, p_expires_at)
  on conflict (order_id) do nothing;
  select s.payment_url into v_url from public.payment_sessions s where s.order_id = p_order_id;
  return v_url;
end;
$$;

-- The buyer came back without paying, or the payment page could not be opened: the next attempt starts a fresh checkout at once.
create or replace function public.release_city_checkout(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_changed integer;
begin
  update public.orders
  set status = 'cancelled', superseded_at = now()
  where id = p_order_id and status = 'pending' and offer_terms = 'plan_city_v1';
  get diagnostics v_changed = row_count;
  return v_changed = 1;
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- 6. Applying a verified "paid" notification (any provider)
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- Returns: paid | duplicate | order_not_found | amount_mismatch | currency_mismatch.
--   - An order that is pending is paid. So is one that was replaced by a newer checkout (or otherwise not completed): the customer WAS
--     charged, so the purchase is honoured; if they had already paid for the same city, the order is marked duplicate_of for a refund.
--   - A second notification for a paid order is the same payment delivered again (Allpay: one successful payment per payment page).
--   - A notification for a refunded order is an old delivery: nothing changes, access is not given back.
create or replace function public.settle_paid_order(
  p_order_id uuid,
  p_amount numeric,
  p_currency text,
  p_provider text,
  p_provider_ref text default null,
  p_claim_window_days integer default 30
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
  v_late boolean;
begin
  if p_order_id is null or p_provider is null then
    return 'order_not_found';
  end if;
  perform public.assert_payment_provider_allowed(p_provider);
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    insert into public.payment_events (order_id, provider, provider_ref, kind, amount, outcome)
    values (null, p_provider, null, 'payment', p_amount, 'order_not_found');
    return 'order_not_found';
  end if;

  if p_provider_ref is not null and exists (
    select 1 from public.payment_events e where e.provider = p_provider and e.provider_ref = p_provider_ref and e.kind = 'payment'
  ) then
    return 'duplicate';
  end if;

  if v_order.status in ('paid', 'refunded') then
    insert into public.payment_events (order_id, provider, kind, amount, outcome) values (v_order.id, p_provider, 'payment', p_amount, 'redelivery');
    if v_order.status = 'paid' then
      perform public.sync_order_city_access(v_order.id);
    end if;
    return 'duplicate';
  end if;

  if nullif(trim(coalesce(p_currency, '')), '') is not null and upper(trim(p_currency)) <> upper(coalesce(v_order.currency, 'ILS')) then
    insert into public.payment_events (order_id, provider, kind, amount, outcome) values (v_order.id, p_provider, 'payment', p_amount, 'currency_mismatch');
    return 'currency_mismatch';
  end if;
  if p_amount is null or abs(p_amount - v_order.total_ils) >= 0.01 then
    insert into public.payment_events (order_id, provider, kind, amount, outcome) values (v_order.id, p_provider, 'payment', p_amount, 'amount_mismatch');
    return 'amount_mismatch';
  end if;

  v_late := v_order.status <> 'pending';
  update public.orders
  set status = 'paid',
      provider = p_provider,
      provider_order_id = coalesce(provider_order_id, id::text),
      paid_at = now(),
      claim_expires_at = case when user_id is null then now() + make_interval(days => greatest(p_claim_window_days, 1)) else claim_expires_at end
  where id = v_order.id;

  insert into public.payment_events (order_id, provider, provider_ref, kind, amount, outcome)
  values (v_order.id, p_provider, p_provider_ref, 'payment', p_amount, case when v_late then 'late_paid' else 'paid' end);
  return 'paid';
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- 7. Refunds and chargebacks
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- A FULL refund of one order. Only that order's grants are revoked (by the trigger); another paid order, a manual grant or another city
-- is untouched. No plan, request or account data is deleted. Returns refunded | not_paid | not_found.
-- Allpay sends no notification for a refund the owner issues, so the owner calls this after refunding there.
create or replace function public.mark_order_refunded(p_order_id uuid, p_note text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  select status into v_status from public.orders where id = p_order_id for update;
  if not found then
    return 'not_found';
  end if;
  if v_status <> 'paid' then
    return 'not_paid';
  end if;
  update public.orders set status = 'refunded', refunded_at = now(), refund_note = left(p_note, 300) where id = p_order_id;
  insert into public.payment_events (order_id, provider, kind, outcome) values (p_order_id, 'manual', 'refund', 'refunded');
  return 'refunded';
end;
$$;

-- Undo of the above (a refund recorded by mistake, or a chargeback the bank reverted). Returns restored | not_refunded | not_found.
create or replace function public.undo_order_refund(p_order_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  select status into v_status from public.orders where id = p_order_id for update;
  if not found then
    return 'not_found';
  end if;
  if v_status <> 'refunded' then
    return 'not_refunded';
  end if;
  update public.orders set status = 'paid', refunded_at = null where id = p_order_id;
  insert into public.payment_events (order_id, provider, kind, outcome) values (p_order_id, 'manual', 'refund', 'restored');
  return 'restored';
end;
$$;

-- A chargeback notification from the provider. p_order_state is the state of the ORDER after the event, in this site's own neutral codes
-- (the provider's webhook code translates its values to them; Allpay's happen to be the same):
-- 3 = fully taken back, 4 = partly, 1 = nothing taken back. Only a FULL reversal removes access (owner decision).
create or replace function public.record_provider_reversal(p_order_id uuid, p_provider text, p_kind text, p_order_state integer, p_amount numeric default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_outcome text := 'no_change';
begin
  if p_kind not in ('chargeback', 'chargeback_revert') then
    return 'no_change';
  end if;
  perform public.assert_payment_provider_allowed(p_provider);
  select status into v_status from public.orders where id = p_order_id for update;
  if not found then
    insert into public.payment_events (order_id, provider, kind, amount, outcome) values (null, p_provider, p_kind, p_amount, 'order_not_found');
    return 'order_not_found';
  end if;
  if p_order_state = 3 and v_status = 'paid' then
    update public.orders set status = 'refunded', refunded_at = now(), refund_note = 'chargeback' where id = p_order_id;
    v_outcome := 'refunded';
  elsif p_order_state = 1 and v_status = 'refunded' and p_kind = 'chargeback_revert' then
    update public.orders set status = 'paid', refunded_at = null where id = p_order_id;
    v_outcome := 'restored';
  elsif p_order_state = 4 then
    v_outcome := 'partial_no_change';
  end if;
  insert into public.payment_events (order_id, provider, kind, amount, outcome) values (p_order_id, p_provider, p_kind, p_amount, v_outcome);
  return v_outcome;
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- 8. Plans: access by city, 30 saved plans per city
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- May this customer read and change this saved plan? Their own plan, and: the plan's city is accessible to them, OR the plan was built
-- from a complimentary (demo) request of theirs. Plans of the older planner (another product_slug) are not part of this model.
create or replace function public.user_can_use_saved_plan(p_user_id uuid, p_plan_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.smart_planner_saved_plans s
    where s.id = p_plan_id
      and s.user_id = p_user_id
      and (
        s.product_slug <> 'barcelona-smart-planner-v2'
        or public.user_has_city_access(p_user_id, s.destination_slug)
        or exists (
          select 1 from public.personalized_plan_requests r
          where r.id::text = s.preferences_json ->> 'personalizedPlanRequestId'
            and r.source = 'complimentary'
            and r.complimentary_user_id = p_user_id
        )
      )
  );
$$;

-- The same rule for row-level security, about the CURRENT session only (auth.uid()): it can never be asked about another customer.
create or replace function public.saved_plan_row_usable(p_product_slug text, p_destination text, p_preferences jsonb)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_product_slug <> 'barcelona-smart-planner-v2'
    or public.user_has_city_access(auth.uid(), p_destination)
    or exists (
      select 1 from public.personalized_plan_requests r
      where r.id::text = p_preferences ->> 'personalizedPlanRequestId'
        and r.source = 'complimentary'
        and r.complimentary_user_id = auth.uid()
    );
$$;

-- Reading a saved plan through the API: the customer's own row AND a city they can use. After a full refund the plan stays in the
-- database (nothing is deleted) but its content is no longer served.
do $$
declare
  p record;
begin
  for p in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'smart_planner_saved_plans' and cmd = 'SELECT'
  loop
    execute format('drop policy %I on public.smart_planner_saved_plans', p.policyname);
  end loop;
end
$$;
create policy "Users can view their own saved plans"
on public.smart_planner_saved_plans
for select
to authenticated
using (user_id = auth.uid() and public.saved_plan_row_usable(product_slug, destination_slug, preferences_json));

-- A customer can no longer INSERT a row of the personalized planner through the API (the server creates those, after its own checks).
-- The older planner's own rows are unaffected.
do $$
declare
  p record;
begin
  for p in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'smart_planner_saved_plans' and cmd = 'INSERT'
  loop
    execute format('drop policy %I on public.smart_planner_saved_plans', p.policyname);
  end loop;
end
$$;
create policy "Users can create their own saved plans"
on public.smart_planner_saved_plans
for insert
to authenticated
with check (user_id = auth.uid() and product_slug <> 'barcelona-smart-planner-v2');

-- The gate for creating (or regenerating in place) a plan in a city the customer can use.
-- Returns granted | denied | not_found | limit | in_progress. The cap is 30 saved plans PER CITY (owner decision 2026-12-13).
create or replace function public.begin_city_plan_generation(p_user_id uuid, p_city_id text, p_replace_plan_id uuid default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_city text;
  v_count integer;
  v_changed integer;
begin
  if p_user_id is null or p_city_id is null then
    return 'denied';
  end if;

  if p_replace_plan_id is not null then
    select destination_slug into v_city
    from public.smart_planner_saved_plans
    where id = p_replace_plan_id and user_id = p_user_id and product_slug = 'barcelona-smart-planner-v2';
    if not found or v_city <> p_city_id then
      return 'not_found';
    end if;
  end if;

  if not public.user_has_city_access(p_user_id, p_city_id) then
    return 'denied';
  end if;

  if p_replace_plan_id is null then
    select count(*) into v_count
    from public.smart_planner_saved_plans
    where user_id = p_user_id and product_slug = 'barcelona-smart-planner-v2' and destination_slug = p_city_id;
    if v_count >= 30 then
      return 'limit';
    end if;
  end if;

  insert into public.personalized_plan_generation_leases as l (user_id, started_at)
  values (p_user_id, now())
  on conflict (user_id) do update set started_at = excluded.started_at
  where l.started_at < now() - interval '3 minutes';
  get diagnostics v_changed = row_count;
  if v_changed = 0 then
    return 'in_progress';
  end if;
  return 'granted';
end;
$$;

-- Same function as before, plus: the plan must still be usable by its owner (its city accessible, or a complimentary plan).
create or replace function public.replace_owned_plan_content(p_plan_id uuid, p_user_id uuid, p_preferences jsonb, p_generated jsonb)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old jsonb;
  v_keep jsonb;
begin
  if p_plan_id is null or p_user_id is null or p_preferences is null or p_generated is null
     or jsonb_typeof(p_preferences) <> 'object' or jsonb_typeof(p_generated) <> 'object' then
    return false;
  end if;

  select preferences_json into v_old
  from public.smart_planner_saved_plans
  where id = p_plan_id and user_id = p_user_id and product_slug = 'barcelona-smart-planner-v2'
  for update;
  if not found then
    return false;
  end if;
  if not public.user_can_use_saved_plan(p_user_id, p_plan_id) then
    return false;
  end if;

  v_keep := jsonb_strip_nulls(jsonb_build_object(
    'personalizedPlanRequestId', v_old -> 'personalizedPlanRequestId',
    'planGeneration', v_old -> 'planGeneration'
  ));
  if v_keep = '{}'::jsonb then
    v_keep := jsonb_build_object('planGeneration', gen_random_uuid()::text);
  end if;

  update public.smart_planner_saved_plans
  set preferences_json = (p_preferences - 'personalizedPlanRequestId' - 'planGeneration') || v_keep,
      generated_plan_json = p_generated
  where id = p_plan_id and user_id = p_user_id;
  return true;
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- 9. The earlier offer's functions: kept for the deployed code and for any older build, hardened
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- "Owns the personalized planner" (every city) is now ONLY the earlier offer: an active legacy grant. A one-city buyer is never an
-- owner in this sense, so an older build of the site can never open every city to them.
create or replace function public.user_owns_personalized_plan(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_user_id is not null
    and exists (
      select 1 from public.city_access_grants g
      where g.user_id = p_user_id and g.source = 'legacy' and g.revoked_at is null
    );
$$;

-- The earlier offer's order function (same name and arguments). Its orders carry the earlier offer's terms, and it refuses to create
-- one once the offer is closed (after the first per-city checkout).
create or replace function public.create_personalized_plan_order(
  p_user_id uuid,
  p_destination_id text,
  p_answers jsonb,
  p_claim_token_hash text default null,
  p_guest_email text default null
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
begin
  if p_destination_id is null or p_destination_id !~ '^[a-z][a-z0-9-]{1,39}$' then
    raise exception 'create_personalized_plan_order: invalid destination';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    raise exception 'create_personalized_plan_order: answers must be a JSON object';
  end if;
  if coalesce((select value from public.commerce_flags where name = 'plan_all_cities_offer'), 'open') <> 'open' then
    raise exception 'create_personalized_plan_order: the earlier offer is closed; cities are bought one at a time (create_city_plan_order)';
  end if;

  v_order := public.create_pending_order(
    p_user_id,
    array['travel-smarter-personalized-plan'],
    p_claim_token_hash,
    p_guest_email
  );
  update public.orders set offer_terms = 'plan_all_cities_v1' where id = v_order.id returning * into v_order;

  insert into public.personalized_plan_requests (order_id, destination_id, answers)
  values (v_order.id, p_destination_id, p_answers);

  return v_order;
end;
$$;

-- The guest claim: unchanged, except that a PER-CITY order writes no entitlement row for the Personalized Plan product (access to its city
-- is city_access_grants, written by the orders trigger when the order gets its owner; an entitlement row would outlive a refund and would
-- read as "every city" to an older build). Orders of the earlier offer and every other product are granted exactly as before.
create or replace function public.claim_guest_order(p_token_hash text, p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid;
  v_offer text;
  v_row public.orders;
begin
  if p_user_id is null then
    raise exception 'claim_guest_order: p_user_id is required';
  end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return 'invalid';
  end if;

  update public.orders
  set user_id = p_user_id,
      claimed_at = now()
  where claim_token_hash = p_token_hash
    and user_id is null
    and status = 'paid'
    and (claim_expires_at is null or claim_expires_at > now())
  returning id, offer_terms into v_order_id, v_offer;

  if v_order_id is not null then
    insert into public.user_entitlements (user_id, product_id, source, payment_reference)
    select p_user_id, oi.product_id, 'allpay', v_order_id::text
    from public.order_items oi
    join public.products p on p.id = oi.product_id
    where oi.order_id = v_order_id
      and not (v_offer is not distinct from 'plan_city_v1' and p.slug = 'travel-smarter-personalized-plan')
    on conflict (user_id, product_id) do nothing;
    return 'claimed';
  end if;

  select * into v_row from public.orders where claim_token_hash = p_token_hash;
  if not found then
    return 'invalid';
  end if;
  if v_row.user_id = p_user_id then
    return 'already_yours';
  end if;
  if v_row.user_id is null and v_row.status = 'pending' then
    return 'not_paid_yet';
  end if;
  return 'invalid';
end;
$$;

-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- 10. Earlier buyers: their access, written as explicit rows
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- (a) Every paid, owned order of the earlier offer -> one legacy grant per city of that offer (legacy_plan_offer_cities).
do $$
declare
  o record;
begin
  for o in
    select id from public.orders where offer_terms is not null and status = 'paid' and user_id is not null order by coalesce(paid_at, created_at), id
  loop
    perform public.sync_order_city_access(o.id);
  end loop;
end
$$;

-- (b) An entitlement to the Personalized Plan with no paid order behind it (given by hand in an earlier model): the same cities, as a
--     grant that depends on no order.
insert into public.city_access_grants (user_id, city_id, source, note)
select ue.user_id, c.city_id, case when ue.source = 'manual' then 'manual' else 'legacy' end, 'entitlement from before per-city purchase'
from public.user_entitlements ue
join public.products p on p.id = ue.product_id and p.slug = 'travel-smarter-personalized-plan'
cross join unnest(public.legacy_plan_offer_cities()) as c(city_id)
where not exists (
  select 1 from public.city_access_grants g
  where g.user_id = ue.user_id and g.city_id = c.city_id and g.revoked_at is null
)
on conflict do nothing;

-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- 11. Private reporting: sales per city, and paid duplicates waiting for a refund
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
create or replace view reporting.sales_by_city with (security_invoker = true) as
select coalesce(o.city_id, '(earlier offer: every city)') as city,
       count(*) filter (where r.checkout_started)                                        as checkouts_started,
       count(*) filter (where r.is_paid)                                                 as paid_orders,
       coalesce(sum(r.total_ils) filter (where r.is_paid), 0)                            as revenue_ils,
       count(*) filter (where o.status = 'refunded')                                     as refunded_orders,
       round(100.0 * count(*) filter (where r.is_paid and r.checkout_started)
             / nullif(count(*) filter (where r.checkout_started), 0), 1)                 as checkout_to_paid_pct
from reporting.real_orders r
join public.orders o on o.id = r.order_id
where o.offer_terms is not null
group by coalesce(o.city_id, '(earlier offer: every city)')
order by revenue_ils desc, checkouts_started desc;

create or replace view reporting.duplicate_city_payments with (security_invoker = true) as
select o.id as order_id, o.city_id, o.paid_at, o.total_ils, o.duplicate_of as earlier_order_id,
       case when o.user_id is null then 'guest, not attached yet' else 'attached to an account' end as buyer
from public.orders o
where o.duplicate_of is not null and o.status = 'paid'
order by o.paid_at desc;

revoke all on all tables in schema reporting from public, anon, authenticated, service_role;

-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- 12. Who may call what
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.user_has_city_access(uuid, text)',
    'public.sync_order_city_access(uuid)',
    'public.orders_sync_city_access()',
    'public.grant_city_access_manually(uuid, text, text)',
    'public.revoke_manual_city_access(uuid, text)',
    'public.create_city_plan_order(uuid, text, jsonb, text, text, text, boolean, integer)',
    'public.record_payment_session(uuid, text, text, timestamptz)',
    'public.payment_session_expired(uuid)',
    'public.release_city_checkout(uuid)',
    'public.settle_paid_order(uuid, numeric, text, text, text, integer)',
    'public.mark_order_refunded(uuid, text)',
    'public.undo_order_refund(uuid)',
    'public.record_provider_reversal(uuid, text, text, integer, numeric)',
    'public.user_can_use_saved_plan(uuid, uuid)',
    'public.begin_city_plan_generation(uuid, text, uuid)',
    'public.replace_owned_plan_content(uuid, uuid, jsonb, jsonb)',
    'public.user_owns_personalized_plan(uuid)',
    'public.create_personalized_plan_order(uuid, text, jsonb, text, text)',
    'public.claim_guest_order(text, uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end
$$;

-- The row-level-security helper is the one function a signed-in session runs itself (inside the policy). It answers only about that
-- session (auth.uid()).
revoke all on function public.saved_plan_row_usable(text, text, jsonb) from public, anon;
grant execute on function public.saved_plan_row_usable(text, text, jsonb) to authenticated, service_role;
revoke all on function public.assert_payment_provider_allowed(text) from public, anon, authenticated, service_role;
revoke all on function public.legacy_plan_offer_cities() from public, anon, authenticated;
grant execute on function public.legacy_plan_offer_cities() to service_role;

notify pgrst, 'reload schema';
