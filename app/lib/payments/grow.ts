import "server-only";
import { timingSafeEqual } from "node:crypto";
import { createServiceRoleClient } from "../../../utils/supabase/service-role";
import type { CheckoutErrorCode } from "../commerce/checkoutErrors";
import { isProductionDatabaseUrl, vercelEnvironment } from "./environment";
import { normalizeFullName, normalizeIsraeliMobile } from "./buyerContact";

/**
 * Grow (formerly Meshulam), "light" API: a payment page the customer is sent to, and a server-to-server notification when they paid.
 * Written from Grow's public documentation (developers.grow.business, read 2026-12-16 and 2026-12-18) BEFORE any sandbox account existed.
 * Documented and used here: the sandbox and production hosts ("Live environment" page), the createPaymentProcess answer
 * ({ status: 1, err: "", data: { url, processId, processToken } }), fullName + Israeli mobile phone as required fields (error 717),
 * getPaymentProcessInfo (the server-side look-up every notification is checked against), approveTransaction.
 * Still TO CONFIRM in the sandbox: the full list of statusCode values (the documentation shows only "2" = "שולם", paid), and the exact
 * content type of the notification post (documented only as "not JSON").
 *
 * What this file does NOT do: it never grants anything. A verified notification goes to settlePaidOrder (lib/commerce), the same
 * provider-neutral path every provider uses; the city, the price and who owns what stay in the database.
 */

export type GrowMode = "sandbox" | "live";

const HOSTS: Record<GrowMode, string> = {
  sandbox: "https://sandbox.meshulam.co.il",
  // Grow, "Live environment": every method except CreatePaymentLink is under https://secure.meshulam.co.il/api/light/server/1.0.
  live: "https://secure.meshulam.co.il",
};

const API_PATH = "/api/light/server/1.0";

/** Grow: "The URL will be valid for 10 min." The site stores this so a second attempt reuses the same page only while it can be paid. */
export const GROW_PAGE_LIFETIME_MINUTES = 10;

type GrowConfig = { mode: GrowMode; userId: string; pageCode: string; notifySecret: string; baseUrl: string; apiHost: string };

/**
 * Local tests only: GROW_API_BASE_URL may point the sandbox calls at a fake Grow server on this machine (http://127.0.0.1:<port>).
 * Ignored on any Vercel deployment and in live mode.
 */
function apiHost(mode: GrowMode): string {
  const override = (process.env.GROW_API_BASE_URL ?? "").trim();
  if (!override || mode !== "sandbox" || process.env.VERCEL_ENV) return HOSTS[mode];
  try {
    const url = new URL(override);
    if (url.protocol === "http:" && (url.hostname === "127.0.0.1" || url.hostname === "localhost")) return url.origin;
  } catch {
    // fall through
  }
  return HOSTS[mode];
}

/**
 * Grow mode rules (same spirit as the mock rules in environment.ts):
 *   - "live" only on Vercel Production, and only with the production database;
 *   - Vercel Production only with "live" (a sandbox page there would "sell" without charging);
 *   - anything else (Preview, local) uses the sandbox.
 * Returns null, with the reason in the server log (names only, never values), when Grow cannot be used on this deployment.
 */
export function growConfig(): GrowConfig | null {
  const mode = (process.env.GROW_MODE ?? "").trim();
  const env = vercelEnvironment();
  const dbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const fail = (reason: string): null => {
    console.error(`[grow] not available on this deployment: ${reason}`);
    return null;
  };
  if (mode !== "sandbox" && mode !== "live") return fail("GROW_MODE must be 'sandbox' or 'live'.");
  if (mode === "live" && env !== "production") return fail("GROW_MODE=live is allowed on Vercel Production only.");
  if (mode === "live" && !isProductionDatabaseUrl(dbUrl)) return fail("GROW_MODE=live needs the production database.");
  if (env === "production" && mode !== "live") return fail("Vercel Production must use GROW_MODE=live.");

  const userId = (process.env.GROW_USER_ID ?? "").trim();
  const pageCode = (process.env.GROW_PAGE_CODE ?? "").trim();
  const notifySecret = (process.env.GROW_NOTIFY_SECRET ?? "").trim();
  if (!userId || !pageCode) return fail("GROW_USER_ID and GROW_PAGE_CODE are required.");
  if (notifySecret.length < 32) return fail("GROW_NOTIFY_SECRET must be at least 32 characters.");

  const baseUrl = publicBaseUrl();
  if (!baseUrl) return fail("NEXT_PUBLIC_SITE_URL (or a Vercel URL) is required for the return and notification addresses.");
  return { mode, userId, pageCode, notifySecret, baseUrl, apiHost: apiHost(mode) };
}

