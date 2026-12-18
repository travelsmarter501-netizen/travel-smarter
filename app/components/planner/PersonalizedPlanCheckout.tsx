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
import { clearPlannerDraft, parsePlannerDraft, readPlannerDraftRaw, writePlannerDraft } from "../../lib/planner/plannerDraft";
import { readAttribution } from "../../lib/attribution";
import { loginHref } from "../../lib/authRedirect";
import { destinationIncludesGuide } from "../../lib/planner/personalizedPlanAnswers";
import { interestGroupLabelForDestination } from "../../lib/planner/plannerDestinations";
import { V2_INTEREST_DISPLAY_GROUPS, isV2DisplayGroupActive } from "../../lib/planner/v2PlannerTypes";
import type { CheckoutErrorCode } from "../../lib/commerce/checkoutErrors";
import type { ComplimentaryErrorCode } from "../../lib/commerce/personalizedPlan";
import { BuyerContactFields, buyerContactReady, EMPTY_BUYER_CONTACT, type BuyerContact } from "../checkout/BuyerContactFields";
import { suggestEmailFix } from "../../lib/emailTypo";

const noopSubscribe = () => () => {};

/** " (24 December)" in the page's language, or "" without a date (display only). */
/** "14 January" in the page language (Latin digits in Arabic, like the rest of the checkout). */
function shortDate(iso: string, language: string): string {
  const locale = language === "ar" ? "ar-u-nu-latn" : language === "he" ? "he" : "en-GB";
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "long", timeZone: "UTC" });
}

/** Back to the interests step with the same answers (length, dates and stay unchanged; no interest is added). */
const EDIT_INTERESTS_HREF = "/planner?edit=1&focus=interests";

