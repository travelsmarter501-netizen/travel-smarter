"use server";

import { notFound, redirect } from "next/navigation";
import { createServiceRoleClient } from "../../utils/supabase/service-role";
import { settlePaidOrder, recordProviderReversal } from "../lib/commerce/fulfillPaidOrder";
import { mockPaymentsAllowed } from "../lib/payments/environment";
import { loadMockOrder, mockPaymentPath, openClaimToken, verifyMockOrderSignature } from "../lib/payments/mock";

/**
 * The buttons of the TEST payment page (app/test-pay). Every call re-checks, on the server:
 *   - that the mock provider is allowed here (never on Vercel Production, never with the production database) -- otherwise 404;
 *   - the link's signature for this order (only someone who was given the link can act on the order).
 * What a button does is exactly what a payment provider's notification does: it goes through settlePaidOrder / recordProviderReversal /
 * mark_order_refunded, the same code and database functions a real provider uses. Nothing here grants access by itself.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function back(orderId: string, sealedClaim: string | null, result: string): never {
  const base = mockPaymentPath(orderId, sealedClaim);
  redirect(`${base}&r=${encodeURIComponent(result)}`);
}

export async function mockPaymentAction(formData: FormData): Promise<void> {
  if (!mockPaymentsAllowed()) notFound();

  const orderId = String(formData.get("orderId") ?? "");
  const signature = formData.get("k");
  const sealedClaimRaw = formData.get("c");
  const sealedClaim = typeof sealedClaimRaw === "string" && sealedClaimRaw ? sealedClaimRaw : null;
  const action = String(formData.get("action") ?? "");
  if (!UUID.test(orderId) || !verifyMockOrderSignature(orderId, signature)) notFound();

  const loaded = await loadMockOrder(orderId);
  if (!loaded) notFound();
  const { order, sessionExpired } = loaded;
  const current = order.status === "pending" && !sessionExpired;
  const claimToken = openClaimToken(sealedClaim);
  const successUrl = claimToken ? `/claim-purchase?token=${encodeURIComponent(claimToken)}` : `/checkout/success?order_id=${encodeURIComponent(orderId)}`;

  const settle = (amount: number) => settlePaidOrder({ orderId, amount, currency: order.currency || "ILS", provider: "mock" });

  switch (action) {
    // The customer pays and the notification arrives at once.
    case "pay": {
      if (!current) back(orderId, sealedClaim, "link_closed");
      const result = await settle(Number(order.total_ils));
      if (!result.ok) back(orderId, sealedClaim, result.error);
      redirect(successUrl);
    }
    // The customer pays, comes back to the site, and the notification has not arrived yet.
    case "pay_late": {
      if (!current) back(orderId, sealedClaim, "link_closed");
      back(orderId, sealedClaim, "awaiting_notification");
    }
    // The (late, or repeated) notification itself.
    case "notify": {
      if (order.status === "pending" && sessionExpired) back(orderId, sealedClaim, "link_closed");
      const result = await settle(Number(order.total_ils));
      back(orderId, sealedClaim, result.ok ? (result.duplicate ? "duplicate" : "paid") : result.error);
    }
    // A provider that does NOT close a replaced / expired page: the customer pays on the old link after all.
    case "pay_old_link": {
      const result = await settle(Number(order.total_ils));
      back(orderId, sealedClaim, result.ok ? (result.duplicate ? "duplicate" : "late_paid") : result.error);
    }
    case "wrong_amount": {
      const result = await settle(Number(order.total_ils) + 1);
      back(orderId, sealedClaim, result.ok ? "paid" : result.error);
    }
    // The card is declined / the customer gives up: back to the site, nothing is charged.
    case "fail":
      redirect(`/checkout/cancelled?order_id=${encodeURIComponent(orderId)}`);
    case "refund": {
      const { data } = await createServiceRoleClient().rpc("mark_order_refunded", { p_order_id: orderId, p_note: "test refund (mock provider)" });
      back(orderId, sealedClaim, typeof data === "string" ? data : "failed");
    }
    case "undo_refund": {
      const { data } = await createServiceRoleClient().rpc("undo_order_refund", { p_order_id: orderId });
      back(orderId, sealedClaim, typeof data === "string" ? data : "failed");
    }
    case "chargeback": {
      const result = await recordProviderReversal({ orderId, provider: "mock", kind: "chargeback", orderState: 3, amount: Number(order.total_ils) });
      back(orderId, sealedClaim, result.ok ? (result.outcome ?? "no_change") : "failed");
    }
    case "chargeback_revert": {
      const result = await recordProviderReversal({ orderId, provider: "mock", kind: "chargeback_revert", orderState: 1, amount: Number(order.total_ils) });
      back(orderId, sealedClaim, result.ok ? (result.outcome ?? "no_change") : "failed");
    }
    default:
      back(orderId, sealedClaim, "unknown_action");
  }
}
