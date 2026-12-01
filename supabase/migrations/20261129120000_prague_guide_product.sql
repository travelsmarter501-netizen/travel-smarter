-- Prague guide: included with a Personalized Plan bought for Prague, never sold on its own (owner decision 2026-11-29).
--
-- WHAT THIS MIGRATION DOES
--   1. Adds the product row 'prague-guide' ("Prague Travel Guide") with price_ils NULL and active = true.
--        * active: hasProductAccess / getUserEntitlements only count entitlements of ACTIVE products.
--        * price NULL: the product can never become an order line. create_pending_order copies products.price_ils into
--          order_items.price_ils_at_purchase, which is NOT NULL, so any order naming 'prague-guide' fails and the whole order rolls back
--          (tested locally, see docs/prague/guide-2026-11-29/access/). The website refuses it before that (catalog.ts
--          INCLUDED_ONLY_PRODUCT_SLUGS, orders.ts) and it is not in the storefront cart map.
--   2. Adds public.included_guide_grants: ONE row per (order, guide) the moment that order's included guide was granted -- by the
--      backfill below or by the website (app/lib/commerce/bundles.ts recordBundledGuideEntitlement). It is the memory that tells
--      "never granted yet" from "granted and then removed on purpose": a recorded (order, guide) is never granted again by anything, so
--      deleting a user_entitlements row is final FOR THE ORDERS THAT GRANTED IT. A new eligible paid order (no record) grants the guide
--      even if an older order's access was removed: the rule is per order, never a block on the account. service_role only.
--   3. Adds public.backfill_prague_guide() (service_role only) and runs it once. It grants the guide to every paid Prague purchase that
--      has no grant record yet:
--        * eligible order: PAID (orders.status = 'paid') and OWNED (orders.user_id is not null) -- the purchase-eligibility rule used by
--          user_owns_personalized_plan (20261018120000) and claim_guest_order (20260910120000) -- containing the Personalized Plan, whose
--          personalized_plan_requests.destination_id = 'prague' (the destination it was bought for, immutable). So pending / failed /
--          cancelled / REFUNDED orders, unclaimed guest orders (user_id NULL: they get the guide through the website when claimed),
--          complimentary requests and Barcelona / Budapest / other orders never qualify;
--        * the order has no grant record for 'prague-guide' yet (an order whose guide was granted and then removed keeps its record,
--          so the repair never gives that access back; another eligible order of the same buyer without a record does grant it);
--        * it writes the same entitlement the website writes ((user_id, product_id) upsert-ignore, source 'allpay', payment_reference =
--          the buyer's earliest such order) plus one grant record per eligible order (source 'backfill'). Existing rows are left as they are.
--
-- RUNNING IT AGAIN -- and the gap between this migration and the code deploy
--   The function only ever acts on orders WITHOUT a grant record, so running it again (or re-applying this whole file) never duplicates a
--   row and never re-grants a removed access, and it DOES repair what nobody granted: Prague purchases fulfilled by the OLD code after this
--   migration and before the new code is live (the old code grants no Prague guide and writes no record). Deploy order:
--     1. apply this migration;   2. deploy the code;   3. run  select public.backfill_prague_guide();  (returns how many it granted)
--   then the read-only check at the bottom (expected 0). If the code is live BEFORE step 1, its Prague grants fail (no product / record
--   table): the webhook answers 500 so Allpay retries, and step 3 repairs anything left over.
--
-- NOTHING ELSE: no price, order, order_items, existing entitlement, existing function, policy, trigger or grant is changed.

-- ── 1. the grant record ─────────────────────────────────────────────────────────────────────────────────────────────────────────
create table if not exists public.included_guide_grants (
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null check (source in ('backfill', 'purchase')),
  granted_at timestamptz not null default now(),
  primary key (order_id, product_id)
);

create index if not exists included_guide_grants_user_product_idx on public.included_guide_grants (user_id, product_id);

alter table public.included_guide_grants enable row level security;
revoke all on table public.included_guide_grants from public;
revoke all on table public.included_guide_grants from anon;
revoke all on table public.included_guide_grants from authenticated;
grant select, insert on table public.included_guide_grants to service_role;

-- ── 2. the product (never sellable: no price) ───────────────────────────────────────────────────────────────────────────────────
do $$
declare
  v_price numeric;
begin
  insert into public.products (slug, name, price_ils, active)
  values ('prague-guide', 'Prague Travel Guide', null, true)
  on conflict (slug) do nothing;

  select price_ils into v_price from public.products where slug = 'prague-guide';
  if v_price is not null then
    raise exception 'prague-guide exists with a price (%): it must never be sellable on its own; nothing changed', v_price;
  end if;
end
$$;

-- ── 3. the backfill / repair ─────────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.backfill_prague_guide()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_product_id uuid;
  v_price numeric;
  v_granted integer;
  v_recorded integer;
begin
  select id, price_ils into v_product_id, v_price from public.products where slug = 'prague-guide';
  if v_product_id is null then
    raise exception 'backfill_prague_guide: the prague-guide product row is missing';
  end if;
  if v_price is not null then
    raise exception 'backfill_prague_guide: prague-guide has a price (%): nothing changed', v_price;
  end if;

  with eligible as (
    select o.id as order_id, o.user_id, coalesce(o.claimed_at, o.paid_at, o.created_at) as owned_at
    from public.orders o
    join public.personalized_plan_requests r on r.order_id = o.id
    where o.status = 'paid'
      and o.user_id is not null
      and r.destination_id = 'prague'
      and exists (
        select 1
        from public.order_items oi
        join public.products p on p.id = oi.product_id
        where oi.order_id = o.id and p.slug = 'travel-smarter-personalized-plan'
      )
      -- this order's guide was never granted (per ORDER: an order that granted it once never grants it again)
      and not exists (
        select 1 from public.included_guide_grants g where g.order_id = o.id and g.product_id = v_product_id
      )
  ),
  granted as (
    insert into public.user_entitlements (user_id, product_id, source, payment_reference)
    select distinct on (e.user_id) e.user_id, v_product_id, 'allpay', e.order_id::text
    from eligible e
    order by e.user_id, e.owned_at asc, e.order_id
    on conflict (user_id, product_id) do nothing
    returning 1
  ),
  recorded as (
    insert into public.included_guide_grants (order_id, product_id, user_id, source)
    select e.order_id, v_product_id, e.user_id, 'backfill'
    from eligible e
    on conflict (order_id, product_id) do nothing
    returning 1
  )
  select (select count(*) from granted), (select count(*) from recorded) into v_granted, v_recorded;

  raise notice 'backfill_prague_guide: % entitlement(s) granted, % order(s) recorded', v_granted, v_recorded;
  return v_granted;
end;
$$;

revoke all on function public.backfill_prague_guide() from public;
revoke all on function public.backfill_prague_guide() from anon;
revoke all on function public.backfill_prague_guide() from authenticated;
grant execute on function public.backfill_prague_guide() to service_role;

select public.backfill_prague_guide();

-- Verification (read-only), after applying:
--   select slug, name, price_ils, active from public.products where slug = 'prague-guide';            -- one row, price NULL, active
--   select source, count(*) from public.included_guide_grants group by source;
-- Paid, owned Prague purchases with no grant record (expected 0 after step 3):
--   select count(*) from public.orders o
--   join public.personalized_plan_requests r on r.order_id = o.id
--   join public.products pg on pg.slug = 'prague-guide'
--   where o.status = 'paid' and o.user_id is not null and r.destination_id = 'prague'
--     and not exists (select 1 from public.included_guide_grants g where g.order_id = o.id and g.product_id = pg.id);
