"use client";

import { Suspense, useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Container from "../components/Container";
import GoogleAuthButton from "../components/auth/GoogleAuthButton";
import ClaimBrowserNotice from "../components/auth/ClaimBrowserNotice";
import PasswordInput from "../components/auth/PasswordInput";
import { createClient } from "../../utils/supabase/client";
import { forgotPasswordHref, safeNextPath, signupHref } from "../lib/authRedirect";
import { currentPlatformForWording } from "../lib/inAppBrowser";
import { recoverPurchasesAction } from "../claim-purchase/recoverAction";
import { authCopy } from "../lib/authCopy";
import { isPlausibleEmail, loginErrorKey } from "../lib/authErrors";
import { useResendConfirmation } from "../lib/useResendConfirmation";
import { useLanguage } from "../lib/language";

type LoginErrorState = "callbackFailed" | "browserMismatch" | "linkExpired" | "googleCancelled" | "wrongCredentials" | "emailNotConfirmed" | "genericError";

/** What /auth/callback put in the URL (fixed words only, see app/lib/authCallbackReason.ts). */
function errorFromUrl(value: string | null): LoginErrorState | null {
  switch (value) {
    case "auth":
      return "callbackFailed";
    case "browser":
      return "browserMismatch";
    case "link_expired":
      return "linkExpired";
    case "google_cancelled":
      return "googleCancelled";
    default:
      return null;
  }
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { language } = useLanguage();
  const c = authCopy[language];
  const next = safeNextPath(searchParams.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  // /auth/callback sends the user back here with ?error=... when Google / an email link did not complete, or ?notice=confirmed when the
  // email WAS confirmed but the link was opened in another browser (then only a sign-in is needed).
  const [errorKey, setErrorKey] = useState<LoginErrorState | null>(errorFromUrl(searchParams.get("error")));
  const confirmed = searchParams.get("notice") === "confirmed" && errorKey === null;
  const [resendEmailMissing, setResendEmailMissing] = useState(false);
  const resend = useResendConfirmation(next);
  const submitting = useRef(false);
  // Wording only: Safari on iPhone/iPad, Chrome on Android (the server render assumes iPhone, then the client corrects it).
  const otherBrowser = useSyncExternalStore(
    () => () => {},
    currentPlatformForWording,
    () => "ios" as const
  ) === "android" ? c.common.browserNames.chrome : c.common.browserNames.safari;

  // Supabase reports some email-link failures in the URL fragment (#error_code=otp_expired ...), which never reaches the server.
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.includes("error")) return;
    const params = new URLSearchParams(hash.slice(1));
    const code = params.get("error_code");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the URL fragment, which only exists in the browser
    setErrorKey(code === "otp_expired" ? "linkExpired" : "callbackFailed");
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setLoading(true);
    setErrorKey(null);
    resend.reset();

    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });

    if (error) {
      console.warn("[auth] sign-in failed:", error.code ?? "no-code");
      setErrorKey(loginErrorKey(error));
      setLoading(false);
      submitting.current = false;
      return;
    }

    // Attach any guest purchase made with this verified email before landing anywhere. Server-side and best effort: a failure here never
    // blocks the sign-in (the next sign-in, or a visit to /account, tries again).
    try {
      await recoverPurchasesAction();
    } catch {
      // nothing to do
    }

    router.push(next);
    router.refresh();
  }

  function handleResend() {
    const clean = email.trim();
    if (!isPlausibleEmail(clean)) {
      setResendEmailMissing(true);
      document.getElementById("email")?.focus();
      return;
    }
    setResendEmailMissing(false);
    void resend.resend(clean);
  }

  const offerResend = errorKey === "emailNotConfirmed" || errorKey === "linkExpired";

  return (
    <main className="theme-brand flex min-h-[calc(100vh-4rem)] items-center py-12">
      <Container className="max-w-md">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h1 className="text-2xl font-bold text-slate-900">{c.login.title}</h1>
          <p className="mt-1.5 text-sm text-slate-600">{c.login.subtitle}</p>
          <ClaimBrowserNotice next={next} />

          {confirmed && (
            <p role="status" className="mt-4 rounded-lg bg-teal-50 px-3 py-2 text-sm font-semibold leading-6 text-teal-800">
              {c.login.confirmedNotice}
            </p>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-slate-800">
                {c.common.email}
              </label>
              <input
                id="email"
                type="email"
                inputMode="email"
                required
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                dir="ltr"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setResendEmailMissing(false);
                }}
                aria-invalid={resendEmailMissing || undefined}
                className={`w-full rounded-xl border px-4 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 ${
                  resendEmailMissing ? "border-red-400 focus:border-red-500 focus:ring-red-100" : "border-slate-300 focus:border-teal-600 focus:ring-teal-100"
                }`}
                placeholder={c.common.emailPlaceholder}
              />
              {resendEmailMissing && <p className="mt-1.5 text-xs font-semibold text-red-600">{c.login.resendNeedsEmail}</p>}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-3">
                <label htmlFor="password" className="block text-sm font-semibold text-slate-800">
                  {c.common.password}
                </label>
                <Link href={forgotPasswordHref(next)} className="touch-target text-xs font-semibold text-teal-700 hover:text-teal-800">
                  {c.login.forgot}
                </Link>
              </div>
              <PasswordInput
                id="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                invalid={errorKey === "wrongCredentials"}
                placeholder={c.common.passwordPlaceholder}
              />
            </div>

            {errorKey && (
              <div role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm leading-6 text-red-700">
                <p>
                  {errorKey === "browserMismatch"
                    ? c.login.callbackBrowserMismatch.replace("{browser}", otherBrowser)
                    : errorKey === "callbackFailed"
                      ? c.login.callbackFailed
                      : c.login[errorKey]}
                </p>
                {offerResend && (
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={resend.cooldown > 0 || resend.state === "sending"}
                    className="mt-2 inline-flex items-center rounded-full border border-red-200 bg-white px-4 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 disabled:opacity-60"
                  >
                    {resend.state === "sending"
                      ? c.login.resendSending
                      : resend.cooldown > 0
                        ? `${c.login.resendConfirmation} (${resend.cooldown})`
                        : c.login.resendConfirmation}
                  </button>
                )}
              </div>
            )}
            <div aria-live="polite">
              {resend.state === "sent" && <p className="text-xs font-semibold text-teal-700">{c.login.resendSent}</p>}
              {resend.state === "failed" && <p className="text-xs font-semibold text-rose-600">{c.login.resendFailed}</p>}
            </div>

            <button
              type="submit"
              disabled={loading}
              aria-busy={loading}
              className="w-full rounded-full bg-teal-700 px-5 py-2.5 pointer-coarse:py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800 disabled:opacity-60"
            >
              {loading ? c.login.submitting : c.login.submit}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-xs font-medium text-slate-400">{c.common.or}</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <GoogleAuthButton label={c.login.google} next={next} />

          <p className="mt-6 text-center text-sm text-slate-600">
            {c.login.noAccount}{" "}
            <Link href={signupHref(next)} className="touch-target font-semibold text-teal-700 hover:text-teal-800">
              {c.login.signupLink}
            </Link>
          </p>
        </div>
      </Container>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
