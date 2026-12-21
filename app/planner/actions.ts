"use server";

import { createClient } from "../../utils/supabase/server";
import { createPaymentPage, paymentsAvailable } from "../lib/payments/provider";
import { paymentsPausedResult } from "../lib/payments/paused";
import { INVALID_BUYER_CONTACT_AR, normalizeFullName, normalizeIsraeliMobile, TERMS_NOT_ACCEPTED_AR } from "../lib/payments/buyerContact";
import { finishAttribution, recordOrderAttribution } from "../lib/commerce/orderAttribution";
import { generateClaimToken, hashClaimToken, normalizeGuestEmail } from "../lib/commerce/claimToken";
import {
  createComplimentaryPlanRequest,
  createPersonalizedPlanOrder,
  deleteOwnSavedPlan,
  generateOwnerPersonalizedPlan,
  generatePersonalizedPlanForRequest,
  ownsPersonalizedPlan,
  storeAcceptedPlan,
  type CreateComplimentaryRequestResult,
  type DeleteSavedPlanResult,
  type GeneratePersonalizedPlanResult,
  type OwnerPlanResult,
} from "../lib/commerce/personalizedPlan";
import { normalizePersonalizedAnswers } from "../lib/planner/personalizedPlanAnswers";
import { personalizedAnswersHash, preflightPersonalizedPlan, suggestedPlanLength, withTripLength, type AcceptedPlan } from "../lib/planner/planPreflight";
import { clearPlanAlternativeCookieFor, isSuggestedAlternative, setPlanAlternativeCookie } from "../lib/commerce/planAlternativeCookie";
import type { PersonalizedPlanAnswers } from "../lib/planner/personalizedPlanAnswers";
import type { StartCheckoutResult } from "../checkout/actions";

/** Customer text (2026-12-03), AI-written, not reviewed by the owner. The page shows its own translation of the code. */
const PLAN_NOT_BUILDABLE_AR = "بهالتواريخ والاهتمامات في يوم ما إله برنامج كامل. غيّر التواريخ أو زيد اهتمام. ما انخصم منك أي مبلغ.";
const PLAN_DAY_REFUSED_AR = "لهالاختيار منقترح تضيف اهتمامات أو تغيّر مدة الرحلة، لتطلع خطتك بأحلى شكل.";
const PLAN_CHECK_UNAVAILABLE_AR = "ما قدرنا نجهّز خطتك هلق. جرّب كمان شوي — ما انخصم منك أي مبلغ.";

/**
 * The check before any order (owner, 2026-12-03; planPreflight.ts): the server builds the request's actual plan and, in the acceptance
 * scope, judges every day. A refusal never creates an order or a payment page.
 */
async function checkBeforeOrder(
  destinationId: string,
  answers: PersonalizedPlanAnswers,
  shortenedFrom: unknown,
): Promise<{ ok: true; accepted: AcceptedPlan | null } | { ok: false; result: StartCheckoutResult }> {
  // A length the site suggested is judged whatever its length (owner, 2026-12-09). Known as such from the server's own cookie OR the
  // draft's "shortenedFrom"; either only adds the check, so neither can be used to skip it.
  const judgeAsAlternative =
    destinationId === "budapest" &&
    ((typeof shortenedFrom === "number" && Number.isInteger(shortenedFrom) && shortenedFrom > answers.days) ||
      (await isSuggestedAlternative(personalizedAnswersHash(destinationId, answers))));
  const check = await preflightPersonalizedPlan(destinationId, answers, { judgeAsAlternative });
  if (check.ok) return { ok: true, accepted: check.accepted };
  if (check.code === "plan_day_refused") {
    // Owner 2026-12-09: offer a length that works only when its own plan was built and judged; otherwise only "change the interests".
    const suggestedDays = (await suggestedPlanLength(destinationId, answers)) ?? undefined;
    if (suggestedDays) await setPlanAlternativeCookie(personalizedAnswersHash(destinationId, withTripLength(answers, suggestedDays)));
    return { ok: false, result: { ok: false, error: PLAN_DAY_REFUSED_AR, code: "plan_day_refused", dayRefusal: check.day, suggestedDays } };
  }
  return { ok: false, result: { ok: false, error: PLAN_NOT_BUILDABLE_AR, code: "plan_not_buildable" } };
}

