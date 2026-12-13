import { V2_PLANNER_INTERESTS } from "./v2PlannerTypes";
import type { V2PlannerInterest } from "./v2PlannerTypes";
import { parseIsoDate, inclusiveDayCount } from "./dateOnly";
import { isAvailablePlannerDestinationId, isPastTripStart, isServedPlannerDestinationId } from "./plannerDestinations";
import { tripLengthLimit, unavailableTripDates } from "./tripLengthLimits";
import { PRODUCT_SLUGS } from "../commerce/catalog";

/**
 * Personalized Plan -- the questionnaire answers a customer submits BEFORE paying.
 *
 * Plain module (no "server-only", no "use client"): the browser uses the TYPE and the destination helper
 * to render the review step; the server uses `normalizePersonalizedAnswers` as the one authority on what is
 * allowed to be stored. The browser's payload is never stored as-is: it is rebuilt field by field from this
 * allow-list (unknown keys are dropped, every value is range/enum checked), so what ends up in
 * personalized_plan_requests.answers is exactly this shape and nothing else.
 *
 * Answers are DATA ONLY. They never authorize anything -- generation is authorized by a paid request owned
 * by the signed-in user (begin_personalized_plan_generation), not by what the answers say.
 */

export const PERSONALIZED_ANSWERS_VERSION = 1;
export const MAX_PERSONALIZED_PLAN_DAYS = 10;
export const MAX_ACCOMMODATION_TEXT_LENGTH = 150;

export type PersonalizedPlanAnswers = {
  v: typeof PERSONALIZED_ANSWERS_VERSION;
  dateMode: "flexible" | "specific";
  /** flexible mode only */
  durationDays?: number;
  /** specific mode only (YYYY-MM-DD) */
  arrivalDate?: string;
  departureDate?: string;
  /** Authoritative trip length (1..10), derived on the server from the fields above. */
  days: number;
  /** [] when surpriseMe is true. */
  interests: V2PlannerInterest[];
  surpriseMe: boolean;
  accommodation: { booked: boolean; text?: string };
};

export type NormalizedPersonalizedAnswers = { destinationId: string; answers: PersonalizedPlanAnswers };

export type NormalizePersonalizedAnswersResult = ({ ok: true } & NormalizedPersonalizedAnswers) | { ok: false };

/**
 * Which destinations include that city's guide at no extra charge, decided by the destination the Personalized Plan was BOUGHT for
 * (personalized_plan_requests.destination_id): a Barcelona plan includes "barcelona-guide", a Prague plan includes "prague-guide", a
 * Budapest plan includes "budapest-guide" (owner decisions 2026-11-29), and a destination that is not listed here includes no guide.
 */
export const DESTINATION_INCLUDED_GUIDE_SLUG: Record<string, string> = {
  barcelona: PRODUCT_SLUGS.guide,
  prague: PRODUCT_SLUGS.pragueGuide,
  budapest: PRODUCT_SLUGS.budapestGuide,
};

/** The guide product slug a plan for this destination includes, or null when it includes none. */
export function includedGuideSlugForDestination(destinationId: string | null | undefined): string | null {
  if (!destinationId || !Object.prototype.hasOwnProperty.call(DESTINATION_INCLUDED_GUIDE_SLUG, destinationId)) return null;
  return DESTINATION_INCLUDED_GUIDE_SLUG[destinationId];
}

export function destinationIncludesGuide(destinationId: string | null | undefined): boolean {
  return includedGuideSlugForDestination(destinationId) !== null;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function cleanAccommodationText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_ACCOMMODATION_TEXT_LENGTH);
}

/**
 * `servingExisting` (server callers only, 2026-11-16): the answers serve something the customer already has -- an existing plan of THAT
 * city regenerated in place, found by the caller in the database for the signed-in user. Then a city closed to new requests is accepted
 * (plannerDestinations.ts `closedToNewRequests`). Never set it from anything the browser sends. Every other check is the same.
 */
