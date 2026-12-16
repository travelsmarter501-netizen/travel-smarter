import type { CheckoutErrorCode } from "../commerce/checkoutErrors";

/**
 * Owner decision 2026-12-16: the site no longer works with Allpay and its integration was removed. Until a new payment provider is
 * connected, every checkout stops here, BEFORE any order is created: nothing is charged and no payment page is opened. The next provider
 * (Grow) arrives with the per-city purchase (branch feat/landing-2026-12, lib/payments/provider.ts).
 */
export const PAYMENTS_PAUSED_AR = "الدفع متوقف مؤقتًا، وما انخصم منك إشي. جرّب كمان شوي، أو راسلنا.";

export function paymentsPausedResult(): { ok: false; error: string; code: CheckoutErrorCode } {
  return { ok: false, error: PAYMENTS_PAUSED_AR, code: "payments_paused" };
}
