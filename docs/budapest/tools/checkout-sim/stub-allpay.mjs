// Checkout simulation stub (see README.md). No database, no payment provider, no secrets.
import { log } from "./log.mjs";
export async function createAllpayRedirectCheckout(orderId) { log.push(["allpay", orderId]); return { ok: true, paymentUrl: "https://payment.example.test/" + orderId }; }