export function normalizePersonalizedAnswers(rawAnswers: unknown, rawDestinationId: unknown, options: { servingExisting?: boolean } = {}): NormalizePersonalizedAnswersResult {
  const fail = { ok: false } as const;

  const destinationAccepted = options.servingExisting ? isServedPlannerDestinationId : isAvailablePlannerDestinationId;
  if (typeof rawDestinationId !== "string" || !destinationAccepted(rawDestinationId)) return fail;
  if (!isPlainObject(rawAnswers)) return fail;

  const dateMode = rawAnswers.dateMode;
  let days: number;
  const dates: Pick<PersonalizedPlanAnswers, "durationDays" | "arrivalDate" | "departureDate"> = {};

  if (dateMode === "flexible") {
    const duration = rawAnswers.durationDays;
    if (typeof duration !== "number" || !Number.isInteger(duration) || duration < 1 || duration > MAX_PERSONALIZED_PLAN_DAYS) return fail;
    days = duration;
    dates.durationDays = duration;
  } else if (dateMode === "specific") {
    const { arrivalDate, departureDate } = rawAnswers;
    if (typeof arrivalDate !== "string" || typeof departureDate !== "string") return fail;
    if (!parseIsoDate(arrivalDate) || !parseIsoDate(departureDate)) return fail;
    // A trip that already started is never planned or sold (2026-12-13); a plan the customer already has keeps its own dates.
    if (!options.servingExisting && isPastTripStart(rawDestinationId, arrivalDate)) return fail;
    const count = inclusiveDayCount(arrivalDate, departureDate);
    if (count === null || count < 1 || count > MAX_PERSONALIZED_PLAN_DAYS) return fail;
    // Temporary launch scope by date (tripLengthLimits.ts; Budapest's 2026/27 year-end holidays): refused here, before any order or plan.
    if (unavailableTripDates(rawDestinationId, arrivalDate, departureDate)) return fail;
    days = count;
    dates.arrivalDate = arrivalDate;
    dates.departureDate = departureDate;
  } else {
    return fail;
  }

  const surpriseMe = rawAnswers.surpriseMe === true;
  let interests: V2PlannerInterest[] = [];
  if (!surpriseMe) {
    const rawInterests = rawAnswers.interests;
    if (!Array.isArray(rawInterests) || rawInterests.length < 1 || rawInterests.length > V2_PLANNER_INTERESTS.length) return fail;
    if (!rawInterests.every((interest) => typeof interest === "string" && (V2_PLANNER_INTERESTS as readonly string[]).includes(interest))) return fail;
    if (new Set(rawInterests).size !== rawInterests.length) return fail;
    interests = [...(rawInterests as V2PlannerInterest[])].sort();
  }

  // Per-destination trip length (tripLengthLimits.ts; Budapest only today), on the server-derived day count -- flexible and dated alike.
  // An interest rule (Budapest nature only, 2026-12-12) never refuses answers that serve a plan the customer already has.
  const lengthLimit = tripLengthLimit(rawDestinationId, interests, surpriseMe, dates.arrivalDate);
  if (lengthLimit && days > lengthLimit.maxDays && !(lengthLimit.reason === "interests" && options.servingExisting)) return fail;

  const rawAccommodation = rawAnswers.accommodation;
  if (!isPlainObject(rawAccommodation) || typeof rawAccommodation.booked !== "boolean") return fail;
  let accommodation: PersonalizedPlanAnswers["accommodation"];
  if (rawAccommodation.booked) {
    const text = cleanAccommodationText(rawAccommodation.text);
    if (!text) return fail;
    accommodation = { booked: true, text };
  } else {
    accommodation = { booked: false };
  }

  return {
    ok: true,
    destinationId: rawDestinationId,
    answers: {
      v: PERSONALIZED_ANSWERS_VERSION,
      dateMode,
      ...dates,
      days,
      interests,
      surpriseMe,
      accommodation,
    },
  };
}
