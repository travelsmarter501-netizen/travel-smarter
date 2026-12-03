"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Price from "../Price";
import { formatPrice } from "../../lib/currency";
import { generatePersonalizedPlanAction, startComplimentaryPlan, startPersonalizedPlanCheckout } from "../../planner/actions";
import PlanGeneratingScreen from "./PlanGeneratingScreen";
import ScrollToTop from "../ScrollToTop";
import { useLanguage } from "../../lib/language";
import { usePlannerCopy } from "../../lib/usePlannerCopy";
import { useResetOnPageShow } from "../../lib/useResetOnPageShow";
import { fillCopy, type PlannerGenerateErrorCode } from "../../lib/plannerCopy";
import { clearPlannerDraft, parsePlannerDraft, readPlannerDraftRaw } from "../../lib/planner/plannerDraft";
import { readAttribution } from "../../lib/attribution";
import { destinationIncludesGuide } from "../../lib/planner/personalizedPlanAnswers";
import { interestGroupLabelForDestination } from "../../lib/planner/plannerDestinations";
import { V2_INTEREST_DISPLAY_GROUPS, isV2DisplayGroupActive } from "../../lib/planner/v2PlannerTypes";
import type { CheckoutErrorCode, CheckoutPlanDayRefusal, CheckoutPlanNotice } from "../../lib/commerce/checkoutErrors";
import type { ComplimentaryErrorCode } from "../../lib/commerce/personalizedPlan";

const noopSubscribe = () => () => {};

/** " (24 December)" in the page's language, or "" without a date (display only). */
function dayDate(iso: string | null, language: string): string {
  if (!iso) return "";
  const locale = language === "ar" ? "ar-u-nu-latn" : language === "he" ? "he" : "en-GB";
  return ` (${new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "long", timeZone: "UTC" })})`;
}

/**
 * /checkout for a Personalized Plan (/checkout?plan=personalized): a compact summary of what is being bought, the
 * guest email field, and the existing Allpay button.
 *
 * The summary is built from the draft the questionnaire left in this tab's session storage -- display only. Pressing
 * pay sends those answers to startPersonalizedPlanCheckout, which validates and re-builds them on the server, stores
 * them with the new order (one transaction, price from the database) and only then hands the customer to Allpay.
 * Nothing here decides the price, the destination that gets stored, or what is granted afterwards.
 */
