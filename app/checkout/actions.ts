"use server";

import { createClient } from "../../utils/supabase/server";
import { createPendingOrder, createGuestPendingOrder } from "../lib/orders";
import { generateClaimToken, normalizeGuestEmail } from "../lib/commerce/claimToken";
import { createCustomPlanPendingOrder } from "../lib/customPlanCommerce";
import { createPaymentPage, paymentsAvailable } from "../lib/payments/provider";
import { paymentsPausedResult } from "../lib/payments/paused";
import { INVALID_BUYER_CONTACT_AR, normalizeFullName, normalizeIsraeliMobile, TERMS_NOT_ACCEPTED_AR } from "../lib/payments/buyerContact";
import { finishAttribution, recordOrderAttribution } from "../lib/commerce/orderAttribution";
import { resolveCheckoutProductSlugs, PRODUCT_SLUGS } from "../lib/commerce/catalog";
import type { CheckoutErrorCode, CheckoutPlanDayRefusal } from "../lib/commerce/checkoutErrors";

export type StartCheckoutResult =
  | { ok: true; paymentUrl: string; orderId: string }
  | {
      ok: false;
      error: string;
      /** Stable code the page maps to the visitor's language; `error` stays as the Arabic fallback. */ code?: CheckoutErrorCode;
      requiresLogin?: boolean;
      /** plan_day_refused (Personalized Plan, 2026-12-03): the day the server's check refused and its customer reason. */
      dayRefusal?: CheckoutPlanDayRefusal;
      /** plan_day_refused (2026-12-09): the longest shorter trip (same arrival and interests) whose plan passes, when one does. */
      suggestedDays?: number;
    };

function clientProfile(user: { email?: string | null; user_metadata?: Record<string, unknown> }) {
  const name = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : null;
  return { name, email: user.email ?? null };
}

/**
 * Checkout works for guests AND signed-in customers.
 *
 * - Signed in (verified session): exactly the previous flow -- the order is owned by that user from
 *   the start and the verified webhook grants the entitlement directly. `input.email` is ignored.
 * - Guest: an email is required (receipt/contact only -- never proof of ownership). The order has no
 *   owner; a one-time claim token is generated here, only its hash is stored, and the buyer returns
 *   from the payment provider to /claim-purchase?token=... to attach the paid order to an account.
 *
 * Prices and product metadata are never read from the browser: only cart ids / known slugs come in,
 * and the database computes the total.
 */
export async function startCartCheckout(input: {
  cartIds?: string[];
  productSlugs?: string[];
  email?: string;
  /** Full name + Israeli mobile number, required by the payment provider (passed on, not stored). */
  fullName?: string;
  phone?: string;
  acceptedTerms?: boolean;
  attribution?: unknown;
}): Promise<StartCheckoutResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let slugs: string[];
  try {
    slugs = resolveCheckoutProductSlugs(input);
  } catch {
    return { ok: false, error: "منتج غير صالح في السلة.", code: "invalid_product" };
  }

  if (slugs.length === 0) {
    return { ok: false, error: "السلة فارغة.", code: "empty_cart" };
  }
  if (input.acceptedTerms !== true) return { ok: false, error: TERMS_NOT_ACCEPTED_AR, code: "terms_not_accepted" };
  const fullName = normalizeFullName(input.fullName);
  const phone = normalizeIsraeliMobile(input.phone);
  if (!fullName || !phone) return { ok: false, error: INVALID_BUYER_CONTACT_AR, code: "invalid_buyer_contact" };

  // The Personalized Plan is bought from /planner (questionnaire -> review -> pay), never from the cart.
  if (slugs.includes(PRODUCT_SLUGS.personalizedPlan)) {
    return { ok: false, error: "الخطة المخصصة بتبدأ من صفحة المخطط: جاوب على الأسئلة أولًا ثم أكمل الدفع.", code: "planner_answers_required" };
  }

  // No usable payment provider on this deployment: stop BEFORE any order exists (nothing is charged, nothing is left pending).
  if (!paymentsAvailable()) return paymentsPausedResult();

  if (user) {
    const order = await createPendingOrder(slugs);
    if (!order.ok) {
      return { ok: false, error: order.error, code: order.code };
    }

    // Campaign attribution: best effort, bounded, runs alongside the payment-page request (see lib/commerce/orderAttribution.ts).
    const attribution = recordOrderAttribution(order.data.id, input.attribution);
    const result = await createPaymentPage(order.data.id, { name: fullName, phone, email: user.email ?? null });
    await finishAttribution(attribution);
    return result;
  }

  // ---- Guest checkout ----
  const email = normalizeGuestEmail(input.email);
  if (!email) {
    return { ok: false, error: "أدخل بريدًا إلكترونيًا صحيحًا — بنرسل عليه تأكيد الدفع.", code: "invalid_email" };
  }

  const claimToken = generateClaimToken();
  const order = await createGuestPendingOrder(slugs, email, claimToken);
  if (!order.ok) {
    return { ok: false, error: order.error, code: order.code };
  }

  const attribution = recordOrderAttribution(order.data.id, input.attribution);
  const result = await createPaymentPage(order.data.id, { name: fullName, phone, email }, { claimToken });
  await finishAttribution(attribution);
  return result;
}

export async function startCustomPlanCheckout(requestId: string): Promise<StartCheckoutResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "لازم تسجل الدخول لإتمام الدفع.", requiresLogin: true };
  }

  if (!paymentsAvailable()) return paymentsPausedResult();

  const pending = await createCustomPlanPendingOrder(requestId);
  if (!pending.ok) {
    return { ok: false, error: pending.error, requiresLogin: pending.requiresLogin };
  }

  if (pending.data.orderStatus === "paid") {
    return { ok: false, error: "هذا الطلب مدفوع مسبقًا." };
  }

  return createPaymentPage(pending.data.orderId, clientProfile(user));
}
