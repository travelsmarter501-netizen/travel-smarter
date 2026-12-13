import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { createServiceRoleClient } from "../../../utils/supabase/service-role";
import type { CheckoutErrorCode } from "../commerce/checkoutErrors";
import { mockPaymentsAllowed } from "./environment";

/**
 * TEST-ONLY payment provider ("mock"): a payment page inside the site with buttons instead of a card form, so the whole purchase can be
 * tried end to end with no payment company and no money. It exists for Preview / local test environments:
 *   - every entry point starts with mockPaymentsAllowed() (never on Vercel Production, never with the production database);
 *   - the database refuses the provider name "mock" unless its own test-only switch is set (commerce_flags.mock_payments);
 *   - a production build with PAYMENT_PROVIDER=mock does not build (next.config.ts).
 * It is not a substitute for testing the real payment provider before launch.
 */

function secret(purpose: string): Buffer {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("mock payments: SUPABASE_SERVICE_ROLE_KEY is not set.");
  return createHash("sha256").update(`${purpose}:${key}`).digest();
}

/** The link of an order's test payment page is unguessable: only someone who was given the link can act on the order. */
export function mockOrderSignature(orderId: string): string {
  return createHmac("sha256", secret("mock-pay")).update(orderId).digest("hex").slice(0, 40);
}

export function verifyMockOrderSignature(orderId: string, signature: unknown): boolean {
  if (typeof signature !== "string" || signature.length !== 40) return false;
  const expected = Buffer.from(mockOrderSignature(orderId));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** A guest's claim token travels with the link (as it does in a real provider's return URL), encrypted so the stored link does not show it. */
function sealClaimToken(token: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secret("mock-claim"), iv);
  const body = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

export function openClaimToken(sealed: unknown): string | null {
  if (typeof sealed !== "string" || sealed.length < 40 || sealed.length > 400) return null;
  try {
    const raw = Buffer.from(sealed, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", secret("mock-claim"), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export function mockPaymentPath(orderId: string, sealedClaim?: string | null): string {
  const query = new URLSearchParams({ k: mockOrderSignature(orderId) });
  if (sealedClaim) query.set("c", sealedClaim);
  return `/test-pay/${orderId}?${query.toString()}`;
}

export async function createMockPaymentPage(
  orderId: string,
  options: { claimToken?: string } = {}
): Promise<{ ok: true; paymentUrl: string; orderId: string } | { ok: false; error: string; code: CheckoutErrorCode }> {
  if (!mockPaymentsAllowed()) {
    return { ok: false, error: "تعذّر تجهيز الدفع حاليًا. حاول مرة أخرى بعد قليل، وإذا استمرت المشكلة تواصل معنا.", code: "payment_setup_failed" };
  }
  const serviceRole = createServiceRoleClient();
  const { data: order, error } = await serviceRole.from("orders").select("id, status").eq("id", orderId).maybeSingle<{ id: string; status: string }>();
  if (error || !order) return { ok: false, error: "الطلب غير موجود.", code: "order_not_found" };
  if (order.status !== "pending") return { ok: false, error: "هذا الطلب لم يعد بانتظار الدفع.", code: "order_not_pending" };

  await serviceRole.from("orders").update({ provider: "mock", provider_order_id: order.id }).eq("id", order.id).eq("status", "pending");
  // A path on this site (the browser resolves it against the page it is on), so it works on any Preview address.
  return { ok: true, paymentUrl: mockPaymentPath(order.id, options.claimToken ? sealClaimToken(options.claimToken) : null), orderId: order.id };
}

export type MockOrder = {
  id: string;
  status: string;
  total_ils: number;
  currency: string;
  city_id: string | null;
  offer_terms: string | null;
  user_id: string | null;
  superseded_at: string | null;
  refunded_at: string | null;
  duplicate_of: string | null;
  created_at: string;
};

const MOCK_ORDER_COLUMNS = "id, status, total_ils, currency, city_id, offer_terms, user_id, superseded_at, refunded_at, duplicate_of, created_at";

export async function loadMockOrder(orderId: string): Promise<{ order: MockOrder; sessionExpired: boolean } | null> {
  if (!mockPaymentsAllowed()) return null;
  const serviceRole = createServiceRoleClient();
  const { data: order } = await serviceRole.from("orders").select(MOCK_ORDER_COLUMNS).eq("id", orderId).maybeSingle<MockOrder>();
  if (!order) return null;
  const { data: expired } = await serviceRole.rpc("payment_session_expired", { p_order_id: orderId });
  return { order, sessionExpired: expired === true };
}

/** The signed-in tester's own orders (newest first), for the test tools page. */
export async function listMockOrders(userId: string): Promise<MockOrder[]> {
  if (!mockPaymentsAllowed()) return [];
  const { data } = await createServiceRoleClient().from("orders").select(MOCK_ORDER_COLUMNS).eq("user_id", userId).order("created_at", { ascending: false }).limit(40).returns<MockOrder[]>();
  return data ?? [];
}