/** "YYYY-MM-DD" plus n days. */
function addDays(iso: string, n: number): string {
  const day = new Date(`${iso}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + n);
  return day.toISOString().slice(0, 10);
}

const NO_OWNED_CITIES: readonly string[] = [];

/**
 * /checkout for a Personalized Plan (/checkout?plan=personalized): a compact summary of what is being bought, the
 * guest email field, and the pay button.
 *
 * The summary is built from the draft the questionnaire left in this tab's session storage -- display only. Pressing
 * pay sends those answers to startPersonalizedPlanCheckout, which validates and re-builds them on the server, stores
 * them with the new order (one transaction, price from the database) and only then hands the customer to the payment provider.
 * Nothing here decides the price, the destination that gets stored, or what is granted afterwards.
 */
export default function PersonalizedPlanCheckout({
  testMode = false,
  signedIn = false,
  priceIls,
  complimentary = false,
  ownedCityIds = NO_OWNED_CITIES,
}: {
  testMode?: boolean;
  signedIn?: boolean;
  /**
   * True only for an allowlisted account (decided on the server). Replaces the pay button with "create my complimentary
   * plan": the same questionnaire, no payment. It is a UI switch only -- the server action re-checks the allowlist itself.
   */
  complimentary?: boolean;
  /** Display only -- the amount charged is computed in the database from the same products row. */
  priceIls: number | null;
  /** The cities already open to the signed-in customer (from the database). For one of them there is nothing to pay. */
  ownedCityIds?: readonly string[];
}) {
  const { t, language } = useLanguage();
  const router = useRouter();
  const copy = usePlannerCopy();
  const summary = copy.checkoutSummary;

  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const rawDraft = useSyncExternalStore(noopSubscribe, readPlannerDraftRaw, () => null);
  const draft = useMemo(() => parsePlannerDraft(rawDraft), [rawDraft]);

  const [email, setEmail] = useState("");
  const [contact, setContact] = useState<BuyerContact>(EMPTY_BUYER_CONTACT);
  // A likely typo in the email domain (gmial.com) is pointed out once the buyer leaves the field. Only a hint: it never blocks paying.
  const [emailTouched, setEmailTouched] = useState(false);
  const emailSuggestion = emailTouched ? suggestEmailFix(email) : null;
  const [loading, setLoading] = useState(false);
  // While the server builds and checks the plan the button says so; "redirecting" only once a payment page actually exists.
  const [redirecting, setRedirecting] = useState(false);
  const [error, setError] = useState<{ code?: CheckoutErrorCode; message: string; suggestedDays?: number; requestedDays?: number } | null>(null);
  const [complimentaryError, setComplimentaryError] = useState<ComplimentaryErrorCode | null>(null);
  const [generateError, setGenerateError] = useState<PlannerGenerateErrorCode | null>(null);
  const [generating, setGenerating] = useState(false);
  // Once the request exists, a retry only re-runs the build -- it never creates a second request.
  const [createdRequestId, setCreatedRequestId] = useState<string | null>(null);

  // Back from the payment page can restore this page from Safari's back/forward cache with the button still in its processing state.
  const resetLoading = useCallback(() => {
    setLoading(false);
    setRedirecting(false);
  }, []);
  useResetOnPageShow(resetLoading);

  /**
   * The customer's explicit choice of the suggested shorter plan (owner 2026-12-09): the same answers with the shorter length, saved as the
   * draft this page reads, so the summary shows the new coverage. Nothing is marked as checked here: pressing pay sends these answers (and
   * shortenedFrom, which with the server's own cookie makes it judge this length) and the server builds and judges that plan again, and
   * stores the judged plan for delivery. A dated plan keeps its first day.
   */
  function applySuggestedLength(days: number) {
    if (!draft) return;
    const raw = { ...draft.rawAnswers };
    if (draft.answers.dateMode === "flexible") raw.durationDays = days;
    else if (draft.answers.arrivalDate) raw.departureDate = addDays(draft.answers.arrivalDate, days - 1);
    const shortenedFrom = draft.shortenedFrom ?? draft.answers.days;
    if (!writePlannerDraft({ destinationId: draft.destinationId, answers: raw, accommodationStatus: draft.accommodationStatus, shortenedFrom })) return;
    setError(null);
  }

  async function handlePay() {
    if (!draft) return;
    setLoading(true);
    setRedirecting(false);
    setError(null);
    try {
      const result = await startPersonalizedPlanCheckout({
        destinationId: draft.destinationId,
        answers: draft.rawAnswers,
        email: signedIn ? undefined : email,
        fullName: contact.fullName,
        phone: contact.phone,
        acceptedTerms: contact.acceptedTerms,
        attribution: readAttribution(),
        shortenedFrom: draft.shortenedFrom,
      });
      if (!result.ok) {
        setLoading(false);
        setError({ code: result.code, message: result.error, suggestedDays: result.suggestedDays, requestedDays: draft.answers.days });
        return;
      }
      setRedirecting(true);
      window.location.href = result.paymentUrl;
      // If the browser never actually leaves (an in-app browser that blocks the navigation), do not leave the button disabled forever.
      window.setTimeout(() => {
        setLoading(false);
        setRedirecting(false);
      }, 15000);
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
  const daysPhrase = (n: number) => (n === 1 ? copy.wizard.daysPhraseOne : n === 2 ? copy.wizard.daysPhraseTwo : fillCopy(copy.wizard.daysPhraseMany, { n }));
  const daysText = days === 1 ? `1 ${copy.wizard.dayOne}` : days === 2 ? copy.wizard.daysPhraseTwo : fillCopy(copy.mine.daysCount, { n: days });
  const interestsText = !draft
    ? ""
    : draft.answers.surpriseMe
      ? copy.wizard.surpriseMe
      : V2_INTEREST_DISPLAY_GROUPS.filter((group) => isV2DisplayGroupActive(draft.answers.interests, group))
          .map((group) => interestGroupLabelForDestination(draft.destinationId, group.id, language) ?? copy.wizard.interestGroups[group.id] ?? group.label)
          .join(language === "ar" ? "، " : ", ");
  const accommodationText = draft?.answers.accommodation.booked ? (draft.answers.accommodation.text ?? "") : summary.accommodationNotBooked;

  if (generating) return <PlanGeneratingScreen />;

  // The city of this draft is already open to the customer (another tab, an old draft, a purchase attached meanwhile): no price, no pay
  // button -- the way to create the plan for free. The questionnaire keeps the answers (?edit=1) and ends in "Create my plan".
  if (mounted && draft && (ownedCityIds.includes(draft.destinationId) || error?.code === "city_already_owned")) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8">
        <ScrollToTop />
        <h1 className="text-2xl font-bold text-slate-900">{fillCopy(summary.ownedTitle, { destination: destinationName })}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">{summary.ownedBody}</p>
        {/* A full page load, so the questionnaire is decided again from the database (the city is open now). */}
        <a
          href="/planner?edit=1"
          className="mt-6 flex w-full items-center justify-center rounded-full bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800"
        >
          {summary.ownedCta}
        </a>
      </div>
    );
  }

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
              {draft.answers.dateMode === "specific" && draft.answers.arrivalDate && draft.answers.departureDate && (
                <li>{fillCopy(summary.coverage, { start: shortDate(draft.answers.arrivalDate, language), end: shortDate(draft.answers.departureDate, language) })}</li>
              )}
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
            {priceIls !== null && !complimentary && <p className="mt-1 text-xs text-slate-500">{fillCopy(summary.oncePerCity, { destination: destinationName })}</p>}
          </section>

          {!complimentary && priceIls !== null && (
            <div className="mt-5 rounded-2xl bg-slate-50 px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-slate-700">{t.pricing.amountToPay}</span>
                {/* Always in shekels: that is the currency the payment provider charges, whatever display currency is selected. */}
                <span dir="ltr" className="text-2xl font-extrabold text-slate-900">
                  {formatPrice(priceIls, "ILS")}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">{t.pricing.chargedInIls}</p>
            </div>
          )}

          {/* Landing redesign 2026-12 (text only): every step between paying and opening the plan, so nothing after payment is a surprise. */}
          {!complimentary && (
            <section className="mt-5 rounded-2xl border border-slate-200 px-4 py-3.5">
              <h3 className="text-sm font-bold text-slate-900">{summary.afterTitle}</h3>
              <ol className="mt-2 space-y-1.5 text-sm leading-6 text-slate-700">
                {(signedIn ? summary.afterStepsSignedIn : summary.afterSteps).map((step, index) => (
                  <li key={step} className="flex gap-2.5">
                    <span aria-hidden="true" className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-bold text-teal-800">
                      {index + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
              {!signedIn && <p className="mt-2 text-xs leading-5 text-slate-500">{summary.afterNoEmail}</p>}
            </section>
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
                  onBlur={() => setEmailTouched(true)}
                  placeholder="example@email.com"
                  className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                />
                {emailSuggestion && (
                  <p role="status" className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    <span>
                      {summary.emailTypoAsk.split("{email}")[0]}
                      <bdi dir="ltr" className="font-semibold">{emailSuggestion}</bdi>
                      {summary.emailTypoAsk.split("{email}")[1]}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEmail(emailSuggestion)}
                      className="touch-target font-semibold text-teal-700 underline underline-offset-2 hover:text-teal-800"
                    >
                      {summary.emailTypoFix}
                    </button>
                  </p>
                )}
                <p className="mt-2 text-xs leading-5 text-slate-500">{summary.emailHint}</p>
                <p className="mt-2">
                  <Link href={loginHref("/checkout?plan=personalized")} className="touch-target text-sm font-semibold text-teal-700 hover:underline">
                    {summary.haveAccount}
                  </Link>
                </p>
              </div>
            )}
            <BuyerContactFields value={contact} onChange={setContact} />

            {error?.code === "plan_day_refused" && draft && (
              // Owner 2026-12-09: what works, said with confidence (not an error colour, no failed day, no reasons). Shortening is an explicit
              // choice; the other option keeps every day and goes back to the interests.
              <div role="status" className="mt-4 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm leading-6 text-teal-900">
                {error.suggestedDays ? (
                  <>
                    <p className="font-semibold">
                      {fillCopy(copy.acceptance.suggest, { days: daysPhrase(error.suggestedDays), total: error.requestedDays ?? draft.answers.days })}
                      {draft.answers.dateMode === "specific" && draft.answers.arrivalDate && (
                        <>
                          {" "}
                          {fillCopy(copy.acceptance.suggestDatedCoverage, {
                            start: shortDate(draft.answers.arrivalDate, language),
                            end: shortDate(addDays(draft.answers.arrivalDate, error.suggestedDays - 1), language),
                          })}
                        </>
                      )}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                      <button
                        type="button"
                        onClick={() => applySuggestedLength(error.suggestedDays as number)}
                        className="rounded-full bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                      >
                        {fillCopy(copy.acceptance.suggestButton, { days: daysPhrase(error.suggestedDays) })}
                      </button>
                      <Link href={EDIT_INTERESTS_HREF} className="text-xs font-semibold text-teal-700 hover:underline">
                        {copy.acceptance.keepDaysButton}
                      </Link>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="font-semibold">{copy.acceptance.noSuggestion}</p>
                    <Link
                      href={EDIT_INTERESTS_HREF}
                      className="mt-2 inline-block rounded-full bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                    >
                      {copy.acceptance.keepDaysButton}
                    </Link>
                  </>
                )}
              </div>
            )}

            {error && error.code !== "plan_day_refused" && (
              <div role="alert" className="mt-4 text-sm font-semibold text-rose-600">
                <p>{error.code ? t.checkout.errors[error.code] : error.message}</p>
                {error.code === "plan_not_buildable" && (
                  <Link href="/planner?edit=1" className="mt-2 inline-block text-teal-700 hover:underline">
                    {summary.editAnswers}
                  </Link>
                )}
                {error.code === "planner_already_unlocked" && (
                  <Link href="/planner" className="mt-2 inline-block text-teal-700 hover:underline">
                    {copy.mine.title}
                  </Link>
                )}
                {error.code === "sign_in_required" && (
                  <Link href={loginHref("/checkout?plan=personalized")} className="mt-2 inline-block text-teal-700 hover:underline">
                    {summary.signInCta}
                  </Link>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => handlePay()}
              disabled={loading || (!signedIn && email.trim().length === 0) || !buyerContactReady(contact)}
              className="mt-6 flex w-full items-center justify-center rounded-full bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800 disabled:opacity-60"
            >
              {loading ? (redirecting ? t.checkout.redirecting : copy.acceptance.checking) : testMode ? t.checkout.payButtonTest : t.checkout.payButton}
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
