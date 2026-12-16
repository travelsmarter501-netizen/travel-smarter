"use server";

import { createClient } from "../../utils/supabase/server";
import { normalizeGuestEmail } from "../lib/commerce/claimToken";
import { paymentsPausedResult } from "../lib/payments/paused";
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
export async function startCartCheckout(input: { cartIds?: string[]; productSlugs?: string[]; email?: string; attribution?: unknown }): Promise<StartCheckoutResult> {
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

  // The Personalized Plan is bought from /planner (questionnaire -> review -> pay), never from the cart.
  if (slugs.includes(PRODUCT_SLUGS.personalizedPlan)) {
    return { ok: false, error: "الخطة المخصصة بتبدأ من صفحة المخطط: جاوب على الأسئلة أولًا ثم أكمل الدفع.", code: "planner_answers_required" };
  }

  // No payment provider is connected (2026-12-16): stop before any order, for a signed-in buyer and a guest alike.
  if (!user && !normalizeGuestEmail(input.email)) {
    return { ok: false, error: "أدخل بريدًا إلكترونيًا صحيحًا — بنرسل عليه تأكيد الدفع.", code: "invalid_email" };
  }
  return paymentsPausedResult();
}

export async function startCustomPlanCheckout(requestId: string): Promise<StartCheckoutResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "لازم تسجل الدخول لإتمام الدفع.", requiresLogin: true };
  }

  void requestId;
  // No payment provider is connected (2026-12-16): stop before any order.
  return paymentsPausedResult();
}
