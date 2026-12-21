import "server-only";
import type { CheckoutErrorCode } from "../commerce/checkoutErrors";
import { GROW_PAGE_LIFETIME_MINUTES } from "./grow";
import { createGrowMakePaymentPage, growMakeConfig, growTransportIsMake } from "./growMake";
import { PAYMENTS_PAUSED_AR } from "./paused";

/**
 * The one place the site asks "open a payment page for this order".
 *
 * Owner decision 2026-12-16: the site no longer works with Allpay. Payments go through Grow, reached through Make (the free plan):
 * scenario A opens the payment page, scenario B tells this site about a paid order (app/api/payments/grow/make/[secret]).
 * It is switched on per deployment with PAYMENT_PROVIDER=grow + GROW_TRANSPORT=make + the GROW_* variables (growMake.ts). A deployment
 * with no usable provider shows that payments are paused and no order is created.
 *
 * Production-only code path: only Grow through Make exists here. The per-city purchase and the Preview-only mock provider live on the
 * unreleased branch feat/landing-2026-12 and are NOT part of this build.
 */
export type PaymentProviderId = "grow";

export type PaymentPageResult =
  | { ok: true; paymentUrl: string; orderId: string; provider: PaymentProviderId; /** How long the page can be paid at. */ lifetimeMinutes: number }
  | { ok: false; error: string; code: CheckoutErrorCode };

/** The buyer as the payment provider needs them. name/phone come from the checkout form (buyerContact.ts) and are not stored here. */
export type PaymentClient = { name?: string | null; email?: string | null; phone?: string | null };

/** Which provider this deployment uses: "grow" only when PAYMENT_PROVIDER=grow, the transport is Make and its mode rules hold (growMake.ts); otherwise none. */
export function activePaymentProvider(): PaymentProviderId | null {
  const asked = (process.env.PAYMENT_PROVIDER ?? "").trim();
  if (asked === "grow" && growTransportIsMake() && growMakeConfig()) return "grow";
  return null;
}

/** A test payment page (Grow's sandbox, no real charge). The checkout page says so. */
export function paymentsAreTest(): boolean {
  return activePaymentProvider() === "grow" && growMakeConfig()?.mode === "sandbox";
}

/** Whether this deployment can take a payment at all (shown on the checkout page before the customer fills anything in). */
export function paymentsAvailable(): boolean {
  return activePaymentProvider() !== null;
}

export async function createPaymentPage(orderId: string, client: PaymentClient, options: { claimToken?: string } = {}): Promise<PaymentPageResult> {
  if (activePaymentProvider() === "grow") {
    const result = await createGrowMakePaymentPage(orderId, client, options);
    return result.ok ? { ...result, provider: "grow", lifetimeMinutes: GROW_PAGE_LIFETIME_MINUTES } : result;
  }
  console.error("[payments] no payment provider is connected on this deployment: no payment page was created.");
  return { ok: false, error: PAYMENTS_PAUSED_AR, code: "payments_paused" };
}

export { PAYMENTS_PAUSED_AR };
