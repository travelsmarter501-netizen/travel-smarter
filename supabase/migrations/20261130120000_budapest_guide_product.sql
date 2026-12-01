-- Budapest guide: included with a Personalized Plan bought for Budapest, never sold on its own (owner decision 2026-11-29).
-- Same model as the Prague guide (20261129120000_prague_guide_product.sql), whose grant-record table it reuses.
--
-- WHERE TO APPLY: the PRODUCTION Supabase project is  glxdwkcsngpvlmdkiklr  (the project the live site travelsmarters.com is built
-- with; checked 2026-11-29 from the deployed site's own bundle and a signed-in session). Before running this file, check that the SQL
-- editor URL is  supabase.com/dashboard/project/glxdwkcsngpvlmdkiklr/...  -- any other project ref is NOT production.
--
-- REQUIRES the Prague guide migration (20261129120000) first: it created public.included_guide_grants. This file stops with a clear
-- error, changing nothing, if that table is missing.
--
-- WHAT THIS MIGRATION DOES
--   1. Adds the product row 'budapest-guide' ("Budapest Travel Guide") with price_ils NULL and active = true.
--        * active: hasProductAccess / getUserEntitlements only count entitlements of ACTIVE products.
--        * price NULL: the product can never become an order line (order_items.price_ils_at_purchase is NOT NULL, copied from
--          products.price_ils by create_pending_order), so any order naming it fails and rolls back. The website refuses it before that
--          (catalog.ts INCLUDED_ONLY_PRODUCT_SLUGS, orders.ts) and it is not in the storefront cart map.
--   2. Adds public.backfill_budapest_guide() (service_role only) and runs it once. It grants the guide to every paid Budapest purchase
--      that has no grant record yet, exactly like backfill_prague_guide():
--        * eligible order: PAID (orders.status = 'paid') and OWNED (orders.user_id is not null) containing the Personalized Plan, whose
--          personalized_plan_requests.destination_id = 'budapest' (the destination it was bought for, immutable). Pending / failed /
--          cancelled / REFUNDED orders, unclaimed guest orders (they get the guide through the website when claimed), complimentary
--          requests and other cities never qualify;
--        * the order has no grant record for 'budapest-guide' yet. The rule is PER ORDER: an order that granted the guide once never grants
--          it again (so removing the access on purpose is final for that order), while a NEW eligible paid order of the same buyer, which
--          has no record, does grant it;
--        * it writes the same entitlement the website writes ((user_id, product_id) upsert-ignore, source 'allpay', payment_reference = the
--          buyer's earliest such order) plus one grant record per eligible order (source 'backfill'). Existing rows are left as they are.
--
-- DEPLOY ORDER (production project glxdwkcsngpvlmdkiklr only)
--   1. apply this migration;   2. deploy the code;   3. run  select public.backfill_budapest_guide();  (repairs Budapest purchases
--   fulfilled by the old code between steps 1 and 2; returns how many it granted)   4. the read-only check at the bottom (expected 0).
--   If the code is live BEFORE step 1, a Budapest purchase's guide grant fails (no product row): the webhook answers 500 so Allpay retries
--   (the plan access itself is granted before the guide), and step 3 repairs anything left over.
--
-- NOTHING ELSE: no price, order, order_items, existing entitlement, existing function, policy, trigger or grant is changed.

-- ── 0. the grant-record table must exist (Prague guide migration) ─────────────────────────────────────────────────────────────────
do $$
begin
  if to_regclass('public.included_guide_grants') is null then
    raise exception 'public.included_guide_grants is missing: apply 20261129120000_prague_guide_product.sql first; nothing changed';
  end if;
end
$$;

-- ── 1. the product (never sellable: no price) ───────────────────────────────────────────────────────────────────────────────────
do $$
declare
  v_price numeric;
begin
  insert into public.products (slug, name, price_ils, active)
  values ('budapest-guide', 'Budapest Travel Guide', null, true)
  on conflict (slug) do nothing;

  select price_ils into v_price from public.products where slug = 'budapest-guide';
  if v_price is not null then
    raise exception 'budapest-guide exists with a price (%): it must never be sellable on its own; nothing changed', v_price;
  end if;
end
$$;

-- ── 2. the backfill / repair ─────────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.backfill_budapest_guide()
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
  select id, price_ils into v_product_id, v_price from public.products where slug = 'budapest-guide';
  if v_product_id is null then
    raise exception 'backfill_budapest_guide: the budapest-guide product row is missing';
  end if;
  if v_price is not null then
    raise exception 'backfill_budapest_guide: budapest-guide has a price (%): nothing changed', v_price;
  end if;

  with eligible as (
    select o.id as order_id, o.user_id, coalesce(o.claimed_at, o.paid_at, o.created_at) as owned_at
    from public.orders o
    join public.personalized_plan_requests r on r.order_id = o.id
    where o.status = 'paid'
      and o.user_id is not null
      and r.destination_id = 'budapest'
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

  raise notice 'backfill_budapest_guide: % entitlement(s) granted, % order(s) recorded', v_granted, v_recorded;
  return v_granted;
end;
$$;

revoke all on function public.backfill_budapest_guide() from public;
revoke all on function public.backfill_budapest_guide() from anon;
revoke all on function public.backfill_budapest_guide() from authenticated;
grant execute on function public.backfill_budapest_guide() to service_role;

select public.backfill_budapest_guide();

-- Verification (read-only), after applying -- in project glxdwkcsngpvlmdkiklr:
--   select slug, name, price_ils, active from public.products where slug = 'budapest-guide';          -- one row, price NULL, active
--   select to_regprocedure('public.backfill_budapest_guide()');                                       -- not NULL
-- Paid, owned Budapest purchases with no grant record (expected 0 after step 3):
--   select count(*) from public.orders o
--   join public.personalized_plan_requests r on r.order_id = o.id
--   join public.products bg on bg.slug = 'budapest-guide'
--   where o.status = 'paid' and o.user_id is not null and r.destination_id = 'budapest'
--     and not exists (select 1 from public.included_guide_grants g where g.order_id = o.id and g.product_id = bg.id);
