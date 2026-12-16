import { normalizePersonalizedAnswers, type PersonalizedPlanAnswers } from "./personalizedPlanAnswers";

/**
 * The hand-off from the planner questionnaire to /checkout.
 *
 * The questionnaire's last button saves the customer's raw answers in THIS tab's session storage (never in the URL,
 * never sent anywhere yet) and opens /checkout?plan=personalized. The checkout page reads them back only to SHOW a
 * summary and to send them to startPersonalizedPlanCheckout when the customer presses pay -- that server action
 * re-validates and re-builds the answers from an allow-list and stores them with the order before payment. The draft is
 * therefore display input only: it is never trusted, never an authorization, and nothing is stored on the server until
 * the customer pays (or at least presses the pay button).
 *
 * Session storage, so it normally dies with the tab; it is cleared once a purchase is confirmed. A copy is also kept in this
 * device's local storage for HANDOFF_TTL_MS (owner, 2026-12-04: answers must survive signing up): the sign-up confirmation link
 * usually opens in a NEW tab, which has an empty session storage, and would otherwise land on an empty checkout. The copy holds the
 * same questionnaire answers only (no email, no account data), expires on its own, and is removed with the session copy.
 */

const STORAGE_KEY = "travelSmarter:plannerDraft:v1";
const HANDOFF_KEY = "travelSmarter:plannerDraft:handoff:v1";
const HANDOFF_TTL_MS = 24 * 60 * 60 * 1000;

/** The local-storage copy, if it exists and has not expired (an expired copy is removed). */
function readHandoffDraft(): string | null {
  try {
    const raw = window.localStorage.getItem(HANDOFF_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    const { expiresAt, draft } = (parsed ?? {}) as { expiresAt?: unknown; draft?: unknown };
    if (typeof expiresAt !== "number" || typeof draft !== "string" || expiresAt < Date.now()) {
      window.localStorage.removeItem(HANDOFF_KEY);
      return null;
    }
    return draft;
  } catch {
    return null;
  }
}

export type PlannerAccommodationStatus = "hotel" | "apartment" | "not_booked";

/** What the wizard writes: the exact raw payload it will send to the server, plus its own UI-only accommodation choice. */
export type PlannerDraftInput = {
  destinationId: string;
  answers: Record<string, unknown>;
  accommodationStatus: PlannerAccommodationStatus;
  /** Checkout only: the customer chose the suggested shorter plan; the length they first asked for. Sent on pay (adds the check). */
  shortenedFrom?: number;
};

/** What readers get back: the raw payload (to send on pay) and a validated copy (for display / restoring the wizard). */
export type PlannerDraft = {
  destinationId: string;
  rawAnswers: Record<string, unknown>;
  answers: PersonalizedPlanAnswers;
  accommodationStatus: PlannerAccommodationStatus;
  shortenedFrom?: number;
};

const STATUSES: readonly string[] = ["hotel", "apartment", "not_booked"];

/** Pure: turns a stored string into a draft, or null if it is missing, malformed or fails the answer validation. */
export function parsePlannerDraft(raw: string | null, options: { servingExisting?: boolean } = {}): PlannerDraft | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const { destinationId, answers, accommodationStatus, shortenedFrom } = parsed as Record<string, unknown>;
    if (typeof destinationId !== "string" || !answers || typeof answers !== "object" || Array.isArray(answers)) return null;
    const normalized = normalizePersonalizedAnswers(answers, destinationId, options);
    if (!normalized.ok) return null;
    const status = typeof accommodationStatus === "string" && STATUSES.includes(accommodationStatus) ? (accommodationStatus as PlannerAccommodationStatus) : null;
    return {
      destinationId: normalized.destinationId,
      rawAnswers: answers as Record<string, unknown>,
      answers: normalized.answers,
      accommodationStatus: status ?? (normalized.answers.accommodation.booked ? "hotel" : "not_booked"),
      ...(typeof shortenedFrom === "number" && Number.isInteger(shortenedFrom) && shortenedFrom > normalized.answers.days ? { shortenedFrom } : {}),
    };
  } catch {
    return null;
  }
}

export function readPlannerDraftRaw(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(STORAGE_KEY) ?? readHandoffDraft();
  } catch {
    return null;
  }
}

export function readPlannerDraft(): PlannerDraft | null {
  return parsePlannerDraft(readPlannerDraftRaw());
}

export function writePlannerDraft(draft: PlannerDraftInput): boolean {
  if (typeof window === "undefined") return false;
  try {
    const value = JSON.stringify(draft);
    window.sessionStorage.setItem(STORAGE_KEY, value);
    try {
      window.localStorage.setItem(HANDOFF_KEY, JSON.stringify({ expiresAt: Date.now() + HANDOFF_TTL_MS, draft: value }));
    } catch {
      // no local storage (private mode, full): the draft still works in this tab
    }
    return true;
  } catch {
    return false; // blocked/full storage: the caller shows an error instead of navigating to an empty checkout
  }
}

export function clearPlannerDraft(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // nothing to clear
  }
  try {
    window.localStorage.removeItem(HANDOFF_KEY);
  } catch {
    // nothing to clear
  }
}
