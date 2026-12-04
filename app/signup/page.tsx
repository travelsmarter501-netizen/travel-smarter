"use client";

import { Suspense, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Container from "../components/Container";
import GoogleAuthButton from "../components/auth/GoogleAuthButton";
import ClaimBrowserNotice from "../components/auth/ClaimBrowserNotice";
import PasswordInput from "../components/auth/PasswordInput";
import { createClient } from "../../utils/supabase/client";
import { authCallbackUrl, forgotPasswordHref, loginHref, safeNextPath } from "../lib/authRedirect";
import { authCopy } from "../lib/authCopy";
import { MIN_PASSWORD_LENGTH, isPlausibleEmail, signupErrorKey, type SignupErrorKey } from "../lib/authErrors";
import { useResendConfirmation } from "../lib/useResendConfirmation";
import { useLanguage } from "../lib/language";

type FieldErrors = { name?: boolean; email?: boolean; password?: boolean };

const INPUT_CLASS = "w-full rounded-xl border px-4 py-2.5 text-sm text-slate-900 outline-none focus:ring-2";
const inputState = (invalid: boolean) =>
  invalid ? "border-red-400 focus:border-red-500 focus:ring-red-100" : "border-slate-300 focus:border-teal-600 focus:ring-teal-100";

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { language } = useLanguage();
  const c = authCopy[language];
  const next = safeNextPath(searchParams.get("next"));
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorKey, setErrorKey] = useState<SignupErrorKey | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [confirmationSent, setConfirmationSent] = useState(false);
  const resend = useResendConfirmation(next);
  // A second press while the first request is still in flight is ignored (the disabled button alone can lose a fast double tap).
  const submitting = useRef(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    setErrorKey(null);

    const cleanEmail = email.trim();
    const errors: FieldErrors = {
      name: name.trim().length === 0,
      email: !isPlausibleEmail(cleanEmail),
      password: password.length < MIN_PASSWORD_LENGTH,
    };
    setFieldErrors(errors);
    if (errors.name || errors.email || errors.password) {
      const first = errors.name ? "name" : errors.email ? "email" : "password";
      document.getElementById(first)?.focus();
      return;
    }

    submitting.current = true;
    setLoading(true);
    const supabase = createClient();
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: { full_name: name.trim() },
        // The callback honors `next`, so a pending purchase or questionnaire survives email confirmation.
        emailRedirectTo: authCallbackUrl(window.location.origin, next, "signup"),
      },
    });
    submitting.current = false;

    if (error) {
      // Only the stable error code is logged (never the address or password), so a failure is diagnosable from the browser console.
      console.warn("[auth] sign-up failed:", error.code ?? "no-code", error.status ?? "");
      const key = signupErrorKey(error);
      setErrorKey(key);
      if (key === "invalidEmail") setFieldErrors({ email: true });
      if (key === "weakPassword") setFieldErrors({ password: true });
      setLoading(false);
      return;
    }

    // Supabase answers a sign-up for an address that is already registered with a user that has no identities (and sends no email).
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      setErrorKey("alreadyRegistered");
      setFieldErrors({ email: true });
      setLoading(false);
      return;
    }

    // Email confirmation is required in the Supabase project: signUp succeeds but returns no session until the visitor
    // opens the link in the email -- show the "check your email" state instead of pretending they are signed in.
    if (data.session) {
      router.push(next);
      router.refresh();
      return;
    }

    setConfirmationSent(true);
    resend.startCooldown();
    setLoading(false);
  }

  if (confirmationSent) {
    const check = c.signup.checkEmail;
    return (
      <main className="theme-brand flex min-h-[calc(100vh-4rem)] items-center py-12">
        <Container className="max-w-md">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8">
            <p className="text-4xl" aria-hidden="true">
              ✉️
            </p>
            <h1 className="mt-3 text-xl font-bold text-slate-900">{check.title}</h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              {check.body} <span dir="ltr" className="break-all font-semibold text-slate-900">{email.trim()}</span>
            </p>
            <p className="mt-2 text-sm leading-6 text-slate-600">{check.confirmThenReturn}</p>
            <p className="mt-2 text-xs leading-5 text-slate-500">{check.spam}</p>
            <ClaimBrowserNotice next={next} />

            <button
              type="button"
              onClick={() => resend.resend(email)}
              disabled={resend.cooldown > 0 || resend.state === "sending"}
              className="mt-5 inline-flex w-full items-center justify-center rounded-full border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60"
            >
              {resend.state === "sending" ? check.resending : resend.cooldown > 0 ? `${check.resend} (${resend.cooldown})` : check.resend}
            </button>
            <div aria-live="polite">
              {resend.state === "sent" && <p className="mt-2 text-xs font-semibold text-teal-700">{check.resent}</p>}
              {resend.state === "failed" && <p className="mt-2 text-xs font-semibold text-rose-600">{check.resendFailed}</p>}
            </div>

            <Link href={loginHref(next)} className="mt-5 inline-block text-sm font-semibold text-teal-700 hover:text-teal-800">
              {check.toLogin}
            </Link>
            <p className="mt-3">
              <button
                type="button"
                onClick={() => {
                  setConfirmationSent(false);
                  resend.reset();
                  setPassword("");
                }}
                className="touch-target text-xs font-semibold text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline"
              >
                {check.changeEmail}
              </button>
            </p>
          </div>
        </Container>
      </main>
    );
  }

  const fe = c.signup.fieldErrors;
  return (
    <main className="theme-brand flex min-h-[calc(100vh-4rem)] items-center py-12">
      <Container className="max-w-md">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h1 className="text-2xl font-bold text-slate-900">{c.signup.title}</h1>
          <p className="mt-1.5 text-sm text-slate-600">{c.signup.subtitle}</p>
          <ClaimBrowserNotice next={next} />

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            <div>
              <label htmlFor="name" className="mb-1.5 block text-sm font-semibold text-slate-800">
                {c.signup.name}
              </label>
              <input
                id="name"
                type="text"
                required
                autoComplete="name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: false }));
                }}
                aria-invalid={fieldErrors.name || undefined}
                aria-describedby={fieldErrors.name ? "name-error" : undefined}
                className={`${INPUT_CLASS} ${inputState(!!fieldErrors.name)}`}
                placeholder={c.signup.namePlaceholder}
              />
              {fieldErrors.name && (
                <p id="name-error" className="mt-1.5 text-xs font-semibold text-red-600">
                  {fe.nameRequired}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-slate-800">
                {c.common.email}
              </label>
              <input
                id="email"
                type="email"
                inputMode="email"
                required
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                dir="ltr"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: false }));
                  if (errorKey === "alreadyRegistered" || errorKey === "invalidEmail") setErrorKey(null);
                }}
                aria-invalid={fieldErrors.email || undefined}
                aria-describedby={fieldErrors.email ? "email-error" : undefined}
                className={`${INPUT_CLASS} ${inputState(!!fieldErrors.email)}`}
                placeholder={c.common.emailPlaceholder}
              />
              {fieldErrors.email && (
                <div id="email-error" className="mt-1.5 text-xs font-semibold leading-5 text-red-600">
                  <p>{errorKey === "alreadyRegistered" ? c.signup.errors.alreadyRegistered : fe.emailInvalid}</p>
                  {errorKey === "alreadyRegistered" && (
                    <p className="mt-1 flex flex-wrap gap-x-4">
                      <Link href={loginHref(next)} className="touch-target text-teal-700 hover:text-teal-800">
                        {c.signup.loginLink}
                      </Link>
                      <Link href={forgotPasswordHref(next)} className="touch-target text-teal-700 hover:text-teal-800">
                        {c.login.forgot}
                      </Link>
                    </p>
                  )}
                </div>
              )}
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-semibold text-slate-800">
                {c.common.password}
              </label>
              <PasswordInput
                id="password"
                required
                minLength={MIN_PASSWORD_LENGTH}
                autoComplete="new-password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: false }));
                }}
                invalid={!!fieldErrors.password}
                aria-describedby="password-hint"
                placeholder={c.signup.passwordHint}
              />
              <p id="password-hint" className={`mt-1.5 text-xs ${fieldErrors.password ? "font-semibold text-red-600" : "text-slate-500"}`}>
                {fieldErrors.password ? (errorKey === "weakPassword" ? c.signup.errors.weakPassword : fe.passwordShort) : c.signup.passwordHint}
              </p>
            </div>

            {errorKey && errorKey !== "alreadyRegistered" && errorKey !== "invalidEmail" && errorKey !== "weakPassword" && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm leading-6 text-red-700">
                {c.signup.errors[errorKey]}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              aria-busy={loading}
              className="w-full rounded-full bg-teal-700 px-5 py-2.5 pointer-coarse:py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800 disabled:opacity-60"
            >
              {loading ? c.signup.submitting : c.signup.submit}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-xs font-medium text-slate-400">{c.common.or}</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <GoogleAuthButton label={c.signup.google} next={next} />

          <p className="mt-6 text-center text-sm text-slate-600">
            {c.signup.haveAccount}{" "}
            <Link href={loginHref(next)} className="touch-target font-semibold text-teal-700 hover:text-teal-800">
              {c.signup.loginLink}
            </Link>
          </p>
        </div>
      </Container>
    </main>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={null}>
      <SignupForm />
    </Suspense>
  );
}
