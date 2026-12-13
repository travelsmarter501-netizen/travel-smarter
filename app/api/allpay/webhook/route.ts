import { NextResponse } from "next/server";
import { getAllpayCredentials, getAllpayMode } from "../../../lib/allpay/config";
import { allpaySign, allpaySignaturesMatch } from "../../../lib/allpay/sign";
import { fulfillPaidAllpayOrder, recordAllpayReversal } from "../../../lib/commerce/fulfillPaidOrder";

export const runtime = "nodejs";

async function readWebhookPayload(request: Request): Promise<Record<string, unknown> | null> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const json = (await request.json()) as unknown;
    if (json && typeof json === "object" && !Array.isArray(json)) return json as Record<string, unknown>;
    return null;
  }
  const text = await request.text();
  if (!text) return null;
  try {
    const json = JSON.parse(text) as unknown;
    if (json && typeof json === "object" && !Array.isArray(json)) return json as Record<string, unknown>;
  } catch {
    const params = new URLSearchParams(text);
    const record: Record<string, unknown> = {};
    params.forEach((value, key) => {
      record[key] = value;
    });
    return record;
  }
  return null;
}

function webhookStatusIsPaid(status: unknown): boolean {
  return status === 1 || status === "1";
}

const ORDER_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Allpay payment webhook. Access is granted only after signature verification and status == 1.
 * Failed attempts (status 0) are acknowledged and do not cancel the pending order (customer may retry).
 *
 * Chargebacks arrive at this same address, marked by `type` (chargeback / chargeback_revert); a payment notification carries no `type`.
 * They are told apart BEFORE the paid check, because a chargeback's `status` describes the order after it (1 = nothing taken back,
 * 3 = fully taken back, 4 = partly) and must never be read as "paid".
 */
export async function POST(request: Request) {
  try {
    getAllpayMode();
    const { apiKey } = getAllpayCredentials();
    const payload = await readWebhookPayload(request);
    if (!payload) {
      return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
    }

    const expected = allpaySign(payload, apiKey);
    if (!allpaySignaturesMatch(expected, payload.sign)) {
      console.warn("[allpay] webhook rejected: invalid signature");
      return NextResponse.json({ error: "invalid_signature" }, { status: 400 });
    }

    const orderId = typeof payload.order_id === "string" ? payload.order_id : String(payload.order_id ?? "");

    if (payload.type === "chargeback" || payload.type === "chargeback_revert") {
      // Not one of our orders (or malformed): acknowledged, nothing to do.
      if (!ORDER_ID_PATTERN.test(orderId)) return new NextResponse("OK", { status: 200 });
      const reversal = await recordAllpayReversal({ orderId, kind: payload.type, orderState: payload.status, amount: payload.amount });
      if (!reversal.ok) {
        console.error("[allpay] chargeback notification could not be recorded");
        return NextResponse.json({ error: "reversal_failed" }, { status: 500 });
      }
      console.info("[allpay] chargeback notification:", payload.type, "->", reversal.outcome);
      return new NextResponse("OK", { status: 200 });
    }

    if (!webhookStatusIsPaid(payload.status)) {
      return new NextResponse("OK", { status: 200 });
    }

    if (!orderId) {
      return NextResponse.json({ error: "missing_order" }, { status: 400 });
    }
    // An id that cannot be one of our orders: acknowledged like an unknown order (the provider is not asked to retry).
    if (!ORDER_ID_PATTERN.test(orderId)) {
      return new NextResponse("OK", { status: 200 });
    }

    const result = await fulfillPaidAllpayOrder({
      orderId,
      amount: payload.amount,
      currency: payload.currency,
    });

    if (!result.ok) {
      console.error("[allpay] webhook could not fulfill order", orderId, "->", result.error);
      if (result.error === "order_not_found" || result.error === "amount_mismatch" || result.error === "currency_mismatch") {
        return new NextResponse("OK", { status: 200 });
      }
      return NextResponse.json({ error: result.error }, { status: 500 });
    }

    return new NextResponse("OK", { status: 200 });
  } catch (error) {
    console.error("[allpay] webhook error:", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "webhook_error" }, { status: 500 });
  }
}
