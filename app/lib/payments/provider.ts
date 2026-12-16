import "server-only";
import type { CheckoutErrorCode } from "../commerce/checkoutErrors";
import { mockPaymentsAllowed } from "./environment";
import { createMockPaymentPage } from "./mock";

/**
 * The one place the site asks "open a payment page for this order". Everything before it (the order, the city, the price, who may buy)
 * and everything after it (marking the order paid, opening the city, refunds) is provider-neutral and lives in the database
 * (migration 20261213180000) and in lib/commerce. A payment provider only has to do three things:
 *   1. createPaymentPage: turn a pending order into a URL the customer pays at;
 *   2. tell the site about a successful payment (its own webhook route -> settlePaidOrder in lib/commerce/fulfillPaidOrder.ts);
 *   3. tell the site about a reversal, if it sends such notifications (-> recordProviderReversal).
 * Adding a provider (Grow) = one file that creates its payment page, one webhook route, one line here. Nothing about cities changes.
 *
 * Owner decision 2026-12-16: the site no longer works with Allpay and its integration was removed. Until a real provider is connected,
 * a deployment without the test-only mock has NO payment provider: checkout shows that payments are paused and no order is charged.
 */
export type PaymentProviderId = "mock";

export type PaymentPageResult = { ok: true; paymentUrl: string; orderId: string; provider: PaymentProviderId } | { ok: false; error: string; code: CheckoutErrorCode };

/** Shown when no payment provider is connected. Nothing was charged. */
export const PAYMENTS_PAUSED_AR = "الدفع متوقف مؤقتًا، وما انخصم منك إشي. جرّب كمان شوي، أو راسلنا.";

export type PaymentClient = { name?: string | null; email?: string | null };

/** Which provider this deployment uses: "mock" only where environment.ts allows it; otherwise none (payments paused). */
export function activePaymentProvider(): PaymentProviderId | null {
  const asked = (process.env.PAYMENT_PROVIDER ?? "").trim();
  if (asked === "mock") return mockPaymentsAllowed() ? "mock" : null;
  return null;
}

/** Whether this deployment can take a payment at all (shown on the checkout page before the customer fills anything in). */
export function paymentsAvailable(): boolean {
  return activePaymentProvider() !== null;
}

export async function createPaymentPage(orderId: string, client: PaymentClient, options: { claimToken?: string } = {}): Promise<PaymentPageResult> {
  const provider = activePaymentProvider();
  if (provider === "mock") {
    const result = await createMockPaymentPage(orderId, options);
    return result.ok ? { ...result, provider } : result;
  }
  void client;
  console.error("[payments] no payment provider is connected on this deployment: no payment page was created.");
  return { ok: false, error: PAYMENTS_PAUSED_AR, code: "payment_setup_failed" };
}
