"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "../../utils/supabase/client";
import { authCallbackUrl } from "./authRedirect";

export const RESEND_COOLDOWN_SECONDS = 60;

export type ResendState = "idle" | "sending" | "sent" | "failed";

/**
 * Re-sends the sign-up confirmation email (Supabase `auth.resend`, type "signup") for the address typed on the page, with a cooldown
 * so the button cannot be pressed again for RESEND_COOLDOWN_SECONDS. The link returns through /auth/callback (flow=signup) to `next`.
 * Supabase applies its own per-address and per-hour limits on top. Only the error code is logged, never the address.
 */
export function useResendConfirmation(next: string) {
  const [state, setState] = useState<ResendState>("idle");
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const startCooldown = useCallback(() => setCooldown(RESEND_COOLDOWN_SECONDS), []);

  const resend = useCallback(
    async (email: string) => {
      if (cooldown > 0 || state === "sending") return;
      setState("sending");
      const supabase = createClient();
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: email.trim(),
        options: { emailRedirectTo: authCallbackUrl(window.location.origin, next, "signup") },
      });
      if (error) {
        console.warn("[auth] resend confirmation failed:", error.code ?? "no-code", error.status ?? "");
        setState("failed");
        return;
      }
      setState("sent");
      setCooldown(RESEND_COOLDOWN_SECONDS);
    },
    [cooldown, next, state]
  );

  const reset = useCallback(() => setState("idle"), []);

  return { state, cooldown, resend, startCooldown, reset };
}
