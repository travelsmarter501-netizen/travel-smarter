import "server-only";
import { createServiceRoleClient } from "../../../utils/supabase/service-role";
import { CLAIM_WINDOW_DAYS } from "./claimToken";
import { recordBundledGuideEntitlement } from "./bundles";

type OrderRow = {
  id: string;
  /** null = guest order that has not been claimed yet. */
  user_id: string | null;
  status: string;
  total_ils: number;
  currency: string;
};

function amountsMatch(paidAmount: unknown, orderTotal: number): boolean {
  const paid = typeof paidAmount === "number" ? paidAmount : Number(paidAmount);
  if (!Number.isFinite(paid)) return false;
  return Math.abs(paid - Number(orderTotal)) < 0.01;
}

/**
 * Marks an order paid and grants its entitlements. Called only after a payment was verified (today: Grow, through Make scenario B, which
 * asks Grow itself whether the payment is real; app/api/payments/grow/make/[secret]/route.ts). Duplicate notifications are no-ops: a paid
 * order is never fulfilled twice, and the amount must match the order's total in the database.
 *
 * Guest orders (user_id null): the order is marked paid (with a claim deadline) but NO entitlement is granted -- there is no user to grant
 * it to. The buyer receives it by claiming the order after signing in (see claim_guest_order in the guest-checkout migration). Orders of
 * signed-in customers grant their entitlements here.
 *
 * `provider_order_id` is NOT touched: for Grow it holds the payment page's process id (stored when the page was created), which the
 * settlement route has already checked against the notification.
 */
export async function settlePaidOrder(params: {
  orderId: string;
  amount: unknown;
  currency: unknown;
  provider: "grow";
  /** The provider's own reference of this payment (Grow: the transaction id). Kept in the log of the caller; the schema has no column for it. */
  providerRef?: string;
}): Promise<{ ok: true; duplicate: boolean } | { ok: false; error: string }> {
  const serviceRole = createServiceRoleClient();

  const { data: order, error: orderError } = await serviceRole
    .from("orders")
    .select("id, user_id, status, total_ils, currency")
    .eq("id", params.orderId)
    .maybeSingle<OrderRow>();

  if (orderError || !order) {
    return { ok: false, error: "order_not_found" };
  }

  if (order.status === "paid") {
    const granted = await grantOrderEntitlements(serviceRole, order, params.provider);
    return granted ? { ok: true, duplicate: true } : { ok: false, error: "entitlement_failed" };
  }

  if (order.status !== "pending") {
    return { ok: false, error: "order_not_pending" };
  }

  const currency = typeof params.currency === "string" ? params.currency : String(params.currency ?? "");
  if (currency && currency.toUpperCase() !== String(order.currency || "ILS").toUpperCase()) {
    return { ok: false, error: "currency_mismatch" };
  }

  if (!amountsMatch(params.amount, Number(order.total_ils))) {
    return { ok: false, error: "amount_mismatch" };
  }

  const paidUpdate: Record<string, unknown> = {
    status: "paid",
    provider: params.provider,
    paid_at: new Date().toISOString(),
  };
  if (order.user_id === null) {
    // Claim window starts at payment. (claim_guest_order enforces it; support can re-issue.)
    paidUpdate.claim_expires_at = new Date(Date.now() + CLAIM_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();
  }

  const { data: paidRows, error: updateError } = await serviceRole
    .from("orders")
    .update(paidUpdate)
    .eq("id", order.id)
    .eq("status", "pending")
    .select("id")
    .returns<{ id: string }[]>();

  if (updateError) {
    return { ok: false, error: "update_failed" };
  }

  if (!paidRows || paidRows.length === 0) {
    const { data: again } = await serviceRole.from("orders").select("status").eq("id", order.id).maybeSingle<{ status: string }>();
    if (again?.status === "paid") {
      const granted = await grantOrderEntitlements(serviceRole, order, params.provider);
      return granted ? { ok: true, duplicate: true } : { ok: false, error: "entitlement_failed" };
    }
    return { ok: false, error: "update_race" };
  }

  const granted = await grantOrderEntitlements(serviceRole, order, params.provider);
  if (!granted) {
    return { ok: false, error: "entitlement_failed" };
  }

  return { ok: true, duplicate: false };
}

async function grantOrderEntitlements(
  serviceRole: ReturnType<typeof createServiceRoleClient>,
  order: OrderRow,
  provider: string,
): Promise<boolean> {
  // Guest order: nothing to grant until it is claimed by an authenticated user. Never write a
  // null user_id (and never guess an owner from an email).
  if (order.user_id === null) return true;

  const { data: items, error: itemsError } = await serviceRole
    .from("order_items")
    .select("product_id")
    .eq("order_id", order.id)
    .returns<{ product_id: string }[]>();

  if (itemsError || !items) return false;

  const entitlementRows = items.map((item) => ({
    user_id: order.user_id,
    product_id: item.product_id,
    source: provider,
    payment_reference: order.id,
  }));

  const { error: entitlementError } = await serviceRole.from("user_entitlements").upsert(entitlementRows, {
    onConflict: "user_id,product_id",
    ignoreDuplicates: true,
  });

  if (entitlementError) return false;

  // Included guides: "+ Barcelona Guide" Ready Plan bundles, and the city guide of a Personalized Plan bought for Barcelona, Prague or Budapest
  // (no-op for every other order).
  if (!(await recordBundledGuideEntitlement(serviceRole, { userId: order.user_id, orderId: order.id }))) {
    console.error("[payments] bundled guide entitlement could not be recorded (the notification will be retried)");
    return false;
  }

  await serviceRole.from("custom_plan_requests").update({ status: "paid" }).eq("order_id", order.id).eq("status", "pending_payment");
  return true;
}
