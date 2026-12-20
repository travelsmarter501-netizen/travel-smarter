/**
 * The two small messages between this site and the Make scenarios that talk to Grow (see growMake.ts). Plain functions, no imports and no
 * secrets, so they can be tested on their own.
 *
 *   site -> Make scenario A (create the payment link): { secret, mode, orderId, amount, title, fullName, phone, email, successUrl }
 *           Make answers { url, processId, processToken }  -- or anything else when it fails, which is read as "no payment page".
 *   Make scenario B (after Grow said "paid" AND Make asked Grow to confirm it) -> site: { orderId, processId, transactionId, sum, statusCode }
 *
 * Nothing here is trusted for its own sake: the site re-checks every value against its own order (growMake.ts, the settled route).
 */

/** Hosts a Grow payment page may live on: grow.link (production), sandbox.grow.link (test), and Grow's former meshulam.co.il. */
function isGrowPaymentHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === "grow.link" || host.endsWith(".grow.link") || host === "meshulam.co.il" || host.endsWith(".meshulam.co.il");
}

/** Make's answer to scenario A. null for anything that is not a Grow payment page with a process id. */
export function readCreateAnswer(body: unknown): { url: string; processId: string } | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const root = body as Record<string, unknown>;
  const url = typeof root.url === "string" ? root.url.trim() : "";
  const rawId = root.processId;
  const processId = typeof rawId === "string" || typeof rawId === "number" ? String(rawId).trim() : "";
  if (!/^\d{1,20}$/.test(processId)) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || !isGrowPaymentHost(parsed.hostname)) return null;
  } catch {
    return null;
  }
  return { url, processId };
}

export type MakeSettlement = {
  orderId: string;
  processId: string;
  transactionId: string;
  /** What Grow itself reported (through Make) as paid. The database compares it with the order's price. */
  sum: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The message from scenario B. Grow's status code "2" is "paid" (confirmed by a real sandbox payment, 2026-12-20); anything else is
 * not a settlement. Returns null when the message is malformed or says anything but "paid".
 */
export function readSettlement(body: unknown): MakeSettlement | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const root = body as Record<string, unknown>;
  const text = (value: unknown): string => (typeof value === "string" || typeof value === "number" ? String(value).trim() : "");
  const orderId = text(root.orderId);
  const processId = text(root.processId);
  const transactionId = text(root.transactionId);
  const sum = Number(text(root.sum));
  if (text(root.statusCode) !== "2") return null;
  if (!UUID.test(orderId) || !/^\d{1,20}$/.test(processId) || !/^\d{1,20}$/.test(transactionId)) return null;
  if (!Number.isFinite(sum) || sum <= 0) return null;
  return { orderId: orderId.toLowerCase(), processId, transactionId, sum };
}

/** The address of Make scenario A must be an https Make webhook. */
export function isMakeWebhookUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.toLowerCase().endsWith(".make.com") && url.pathname.length > 8;
  } catch {
    return false;
  }
}