export default function PersonalizedPlanCheckout({
  testMode = false,
  signedIn = false,
  priceIls,
  complimentary = false,
}: {
  testMode?: boolean;
  signedIn?: boolean;
  /**
   * True only for an allowlisted account (decided on the server). Replaces the Allpay button with "create my complimentary
   * plan": the same questionnaire, no payment. It is a UI switch only -- the server action re-checks the allowlist itself.
   */
  complimentary?: boolean;
  /** Display only -- the amount charged is computed in the database from the same products row. */
  priceIls: number | null;
}) {
  const { t, language } = useLanguage();
  const router = useRouter();
  const copy = usePlannerCopy();
  const summary = copy.checkoutSummary;

  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const rawDraft = useSyncExternalStore(noopSubscribe, readPlannerDraftRaw, () => null);
  const draft = useMemo(() => parsePlannerDraft(rawDraft), [rawDraft]);

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ code?: CheckoutErrorCode; message: string; dayRefusal?: CheckoutPlanDayRefusal } | null>(null);
  // Before payment (2026-12-03): the server's notices about the plan (an all-outdoor day). Paying needs one more press after reading them.
  const [notices, setNotices] = useState<CheckoutPlanNotice[] | null>(null);
  const [complimentaryError, setComplimentaryError] = useState<ComplimentaryErrorCode | null>(null);
  const [generateError, setGenerateError] = useState<PlannerGenerateErrorCode | null>(null);
  const [generating, setGenerating] = useState(false);
  // Once the request exists, a retry only re-runs the build -- it never creates a second request.
  const [createdRequestId, setCreatedRequestId] = useState<string | null>(null);

  // Back from the payment page can restore this page from Safari's back/forward cache with the button still in its processing state.
  const resetLoading = useCallback(() => setLoading(false), []);
  useResetOnPageShow(resetLoading);

  async function handlePay(acknowledgeNotices = false) {
    if (!draft) return;
    setLoading(true);
    setError(null);
    try {
      const result = await startPersonalizedPlanCheckout({ destinationId: draft.destinationId, answers: draft.rawAnswers, email: signedIn ? undefined : email, attribution: readAttribution(), acknowledgeNotices });
      if (!result.ok) {
        setLoading(false);
        if (result.code === "plan_notice_required" && result.notices?.length) {
          setNotices(result.notices);
          return;
        }
        setNotices(null);
        setError({ code: result.code, message: result.error, dayRefusal: result.dayRefusal });
        return;
      }
      window.location.href = result.paymentUrl;
      // If the browser never actually leaves (an in-app browser that blocks the navigation), do not leave the button disabled forever.
      window.setTimeout(() => setLoading(false), 15000);
    } catch {
      setLoading(false);
      setError({ message: copy.generateErrors.unexpected });
    }
  }

  /**
   * Allowlisted accounts: create the request (the server re-checks the allowlist), build the plan with the existing
   * authorized generation, and open it directly -- no payment step, no waiting page. While it builds, the generating screen shows.
   */
  async function handleComplimentary() {
    if (!draft) return;
    setGenerating(true);
    setComplimentaryError(null);
    setGenerateError(null);
    try {
      let requestId = createdRequestId;
      if (!requestId) {
        const created = await startComplimentaryPlan({ destinationId: draft.destinationId, answers: draft.rawAnswers });
        if (!created.ok) {
          setGenerating(false);
          setComplimentaryError(created.code);
          return;
        }
        requestId = created.requestId;
        setCreatedRequestId(requestId);
      }
      const built = await generatePersonalizedPlanAction(requestId);
      if (!built.ok) {
        setGenerating(false);
        setGenerateError(built.code);
        return;
      }
      clearPlannerDraft();
      router.push(`/smart-planner/barcelona-v2/saved/${built.planId}`);
    } catch {
      setGenerating(false);
      setGenerateError("unexpected");
    }
  }

  const destinationName = draft ? (copy.wizard.destinationNames[draft.destinationId] ?? draft.destinationId) : "";
  const days = draft?.answers.days ?? 0;
  const daysText = days === 1 ? `1 ${copy.wizard.dayOne}` : fillCopy(copy.mine.daysCount, { n: days });
  const interestsText = !draft
    ? ""
    : draft.answers.surpriseMe
      ? copy.wizard.surpriseMe
      : V2_INTEREST_DISPLAY_GROUPS.filter((group) => isV2DisplayGroupActive(draft.answers.interests, group))
          .map((group) => interestGroupLabelForDestination(draft.destinationId, group.id, language) ?? copy.wizard.interestGroups[group.id] ?? group.label)
          .join(language === "ar" ? "، " : ", ");
  const accommodationText = draft?.answers.accommodation.booked ? (draft.answers.accommodation.text ?? "") : summary.accommodationNotBooked;

  if (generating) return <PlanGeneratingScreen />;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <ScrollToTop />
      {testMode && <p className="inline-flex rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">{t.checkout.testBadge}</p>}
      <h1 className="mt-4 text-2xl font-bold text-slate-900">{t.checkout.title}</h1>

      {!mounted ? null : !draft ? (
        <div className="mt-6 text-center">
          <p className="text-sm font-semibold text-slate-900">{summary.missingTitle}</p>
          <p className="mt-1 text-sm leading-6 text-slate-600">{summary.missingBody}</p>
          <Link
            href="/planner"
            className="mt-5 flex w-full items-center justify-center rounded-full bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800"
          >
            {summary.backToPlanner}
          </Link>
        </div>
      ) : (
        <>
          <section className="mt-6 rounded-2xl border border-slate-200 p-4">
            <h2 dir="auto" className="text-base font-bold text-slate-900">
              {fillCopy(summary.title, { destination: destinationName })}
            </h2>
            <ul className="mt-3 space-y-1.5 text-sm text-slate-700">
              <li>{daysText}</li>
              <li dir="auto">{fillCopy(summary.interests, { interests: interestsText })}</li>
              <li dir="auto">{fillCopy(summary.accommodation, { accommodation: accommodationText })}</li>
            </ul>

            <div className="mt-4 border-t border-slate-100 pt-3">
              <p className="text-sm font-bold text-teal-800">{summary.includesHeading}</p>
              <ul className="mt-2 space-y-1.5 text-sm text-slate-800">
                <li className="flex gap-2">
                  <span aria-hidden="true">✓</span>
                  <span>{summary.includedPlan}</span>
                </li>
                <li className="flex gap-2">
                  <span aria-hidden="true">✓</span>
                  <span>{summary.includedPlans}</span>
                </li>
                {destinationIncludesGuide(draft.destinationId) && (
                  <li className="flex gap-2">
                    <span aria-hidden="true">✓</span>
                    <span>{fillCopy(summary.includedGuide, { destination: destinationName })}</span>
                  </li>
                )}
              </ul>
            </div>

            {priceIls !== null && (
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3 text-sm">
                <span className="font-semibold text-slate-600">{summary.price}</span>
                <Price ils={priceIls} className="text-xl font-extrabold text-slate-900" />
              </div>
            )}
          </section>

          {!complimentary && priceIls !== null && (
            <div className="mt-5 rounded-2xl bg-slate-50 px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-slate-700">{t.pricing.amountToPay}</span>
                {/* Always in shekels: that is the currency Allpay charges, whatever display currency is selected. */}
                <span dir="ltr" className="text-2xl font-extrabold text-slate-900">
                  {formatPrice(priceIls, "ILS")}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">{t.pricing.chargedInIls}</p>
            </div>
          )}

          {complimentary ? (
            <>
              {(complimentaryError || generateError) && (
                <p role="alert" className="mt-6 text-sm font-semibold text-rose-600">
                  {complimentaryError ? copy.complimentaryErrors[complimentaryError] : copy.generateErrors[generateError!]}
                </p>
              )}
              <button
                type="button"
                onClick={handleComplimentary}
                className="mt-6 flex w-full items-center justify-center rounded-full bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800"
              >
                {summary.complimentaryCta}
              </button>
            </>
          ) : (
            <>
            {!signedIn && (
              <div className="mt-6">
                <label htmlFor="checkout-email" className="mb-1.5 block text-sm font-semibold text-slate-800">
                  {summary.emailLabel}
                </label>
                <input
                  id="checkout-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  dir="ltr"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="example@email.com"
                  className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                />
                <p className="mt-2 text-xs leading-5 text-slate-500">{summary.emailHint}</p>
              </div>
            )}

            {error && (
              <div role="alert" className="mt-4 text-sm font-semibold text-rose-600">
                <p>
                  {error.code === "plan_day_refused" && error.dayRefusal
                    ? fillCopy(copy.acceptance.dayRefused, { day: error.dayRefusal.dayNumber, date: dayDate(error.dayRefusal.date, language), reason: copy.acceptance.reasons[error.dayRefusal.reason] })
                    : error.code
                      ? t.checkout.errors[error.code]
                      : error.message}
                </p>
                {(error.code === "plan_day_refused" || error.code === "plan_not_buildable") && (
                  <Link href="/planner?edit=1" className="mt-2 inline-block text-teal-700 hover:underline">
                    {summary.editAnswers}
                  </Link>
                )}
                {error.code === "planner_already_unlocked" && (
                  <Link href="/planner" className="mt-2 inline-block text-teal-700 hover:underline">
                    {copy.mine.title}
                  </Link>
                )}
              </div>
            )}

            {notices && (
              <div role="status" className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <p className="font-bold">{copy.acceptance.noticeTitle}</p>
                <ul className="mt-2 space-y-1.5">
                  {notices.map((notice) => (
                    <li key={notice.dayNumber}>
                      {fillCopy(copy.acceptance.noticeDay, { day: notice.dayNumber, date: dayDate(notice.date, language) })}
                      {notice.indoorAlternative ? ` ${copy.acceptance.noticeIndoor}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <button
              type="button"
              onClick={() => handlePay(notices !== null)}
              disabled={loading || (!signedIn && email.trim().length === 0)}
              className="mt-6 flex w-full items-center justify-center rounded-full bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800 disabled:opacity-60"
            >
              {loading ? t.checkout.redirecting : notices ? copy.acceptance.noticeConfirm : testMode ? t.checkout.payButtonTest : t.checkout.payButton}
            </button>

            </>
          )}

          <p className="mt-4 text-center">
            <Link href="/planner?edit=1" className="text-sm font-semibold text-teal-700 hover:underline">
              {summary.editAnswers}
            </Link>
          </p>
        </>
      )}
    </div>
  );
}
