import "server-only";
import { timingSafeEqual } from "node:crypto";
import { createServiceRoleClient } from "../../../utils/supabase/service-role";
import type { CheckoutErrorCode } from "../commerce/checkoutErrors";
import { isProductionDatabaseUrl, vercelEnvironment } from "./environment";
import { normalizeFullName, normalizeIsraeliMobile } from "./buyerContact";
import { orderDescription, plain, publicBaseUrl, type GrowMode } from "./grow";
import { isMakeWebhookUrl, readCreateAnswer, type MakeSettlement } from "./growMakeProtocol";

/**
 * Grow through Make.com (owner decision 2026-12-20: the free Make plan instead of Grow's paid direct API).
 *
 *   Scenario A (Make)  "create payment link": this site POSTs the order to A's webhook; A calls Grow's Create Payment Link and answers
 *                      { url, processId, processToken } in the same request (about 2.5 s in the sandbox).
 *   Scenario B (Make)  "payment notify": Grow notifies B, B asks Grow itself whether the payment is real (Get Payment Link Info,
 *                      statusCode "2" = paid; seen in a real sandbox payment on 2026-12-20), and only then calls
 *                      /api/payments/grow/make/<secret> on this site with { orderId, processId, transactionId, sum, statusCode }.
 *
 * Grow's own notification carries no signature, so nothing is believed because it arrived. This site believes a settlement only when
 *   1. the address carries the secret (GROW_NOTIFY_SECRET) that only Make and this server know;
 *   2. the order exists, is a Grow order, and its stored Grow process id equals the one in the message;
 *   3. the amount equals the order's price (settle_paid_order in the database, the same check every provider goes through).
 * The paid-or-not question itself was answered by Grow to Make, never by the browser.
 *
 * This file never grants anything: a believed settlement goes to settlePaidOrder (lib/commerce), the provider-neutral path.
 */

export type GrowMakeConfig = { mode: GrowMode; createUrl: string; apiKey: string | null; notifySecret: string; baseUrl: string };

/** Make answers within seconds; a payment page that takes longer than this is treated as "could not be prepared". */
const MAKE_TIMEOUT_MS = 20_000;

/**
 * Same environment rules as the direct Grow integration (growConfig): "live" only on Vercel Production with the production database;
 * Production only with "live"; anything else is the sandbox. Returns null, with the reason in the log (names only), when unusable.
 * Used when GROW_TRANSPORT=make.
 */
export function growMakeConfig(): GrowMakeConfig | null {
  const mode = (process.env.GROW_MODE ?? "").trim();
  const env = vercelEnvironment();
  const dbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const fail = (reason: string): null => {
    console.error(`[grow-make] not available on this deployment: ${reason}`);
    return null;
  };
  if (mode !== "sandbox" && mode !== "live") return fail("GROW_MODE must be 'sandbox' or 'live'.");
  if (mode === "live" && env !== "production") return fail("GROW_MODE=live is allowed on Vercel Production only.");
  if (mode === "live" && !isProductionDatabaseUrl(dbUrl)) return fail("GROW_MODE=live needs the production database.");
  if (env === "production" && mode !== "live") return fail("Vercel Production must use GROW_MODE=live.");

  const createUrl = (process.env.GROW_MAKE_CREATE_URL ?? "").trim();
  if (!isMakeWebhookUrl(createUrl) && !isLocalTestUrl(createUrl, mode)) return fail("GROW_MAKE_CREATE_URL must be the https webhook address of the Make scenario.");
  const notifySecret = (process.env.GROW_NOTIFY_SECRET ?? "").trim();
  if (notifySecret.length < 32) return fail("GROW_NOTIFY_SECRET must be at least 32 characters.");
  const baseUrl = publicBaseUrl();
  if (!baseUrl) return fail("NEXT_PUBLIC_SITE_URL (or a Vercel URL) is required for the return address.");
  const apiKey = (process.env.GROW_MAKE_API_KEY ?? "").trim() || null;
  return { mode, createUrl, apiKey, notifySecret, baseUrl };
}

/**
 * Local tests only: scenario A may be a fake server on this machine (http://127.0.0.1:<port>). Ignored on any Vercel deployment and
 * in live mode (same rule as GROW_API_BASE_URL in grow.ts).
 */
function isLocalTestUrl(value: string, mode: GrowMode): boolean {
  if (mode !== "sandbox" || process.env.VERCEL_ENV) return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" && (url.hostname === "127.0.0.1" || url.hostname === "localhost");
  } catch {
    return false;
  }
}

