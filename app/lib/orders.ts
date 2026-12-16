import "server-only";
import { createClient } from "../../utils/supabase/server";
import { createServiceRoleClient } from "../../utils/supabase/service-role";
import { hasProductAccess, GUIDE_BUNDLE_PRODUCT_SLUGS } from "./entitlements";
import { hashClaimToken } from "./commerce/claimToken";
import { PRODUCT_SLUGS, isIncludedOnlyProductSlug } from "./commerce/catalog";
import type { CheckoutErrorCode } from "./commerce/checkoutErrors";

/**
 * Commerce Foundation V1 -- order domain helpers.
 *
 * Creates `pending` orders (zero product access on their own) and reads a user's own orders.
 * Entitlements are granted only from a verified payment notification (none is connected since 2026-12-16) or the guest claim.
 *
 * Every read/write here derives the current user from the verified session
 * (`supabase.auth.getUser()`), never from a caller-supplied id -- the same trust boundary
 * `hasProductAccess` and every account/route-gate check in this project already use.
 */

export type OrderStatus = "pending" | "paid" | "failed" | "cancelled" | "refunded";

export type Order = {
  id: string;
  /** null only for an unclaimed guest order -- those are never returned by the user-scoped readers. */
  userId: string | null;
  status: OrderStatus;
  totalIls: number;
  currency: string;
  provider: string | null;
  providerOrderId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type OrderItem = {
  id: string;
  orderId: string;
  productId: string;
  priceIlsAtPurchase: number;
  createdAt: string;
};

export type OrderWithItems = Order & { items: OrderItem[] };

type OrderRow = {
  id: string;
  user_id: string | null;
  status: OrderStatus;
  total_ils: number;
  currency: string;
  provider: string | null;
  provider_order_id: string | null;
  created_at: string;
  updated_at: string;
};

type OrderItemRow = {
  id: string;
  order_id: string;
  product_id: string;
  price_ils_at_purchase: number;
  created_at: string;
};

function mapOrder(row: OrderRow): Order {
  return {
    id: row.id,
    userId: row.user_id,
    status: row.status,
    totalIls: row.total_ils,
    currency: row.currency,
    provider: row.provider,
    providerOrderId: row.provider_order_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapOrderItem(row: OrderItemRow): OrderItem {
  return {
    id: row.id,
    orderId: row.order_id,
    productId: row.product_id,
    priceIlsAtPurchase: row.price_ils_at_purchase,
    createdAt: row.created_at,
  };
}

/** Every active order for the current user, newest first. Empty array if logged out. */
export async function getUserOrders(): Promise<Order[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  // RLS (user_id = auth.uid()) already scopes this to the current user alone -- the
  // .eq("user_id", ...) below is redundant with it, kept only for query clarity (same
  // convention already used in app/account/page.tsx for smart_planner_saved_plans).
  const { data, error } = await supabase
    .from("orders")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .returns<OrderRow[]>();

  if (error || !data) return [];
  return data.map(mapOrder);
}

/** One order by id, only if it belongs to the current user. Null if missing, foreign, or logged out. */
export async function getUserOrder(orderId: string): Promise<Order | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .eq("user_id", user.id)
    .maybeSingle<OrderRow>();

  if (error || !data) return null;
  return mapOrder(data);
}

/** One order plus its line items, only if the order belongs to the current user. */
export async function getOrderWithItems(orderId: string): Promise<OrderWithItems | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: orderRow, error: orderError } = await supabase
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .eq("user_id", user.id)
    .maybeSingle<OrderRow>();

  if (orderError || !orderRow) return null;

  // RLS on order_items (EXISTS against orders.user_id = auth.uid()) already guarantees this
  // only ever returns items for an order that passed the same-user check above.
  const { data: itemRows, error: itemsError } = await supabase
    .from("order_items")
    .select("*")
    .eq("order_id", orderId)
    .returns<OrderItemRow[]>();

  if (itemsError || !itemRows) return null;

  return { ...mapOrder(orderRow), items: itemRows.map(mapOrderItem) };
}

