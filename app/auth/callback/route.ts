import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "../../../utils/supabase/server";
import { loginHref, parseAuthFlow, safeNextPath } from "../../lib/authRedirect";
import { loginReasonFor } from "../../lib/authCallbackReason";
import { recoverGuestPurchases, type RecoverableUser } from "../../lib/commerce/recoverGuestPurchases";

const EMAIL_OTP_TYPES: readonly string[] = ["signup", "invite", "magiclink", "recovery", "email_change", "email"];

// What Supabase answers when the PKCE verifier of the browser that STARTED the sign-in is not the one finishing it: no verifier cookie at all
// (the sign-in began in another browser, e.g. TikTok -> Safari, or a confirmation email opened in the phone's mail app) or one that does not
// match the authorization code.
const BROWSER_MISMATCH_CODES: readonly string[] = ["pkce_code_verifier_not_found", "bad_code_verifier"];

// Once the visitor is signed in, attach any guest purchase made with their VERIFIED email (see recoverGuestPurchases) before they land.
async function recoverAfterSignIn(user: RecoverableUser | null | undefined) {
  await recoverGuestPurchases(user, { canWriteCookies: true });
}

// Handles the redirect back from Supabase for Google sign-in, the email-confirmation link and the password-reset link.
// Turns what Supabase hands back into a session, then sends the visitor on to where they were headed.
//   - `?code=`                  the normal (PKCE) return: exchanged for a session. The browser that STARTED the flow holds the
//                               matching verifier cookie, so this needs to be the same browser.
//   - `?token_hash=&type=`      an email link that carries its own proof (an email template that links straight here). It does not
//                               depend on which browser opens it, so it also works when the email is opened on another device.
//   - `?flow=`                  google / signup / recovery (lib/authRedirect.ts): only chooses the message if the flow did not complete.
// The destination is always `next`, a plain in-app path (see lib/authRedirect.ts) -- never an open redirect.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const flow = parseAuthFlow(searchParams.get("flow"));
  // Only a plain in-app path is ever honored (see lib/authRedirect.ts) -- `next` can't be an open redirect.
  const next = safeNextPath(searchParams.get("next"));

  // Google / Supabase reported a failure itself (the visitor cancelled at Google, an expired email link): don't try to exchange anything.
  const providerError = searchParams.get("error");
  const providerErrorCode = searchParams.get("error_code");
  const providerFailed = !!providerError || !!providerErrorCode || searchParams.has("error_description");
  let failure: { providerError?: string | null; code?: string | null; mismatch?: boolean } = { providerError, code: providerErrorCode };

  if (!providerFailed) {
    const supabase = await createClient();

    if (code) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        await recoverAfterSignIn(data?.user);
        return NextResponse.redirect(`${origin}${next}`);
      }
      const mismatch = BROWSER_MISMATCH_CODES.includes(error.code ?? "") || error.name === "AuthPKCECodeVerifierMissingError";
      failure = { code: error.code ?? null, mismatch };
      console.warn("[auth] callback: code exchange failed:", error.code ?? "no-code", flow ?? "no-flow");
    } else if (tokenHash && type && EMAIL_OTP_TYPES.includes(type)) {
      const { data, error } = await supabase.auth.verifyOtp({ type: type as EmailOtpType, token_hash: tokenHash });
      if (!error) {
        await recoverAfterSignIn(data?.user);
        return NextResponse.redirect(`${origin}${next}`);
      }
      failure = { code: error.code ?? null };
      console.warn("[auth] callback: email link verification failed:", error.code ?? "no-code", flow ?? "no-flow");
    }
  } else {
    console.warn("[auth] callback: provider returned an error:", providerErrorCode ?? providerError ?? "unknown", flow ?? "no-flow");
  }

  // A password-reset link that could not be used: the reset page itself explains it and offers a new link.
  if (flow === "recovery" || next === "/reset-password" || next.startsWith("/reset-password?")) {
    return NextResponse.redirect(`${origin}${next}`);
  }

  // Sign-in did not complete: back to the login page, keeping where the user was headed (e.g. /claim-purchase).
  const reason = loginReasonFor(flow, failure);
  const retry = new URL(loginHref(next), origin);
  if (reason === "confirmed") retry.searchParams.set("notice", "confirmed");
  else retry.searchParams.set("error", reason);
  return NextResponse.redirect(retry);
}
