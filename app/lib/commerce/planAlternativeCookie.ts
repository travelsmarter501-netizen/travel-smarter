import "server-only";
import { cookies } from "next/headers";

/**
 * Which shorter request the server itself suggested after a refusal (owner, 2026-12-09): the answers hash of that suggestion
 * (personalizedAnswersHash, no answers, no email, no ids). When the customer pays for exactly those answers, the server builds and judges
 * the plan again whatever its length (preflightPersonalizedPlan judgeAsAlternative) and stores the judged plan.
 *
 * Set and read on the server only (httpOnly): together with the draft's own "shortenedFrom" it means the check of an alternative does not
 * hang on one browser value. Neither can loosen anything: either one only ADDS the check; without both, a request is a direct request with
 * the published scope. It grants nothing.
 *
 * Lifetime: replaced by the next suggestion, removed once an order exists for that same request (clearPlanAlternativeCookieFor; an
 * order for other answers leaves it), else expires after 6 hours. It matches only the exact answers it was made for (destination, interests, length/dates, stay): any change is a direct request.
 */
const PLAN_ALTERNATIVE_COOKIE = "ts_plan_alternative";
const PLAN_ALTERNATIVE_MAX_AGE_SECONDS = 6 * 60 * 60;

/** Server Action only. */
export async function setPlanAlternativeCookie(answersHash: string): Promise<void> {
  const store = await cookies();
  store.set(PLAN_ALTERNATIVE_COOKIE, answersHash, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: PLAN_ALTERNATIVE_MAX_AGE_SECONDS,
  });
}

/** Server Action only: removes the marker if it is the one for these answers. */
export async function clearPlanAlternativeCookieFor(answersHash: string): Promise<void> {
  const store = await cookies();
  if (store.get(PLAN_ALTERNATIVE_COOKIE)?.value === answersHash) store.delete(PLAN_ALTERNATIVE_COOKIE);
}

export async function isSuggestedAlternative(answersHash: string): Promise<boolean> {
  const store = await cookies();
  return store.get(PLAN_ALTERNATIVE_COOKIE)?.value === answersHash;
}
