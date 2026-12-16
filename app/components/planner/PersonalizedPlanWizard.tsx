"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import V2InterestSelector from "../smart-planner-v2/V2InterestSelector";
import { useLanguage } from "../../lib/language";
import { usePlannerCopy } from "../../lib/usePlannerCopy";
import { fillCopy, type PlannerGenerateErrorCode } from "../../lib/plannerCopy";
import { inclusiveDayCount } from "../../lib/planner/dateOnly";
import { writePlannerDraft, type PlannerAccommodationStatus, type PlannerDraft } from "../../lib/planner/plannerDraft";
import { CHECKOUT_PERSONALIZED } from "../../lib/planner/planLinks";
import { generateOwnerPlanAction } from "../../planner/actions";
import PlanGeneratingScreen from "./PlanGeneratingScreen";
import TextWithPrice from "../home/TextWithPrice";
import { QUIZ_CHOICE_BASE, QUIZ_PRESS, quizChoiceClass, quizHaptic } from "./quizFeedback";
import { PLAN_PRICE_ILS } from "../home/homeOffer";
import type { V2PlannerInterest } from "../../lib/planner/v2PlannerTypes";
import { PLANNER_DESTINATIONS, DEFAULT_PLANNER_DESTINATION_ID, interestGroupLabelForDestination, isAvailablePlannerDestinationId, isPreviewPlannerDestinationId, isServedPlannerDestinationId, plannerDestinationName, destinationTodayIso } from "../../lib/planner/plannerDestinations";
import { MAX_ACCOMMODATION_TEXT_LENGTH, MAX_PERSONALIZED_PLAN_DAYS } from "../../lib/planner/personalizedPlanAnswers";
import { tripDateMessages, tripLengthLimit, unavailableTripDates } from "../../lib/planner/tripLengthLimits";

/** "26 December" in the interface language (same as the checkout's). */
function shortDate(iso: string, language: string): string {
  const locale = language === "ar" ? "ar-u-nu-latn" : language === "he" ? "he" : "en-GB";
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "long", timeZone: "UTC" });
}

const noSubscription = () => () => {};

