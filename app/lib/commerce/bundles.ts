import "server-only";
import { createServiceRoleClient } from "../../../utils/supabase/service-role";
import { GUIDE_BUNDLE_PRODUCT_SLUGS } from "../entitlements";
import { PRODUCT_SLUGS } from "./catalog";
import { includedGuideSlugForDestination } from "../planner/personalizedPlanAnswers";

type ServiceRole = ReturnType<typeof createServiceRoleClient>;

type ItemRow = { products: { slug: string } | { slug: string }[] | null };
/** orders.offer_terms of a per-city purchase (migration 20261213180000). */
const CITY_OFFER_TERMS = "plan_city_v1";

/**
 * Records the guide entitlement a purchase INCLUDES (never a charged line), so the guide appears as one of the buyer's purchases.
 *
 *   - The 3-day and 5-day Barcelona Ready Plans are sold as "+ Barcelona Guide": they grant "barcelona-guide" (unchanged; access was
 *     already covered by hasProductAccess accepting a bundle product, this records the row).
 *   - A Personalized Plan order of the EARLIER offer (before per-city purchase) includes a guide by DESTINATION, the one the plan was bought for (personalized_plan_requests.destination_id,
 *     validated against the server's allow-list when the order was created and immutable afterwards): Barcelona -> "barcelona-guide",
 *     Prague -> "prague-guide", Budapest -> "budapest-guide", any other destination -> none. See DESTINATION_INCLUDED_GUIDE_SLUG. An order
 *     can never grant another city's guide: the slug comes only from that order's own destination.
 *
 * It is called from the three places entitlements are created from a paid order, so a signed-in purchase and a claimed guest purchase end
 * with the identical set:
 *   - the verified payment notification (fulfillPaidOrder.ts), for an order that already has an owner;
 *   - the guest claim (claim-purchase/actions.ts), for the order the authenticated user just claimed (or re-opened);
 *   - the verified-email recovery (recoverGuestPurchases.ts), for each order it just claimed, and its retry pass for claimed orders whose
 *     guide was never recorded (retryIncludedGuidesForClaimedOrders below).
 *
 * Rules: it grants only for an order that is PAID and OWNED by `userId` -- re-checked here from the order row itself, so a refunded (or
 * otherwise no longer paid) order re-opened through the claim page grants nothing. Each guide is granted at most ONCE per order: the grant
 * is recorded in public.included_guide_grants (order, guide), and a recorded guide is never granted again BY THAT ORDER, so deleting the
 * entitlement on purpose is final for the orders that already granted it; a NEW eligible paid order (no record) grants it again. The rows are inserted with the same (user_id, product_id) upsert-ignore the other entitlements use (source 'purchase'; rows written before 2026-12-16 say 'allpay',
 * payment_reference = order id), so a pre-existing guide entitlement (e.g. an earlier direct purchase) is harmless. No price, order total or
 * order_items row is touched.
 *
 * Returns false on any database error -- including a guide product row that does not exist yet -- so the caller can retry (the webhook then
 * answers 500 and the provider redelivers; the redelivery goes through the idempotent "already paid" path and calls this again). Returns true when
 * there is nothing to grant.
 */
export async function recordBundledGuideEntitlement(serviceRole: ServiceRole, params: { userId: string; orderId: string }): Promise<boolean> {
  const { data: order, error: orderError } = await serviceRole
    .from("orders")
    .select("id, user_id, status, offer_terms")
    .eq("id", params.orderId)
    .maybeSingle<{ id: string; user_id: string | null; status: string; offer_terms: string | null }>();
  if (orderError) return false;
  if (!order || order.user_id !== params.userId || order.status !== "paid") return true;
  // Per-city purchase (2026-12-13): the city's guide comes with the city grant (city_access_grants), which a refund removes. Writing an
  // entitlement row for it would outlive the refund, so a per-city order records none.
  const isCityOrder = order.offer_terms === CITY_OFFER_TERMS;

  const { data: items, error: itemsError } = await serviceRole
    .from("order_items")
    .select("products(slug)")
    .eq("order_id", params.orderId)
    .returns<ItemRow[]>();

  if (itemsError || !items) return false;

  const slugs = itemSlugs(items);
  let destinationId: string | null = null;
  if (slugs.includes(PRODUCT_SLUGS.personalizedPlan) && !isCityOrder) {
    const { data: request, error: requestError } = await serviceRole
      .from("personalized_plan_requests")
      .select("destination_id")
      .eq("order_id", params.orderId)
      .maybeSingle<{ destination_id: string }>();
    if (requestError) return false;
    destinationId = request?.destination_id ?? null;
  }

  const wanted = includedGuideSlugs(slugs, destinationId);
  if (wanted.length === 0) return true;

  const { data: guides, error: guideError } = await serviceRole.from("products").select("id, slug").in("slug", wanted).returns<{ id: string; slug: string }[]>();
  if (guideError || !guides || guides.length !== wanted.length) return false;

  // The grant record (public.included_guide_grants), PER ORDER: a guide THIS order already granted is never granted again by anything
  // (webhook redelivery, claim link re-opened, the retry below, the database repair), so removing that access on purpose is final for this
  // order. Another eligible paid order of the same customer that has no record grants its guide normally.
  const { data: recorded, error: recordedError } = await serviceRole
    .from("included_guide_grants")
    .select("product_id")
    .eq("order_id", params.orderId)
    .returns<{ product_id: string }[]>();
  if (recordedError || !recorded) return false;
  const alreadyGranted = new Set(recorded.map((row) => row.product_id));
  const toGrant = guides.filter((guide) => !alreadyGranted.has(guide.id));
  if (toGrant.length === 0) return true;

  // Entitlement first, record second: if the record fails the next attempt re-runs the (idempotent) entitlement upsert and records it;
  // if the entitlement fails nothing is recorded, so the next attempt grants it.
  const { error } = await serviceRole.from("user_entitlements").upsert(
    toGrant.map((guide) => ({ user_id: params.userId, product_id: guide.id, source: "purchase", payment_reference: params.orderId })),
    { onConflict: "user_id,product_id", ignoreDuplicates: true }
  );
  if (error) return false;

  const { error: recordError } = await serviceRole.from("included_guide_grants").upsert(
    toGrant.map((guide) => ({ order_id: params.orderId, product_id: guide.id, user_id: params.userId, source: "purchase" })),
    { onConflict: "order_id,product_id", ignoreDuplicates: true }
  );
  return !recordError;
}

