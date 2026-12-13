import "server-only";
import { createServiceRoleClient } from "../../../utils/supabase/service-role";
import { CLAIM_WINDOW_DAYS } from "./claimToken";
import { recordBundledGuideEntitlement } from "./bundles";
import { PRODUCT_SLUGS } from "./catalog";

type OrderRow = {
  id: string;
  /** Set by the database when the same buyer had already paid for this city: a real second charge that has to be refunded. */
  duplicate_of: string | null;
  /** null = guest order that has not been claimed yet. */
  user_id: string | null;
  status: string;
  /** 'plan_city_v1' = a per-city purchase; 'plan_all_cities_v1' = the earlier offer; null = any other order. */
  offer_terms: string | null;
};

function toAmount(value: unknown): number | null {
  const amount = typeof value === "number" ? value : Number(value);
  return Number.isFinite(amount) ? amount : null;
}

/**
 * Applies a VERIFIED "paid" notification to an order.
 *
 * The decision is one database transaction (settle_paid_order, migration 20261213180000): the amount and currency must match the order,
 * the order becomes paid (also when it had been replaced by a newer checkout: the customer was charged, so the purchase is honoured, and a
 * second payment for a city already paid for is marked for refund), a guest order gets its claim deadline, and every notification is
 * logged. A notification for an order that is already paid is the same payment delivered again and changes nothing; one for a refunded
 * order never gives access back.
 *
 * Access to a CITY is not written here: the database grants it from the paid, owned order (and revokes it on a refund). What stays here is
 * what it always did for the other products: entitlement rows for the order's items and the included guide, for an order that has an owner.
 *
 * Guest orders (user_id null): the order is marked paid but nothing is granted -- there is no user to grant it to. The buyer receives it
 * by attaching the order after signing in (claim_guest_order).
 */
export async function settlePaidOrder(params: {
  orderId: string;
  amount: unknown;
  currency: unknown;
  /** Which provider verified the payment ("allpay", "mock", later "grow"). Stored with the order and in the notification log. */
  provider: string;
  /** The provider's own id of the payment, when it sends one: the same id twice is the same payment. */
  providerRef?: string | null;
}): Promise<{ ok: true; duplicate: boolean } | { ok: false; error: string }> {
  const serviceRole = createServiceRoleClient();

  const currency = typeof params.currency === "string" ? params.currency : String(params.currency ?? "");
  const { data: outcome, error: settleError } = await serviceRole.rpc("settle_paid_order", {
    p_order_id: params.orderId,
    p_amount: toAmount(params.amount),
    p_currency: currency,
    p_provider: params.provider,
    p_provider_ref: params.providerRef ?? null,
    p_claim_window_days: CLAIM_WINDOW_DAYS,
  });
  if (settleError || typeof outcome !== "string") {
    return { ok: false, error: "update_failed" };
  }
  if (outcome === "order_not_found" || outcome === "amount_mismatch" || outcome === "currency_mismatch") {
    return { ok: false, error: outcome };
  }
  if (outcome !== "paid" && outcome !== "duplicate") {
    return { ok: false, error: "update_failed" };
  }

  const { data: order, error: orderError } = await serviceRole
    .from("orders")
    .select("id, user_id, status, offer_terms, duplicate_of")
    .eq("id", params.orderId)
    .maybeSingle<OrderRow>();
  if (orderError || !order) {
    return { ok: false, error: "order_not_found" };
  }
  // A late delivery for an order that was refunded meanwhile: acknowledged, nothing is granted.
  if (order.status !== "paid") {
    return { ok: true, duplicate: true };
  }

  // A REAL second charge for a city the buyer had already paid for (possible only when an older payment page stayed usable at the
  // provider). The purchase is honoured and the order is listed in reporting.duplicate_city_payments; this line is the alert in the
  // server log. Order ids only, no personal data.
  if (outcome === "paid" && order.duplicate_of) {
    console.error(`[payments] DUPLICATE CITY PAYMENT: order ${order.id} repeats paid order ${order.duplicate_of} -- refund it.`);
  }

  const granted = await grantOrderEntitlements(serviceRole, order, params.provider);
  if (!granted) {
    return { ok: false, error: "entitlement_failed" };
  }
  return { ok: true, duplicate: outcome === "duplicate" };
}