/** Grow's servers must reach the notification address and the customer must come back to this site: a public https origin. */
export function publicBaseUrl(): string | null {
  const explicit = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim();
  const vercel = (process.env.VERCEL_BRANCH_URL ?? process.env.VERCEL_URL ?? "").trim();
  const base = explicit || (vercel ? `https://${vercel}` : "");
  if (!base) return null;
  try {
    const url = new URL(base);
    // Grow: "Must use an external URL and not localhost."
    if (url.protocol !== "https:" || url.hostname === "localhost" || url.hostname === "127.0.0.1") return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Grow: "Do not include any special characters" in descriptions and custom fields. Letters, digits and spaces only. */
export function plain(text: string, max = 60): string {
  return text
    .replace(/[^A-Za-z0-9֐-׿؀-ۿ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

const CITY_NAMES: Record<string, string> = { barcelona: "Barcelona", prague: "Prague", budapest: "Budapest" };

export async function orderDescription(serviceRole: ReturnType<typeof createServiceRoleClient>, orderId: string): Promise<string> {
  const { data } = await serviceRole.from("personalized_plan_requests").select("destination_id").eq("order_id", orderId).maybeSingle<{ destination_id: string }>();
  const city = data?.destination_id ? CITY_NAMES[data.destination_id] : undefined;
  return plain(city ? `Travel Smarter ${city} plan and guide` : "Travel Smarter travel plan");
}

export type GrowClient = { name?: string | null; email?: string | null; phone?: string | null };

/**
 * Opens a Grow payment page for a pending order. The order id travels as cField1 and comes back in the notification; the process id Grow
 * returns is stored on the order (provider_order_id) and the notification must carry the same one.
 */
export async function createGrowPaymentPage(
  orderId: string,
  client: GrowClient,
  options: { claimToken?: string } = {},
): Promise<{ ok: true; paymentUrl: string; orderId: string } | { ok: false; error: string; code: CheckoutErrorCode }> {
  const setupFailed = { ok: false as const, error: "تعذّر تجهيز الدفع حاليًا. حاول مرة أخرى بعد قليل، وإذا استمرت المشكلة تواصل معنا.", code: "payment_setup_failed" as const };
  const config = growConfig();
  if (!config) return setupFailed;
  // Required by Grow (error 717). The checkout actions validate both before any order exists; this is the last guard.
  const fullName = normalizeFullName(client.name);
  const phone = normalizeIsraeliMobile(client.phone);
  if (!fullName || !phone) {
    console.error("[grow] no valid full name and mobile number for this payment page");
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
  const sum = Number(order.total_ils);
  if (!Number.isFinite(sum) || sum <= 0) return setupFailed;

  const successPath = options.claimToken
    ? `/claim-purchase?token=${encodeURIComponent(options.claimToken)}`
    : `/checkout/success?order_id=${encodeURIComponent(order.id)}`;

  const form = new FormData();
  form.set("pageCode", config.pageCode);
  form.set("userId", config.userId);
  form.set("chargeType", "1");
  form.set("sum", sum.toFixed(2));
  form.set("description", await orderDescription(serviceRole, order.id));
  form.set("successUrl", `${config.baseUrl}${successPath}`);
  form.set("cancelUrl", `${config.baseUrl}/checkout/cancelled?order_id=${encodeURIComponent(order.id)}`);
  form.set("notifyUrl", `${config.baseUrl}/api/payments/grow/notify/${config.notifySecret}`);
  form.set("cField1", order.id);
  form.set("pageField[fullName]", plain(fullName, 60));
  form.set("pageField[phone]", phone);
  if (client.email) form.set("pageField[email]", client.email);

  let body: unknown;
  try {
    const response = await fetch(`${config.apiHost}${API_PATH}/createPaymentProcess`, { method: "POST", body: form, cache: "no-store" });
    body = await response.json().catch(() => null);
    if (!response.ok) {
      console.error(`[grow] createPaymentProcess HTTP ${response.status}`);
      return setupFailed;
    }
  } catch {
    console.error("[grow] createPaymentProcess could not be reached");
    return setupFailed;
  }

  const page = readCreateAnswer(body);
  if (!page) {
    console.error("[grow] createPaymentProcess answered without a payment URL and process id");
    return setupFailed;
  }

  const { error: updateError } = await serviceRole
    .from("orders")
    .update({ provider: "grow", provider_order_id: page.processId })
    .eq("id", order.id)
    .eq("status", "pending");
  if (updateError) {
    console.error("[grow] could not store the process id on the order:", updateError.code ?? "no-code");
    return setupFailed;
  }
  return { ok: true, paymentUrl: page.url, orderId: order.id };
}

/** Grow, "Regular Payment Response": { status: 1, err: "", data: { processId, processToken, url } }; anything else is a failure. */
export function readCreateAnswer(body: unknown): { url: string; processId: string } | null {
  if (!body || typeof body !== "object") return null;
  const root = body as Record<string, unknown>;
  if (String(root.status ?? "") !== "1") return null;
  const data = (root.data && typeof root.data === "object" ? root.data : {}) as Record<string, unknown>;
  const url = typeof data.url === "string" ? data.url : "";
  const processId = data.processId === undefined || data.processId === null ? "" : String(data.processId);
  if (!/^https:\/\//.test(url) || !processId) return null;
  return { url, processId };
}

/** The notification address carries a secret only Grow and this server know (the customer never sees it). */
export function notifySecretMatches(given: string): boolean {
  const expected = (process.env.GROW_NOTIFY_SECRET ?? "").trim();
  if (expected.length < 32) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export type GrowNotification = {
  /** Every field exactly as posted (strings), for approveTransaction, which wants them echoed back. */
  raw: Record<string, string>;
  orderId: string | null;
  processId: string | null;
  transactionId: string | null;
  sum: number | null;
  /** null when the notification carries no status code (the documentation's field table lists none). */
  statusCode: string | null;
};

/**
 * Grow posts form fields "the same way as you would send the data to CreatePaymentProcess". The documentation's example nests them under
 * `data` and the custom fields under `customFields`; accept both flat and bracketed names.
 */
export function readNotification(fields: Iterable<[string, string]>): GrowNotification {
  const raw: Record<string, string> = {};
  for (const [key, value] of fields) raw[key] = value;
  const pick = (...names: string[]): string | null => {
    for (const name of names) {
      const bracket = name.indexOf("[");
      const nested = bracket < 0 ? `data[${name}]` : `data[${name.slice(0, bracket)}]${name.slice(bracket)}`;
      for (const key of [name, nested]) {
        const value = raw[key];
        if (typeof value === "string" && value.trim() !== "") return value.trim();
      }
    }
    return null;
  };
  const cField1 = pick("cField1", "customFields[cField1]");
  const sumText = pick("sum");
  const sum = sumText === null ? null : Number(sumText);
  return {
    raw,
    orderId: cField1 && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cField1) ? cField1.toLowerCase() : null,
    processId: pick("processId"),
    transactionId: pick("transactionId"),
    sum: sum !== null && Number.isFinite(sum) ? sum : null,
    statusCode: pick("statusCode"),
  };
}

/**
 * TO CONFIRM: which status codes mean "paid". The documentation's only example pairs "2" with "שולם" (paid). A notification without any
 * status code is read as paid (Grow notifies after a payment); one with any other code is ignored and logged.
 */
export function notificationIsPaid(n: GrowNotification): boolean {
  return n.statusCode === null || n.statusCode === "2";
}

/**
 * A notification is believed only after Grow itself confirms it (no signature is documented):
 *   1. the secret notification address (checked by the route);
 *   2. the order id we sent (cField1) and the process id Grow gave for THAT order;
 *   3. getPaymentProcessInfo, asked by this server with that process id and the notification's process token: Grow must list the
 *      notification's transaction as paid (statusCode "2"). The amount Grow reports there is the one passed on, and settle_paid_order in
 *      the database checks it against the order's price.
 * A notification that fails 1-3 grants nothing. When Grow cannot be reached the answer is "lookup_failed" (the route answers 500, Grow
 * sends the notification again).
 */
export async function verifyNotification(n: GrowNotification): Promise<{ ok: true; orderId: string; sum: number; transactionId: string } | { ok: false; reason: string }> {
  if (!n.orderId) return { ok: false, reason: "no_order_id" };
  if (!n.processId) return { ok: false, reason: "no_process_id" };
  const { data: order, error } = await createServiceRoleClient()
    .from("orders")
    .select("id, provider, provider_order_id")
    .eq("id", n.orderId)
    .maybeSingle<{ id: string; provider: string | null; provider_order_id: string | null }>();
  if (error) return { ok: false, reason: "lookup_failed" };
  if (!order) return { ok: false, reason: "order_not_found" };
  if (order.provider !== "grow" || order.provider_order_id !== n.processId) return { ok: false, reason: "process_mismatch" };

  const processToken = pickRaw(n.raw, "processToken");
  if (!processToken || !n.transactionId) return { ok: false, reason: "no_process_token" };
  const info = await getPaymentProcessInfo(n.processId, processToken);
  if (info === "unreachable") return { ok: false, reason: "lookup_failed" };
  if (!info) return { ok: false, reason: "grow_lookup_refused" };
  const paid = info.find((t) => t.transactionId === n.transactionId && t.statusCode === "2");
  if (!paid || paid.sum === null) return { ok: false, reason: "not_paid_at_grow" };
  return { ok: true, orderId: order.id, sum: paid.sum, transactionId: paid.transactionId };
}

function pickRaw(raw: Record<string, string>, name: string): string | null {
  for (const key of [name, `data[${name}]`]) {
    const value = raw[key];
    if (typeof value === "string" && value.trim() !== "") return value.trim();
  }
  return null;
}

type GrowTransaction = { transactionId: string; statusCode: string; sum: number | null };

/**
 * Grow, "Get Payment Process Info": POST pageCode + processId + processToken; answers { status: 1, data: { transactions: [...] } }.
 * Returns the transactions, null when Grow answers but refuses (wrong process or token), "unreachable" when it cannot be asked.
 */
export async function getPaymentProcessInfo(processId: string, processToken: string): Promise<GrowTransaction[] | null | "unreachable"> {
  const config = growConfig();
  if (!config) return "unreachable";
  const form = new FormData();
  form.set("pageCode", config.pageCode);
  form.set("processId", processId);
  form.set("processToken", processToken);
  let body: unknown;
  try {
    const response = await fetch(`${config.apiHost}${API_PATH}/getPaymentProcessInfo`, { method: "POST", body: form, cache: "no-store" });
    if (!response.ok) {
      console.error(`[grow] getPaymentProcessInfo HTTP ${response.status}`);
      return "unreachable";
    }
    body = await response.json().catch(() => null);
  } catch {
    console.error("[grow] getPaymentProcessInfo could not be reached");
    return "unreachable";
  }
  return readProcessInfo(body);
}

/** Reads getPaymentProcessInfo's answer (exported for tests). */
export function readProcessInfo(body: unknown): GrowTransaction[] | null {
  if (!body || typeof body !== "object") return null;
  const root = body as Record<string, unknown>;
  if (String(root.status ?? "") !== "1") return null;
  const data = (root.data && typeof root.data === "object" ? root.data : {}) as Record<string, unknown>;
  const list = Array.isArray(data.transactions) ? data.transactions : [];
  const out: GrowTransaction[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const t = item as Record<string, unknown>;
    const transactionId = t.transactionId === undefined || t.transactionId === null ? "" : String(t.transactionId).trim();
    const statusCode = t.statusCode === undefined || t.statusCode === null ? "" : String(t.statusCode).trim();
    const sum = Number(t.sum);
    if (!transactionId) continue;
    out.push({ transactionId, statusCode, sum: Number.isFinite(sum) ? sum : null });
  }
  return out;
}

/**
 * Grow: "The ApproveTransaction call must be executed after each successful payment." It only acknowledges the notification (Grow stops
 * re-sending); it does not change the payment. The fields are echoed exactly as posted (several start with a zero). Best effort.
 */
export async function approveTransaction(n: GrowNotification): Promise<void> {
  const config = growConfig();
  if (!config) return;
  const names = [
    "transactionId", "transactionToken", "transactionTypeId", "paymentType", "sum", "firstPaymentSum", "periodicalPaymentSum",
    "paymentsNum", "allPaymentsNum", "paymentDate", "asmachta", "description", "fullName", "payerPhone", "payerEmail", "cardSuffix",
    "cardType", "cardTypeCode", "cardBrand", "cardBrandCode", "cardExp", "processId", "processToken",
  ];
  const form = new FormData();
  form.set("pageCode", config.pageCode);
  for (const name of names) {
    const value = n.raw[name] ?? n.raw[`data[${name}]`] ?? (name === "transactionTypeId" ? n.raw.TransactionTypeId ?? n.raw["data[TransactionTypeId]"] : undefined);
    if (typeof value === "string") form.set(name, value);
  }
  try {
    const response = await fetch(`${config.apiHost}${API_PATH}/approveTransaction`, { method: "POST", body: form, cache: "no-store" });
    if (!response.ok) console.error(`[grow] approveTransaction HTTP ${response.status} (Grow will send the notification again)`);
  } catch {
    console.error("[grow] approveTransaction could not be reached (Grow will send the notification again)");
  }
}