function itemSlugs(items: ItemRow[]): string[] {
  return items.flatMap((item) => (Array.isArray(item.products) ? item.products.map((p) => p.slug) : item.products ? [item.products.slug] : []));
}

/** The guide slugs an order includes, from its product slugs and (for a Personalized Plan) the destination it was bought for. */
function includedGuideSlugs(slugs: readonly string[], destinationId: string | null): string[] {
  const guideSlugs = new Set<string>();
  if (slugs.some((slug) => (GUIDE_BUNDLE_PRODUCT_SLUGS as readonly string[]).includes(slug))) guideSlugs.add(PRODUCT_SLUGS.guide);
  if (slugs.includes(PRODUCT_SLUGS.personalizedPlan)) {
    const destinationGuide = includedGuideSlugForDestination(destinationId);
    if (destinationGuide) guideSlugs.add(destinationGuide);
  }
  return [...guideSlugs];
}

/** Claimed orders are read in pages of this size, by id, until none are left -- no order is ever out of reach of the retry. */
const RETRY_PAGE_SIZE = 50;

/**
 * Retry for the claim paths. The guest claim and the verified-email recovery record the included guide "best effort" right after the
 * order is attached; if that write failed, the order is already the customer's, so the recovery pass (which only looks at UNOWNED orders)
 * would never see it again. This walks ALL the customer's own PAID, CLAIMED orders (keyset pages by id, so a limit can never hide one),
 * keeps only those that include a guide (computed like recordBundledGuideEntitlement) and lack that guide's grant record, and runs
 * recordBundledGuideEntitlement for each -- which never grants what an order already granted once. Orders that include no guide
 * (Budapest, a 1-day Ready Plan) and completed orders are filtered out before anything is attempted. Never throws.
 */
export async function retryIncludedGuidesForClaimedOrders(serviceRole: ServiceRole, userId: string, pageSize: number = RETRY_PAGE_SIZE): Promise<number> {
  try {
    let attempted = 0;
    let after: string | null = null;
    for (;;) {
      let query = serviceRole.from("orders").select("id, offer_terms").eq("user_id", userId).eq("status", "paid").not("claimed_at", "is", null);
      if (after) query = query.gt("id", after);
      const { data: orders, error } = await query.order("id", { ascending: true }).limit(pageSize).returns<{ id: string; offer_terms: string | null }[]>();
      if (error || !orders || orders.length === 0) return attempted;
      const ids = orders.map((order) => order.id);
      after = ids[ids.length - 1];

      const [itemsResult, requestsResult, recordsResult] = await Promise.all([
        serviceRole.from("order_items").select("order_id, products(slug)").in("order_id", ids).returns<(ItemRow & { order_id: string })[]>(),
        serviceRole.from("personalized_plan_requests").select("order_id, destination_id").in("order_id", ids).returns<{ order_id: string; destination_id: string }[]>(),
        serviceRole.from("included_guide_grants").select("order_id, products(slug)").in("order_id", ids).returns<(ItemRow & { order_id: string })[]>(),
      ]);
      if (itemsResult.error || !itemsResult.data || requestsResult.error || !requestsResult.data || recordsResult.error || !recordsResult.data) return attempted;
      const items = itemsResult.data;
      const records = recordsResult.data;
      // A per-city order includes no guide ROW (see recordBundledGuideEntitlement): it is never retried.
      const cityOrders = new Set(orders.filter((order) => order.offer_terms === CITY_OFFER_TERMS).map((order) => order.id));
      const destinations = new Map(requestsResult.data.filter((row) => !cityOrders.has(row.order_id)).map((row) => [row.order_id, row.destination_id]));

      for (const orderId of ids) {
        const wanted = includedGuideSlugs(itemSlugs(items.filter((row) => row.order_id === orderId)), destinations.get(orderId) ?? null);
        const recorded = new Set(itemSlugs(records.filter((row) => row.order_id === orderId)));
        if (wanted.every((slug) => recorded.has(slug))) continue;
        attempted++;
        if (!(await recordBundledGuideEntitlement(serviceRole, { userId, orderId }))) {
          console.error("[claim] included guide retry could not be recorded");
        }
      }
      if (orders.length < pageSize) return attempted;
    }
  } catch {
    return 0;
  }
}
