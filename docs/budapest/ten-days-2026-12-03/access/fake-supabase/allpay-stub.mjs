// The payment page, stubbed for the test: counts calls, no network, no order at Allpay.
export async function createAllpayRedirectCheckout(orderId) {
  (globalThis.__payCalls ??= []).push(orderId);
  return { ok: true, paymentUrl: "https://pay.test/" + orderId, orderId };
}