export type CreatePendingOrderResult = { ok: true; data: OrderWithItems } | { ok: false; error: string; code: CheckoutErrorCode };

/**
 * The Personalized Plan is "one purchase = one plan built from the questionnaire answered BEFORE paying", so it can
 * only be ordered through startPersonalizedPlanCheckout (app/planner/actions.ts), which stores those answers in the
 * same transaction as the order. The generic cart/slug paths here must never create such an order, or someone
 * could pay without any stored answers.
 */
const PLANNER_ANSWERS_REQUIRED: { ok: false; error: string; code: CheckoutErrorCode } = {
  ok: false,
  error: "الخطة المخصصة بتبدأ من صفحة المخطط: جاوب على الأسئلة أولًا ثم أكمل الدفع.",
  code: "planner_answers_required",
};

/**
 * A product that only ever comes WITH another purchase (the Prague or Budapest guide, included with a Personalized Plan for that city) can never be ordered
 * on its own, whoever calls this module. The database refuses it too (no price -> the NOT NULL order line fails), but the refusal starts here.
 */
const NOT_SOLD_ALONE: { ok: false; error: string; code: CheckoutErrorCode } = {
  ok: false,
  error: "منتج غير صالح في السلة.",
  code: "invalid_product",
};

/** Dedupe + trim the requested slugs. */
function dedupeSlugs(productSlugs: string[]): string[] {
  return [...new Set((productSlugs ?? []).map((slug) => slug?.trim()).filter((slug): slug is string => !!slug))];
}

/**
 * Rule 1 (shared by logged-in and guest checkout): if the request includes a product that already
 * bundles the Guide, the separate Guide line is dropped so nobody pays twice for it.
 */
function dropRedundantGuide(slugs: string[]): string[] {
  const requestsBundleProduct = slugs.some((slug) => (GUIDE_BUNDLE_PRODUCT_SLUGS as readonly string[]).includes(slug));
  return slugs.filter((slug) => !(slug === "barcelona-guide" && requestsBundleProduct));
}

async function loadCreatedOrder(
  serviceRole: ReturnType<typeof createServiceRoleClient>,
  orderRow: OrderRow
): Promise<CreatePendingOrderResult> {
  const { data: itemRows, error: itemsError } = await serviceRole
    .from("order_items")
    .select("*")
    .eq("order_id", orderRow.id)
    .returns<OrderItemRow[]>();

  if (itemsError || !itemRows) {
    return { ok: false, error: "تعذّر تحميل تفاصيل الطلب بعد إنشائه.", code: "order_load_failed" };
  }

  return { ok: true, data: { ...mapOrder(orderRow), items: itemRows.map(mapOrderItem) } };
}

/**
 * Server-only, authoritative order creation. NOT a public browser-side "createOrder" -- this
 * is meant to be called from trusted Next.js server code only (a future Server Action/Route
 * Handler for checkout), and itself calls a service_role-only Postgres RPC that no client can
 * reach directly (see create_pending_order in the Commerce Foundation V1 migration for the
 * full trust-model writeup).
 *
 * Applies two catalog-specific normalization rules BEFORE creating anything, so the RPC
 * itself can stay a dumb/generic primitive:
 *
 * 1. Redundant Guide removal -- if the requested slugs include "barcelona-guide" AND a
 *    product that already bundles it (GUIDE_BUNDLE_PRODUCT_SLUGS, from entitlements.ts --
 *    reused, not reimplemented), the separate Guide line is dropped. barcelona-ready-plan-1day
 *    is NOT in that bundle list, so 1-day + Guide is correctly left untouched.
 * 2. Already-owned exclusion -- any slug the user already has access to (via
 *    hasProductAccess, reused as-is) is dropped, INCLUDING Guide access inherited from an
 *    already-owned bundle product (hasProductAccess("barcelona-guide", ...) already checks
 *    the bundle itself, so this falls out for free, no extra logic needed).
 *
 * If nothing is left to purchase after normalization, the whole request is rejected rather
 * than silently creating an empty order.
 */
