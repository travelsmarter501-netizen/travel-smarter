import { NextResponse } from "next/server";
import { settlePaidOrder } from "../../../../../lib/commerce/fulfillPaidOrder";
import { activePaymentProvider } from "../../../../../lib/payments/provider";
import { growTransportIsMake, makeSecretMatches, verifySettlement } from "../../../../../lib/payments/growMake";
import { readSettlement } from "../../../../../lib/payments/growMakeProtocol";

export const runtime = "nodejs";

/**
 * Make scenario B calls this AFTER Grow itself told Make that the payment is paid (Get Payment Link Info, statusCode "2").
 * Body (JSON): { orderId, processId, transactionId, sum, statusCode }. processId is Grow's paymentLinkProcessId, the one scenario A
 * returned and this site stored on the order; it is NOT the notification's own "processId".
 *
 * Answers (scenario B approves the transaction at Grow only when it gets { ok: true }):
 *   404  wrong address, or Grow-through-Make is not this deployment's provider;
 *   200 { ok: true }                   settled, or the same transaction again (idempotent, Grow retries notifications);
 *   200 { ok: false, retry: false }    will never succeed (unknown order, wrong process, wrong amount): logged, not retried;
 *   400  unreadable or not a "paid" message;
 *   500 { ok: false, retry: true }     temporary failure: Make/Grow may send it again.
 * Order ids and reasons only in the log, never personal data.
 */
export async function POST(request: Request, { params }: { params: Promise<{ secret: string }> }) {
  const { secret } = await params;
  if (!growTransportIsMake() || activePaymentProvider() !== "grow" || !makeSecretMatches(secret)) {
    return new NextResponse(null, { status: 404 });
  }

  let message: unknown = null;
  try {
    message = await request.json();
  } catch {
    // handled below
  }
  const settlement = readSettlement(message);
  if (!settlement) {
    console.error("[grow-make] settlement message unreadable or not a paid one");
    return NextResponse.json({ ok: false, retry: false }, { status: 400 });
  }

  const verified = await verifySettlement(settlement);
  if (!verified.ok) {
    console.error(`[grow-make] settlement refused (${verified.reason}) for order ${settlement.orderId}`);
    return verified.temporary
      ? NextResponse.json({ ok: false, retry: true }, { status: 500 })
      : NextResponse.json({ ok: false, retry: false });
  }

  const result = await settlePaidOrder({
    orderId: settlement.orderId,
    amount: settlement.sum,
    currency: "ILS",
    provider: "grow",
    providerRef: settlement.transactionId,
  });
  if (!result.ok) {
    const temporary = result.error === "update_failed" || result.error === "entitlement_failed";
    console.error(`[grow-make] order ${settlement.orderId} not settled: ${result.error}${temporary ? " (will be retried)" : ""}`);
    return temporary ? NextResponse.json({ ok: false, retry: true }, { status: 500 }) : NextResponse.json({ ok: false, retry: false });
  }
  return NextResponse.json({ ok: true, duplicate: result.duplicate });
}