/** Whether this deployment talks to Grow through Make (GROW_TRANSPORT=make) rather than Grow's own API. */
export function growTransportIsMake(): boolean {
  return (process.env.GROW_TRANSPORT ?? "").trim() === "make";
}

export function makeSecretMatches(given: string): boolean {
  const expected = (process.env.GROW_NOTIFY_SECRET ?? "").trim();
  if (expected.length < 32) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Opens a Grow payment page for a pending order through Make scenario A. Same contract as createGrowPaymentPage. */
export async function createGrowMakePaymentPage(
  orderId: string,
  client: { name?: string | null; email?: string | null; phone?: string | null },
  options: { claimToken?: string } = {},
): Promise<{ ok: true; paymentUrl: string; orderId: string } | { ok: false; error: string; code: CheckoutErrorCode }> {
  const setupFailed = { ok: false as const, error: "تعذّر تجهيز الدفع حاليًا. حاول مرة أخرى بعد قليل، وإذا استمرت المشكلة تواصل معنا.", code: "payment_setup_failed" as const };
  const config = growMakeConfig();
  if (!config) return setupFailed;
  const fullName = normalizeFullName(client.name);
  const phone = normalizeIsraeliMobile(client.phone);
  if (!fullName || !phone) {
    console.error("[grow-make] no valid full name and mobile number for this payment page");
    return setupFailed;
  }

  const serviceRole = createServiceRoleClient();
  const { data: order, error } = await serviceRole
    .from("orders")
    .select("id, status, total_ils, currency")
    .eq("id", orderId)
    .maybeSingle<{ id: string; status: string; total_ils: number | string; currency: string | null }>();
  if (error || !order) return { ok: false, error: "الطلب غير موجود.", code: "order_not_found" };
  if (order.status !== "pending") return { ok: false, error: "هذا الطلب لم يعد بانتظار الدفع.", code: "order_not_pending" };
  if ((order.currency ?? "ILS").toUpperCase() !== "ILS") return setupFailed;
  const amount = Number(order.total_ils);
  if (!Number.isFinite(amount) || amount <= 0) return setupFailed;

  const successPath = options.claimToken
    ? `/claim-purchase?token=${encodeURIComponent(options.claimToken)}`
    : `/checkout/success?order_id=${encodeURIComponent(order.id)}`;
  const title = await orderDescription(serviceRole, order.id);

  let body: unknown;
  try {
    const response = await fetch(config.createUrl, {
      method: "POST",
      headers: { "content-type": "application/json", ...(config.apiKey ? { "x-make-apikey": config.apiKey } : {}) },
      body: JSON.stringify({
        orderId: order.id,
        amount,
        title,
        fullName: plain(fullName, 60),
        phone,
        email: client.email ?? "",
        successUrl: `${config.baseUrl}${successPath}`,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(MAKE_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.error(`[grow-make] scenario A answered HTTP ${response.status}`);
      return setupFailed;
    }
    body = await response.json().catch(() => null);
  } catch {
    console.error("[grow-make] scenario A could not be reached or timed out");
    return setupFailed;
  }

  const page = readCreateAnswer(body);
  if (!page) {
    console.error("[grow-make] scenario A answered without a Grow payment page and process id");
    return setupFailed;
  }

  const { error: updateError } = await serviceRole
    .from("orders")
    .update({ provider: "grow", provider_order_id: page.processId })
    .eq("id", order.id)
    .eq("status", "pending");
  if (updateError) {
    console.error("[grow-make] could not store the process id on the order:", updateError.code ?? "no-code");
    return setupFailed;
  }
  return { ok: true, paymentUrl: page.url, orderId: order.id };
}

/** Checks a settlement from scenario B against this site's own order. */
export async function verifySettlement(s: MakeSettlement): Promise<{ ok: true } | { ok: false; reason: string; temporary: boolean }> {
  const { data: order, error } = await createServiceRoleClient()
    .from("orders")
    .select("id, provider, provider_order_id")
    .eq("id", s.orderId)
    .maybeSingle<{ id: string; provider: string | null; provider_order_id: string | null }>();
  if (error) return { ok: false, reason: "lookup_failed", temporary: true };
  if (!order) return { ok: false, reason: "order_not_found", temporary: false };
  if (order.provider !== "grow" || order.provider_order_id !== s.processId) return { ok: false, reason: "process_mismatch", temporary: false };
  return { ok: true };
}