export async function createPendingOrder(productSlugs: string[]): Promise<CreatePendingOrderResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "يجب تسجيل الدخول لإتمام عملية الشراء.", code: "login_required" };
  }

  const deduped = dedupeSlugs(productSlugs);
  if (deduped.length === 0) {
    return { ok: false, error: "لم يتم تحديد أي منتج للشراء.", code: "no_product_selected" };
  }
  if (deduped.some(isIncludedOnlyProductSlug)) {
    return NOT_SOLD_ALONE;
  }
  if (deduped.includes(PRODUCT_SLUGS.personalizedPlan)) {
    return PLANNER_ANSWERS_REQUIRED;
  }

  // Rule 1: redundant Guide removal.
  const afterGuideNormalization = dropRedundantGuide(deduped);

  // Rule 2: already-owned exclusion (direct ownership OR inherited Guide access both handled
  // by hasProductAccess itself -- see its own bundle-expansion logic in entitlements.ts).
  const ownershipChecks = await Promise.all(
    afterGuideNormalization.map(async (slug) => ({ slug, owned: await hasProductAccess(slug, user.id) }))
  );
  const finalSlugs = ownershipChecks.filter((check) => !check.owned).map((check) => check.slug);

  if (finalSlugs.length === 0) {
    return { ok: false, error: "كل المنتجات المطلوبة إما مملوكة لديك مسبقًا أو متضمنة ضمن منتج تملكه.", code: "already_owned" };
  }

  // The RPC is service_role-only by design (see its own migration comment) -- this is the one
  // and only place in this module that needs the service-role client, and only after identity
  // has already been independently verified above via the session-bound client.
  const serviceRole = createServiceRoleClient();
  const { data: orderRow, error: rpcError } = await serviceRole
    .rpc("create_pending_order", { p_user_id: user.id, p_product_slugs: finalSlugs })
    .single<OrderRow>();

  if (rpcError || !orderRow) {
    return { ok: false, error: "تعذّر إنشاء الطلب. حاول مرة أخرى.", code: "order_create_failed" };
  }

  return loadCreatedOrder(serviceRole, orderRow);
}

/**
 * Guest checkout: creates a `pending` order with NO owner. Called only from the checkout Server
 * Action, which has already (a) confirmed there is no signed-in user and (b) validated the email.
 *
 * - Prices still come only from the database (the RPC sums products.price_ils itself).
 * - Only the SHA-256 hash of the claim token is persisted (the caller keeps the plaintext for the
 *   payment provider's success URL). The order grants nothing and is unclaimable until the verified webhook marks
 *   it paid.
 * - No already-owned exclusion: a guest has no verified identity yet. Duplicates are harmless at
 *   claim time (entitlements are inserted ON CONFLICT DO NOTHING).
 */
export async function createGuestPendingOrder(
  productSlugs: string[],
  guestEmail: string,
  claimToken: string
): Promise<CreatePendingOrderResult> {
  const finalSlugs = dropRedundantGuide(dedupeSlugs(productSlugs));
  if (finalSlugs.length === 0) {
    return { ok: false, error: "لم يتم تحديد أي منتج للشراء.", code: "no_product_selected" };
  }
  if (finalSlugs.some(isIncludedOnlyProductSlug)) {
    return NOT_SOLD_ALONE;
  }
  if (finalSlugs.includes(PRODUCT_SLUGS.personalizedPlan)) {
    return PLANNER_ANSWERS_REQUIRED;
  }

  const serviceRole = createServiceRoleClient();
  const { data: orderRow, error: rpcError } = await serviceRole
    .rpc("create_pending_order", {
      p_user_id: null,
      p_product_slugs: finalSlugs,
      p_claim_token_hash: hashClaimToken(claimToken),
      p_guest_email: guestEmail,
    })
    .single<OrderRow>();

  if (rpcError || !orderRow) {
    return { ok: false, error: "تعذّر إنشاء الطلب. حاول مرة أخرى.", code: "order_create_failed" };
  }

  return loadCreatedOrder(serviceRole, orderRow);
}
