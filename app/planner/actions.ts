"use server";

import { createClient } from "../../utils/supabase/server";
import { createPaymentPage, type PaymentClient } from "../lib/payments/provider";
import { INVALID_BUYER_CONTACT_AR, normalizeFullName, normalizeIsraeliMobile, TERMS_NOT_ACCEPTED_AR } from "../lib/payments/buyerContact";
import { finishAttribution, recordOrderAttribution } from "../lib/commerce/orderAttribution";
import { generateClaimToken, hashClaimToken, normalizeGuestEmail } from "../lib/commerce/claimToken";
import {
  createComplimentaryPlanRequest,
  deleteOwnSavedPlan,
  generateOwnerPersonalizedPlan,
  generatePersonalizedPlanForRequest,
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
import { beginCityCheckout, hasCityAccess, recordPaymentSession, releaseCityCheckout, type CityCheckout } from "../lib/commerce/cityAccess";
import { normalizeEmailForClaim } from "../lib/commerce/claimEmail";
import { recoverGuestPurchases } from "../lib/commerce/recoverGuestPurchases";

/** Customer text (2026-12-03), AI-written, not reviewed by the owner. The page shows its own translation of the code. */
const PLAN_NOT_BUILDABLE_AR = "بهالتواريخ والاهتمامات في يوم ما إله برنامج كامل. غيّر التواريخ أو زيد اهتمام. ما انخصم منك أي مبلغ.";
const PLAN_DAY_REFUSED_AR = "لهالاختيار منقترح تضيف اهتمامات أو تغيّر مدة الرحلة، لتطلع خطتك بأحلى شكل.";
const PLAN_CHECK_UNAVAILABLE_AR = "ما قدرنا نجهّز خطتك هلق. جرّب كمان شوي — ما انخصم منك أي مبلغ.";
/** Per-city purchase (2026-12-13). AI-written, not reviewed by the owner; the page shows its own translation of the code. */
const CITY_ALREADY_OWNED_AR = "هذه المدينة مفتوحة لك — أنشئ خطتك بدون أي دفع جديد.";
const SIGN_IN_REQUIRED_AR = "للمتابعة بهذا البريد نحتاج التأكد أنه بريدك: سجّل دخولك، أو أنشئ حسابًا بنفس البريد وأكّده، ثم أكمل الدفع. لم يُخصم منك أي مبلغ.";
const CHECKOUT_IN_PROGRESS_AR = "صفحة الدفع قيد الفتح. انتظر بضع ثوانٍ ثم حاول مرة أخرى.";
const ORDER_CREATE_FAILED_AR = "تعذّر إنشاء الطلب. حاول مرة أخرى.";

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

/** The answers of create_city_plan_order that end the checkout without a payment page (null = go on). */
function checkoutStop(state: CityCheckout["state"]): StartCheckoutResult | null {
  if (state === "already_owned" || state === "claimable") return { ok: false, error: CITY_ALREADY_OWNED_AR, code: "city_already_owned" };
  if (state === "sign_in_required") return { ok: false, error: SIGN_IN_REQUIRED_AR, code: "sign_in_required", requiresLogin: true };
  if (state === "in_progress") return { ok: false, error: CHECKOUT_IN_PROGRESS_AR, code: "checkout_in_progress" };
  return null;
}

/**
 * Opens THE payment page of a freshly created city order and remembers it, so another attempt for the same city is sent to this same
 * page instead of a second one. If the page cannot be opened, the checkout is closed at once (the next attempt starts a fresh one).
 */
async function openCityPaymentPage(orderId: string, client: PaymentClient, options: { claimToken?: string } = {}): Promise<StartCheckoutResult> {
  const result = await createPaymentPage(orderId, client, options);
  if (!result.ok) {
    await releaseCityCheckout(orderId);
    return result;
  }
  // How long the page stays payable is the provider's fact (Grow: 10 minutes; the test provider: 30).
  const stored = await recordPaymentSession(orderId, result.provider, result.paymentUrl, result.lifetimeMinutes);
  return { ok: true, paymentUrl: stored ?? result.paymentUrl, orderId };
}

/**
 * Buying a city (per-city purchase, owner decision 2026-12-13): 39 ILS for ONE city = its personalized plans + its full guide.
 *   questionnaire (free, nothing generated) -> review -> THIS action -> payment page -> ... -> generatePersonalizedPlanAction.
 *
 * The browser sends only its raw questionnaire answers (and, for a guest, an email). Everything else is decided here and in the database:
 * the answers are re-validated and rebuilt from an allow-list, the city is checked against the server's list, and create_city_plan_order
 * (one transaction, one lock per buyer and city) decides whether a payment page may exist at all:
 *   - a city the buyer already has is never charged again (signed in: "already yours"; a paid guest purchase of their own confirmed email
 *     is attached instead; a guest is asked to sign in, with a message that says nothing about ownership);
 *   - one open payment page per buyer and city: a repeated request gets the same page, changed answers replace it.
 * The price comes from the database. Nothing is granted by this action: access comes only from the verified payment notification (and, for
 * a guest, from attaching the paid order to an account).
 */
export async function startPersonalizedPlanCheckout(input: {
  destinationId?: unknown;
  answers?: unknown;
  email?: unknown;
  /** The buyer's full name and Israeli mobile number (required by the payment provider; passed on, not stored). */
  fullName?: unknown;
  phone?: unknown;
  /** The terms-of-service box on the checkout form. */
  acceptedTerms?: unknown;
  attribution?: unknown;
  /** The draft's original length when the customer chose the suggested shorter plan; only ever adds the check. */
  shortenedFrom?: unknown;
}): Promise<StartCheckoutResult> {
  const normalized = normalizePersonalizedAnswers(input?.answers, input?.destinationId);
  if (!normalized.ok) {
    return { ok: false, error: "بيانات الخطة غير صالحة. راجع إجاباتك وحاول مرة أخرى.", code: "invalid_planner_answers" };
  }

  if (input?.acceptedTerms !== true) return { ok: false, error: TERMS_NOT_ACCEPTED_AR, code: "terms_not_accepted" };
  const fullName = normalizeFullName(input?.fullName);
  const phone = normalizeIsraeliMobile(input?.phone);
  if (!fullName || !phone) return { ok: false, error: INVALID_BUYER_CONTACT_AR, code: "invalid_buyer_contact" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const cityId = normalized.destinationId;
  const failed: StartCheckoutResult = { ok: false, error: ORDER_CREATE_FAILED_AR, code: "order_create_failed" };

  if (user) {
    // Only a CONFIRMED email may find a paid guest purchase (it is the proof of owning that mailbox).
    const accountEmail = user.email_confirmed_at ? normalizeEmailForClaim(user.email) : null;
    const buyer = { userId: user.id, cityId, answers: normalized.answers, accountEmail };

    // First, without creating anything: a city the customer already has (a stale tab, an old draft, a direct link) is never charged again.
    const gate = await beginCityCheckout({ ...buyer, dryRun: true });
    if (!gate) return failed;
    if (gate.state === "claimable") {
      // They paid for this city as a guest with this same confirmed email: attach that purchase now instead of charging again.
      await recoverGuestPurchases(user, { canWriteCookies: true });
      if (!(await hasCityAccess(user.id, cityId))) return failed;
    }
    const early = checkoutStop(gate.state);
    if (early) return early;

    // Before any order (owner, 2026-12-03): a request whose actual plan is not buildable, or fails the check, is refused here.
    const check = await checkBeforeOrder(cityId, normalized.answers, input?.shortenedFrom);
    if (!check.ok) return check.result;

    const begun = await beginCityCheckout(buyer);
    if (!begun) return failed;
    const stop = checkoutStop(begun.state);
    if (stop) return stop;
    if (begun.state === "reuse" && begun.orderId && begun.paymentUrl) return { ok: true, paymentUrl: begun.paymentUrl, orderId: begun.orderId };
    if (begun.state !== "created" || !begun.orderId) return failed;
    if (!(await bindAcceptedPlan(begun.orderId, check.accepted))) {
      await releaseCityCheckout(begun.orderId);
      return { ok: false, error: PLAN_CHECK_UNAVAILABLE_AR, code: "plan_check_unavailable" };
    }

    // Campaign attribution: best effort, bounded, alongside the payment-page request (see lib/commerce/orderAttribution.ts).
    const attribution = recordOrderAttribution(begun.orderId, input?.attribution);
    const result = await openCityPaymentPage(begun.orderId, { name: fullName, phone, email: user.email ?? null });
    await finishAttribution(attribution);
    return result;
  }

  // ---- Guest: same model as the cart checkout (email = receipt only; one-time claim token, only its hash is stored) ----
  const email = normalizeGuestEmail(input?.email);
  if (!email) {
    return { ok: false, error: "أدخل بريدًا إلكترونيًا صحيحًا — بنرسل عليه تأكيد الدفع.", code: "invalid_email" };
  }

  // A guest cannot be told what an email owns. When the email belongs to an account, or already paid for this city, the only answer is
  // "sign in to continue with this email": the same words in both cases, naming neither.
  const guestGate = await beginCityCheckout({ userId: null, cityId, answers: normalized.answers, guestEmail: email, dryRun: true });
  if (!guestGate) return failed;
  const guestEarly = checkoutStop(guestGate.state);
  if (guestEarly) return guestEarly;

  const check = await checkBeforeOrder(cityId, normalized.answers, input?.shortenedFrom);
  if (!check.ok) return check.result;

  const claimToken = generateClaimToken();
  const begun = await beginCityCheckout({ userId: null, cityId, answers: normalized.answers, claimTokenHash: hashClaimToken(claimToken), guestEmail: email });
  if (!begun) return failed;
  const stop = checkoutStop(begun.state);
  if (stop) return stop;
  // The same guest pressing pay again: the page they already have (its return link carries the claim token it was created with).
  if (begun.state === "reuse" && begun.orderId && begun.paymentUrl) return { ok: true, paymentUrl: begun.paymentUrl, orderId: begun.orderId };
  if (begun.state !== "created" || !begun.orderId) return failed;
  if (!(await bindAcceptedPlan(begun.orderId, check.accepted))) {
    await releaseCityCheckout(begun.orderId);
    return { ok: false, error: PLAN_CHECK_UNAVAILABLE_AR, code: "plan_check_unavailable" };
  }

  const attribution = recordOrderAttribution(begun.orderId, input?.attribution);
  const result = await openCityPaymentPage(begun.orderId, { name: fullName, phone, email }, { claimToken });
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
 * Creates -- or, with `replacePlanId`, regenerates in place ("Edit plan") -- one personalized plan in a city the customer OWNS, with no
 * payment. The user comes from the verified session; whether that city is open to them is decided by the database
 * (begin_city_plan_generation). For any other city they get `not_owner` and nothing is generated. No order, order item, payment, request
 * or grant is created.
 */
export async function generateOwnerPlanAction(input: { destinationId?: unknown; answers?: unknown; replacePlanId?: unknown }): Promise<OwnerPlanResult> {
  return generateOwnerPersonalizedPlan({ destinationId: input?.destinationId, answers: input?.answers, replacePlanId: input?.replacePlanId });
}

/**
 * Permanently deletes one of the signed-in customer's own saved plans. Only that plan row goes: the paid order, the payment and the
 * city access (so the customer may create plans there again) are untouched, and so are all other plans.
 */
export async function deleteSavedPlanAction(planId: string): Promise<DeleteSavedPlanResult> {
  return deleteOwnSavedPlan(planId);
}
