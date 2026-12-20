import "server-only";
import type { CheckoutErrorCode } from "../commerce/checkoutErrors";
import { mockPaymentsAllowed } from "./environment";
import { createMockPaymentPage } from "./mock";
import { createGrowPaymentPage, growConfig, GROW_PAGE_LIFETIME_MINUTES } from "./grow";
import { createGrowMakePaymentPage, growMakeConfig, growTransportIsMake } from "./growMake";

/** Grow's settings for this deployment, through Make (GROW_TRANSPORT=make) or through Grow's own API. */
function growSettings(): { mode: "sandbox" | "live" } | null {
  return growTransportIsMake() ? growMakeConfig() : growConfig();
}

/**
 * The one place the site asks "open a payment page for this order". Everything before it (the order, the city, the price, who may buy)
 * and everything after it (marking the order paid, opening the city, refunds) is provider-neutral and lives in the database
 * (migration 20261213180000) and in lib/commerce. A payment provider only has to do three things:
 *   1. createPaymentPage: turn a pending order into a URL the customer pays at;
 *   2. tell the site about a successful payment (its own webhook route -> settlePaidOrder in lib/commerce/fulfillPaidOrder.ts);
 *   3. tell the site about a reversal, if it sends such notifications (-> recordProviderReversal).
 * Adding a provider (Grow) = one file that creates its payment page, one webhook route, one line here. Nothing about cities changes.
 *
 * Owner decision 2026-12-16: the site no longer works with Allpay and its integration was removed. Grow (lib/payments/grow.ts) is written
 * from its public documentation and is switched on per deployment with PAYMENT_PROVIDER=grow (+ GROW_* variables). A deployment with no
 * usable provider shows that payments are paused and no order is charged.
 */
export type PaymentProviderId = "mock" | "grow";

export type PaymentPageResult =
  | { ok: true; paymentUrl: string; orderId: string; provider: PaymentProviderId; /** How long the page can be paid at. */ lifetimeMinutes: number }
  | { ok: false; error: string; code: CheckoutErrorCode };

/** Shown when no payment provider is connected. Nothing was charged. */
export const PAYMENTS_PAUSED_AR = "الدفع متوقف مؤقتًا، وما انخصم منك إشي. جرّب كمان شوي، أو راسلنا.";

/** The buyer as the payment provider needs them. name/phone come from the checkout form (buyerContact.ts) and are not stored here. */
export type PaymentClient = { name?: string | null; email?: string | null; phone?: string | null };

/** Which provider this deployment uses: "mock" only where environment.ts allows it; "grow" only when its mode rules hold (grow.ts); otherwise none (payments paused). */
export function activePaymentProvider(): PaymentProviderId | null {
  const asked = (process.env.PAYMENT_PROVIDER ?? "").trim();
  if (asked === "mock") return mockPaymentsAllowed() ? "mock" : null;
  if (asked === "grow") return growSettings() ? "grow" : null;
  return null;
}

/** A test payment page (no real charge): the mock, or Grow's sandbox. The checkout page says so. */
export function paymentsAreTest(): boolean {
  const provider = activePaymentProvider();
  return provider === "mock" || (provider === "grow" && growSettings()?.mode === "sandbox");
}

/** Whether this deployment can take a payment at all (shown on the checkout page before the customer fills anything in). */
export function paymentsAvailable(): boolean {
  return activePaymentProvider() !== null;
}

export async function createPaymentPage(orderId: string, client: PaymentClient, options: { claimToken?: string } = {}): Promise<PaymentPageResult> {
  const provider = activePaymentProvider();
  if (provider === "mock") {
    const result = await createMockPaymentPage(orderId, options);
    return result.ok ? { ...result, provider, lifetimeMinutes: 30 } : result;
  }
  if (provider === "grow") {
    const result = growTransportIsMake() ? await createGrowMakePaymentPage(orderId, client, options) : await createGrowPaymentPage(orderId, client, options);
    return result.ok ? { ...result, provider, lifetimeMinutes: GROW_PAGE_LIFETIME_MINUTES } : result;
  }
  console.error("[payments] no payment provider is connected on this deployment: no payment page was created.");
  return { ok: false, error: PAYMENTS_PAUSED_AR, code: "payments_paused" };
}