/**
 * After the order exists, before the payment page: the accepted plan is bound to the order's request. Required plans must be stored. The
 * suggestion marker for these answers is then spent (the order carries its judged plan); a marker for other answers is left as it is.
 */
async function bindAcceptedPlan(orderId: string, accepted: AcceptedPlan | null): Promise<boolean> {
  if (!accepted) return true;
  const stored = await storeAcceptedPlan({ orderId }, accepted);
  if (stored) await clearPlanAlternativeCookieFor(accepted.answersHash);
  return stored || !accepted.required;
}

/**
 * Personalized Plan purchase, step 2 of the flow:
 *   questionnaire (free, nothing generated) -> review -> THIS action -> Grow payment page -> ... -> generatePersonalizedPlanAction.
 *
 * The browser sends only its raw questionnaire answers (and, for a guest, an email). Everything else is decided
 * here: the answers are re-validated and rebuilt from an allow-list, the destination is checked against the
 * server's list, the price comes from the database inside create_personalized_plan_order, and the order and its
 * stored answers are created in one SQL transaction. Nothing is granted by this action; entitlements still come
 * only from the verified payment notification (signed-in) or the guest claim.
 */
export async function startPersonalizedPlanCheckout(input: {
  destinationId?: unknown;
  answers?: unknown;
  email?: unknown;
  /** Full name + Israeli mobile number, required by the payment provider (passed on, not stored), and the terms box. */
  fullName?: unknown;
  phone?: unknown;
  acceptedTerms?: unknown;
  attribution?: unknown;
  /** The draft's original length when the customer chose the suggested shorter plan; only ever adds the check. */
  shortenedFrom?: unknown;
}): Promise<StartCheckoutResult> {
  const normalized = normalizePersonalizedAnswers(input?.answers, input?.destinationId);
  if (!normalized.ok) {
    return { ok: false, error: "بيانات الخطة غير صالحة. راجع إجاباتك وحاول مرة أخرى.", code: "invalid_planner_answers" };
  }

  // No usable payment provider on this deployment: stop BEFORE the plan check and before any order (nothing is charged, nothing is left pending).
  if (!paymentsAvailable()) return paymentsPausedResult();
  if (input?.acceptedTerms !== true) return { ok: false, error: TERMS_NOT_ACCEPTED_AR, code: "terms_not_accepted" };
  const fullName = normalizeFullName(input?.fullName);
  const phone = normalizeIsraeliMobile(input?.phone);
  if (!fullName || !phone) return { ok: false, error: INVALID_BUYER_CONTACT_AR, code: "invalid_buyer_contact" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    // The Personalized Plan is bought ONCE. An owner (a stale tab, an old draft, a direct link) is never charged again: the planner is
    // already unlocked for them and creating plans is free.
    if (await ownsPersonalizedPlan(user.id)) {
      return { ok: false, error: "مخطط الرحلات المخصص مفتوح لك مسبقًا — أنشئ خطتك بدون أي دفع جديد.", code: "planner_already_unlocked" };
    }
    // Before any order (owner, 2026-12-03): a request whose actual plan is not buildable, or fails the check, is refused here.
    const check = await checkBeforeOrder(normalized.destinationId, normalized.answers, input?.shortenedFrom);
    if (!check.ok) return check.result;
    const order = await createPersonalizedPlanOrder({ userId: user.id, destinationId: normalized.destinationId, answers: normalized.answers });
    if (!order.ok) return { ok: false, error: order.error, code: order.code };
    if (!(await bindAcceptedPlan(order.orderId, check.accepted))) return { ok: false, error: PLAN_CHECK_UNAVAILABLE_AR, code: "plan_check_unavailable" };

    // Campaign attribution: best effort, bounded, alongside the payment-page request (see lib/commerce/orderAttribution.ts).
    const attribution = recordOrderAttribution(order.orderId, input?.attribution);
    const result = await createPaymentPage(order.orderId, { name: fullName, phone, email: user.email ?? null });
    await finishAttribution(attribution);
    return result;
  }

  // ---- Guest: same model as the cart checkout (email = receipt only; one-time claim token, only its hash is stored) ----
  const email = normalizeGuestEmail(input?.email);
  if (!email) {
    return { ok: false, error: "أدخل بريدًا إلكترونيًا صحيحًا — بنرسل عليه تأكيد الدفع.", code: "invalid_email" };
  }

  const check = await checkBeforeOrder(normalized.destinationId, normalized.answers, input?.shortenedFrom);
  if (!check.ok) return check.result;

  const claimToken = generateClaimToken();
  const order = await createPersonalizedPlanOrder({
    userId: null,
    destinationId: normalized.destinationId,
    answers: normalized.answers,
    claimTokenHash: hashClaimToken(claimToken),
    guestEmail: email,
  });
  if (!order.ok) return { ok: false, error: order.error, code: order.code };
  if (!(await bindAcceptedPlan(order.orderId, check.accepted))) return { ok: false, error: PLAN_CHECK_UNAVAILABLE_AR, code: "plan_check_unavailable" };

  const attribution = recordOrderAttribution(order.orderId, input?.attribution);
  const result = await createPaymentPage(order.orderId, { name: fullName, phone, email }, { claimToken });
  await finishAttribution(attribution);
  return result;
}

