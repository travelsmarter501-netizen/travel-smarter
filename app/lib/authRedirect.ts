/**
 * The ONE place that decides where an auth flow may send the user back to.
 *
 * Login, signup, Google OAuth and /auth/callback all carry a `next` path (e.g. "/claim-purchase" after a
 * guest purchase) so the user returns to what they were doing once signed in. They all use these helpers,
 * so the rules cannot drift apart: `next` must be a plain same-site path -- never an absolute URL, a
 * protocol-relative "//host", a backslash trick, or anything with control characters -- and it must not
 * point back into the auth pages themselves (which could loop).
 *
 * Pure functions, safe to import from both client and server code.
 */
export const DEFAULT_NEXT_PATH = "/account";

const MAX_NEXT_LENGTH = 2048;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
const AUTH_PAGES = /^\/(login|signup|forgot-password|auth)(\/|\?|#|$)/;

export function safeNextPath(value: string | null | undefined, fallback: string = DEFAULT_NEXT_PATH): string {
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_NEXT_LENGTH) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\") || CONTROL_CHARS.test(value)) return fallback;
  if (AUTH_PAGES.test(value)) return fallback;

  // Same-origin check on the parsed form: whatever the browser would resolve must stay on this site.
  try {
    const base = "http://same-site.invalid";
    const parsed = new URL(value, base);
    if (parsed.origin !== base) return fallback;
    return parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return fallback;
  }
}

function withNext(path: string, next: string): string {
  const safe = safeNextPath(next);
  return safe === DEFAULT_NEXT_PATH ? path : `${path}?next=${encodeURIComponent(safe)}`;
}

/** "/login" (+ "?next=..." unless it is just the default landing page). */
export function loginHref(next: string): string {
  return withNext("/login", next);
}

/** "/signup" (+ "?next=..." unless it is just the default landing page). */
export function signupHref(next: string): string {
  return withNext("/signup", next);
}

/** "/forgot-password" (+ "?next=..." unless it is just the default landing page): where a pending purchase claim is resumed after the reset. */
export function forgotPasswordHref(next: string): string {
  return withNext("/forgot-password", next);
}

/**
 * Where the password-reset email link leads: through /auth/callback (which turns the link into a session) and on to
 * /reset-password, carrying the in-app path to continue to afterwards (e.g. /claim-purchase) as that page's own `next`.
 */
export function resetPasswordCallbackUrl(origin: string, next: string): string {
  const resetPath = withNext("/reset-password", next);
  return authCallbackUrl(origin, resetPath, "recovery");
}

/**
 * Which sign-in flow a return to /auth/callback belongs to. Display only: it chooses the message when the flow did not complete
 * (a cancelled Google sign-in, an expired confirmation link, a link opened in another browser). It never grants anything and a
 * missing or unknown value is treated as "unknown" (links sent before this marker existed).
 */
export type AuthFlow = "google" | "signup" | "recovery";
export function parseAuthFlow(value: string | null | undefined): AuthFlow | null {
  return value === "google" || value === "signup" || value === "recovery" ? value : null;
}

/** The absolute URL Supabase sends the browser back to after Google / email confirmation. */
export function authCallbackUrl(origin: string, next: string, flow?: AuthFlow): string {
  const url = new URL("/auth/callback", origin);
  url.searchParams.set("next", safeNextPath(next));
  if (flow) url.searchParams.set("flow", flow);
  return url.toString();
}
