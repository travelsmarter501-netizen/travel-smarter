import "server-only";
import { createAllpayRedirectCheckout } from "../allpay/createPayment";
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
 * Adding a provider (Grow) = one file like lib/allpay/createPayment.ts, one webhook route, one line here. Nothing about cities changes.
 */
export type PaymentProviderId = "allpay" | "mock";

export type PaymentPageResult = { ok: true; paymentUrl: string; orderId: string; provider: PaymentProviderId } | { ok: false; error: string; code: CheckoutErrorCode };

export type PaymentClient = { name?: string | null; email?: string | null };

/** Which provider this deployment uses. Unset = Allpay (as before). "mock" only where environment.ts allows it; anything else fails closed. */
export function activePaymentProvider(): PaymentProviderId | null {
  const asked = (process.env.PAYMENT_PROVIDER ?? "").trim();
  if (asked === "" || asked === "allpay") return "allpay";
  if (asked === "mock") return mockPaymentsAllowed() ? "mock" : null;
  return null;
}

export async function createPaymentPage(orderId: string, client: PaymentClient, options: { claimToken?: string } = {}): Promise<PaymentPageResult> {
  const provider = activePaymentProvider();
  if (provider === "allpay") {
    const result = await createAllpayRedirectCheckout(orderId, client, options);
    return result.ok ? { ...result, provider } : result;
  }
  if (provider === "mock") {
    const result = await createMockPaymentPage(orderId, options);
    return result.ok ? { ...result, provider } : result;
  }
  console.error("[payments] PAYMENT_PROVIDER is not usable in this environment: no payment page was created.");
  return { ok: false, error: "تعذّر تجهيز الدفع حاليًا. حاول مرة أخرى بعد قليل، وإذا استمرت المشكلة تواصل معنا.", code: "payment_setup_failed" };
}