/** The Allpay webhook's entry (unchanged behaviour). */
export function fulfillPaidAllpayOrder(params: { orderId: string; amount: unknown; currency: unknown }) {
  return settlePaidOrder({ ...params, provider: "allpay" });
}

async function grantOrderEntitlements(serviceRole: ReturnType<typeof createServiceRoleClient>, order: OrderRow, provider: string): Promise<boolean> {
  // Guest order: nothing to grant until it is claimed by an authenticated user. Never write a
  // null user_id (and never guess an owner from an email).
  if (order.user_id === null) return true;

  const { data: items, error: itemsError } = await serviceRole
    .from("order_items")
    .select("product_id, products(slug)")
    .eq("order_id", order.id)
    .returns<{ product_id: string; products: { slug: string } | { slug: string }[] | null }[]>();

  if (itemsError || !items) return false;

  // A per-city purchase writes NO entitlement row for the plan product: its access is the city grant, which a refund removes. (An
  // entitlement row would outlive the refund.) Orders of the earlier offer and every other product are granted exactly as before.
  const isCityOrder = order.offer_terms === "plan_city_v1";
  const entitlementRows = items
    .filter((item) => {
      const slug = Array.isArray(item.products) ? item.products[0]?.slug : item.products?.slug;
      return !(isCityOrder && slug === PRODUCT_SLUGS.personalizedPlan);
    })
    .map((item) => ({
      user_id: order.user_id,
      product_id: item.product_id,
      source: provider,
      payment_reference: order.id,
    }));

  if (entitlementRows.length > 0) {
    const { error: entitlementError } = await serviceRole.from("user_entitlements").upsert(entitlementRows, {
      onConflict: "user_id,product_id",
      ignoreDuplicates: true,
    });
    if (entitlementError) return false;
  }

  // Included guides: "+ Barcelona Guide" Ready Plan bundles, and the city guide of a Personalized Plan of the earlier offer (no-op for every
  // other order; a per-city purchase gets its guide through the city grant).
  if (!(await recordBundledGuideEntitlement(serviceRole, { userId: order.user_id, orderId: order.id }))) {
    console.error("[allpay] bundled guide entitlement could not be recorded (webhook will be retried)");
    return false;
  }

  await serviceRole.from("custom_plan_requests").update({ status: "paid" }).eq("order_id", order.id).eq("status", "pending_payment");
  return true;
}

/**
 * A chargeback notification (Allpay sends it to the same webhook, marked by `type`). Only a FULL reversal removes the access of that
 * order (owner decision 2026-12-13); a reverted chargeback gives it back. Decided and logged in the database (record_provider_reversal).
 */
export function recordAllpayReversal(params: { orderId: string; kind: "chargeback" | "chargeback_revert"; orderState: unknown; amount: unknown }) {
  // Allpay's order states (1 nothing taken back, 3 fully, 4 partly) are the same numbers as this site's neutral codes.
  return recordProviderReversal({ ...params, provider: "allpay" });
}

/**
 * A reversal reported by any provider. `orderState` is this site's neutral code for the order AFTER the event: 3 = fully taken back,
 * 4 = partly, 1 = nothing taken back (a provider's webhook code translates its own values to these).
 */
export async function recordProviderReversal(params: {
  orderId: string;
  provider: string;
  kind: "chargeback" | "chargeback_revert";
  orderState: unknown;
  amount: unknown;
}): Promise<{ ok: boolean; outcome?: string }> {
  const state = toAmount(params.orderState);
  const { data, error } = await createServiceRoleClient().rpc("record_provider_reversal", {
    p_order_id: params.orderId,
    p_provider: params.provider,
    p_kind: params.kind,
    p_order_state: state === null ? null : Math.trunc(state),
    p_amount: toAmount(params.amount),
  });
  if (error || typeof data !== "string") return { ok: false };
  return { ok: true, outcome: data };
}
