/**
 * The ONE place that names each paid product's `public.products.slug`. Both sides import these:
 * checkout (CART_ID_TO_PRODUCT_SLUG below -> orders -> user_entitlements.product_id) and every
 * protected page / server action (hasProductAccess). Because they share the same constant, a
 * product can never be sold under one identifier and gated under another.
 */
export const PRODUCT_SLUGS = {
  guide: "barcelona-guide",
  readyPlan1Day: "barcelona-ready-plan-1day",
  readyPlan3Day: "barcelona-ready-plan-3day",
  readyPlan5Day: "barcelona-ready-plan",
  personalizedPlan: "travel-smarter-personalized-plan",
  /** Included with a Personalized Plan bought for Prague ONLY (DESTINATION_INCLUDED_GUIDE_SLUG). Never sold on its own: see INCLUDED_ONLY_PRODUCT_SLUGS. */
  pragueGuide: "prague-guide",
  /** Included with a Personalized Plan bought for Budapest ONLY (owner decision 2026-11-29). Never sold on its own, like the Prague guide. */
  budapestGuide: "budapest-guide",
} as const;

/** Every city-guide product (sold or included). The account page shows each with its own "Open guide" link. */
export const GUIDE_PRODUCT_SLUGS: readonly string[] = [PRODUCT_SLUGS.guide, PRODUCT_SLUGS.pragueGuide, PRODUCT_SLUGS.budapestGuide];

/**
 * Where each owned product opens (the entitlement-gated content route). /account links owners here;
 * normal shoppers never are -- the storefront sells through /#products + /checkout. Keyed by the same
 * PRODUCT_SLUGS the checkout and the page gates use, so a product cannot be sold under one slug and
 * listed under another. (Legacy slugs are kept only so old entitlement rows still resolve to a page.)
 */
export const PRODUCT_CONTENT_ROUTES: Record<string, string> = {
  [PRODUCT_SLUGS.guide]: "/guides/barcelona",
  [PRODUCT_SLUGS.readyPlan1Day]: "/ready-plans/barcelona/1-day",
  [PRODUCT_SLUGS.readyPlan3Day]: "/ready-plans/barcelona/3-days",
  [PRODUCT_SLUGS.readyPlan5Day]: "/ready-plans/barcelona",
  [PRODUCT_SLUGS.personalizedPlan]: "/planner",
  [PRODUCT_SLUGS.pragueGuide]: "/guides/prague",
  [PRODUCT_SLUGS.budapestGuide]: "/guides/budapest",
  "barcelona-smart-planner": "/planner",
};

/**
 * Products that exist only as something INCLUDED with another purchase and are never sold on their own. The Prague and Budapest guides
 * come with a Personalized Plan bought for that city (recordBundledGuideEntitlement); each has no price (`products.price_ils` is NULL) and is deliberately
 * NOT in CART_ID_TO_PRODUCT_SLUG. Every server path that creates an order or a quote refuses these slugs:
 *   - resolveCheckoutProductSlugs below (startCartCheckout and quoteCheckout both go through it);
 *   - createPendingOrder / createGuestPendingOrder (app/lib/orders.ts), for any caller that skips the resolver;
 *   - the database: create_pending_order copies products.price_ils into order_items.price_ils_at_purchase, which is NOT NULL, so an
 *     order line for a product without a price fails and the whole order rolls back.
 */
export const INCLUDED_ONLY_PRODUCT_SLUGS: readonly string[] = [PRODUCT_SLUGS.guide, PRODUCT_SLUGS.pragueGuide, PRODUCT_SLUGS.budapestGuide];
/*
 * The Barcelona guide joined this list on 2026-12-14 (owner: included with a Barcelona plan, no longer sold on its own). Unlike the other
 * two it still has a price in the database (earlier buyers' orders keep it), so the database does NOT refuse it: the refusals above in
 * the app are what stop a new order. Existing buyers keep their access (entitlements are unchanged).
 */

export function isIncludedOnlyProductSlug(slug: string): boolean {
  return typeof slug === "string" && INCLUDED_ONLY_PRODUCT_SLUGS.includes(slug.trim());
}

/**
 * Maps storefront cart ids (homepage / localStorage) to `public.products.slug`.
 * Checkout never trusts client-supplied prices — only these slugs are sent to createPendingOrder.
 */
export const CART_ID_TO_PRODUCT_SLUG: Record<string, string> = {
  "personalized-trip-plan": PRODUCT_SLUGS.personalizedPlan,
  "barcelona-1day": PRODUCT_SLUGS.readyPlan1Day,
  "barcelona-guide": PRODUCT_SLUGS.guide,
  "barcelona-3day": PRODUCT_SLUGS.readyPlan3Day,
  "barcelona-5day": PRODUCT_SLUGS.readyPlan5Day,
};

const PRODUCT_SLUG_SET = new Set([
  ...Object.values(CART_ID_TO_PRODUCT_SLUG),
  "barcelona-smart-planner",
  "barcelona-custom-plan",
]);

export function isSellableProductSlug(slug: string): boolean {
  return PRODUCT_SLUG_SET.has(slug) && !isIncludedOnlyProductSlug(slug);
}

export function resolveCheckoutProductSlugs(input: { cartIds?: string[]; productSlugs?: string[] }): string[] {
  const slugs: string[] = [];
  for (const cartId of input.cartIds ?? []) {
    const slug = CART_ID_TO_PRODUCT_SLUG[cartId];
    if (!slug) {
      throw new Error(`Unknown cart product: ${cartId}`);
    }
    if (isIncludedOnlyProductSlug(slug)) {
      throw new Error(`Product is not sold on its own: ${slug}`);
    }
    slugs.push(slug);
  }
  for (const slug of input.productSlugs ?? []) {
    if (isIncludedOnlyProductSlug(slug)) {
      throw new Error(`Product is not sold on its own: ${slug}`);
    }
    if (!PRODUCT_SLUG_SET.has(slug)) {
      throw new Error(`Unknown product: ${slug}`);
    }
    slugs.push(slug);
  }
  return slugs;
}