/**
 * Builds the ONE plan a paid request entitles its owner to, from the answers stored on the server.
 * Only a request id is accepted; the user comes from the verified session and the answers from the database.
 */
export async function generatePersonalizedPlanAction(requestId: string): Promise<GeneratePersonalizedPlanResult> {
  return generatePersonalizedPlanForRequest(requestId);
}

/**
 * Complimentary (demo) plan for allowlisted accounts only -- the questionnaire is the normal one, only the payment step is
 * replaced. The browser sends just its raw answers; the server (1) takes the user from the verified session, (2) checks that
 * user against the server-side COMPLIMENTARY_USER_IDS allowlist, (3) re-validates and rebuilds the answers with exactly the
 * same normalizePersonalizedAnswers as a paid plan, and (4) stores a request that has NO order: no payment is created or
 * faked, nothing is granted, and nothing can be counted as revenue. The plan is then built with the very same one-request-one-plan
 * generation as a purchased one (generatePersonalizedPlanAction).
 */
export async function startComplimentaryPlan(input: { destinationId?: unknown; answers?: unknown }): Promise<CreateComplimentaryRequestResult> {
  const normalized = normalizePersonalizedAnswers(input?.answers, input?.destinationId);
  if (!normalized.ok) return { ok: false, code: "invalid_planner_answers" };
  // Demo accounts see the same check (nothing is paid).
  const check = await preflightPersonalizedPlan(normalized.destinationId, normalized.answers);
  if (!check.ok) return { ok: false, code: check.code === "plan_day_refused" ? "plan_day_refused" : "plan_not_buildable" };
  const created = await createComplimentaryPlanRequest({ destinationId: normalized.destinationId, answers: normalized.answers });
  if (created.ok && check.accepted && !(await storeAcceptedPlan({ requestId: created.requestId }, check.accepted)) && check.accepted.required) return { ok: false, code: "plan_check_unavailable" };
  return created;
}

/**
 * Creates -- or, with `replacePlanId`, regenerates in place ("Edit plan") -- one personalized plan for an OWNER of the Personalized Plan, with no
 * payment. The user comes from the verified session; whether they own the product is decided by the database
 * (user_owns_personalized_plan inside begin_owner_plan_generation). A non-owner gets `not_owner` and nothing is generated. No order, order item,
 * payment, request or entitlement is created.
 */
export async function generateOwnerPlanAction(input: { destinationId?: unknown; answers?: unknown; replacePlanId?: unknown }): Promise<OwnerPlanResult> {
  return generateOwnerPersonalizedPlan({ destinationId: input?.destinationId, answers: input?.answers, replacePlanId: input?.replacePlanId });
}

/**
 * Permanently deletes one of the signed-in customer's own saved plans. Only that plan row goes: the paid order, the payment and the
 * entitlements (so the customer stays an owner and may create plans again) are untouched, and so are all other plans.
 */
export async function deleteSavedPlanAction(planId: string): Promise<DeleteSavedPlanResult> {
  return deleteOwnSavedPlan(planId);
}
