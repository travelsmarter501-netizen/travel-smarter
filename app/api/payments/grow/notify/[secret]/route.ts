import { NextResponse } from "next/server";
import { settlePaidOrder } from "../../../../../lib/commerce/fulfillPaidOrder";
import { activePaymentProvider } from "../../../../../lib/payments/provider";
import { approveTransaction, notificationIsPaid, notifySecretMatches, readNotification, verifyNotification } from "../../../../../lib/payments/grow";

export const runtime = "nodejs";

/** Reads Grow's form post (documented as form fields, not JSON); falls back to JSON and to a urlencoded body. */
async function readFields(request: Request): Promise<[string, string][]> {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("multipart/form-data") || type.includes("application/x-www-form-urlencoded")) {
    const form = await request.formData();
    const out: [string, string][] = [];
    form.forEach((value, key) => {
      if (typeof value === "string") out.push([key, value]);
    });
    return out;
  }
  const text = await request.text();
  try {
    const json = JSON.parse(text) as unknown;
    const out: [string, string][] = [];
    const walk = (value: unknown, prefix: string) => {
      if (value && typeof value === "object" && !Array.isArray(value)) {
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) walk(v, prefix ? `${prefix}[${k}]` : k);
      } else if (value !== null && value !== undefined && prefix) {
        out.push([prefix, String(value)]);
      }
    };
    walk(json, "");
    return out;
  } catch {
    return [...new URLSearchParams(text).entries()];
  }
}

/**
 * Grow's server-to-server payment notification (notifyUrl). Grow re-sends it (up to ~6 times over an hour) until it is acknowledged with
 * approveTransaction, so it is handled idempotently: the database treats the same transaction id twice as the same payment.
 *
 * Answers: 404 for a wrong address or when Grow is not this deployment's provider; 200 once handled, also for a notification that will
 * never succeed (wrong amount, unknown order: logged, kept in payment_events, not retried); 500 only for a temporary failure, so Grow
 * sends it again. Order ids and reasons only in the log, never personal data.
 */
export async function POST(request: Request, { params }: { params: Promise<{ secret: string }> }) {
  const { secret } = await params;
  if (activePaymentProvider() !== "grow" || !notifySecretMatches(secret)) {
    return new NextResponse(null, { status: 404 });
  }

  let notification;
  try {
    notification = readNotification(await readFields(request));
  } catch {
    console.error("[grow] notification could not be read");
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  if (!notificationIsPaid(notification)) {
    console.error(`[grow] notification with status code ${notification.statusCode ?? "none"} for order ${notification.orderId ?? "?"}: ignored`);
    return NextResponse.json({ ok: true, ignored: true });
  }

  const verified = await verifyNotification(notification);
  if (!verified.ok) {
    console.error(`[grow] notification refused (${verified.reason}) for order ${notification.orderId ?? "?"}`);
    return NextResponse.json({ ok: false }, { status: verified.reason === "lookup_failed" || verified.reason === "not_paid_at_grow" ? 500 : 200 });
  }

  const result = await settlePaidOrder({
    orderId: verified.orderId,
    // The amount and transaction Grow itself confirmed (getPaymentProcessInfo), not the posted ones.
    amount: verified.sum,
    currency: "ILS",
    provider: "grow",
    providerRef: verified.transactionId,
  });
  if (!result.ok) {
    const temporary = result.error === "update_failed" || result.error === "entitlement_failed";
    console.error(`[grow] order ${verified.orderId} not settled: ${result.error}${temporary ? " (Grow will retry)" : ""}`);
    return NextResponse.json({ ok: false }, { status: temporary ? 500 : 200 });
  }

  await approveTransaction(notification);
  return NextResponse.json({ ok: true });
}