/** "YYYY-MM-DD" plus n days. */
function addDays(iso: string, n: number): string {
  const day = new Date(`${iso}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + n);
  return day.toISOString().slice(0, 10);
}

type DateMode = "flexible" | "specific";

const DAY_OPTIONS = Array.from({ length: MAX_PERSONALIZED_PLAN_DAYS }, (_, i) => i + 1);
type Step = 1 | 2 | 3 | 4;

/** Selected / unselected look of every choice in the questionnaire (Rhyme-like: light fill, dark text, thin blue frame). */
const choiceClass = (active: boolean) => `${QUIZ_CHOICE_BASE} ${quizChoiceClass(active)}`;

const NO_OWNED_CITIES: readonly string[] = [];

/**
 * Personalized Plan -- the free questionnaire.
 *
 * Nothing is generated here, nothing paid-for is shown, and no plan engine / guide data is imported: the four
 * questions only collect answers (destination, when, interests, accommodation). The last button saves them in this
 * tab's session storage (see lib/planner/plannerDraft.ts) and opens /checkout?plan=personalized, where a compact summary
 * and the pay button live. The server validates and stores the answers only when the customer presses pay there.
 *
 * `initialDraft` (only when the customer came back via "Edit answers") pre-fills every answer and opens the last step.
 * Everything the customer sees is bilingual through the site's language system (t.planner).
 */
export default function PersonalizedPlanWizard({
  initialDestinationId,
  initialDraft = null,
  ownedCityIds = NO_OWNED_CITIES,
  editPlanId = null,
  startOnInterests = false,
}: {
  initialDestinationId?: string;
  initialDraft?: PlannerDraft | null;
  /**
   * The cities open to the signed-in customer (decided on the server; per-city purchase 2026-12-13). For one of them the last step creates
   * the plan straight away -- no checkout, no payment; for any other city it goes to that city's checkout. The server re-checks the city on
   * the action itself, so this list only chooses the button.
   */
  ownedCityIds?: readonly string[];
  /** An owner editing one of their plans: the same questionnaire, pre-filled, whose last step regenerates THAT plan in place. */
  editPlanId?: string | null;
  /** A restored draft opens on the interests step instead of the last one (checkout: keep every day, change the interests). */
  startOnInterests?: boolean;
}) {
  const { language } = useLanguage();
  const router = useRouter();
  const plannerCopy = usePlannerCopy();
  const wizard = plannerCopy.wizard;
  const generateErrors = plannerCopy.generateErrors;

  const [step, setStep] = useState<Step>(initialDraft ? (startOnInterests ? 3 : 4) : 1);
  const [destinationId, setDestinationId] = useState<string>(
    initialDraft?.destinationId ?? (isAvailablePlannerDestinationId(initialDestinationId) ? (initialDestinationId as string) : DEFAULT_PLANNER_DESTINATION_ID)
  );
  /** This questionnaire ends in "Create my plan" (no payment) exactly when the selected city is one the customer has. */
  const owner = ownedCityIds.includes(destinationId);
  /** Show "yours" / price on the city buttons only to a customer who already has a city (and not while editing a plan, which keeps its city). */
  const showCityStatus = ownedCityIds.length > 0 && !editPlanId;
  const [dateMode, setDateMode] = useState<DateMode>(initialDraft?.answers.dateMode ?? "flexible");
  const [durationDays, setDurationDays] = useState(initialDraft?.answers.durationDays ?? 3);
  const [arrivalDate, setArrivalDate] = useState(initialDraft?.answers.arrivalDate ?? "");
  const [departureDate, setDepartureDate] = useState(initialDraft?.answers.departureDate ?? "");
  const [interests, setInterests] = useState<V2PlannerInterest[]>(initialDraft?.answers.interests ?? []);
  const [surpriseMe, setSurpriseMe] = useState(initialDraft?.answers.surpriseMe ?? false);
  const [accommodationStatus, setAccommodationStatus] = useState<PlannerAccommodationStatus | null>(initialDraft?.accommodationStatus ?? null);
  const [accommodationText, setAccommodationText] = useState(initialDraft?.answers.accommodation.text ?? "");
  const [saveFailed, setSaveFailed] = useState(false);
  const [creating, setCreating] = useState(false);
  // The server's answer to the last "create" and the answers it was for (answersKey below): it is cleared as soon as one of those answers
  // changes, and stays while the visitor only moves between steps (owner 2026-12-03). The next "create" asks the server again.
  // plan_not_accepted (owner 2026-12-12): no failed day or reason, only what works: suggestedDays (a shorter trip whose plan passes) of requestedDays.
  const [createError, setCreateError] = useState<{ code: PlannerGenerateErrorCode; answersKey: string; suggestedDays?: number; requestedDays?: number } | null>(null);

  const inputDir = language === "en" ? "ltr" : "rtl";

  // Client-side preview only; the server recomputes and re-validates everything.
  const previewDays = dateMode === "specific" && arrivalDate && departureDate ? inclusiveDayCount(arrivalDate, departureDate) : null;
  // Today in the destination city (destinationTodayIso): a trip cannot start before it; the server applies the same rule (isPastTripStart).
  // Read on the client only (the server snapshot is empty), so the server-rendered page never disagrees with the browser's clock.
  const todayIso = useSyncExternalStore(noSubscription, () => destinationTodayIso(destinationId), () => "");
  const pastStart = dateMode === "specific" && !editPlanId && !!todayIso && !!arrivalDate && arrivalDate < todayIso;
  const dateRangeError =
    pastStart
      ? wizard.errPastDate
      : dateMode === "specific" && arrivalDate && departureDate
      ? previewDays === null
        ? wizard.errDepartureBeforeArrival
        : previewDays > MAX_PERSONALIZED_PLAN_DAYS
          ? wizard.errMaxDays
          : null
      : null;

  // Per-destination trip length (lib/planner/tripLengthLimits.ts, Budapest only today): the same rule the server applies. It is never
  // applied silently: an answer over the limit blocks "next" with the reason and the visitor's options (fewer days / other dates / another
  // interest), and only the visitor's own click changes the length.
  const lengthLimit = tripLengthLimit(destinationId, surpriseMe ? [] : interests, surpriseMe, dateMode === "specific" ? arrivalDate : null);
  const tripDays = dateMode === "flexible" ? durationDays : previewDays;
  const overLimit = !!lengthLimit && tripDays !== null && tripDays > lengthLimit.maxDays && !dateRangeError;
  // A cap that only "every interest" lifts (Budapest 10 days, owner 2026-12-03): never greys out a length on the dates step and never
  // stops it there; the interests step shows the reason and the options (choose every interest, or the shorter length).
  const capLiftedByInterests = lengthLimit?.reason === "allInterests";
  const overLimitOnDates = overLimit && !capLiftedByInterests;
  const daysPhrase = (n: number) => (n === 1 ? wizard.daysPhraseOne : n === 2 ? wizard.daysPhraseTwo : fillCopy(wizard.daysPhraseMany, { n }));
  const lengthLimitText = (() => {
    if (!lengthLimit) return null;
    const city = wizard.destinationNames[destinationId] ?? plannerDestinationName(destinationId, language);
    const days = daysPhrase(lengthLimit.maxDays);
    if (lengthLimit.reason === "destination") return fillCopy(wizard.limitDestination, { city, days });
    if (lengthLimit.reason === "allInterests") return fillCopy(wizard.limitAllInterests, { city, days });
    const groups = lengthLimit.groupIds.map((id) => interestGroupLabelForDestination(destinationId, id, language) ?? wizard.interestGroups[id] ?? id).join(" + ");
    return fillCopy(lengthLimit.season ? wizard.limitWinterInterests : wizard.limitInterests, { interests: groups, city, days });
  })();
  const lengthFixText = (() => {
    if (!lengthLimit) return null;
    const orInterest = lengthLimit.reason === "interests";
    // One day: no "or fewer"; with dates, arrival and departure on the same day.
    if (lengthLimit.maxDays === 1) {
      if (dateMode === "flexible") return orInterest ? wizard.limitFixOneDayOrInterest : wizard.limitFixOneDay;
      return orInterest ? wizard.limitFixOneDateOrInterest : wizard.limitFixOneDate;
    }
    if (lengthLimit.reason === "allInterests") return fillCopy(dateMode === "flexible" ? wizard.limitFixDaysOrAll : wizard.limitFixDatesOrAll, { days: daysPhrase(lengthLimit.maxDays) });
    const template = dateMode === "flexible" ? (orInterest ? wizard.limitFixDaysOrInterest : wizard.limitFixDays) : orInterest ? wizard.limitFixDatesOrInterest : wizard.limitFixDates;
    return fillCopy(template, { days: daysPhrase(lengthLimit.maxDays) });
  })();

  // Temporary launch scope by date (same function as the server): dated trips touching those dates are refused with the message; the
  // dates are never changed for the visitor. Undated plans get a short note instead.
  const dateMessages = tripDateMessages(destinationId, language);
  const datesUnavailable = dateMode === "specific" && !!arrivalDate && !!departureDate && !dateRangeError && !!unavailableTripDates(destinationId, arrivalDate, departureDate);

  const accommodationTextRequired = accommodationStatus === "hotel" || accommodationStatus === "apartment";
  const stepValid: Record<Step, boolean> = {
    1: !!destinationId,
    2: (dateMode === "flexible" ? true : !!arrivalDate && !!departureDate && !dateRangeError) && !overLimitOnDates && !datesUnavailable,
    3: (interests.length >= 1 || surpriseMe) && !overLimit,
    4: accommodationStatus !== null && (!accommodationTextRequired || accommodationText.trim().length > 0),
  };
  const canContinue = stepValid[1] && stepValid[2] && stepValid[3] && stepValid[4];

  const buildAnswers = () => ({
    dateMode,
    ...(dateMode === "flexible" ? { durationDays } : { arrivalDate, departureDate }),
    interests: surpriseMe ? [] : interests,
    surpriseMe,
    accommodation: accommodationTextRequired ? { booked: true, text: accommodationText.trim() } : { booked: false },
  });
  // Exactly what "create" sends: the city and the answers the plan is built from.
  const answersKey = JSON.stringify([destinationId, buildAnswers()]);
  if (createError && createError.answersKey !== answersKey) setCreateError(null);

  // A city the customer does not have yet: save the answers in this tab and go to that city's checkout.
  function handleContinue() {
    if (!canContinue || accommodationStatus === null) return;
    const saved = writePlannerDraft({ destinationId, answers: buildAnswers(), accommodationStatus });
    if (!saved) {
      setSaveFailed(true);
      return;
    }
    router.push(CHECKOUT_PERSONALIZED);
  }

  // A city the customer has: create (or, when editing, regenerate in place) the plan with no payment. The city is verified on the server.
  // `length` (the suggested shorter trip): the same answers with that length, applied to the form too.
  async function handleCreate(length?: { durationDays: number } | { departureDate: string }) {
    if (!canContinue) return;
    const answers = { ...buildAnswers(), ...length };
    const key = JSON.stringify([destinationId, answers]);
    const requestedDays = tripDays ?? undefined;
    setCreating(true);
    setCreateError(null);
    try {
      const result = await generateOwnerPlanAction({ destinationId, answers, replacePlanId: editPlanId });
      if (result.ok) {
        router.push(`/smart-planner/barcelona-v2/saved/${result.planId}`);
        return;
      }
      setCreateError({ code: result.code, answersKey: key, suggestedDays: result.suggestedDays, requestedDays });
    } catch {
      setCreateError({ code: "unexpected", answersKey: key });
    }
    setCreating(false);
  }

  function applySuggestedLength(days: number) {
    if (dateMode === "flexible") {
      setDurationDays(days);
      void handleCreate({ durationDays: days });
    } else if (arrivalDate) {
      const end = addDays(arrivalDate, days - 1);
      setDepartureDate(end);
      void handleCreate({ departureDate: end });
    }
  }

  if (creating) return <PlanGeneratingScreen />;

  // Dates this destination does not offer: the message, and (after the dates step, e.g. an edited plan) a way back to the dates.
  const datesUnavailableBlock =
    datesUnavailable && dateMessages ? (
      <div role="alert" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-semibold leading-5 text-amber-900">
        <p>{dateMessages.unavailable}</p>
        {step !== 2 && (
          <button
            type="button"
            onClick={() => {
              quizHaptic();
              setStep(2);
            }}
            className={`mt-2 rounded-full border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 hover:border-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${QUIZ_PRESS}`}
          >
            {wizard.limitChangeDates}
          </button>
        )}
      </div>
    ) : null;

  // The reason and the options, on the step where the answer stopped fitting (dates, interests) and on the last step (an edited plan).
  const lengthLimitBlock =
    overLimit && lengthLimit ? (
      <div role="alert" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900">
        <p className="font-semibold">{lengthLimitText}</p>
        <p>{lengthFixText}</p>
        {(dateMode === "flexible" || step !== 2) && (
          <button
            type="button"
            onClick={() => {
              quizHaptic();
              if (dateMode === "flexible") setDurationDays(lengthLimit.maxDays);
              else setStep(2);
            }}
            className={`mt-2 rounded-full border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 hover:border-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${QUIZ_PRESS}`}
          >
            {dateMode === "flexible" ? fillCopy(wizard.limitUseMax, { days: daysPhrase(lengthLimit.maxDays) }) : wizard.limitChangeDates}
          </button>
        )}
      </div>
    ) : null;

  return (
    <div className="space-y-5">
      {owner && (editPlanId ? wizard.editingNote : wizard.ownerIntro) && (
        <p className="rounded-xl bg-teal-50 px-4 py-3 text-xs font-semibold leading-5 text-teal-800">{editPlanId ? wizard.editingNote : wizard.ownerIntro}</p>
      )}
      <div>
        <div className="flex items-center gap-1.5" role="list" aria-label={wizard.progressAria}>
          {([1, 2, 3, 4] as const).map((n) => (
            <span
              key={n}
              role="listitem"
              aria-current={step === n ? "step" : undefined}
              className={`h-1.5 flex-1 rounded-full transition-colors ${n <= step ? "bg-teal-700" : "bg-slate-200"}`}
            />
          ))}
        </div>
        <p className="mt-2 text-xs font-bold text-slate-500">{fillCopy(wizard.stepOf, { step, total: 4, label: wizard.stepLabels[step - 1] })}</p>
      </div>

      {step === 1 && (
        <div>
          <h2 className="text-base font-bold text-slate-900">{wizard.destinationTitle}</h2>
          <div className="mt-2 grid grid-cols-1 gap-2.5">
            {/* Selectable: publicly available cities (+ a local-preview city when that switch is on). Editing a plan keeps its city. */}
            {/* Editing an existing plan keeps its city even when that city is closed to new requests (the server re-checks the plan). */}
            {PLANNER_DESTINATIONS.filter((destination) => (isAvailablePlannerDestinationId(destination.id) || (!!editPlanId && isServedPlannerDestinationId(destination.id))) && (!editPlanId || destination.id === destinationId)).map((destination) => {
              const name = wizard.destinationNames[destination.id] ?? destination.name;
              const selected = destination.id === destinationId;
              return (
                <button
                  key={destination.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    if (destination.id !== destinationId) quizHaptic();
                    setDestinationId(destination.id);
                  }}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3.5 text-base font-bold ${choiceClass(selected)}`}
                >
                  <span>
                    {destination.flag} {name}
                    {isPreviewPlannerDestinationId(destination.id) && <span className="ms-2 text-xs font-semibold text-amber-700">(معاينة)</span>}
                  </span>
                  {/* Per-city purchase: a customer who has a city sees which ones are theirs and what another one costs. */}
                  {showCityStatus ? (
                    ownedCityIds.includes(destination.id) ? (
                      <span className="shrink-0 rounded-full bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-800">{wizard.cityOwnedBadge}</span>
                    ) : (
                      <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                        <TextWithPrice text={wizard.cityPriceBadge} ils={PLAN_PRICE_ILS} />
                      </span>
                    )
                  ) : (
                    selected && <span aria-hidden="true">✓</span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-slate-500">{wizard.availableNote}</p>
          {/* 2026-12-13 (landing redesign): the «قريبًا» list of other cities was removed on the owner's request; only the cities a visitor
              can buy are shown. */}
        </div>
      )}

      {step === 2 && (
        <div>
          <h2 className="text-base font-bold text-slate-900">{wizard.whenTitle}</h2>
          <div className="mt-2 grid grid-cols-2 gap-2.5">
            {(
              [
                { key: "flexible" as const, label: wizard.flexible },
                { key: "specific" as const, label: wizard.specificDates },
              ]
            ).map((option) => (
              <button
                key={option.key}
                type="button"
                aria-pressed={option.key === dateMode}
                onClick={() => {
                  if (option.key !== dateMode) quizHaptic();
                  setDateMode(option.key);
                }}
                className={`rounded-2xl border px-3 py-3 text-sm font-bold ${choiceClass(option.key === dateMode)}`}
              >
                {option.label}
              </button>
            ))}
          </div>

          {dateMode === "flexible" ? (
            <div className="mt-3">
              <span className="mb-1 block text-xs font-semibold text-slate-600">{wizard.howManyDays}</span>
              <div className="grid grid-cols-5 gap-2">
                {DAY_OPTIONS.map((count) => (
                  <button
                    key={count}
                    type="button"
                    aria-pressed={count === durationDays}
                    // Over this destination's limit: not selectable; the reason is shown under the buttons.
                    disabled={!!lengthLimit && !capLiftedByInterests && count > lengthLimit.maxDays}
                    onClick={() => {
                      if (count !== durationDays) quizHaptic();
                      setDurationDays(count);
                    }}
                    className={`rounded-xl border px-2 py-2.5 pointer-coarse:min-h-11 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40 ${choiceClass(count === durationDays)}`}
                  >
                    {count} {count === 1 ? wizard.dayOne : wizard.dayMany}
                  </button>
                ))}
              </div>
              {lengthLimit && !overLimit && !capLiftedByInterests && <p className="mt-2 text-xs text-slate-500">{lengthLimitText}</p>}
              {overLimitOnDates && lengthLimitBlock}
              {/* 2026-11-21: no holiday note here any more (owner: no repeated list of dates in the questionnaire). The plan without
                  dates carries one short line; the date scope is explained only when chosen dates touch it (datesUnavailableBlock). */}
            </div>
          ) : (
            <div className="mt-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-600">{wizard.arrivalDate}</span>
                  <input
                    type="date"
                    lang={language}
                    dir={inputDir}
                    aria-label={wizard.arrivalDate}
                    min={editPlanId || !todayIso ? undefined : todayIso}
                    value={arrivalDate}
                    onChange={(e) => setArrivalDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-400 focus-visible:ring-2 focus-visible:ring-teal-300"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-600">{wizard.departureDate}</span>
                  <input
                    type="date"
                    lang={language}
                    dir={inputDir}
                    aria-label={wizard.departureDate}
                    min={arrivalDate || (editPlanId || !todayIso ? undefined : todayIso)}
                    value={departureDate}
                    onChange={(e) => setDepartureDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-400 focus-visible:ring-2 focus-visible:ring-teal-300"
                  />
                </label>
              </div>
              {dateRangeError ? (
                <p className="text-xs font-semibold text-rose-600">{dateRangeError}</p>
              ) : (
                previewDays !== null && (
                  <p className="text-xs font-semibold text-teal-700">
                    {fillCopy(wizard.tripDatesChosen, { from: shortDate(arrivalDate, language), to: shortDate(departureDate, language) })} · {fillCopy(wizard.tripLength, { n: daysPhrase(previewDays) })}
                  </p>
                )
              )}
              {lengthLimit && !overLimit && !capLiftedByInterests && <p className="text-xs text-slate-500">{lengthLimitText}</p>}
              {overLimitOnDates && lengthLimitBlock}
              {datesUnavailableBlock}
            </div>
          )}
        </div>
      )}

      {step === 3 && (
        <div>
        <V2InterestSelector
          destinationId={destinationId}
          selected={interests}
          onChange={(next) => {
            // Toggling an interest always changes the selection (adds or removes it, and ends "Surprise me").
            if (surpriseMe || next.length !== interests.length || next.some((key) => !interests.includes(key))) quizHaptic();
            setInterests(next);
            setSurpriseMe(false);
          }}
          surpriseMeActive={surpriseMe}
          onSurpriseMe={() => {
            if (!surpriseMe) quizHaptic();
            setSurpriseMe(true);
            setInterests([]);
          }}
        />
        {lengthLimitBlock}
        {datesUnavailableBlock}
        </div>
      )}

      {step === 4 && (
        <div>
          <h2 className="text-base font-bold text-slate-900">{wizard.accommodationTitle}</h2>
          <div className="mt-2 grid grid-cols-3 gap-2.5">
            {(
              [
                { value: "hotel" as const, label: wizard.hotel },
                { value: "apartment" as const, label: wizard.apartment },
                { value: "not_booked" as const, label: wizard.notBooked },
              ]
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={option.value === accommodationStatus}
                onClick={() => {
                  if (option.value !== accommodationStatus) quizHaptic();
                  setAccommodationStatus(option.value);
                  if (option.value === "not_booked") setAccommodationText("");
                }}
                className={`rounded-2xl border px-2 py-4 text-sm font-bold ${choiceClass(option.value === accommodationStatus)}`}
              >
                {option.label}
              </button>
            ))}
          </div>

          {accommodationTextRequired && (
            <label className="mt-3 block">
              <span className="sr-only">{wizard.accommodationTextLabel}</span>
              <input
                type="text"
                dir="auto"
                maxLength={MAX_ACCOMMODATION_TEXT_LENGTH}
                aria-label={wizard.accommodationTextLabel}
                value={accommodationText}
                onChange={(e) => setAccommodationText(e.target.value)}
                placeholder={wizard.accommodationTextLabel}
                className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-300"
              />
            </label>
          )}
          {/* The hint keeps its space once the step is complete (hidden, not removed), so the continue button does not jump up under the finger. */}
          <p aria-hidden={stepValid[4]} className={`mt-2 text-xs text-slate-400 ${stepValid[4] ? "invisible" : ""}`}>
            {wizard.accommodationHint}
          </p>
          {lengthLimitBlock}
          {datesUnavailableBlock}
        </div>
      )}

      {saveFailed && (
        <p role="alert" className="text-center text-sm font-semibold text-rose-600">
          {wizard.draftSaveFailed}
        </p>
      )}

      {createError?.code === "plan_not_accepted" && (
        // Owner 2026-12-12 (as at the checkout, 2026-12-09): what works, said with confidence; no error colour, no failed day, no reason.
        <div role="status" className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm leading-6 text-teal-900">
          {createError.suggestedDays ? (
            <>
              <p className="font-semibold">
                {fillCopy(plannerCopy.acceptance.suggest, { days: daysPhrase(createError.suggestedDays), total: createError.requestedDays ?? "" })}
                {dateMode === "specific" && arrivalDate && (
                  <>
                    {" "}
                    {fillCopy(plannerCopy.acceptance.suggestDatedCoverage, {
                      start: shortDate(arrivalDate, language),
                      end: shortDate(addDays(arrivalDate, createError.suggestedDays - 1), language),
                    })}
                  </>
                )}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                <button
                  type="button"
                  onClick={() => applySuggestedLength(createError.suggestedDays as number)}
                  className="rounded-full bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                >
                  {fillCopy(plannerCopy.acceptance.suggestButton, { days: daysPhrase(createError.suggestedDays) })}
                </button>
                <button type="button" onClick={() => setStep(3)} className="text-xs font-semibold text-teal-700 hover:underline">
                  {plannerCopy.acceptance.keepDaysButton}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="font-semibold">{plannerCopy.acceptance.noSuggestion}</p>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="mt-2 inline-block rounded-full bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              >
                {plannerCopy.acceptance.keepDaysButton}
              </button>
            </>
          )}
        </div>
      )}
      {createError && createError.code !== "plan_not_accepted" && (
        <p role="alert" className="text-center text-sm font-semibold text-rose-600">
          {generateErrors[createError.code]}
        </p>
      )}

      <div className="flex items-center gap-2.5 pt-1">
        {step > 1 && (
          <button
            type="button"
            onClick={() => setStep((s) => (s - 1) as Step)}
            className={`rounded-full border border-slate-200 bg-white px-5 py-3.5 text-sm font-bold text-slate-700 hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${QUIZ_PRESS}`}
          >
            {wizard.back}
          </button>
        )}

        {step < 4 ? (
          <button
            type="button"
            onClick={() => setStep((s) => (s + 1) as Step)}
            disabled={!stepValid[step]}
            className={`flex flex-1 items-center justify-center rounded-full bg-teal-700 px-5 py-3.5 text-base font-semibold text-white shadow-sm hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:opacity-60 disabled:active:scale-100 ${QUIZ_PRESS}`}
          >
            {wizard.next}
          </button>
        ) : (
          <button
            type="button"
            onClick={owner ? () => void handleCreate() : handleContinue}
            disabled={!canContinue}
            className="flex flex-1 items-center justify-center rounded-full bg-teal-700 px-5 py-3.5 text-base font-semibold text-white shadow-sm transition-colors hover:bg-teal-800 disabled:opacity-60"
          >
            {owner ? (editPlanId ? wizard.updateMyPlan : wizard.createMyPlan) : wizard.continueToCheckout}
          </button>
        )}
      </div>
      {step === 4 && !owner && (
        <p className="text-center text-xs leading-5 text-slate-500">
          <TextWithPrice text={wizard.priceNote} ils={PLAN_PRICE_ILS} priceClassName="font-semibold text-slate-700" />
        </p>
      )}
    </div>
  );
}
