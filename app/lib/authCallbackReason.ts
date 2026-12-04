import type { AuthFlow } from "./authRedirect";

// An email link that was already used, has expired, or is unknown.
const LINK_EXPIRED_CODES: readonly string[] = ["otp_expired", "flow_state_expired", "flow_state_not_found"];

/** What /login is told when a flow did not complete. Only these fixed words ever go into the URL (nothing technical, nothing personal). */
export type LoginReason = "auth" | "browser" | "link_expired" | "google_cancelled" | "confirmed";

/**
 * The reason shown on /login when /auth/callback could not finish a flow. Pure (covered by a script test).
 *
 * The email of a confirmation link IS confirmed by Supabase before it redirects to the callback, so when only the browser differs
 * (no PKCE verifier: the link was opened in the phone's mail app or another browser) the visitor is told their email is confirmed
 * and asked to sign in -- never "it failed". Links sent before the flow marker existed (flow = null) are email links: Google returns
 * always carry flow=google.
 */
export function loginReasonFor(flow: AuthFlow | null, failure: { providerError?: string | null; code?: string | null; mismatch?: boolean }): LoginReason {
  if (flow === "google") {
    if (failure.mismatch) return "browser";
    return failure.providerError === "access_denied" ? "google_cancelled" : "auth";
  }
  if (failure.mismatch) return "confirmed";
  if (LINK_EXPIRED_CODES.includes(failure.code ?? "") || failure.providerError === "access_denied") return "link_expired";
  return "auth";
}
