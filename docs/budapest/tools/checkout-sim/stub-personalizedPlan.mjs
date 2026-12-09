// Checkout simulation stub (see README.md). No database, no payment provider, no secrets.
import { log, state } from "./log.mjs";
let n = 0;
export async function ownsPersonalizedPlan() { return false; }
export async function createPersonalizedPlanOrder(input) { const orderId = "order-" + ++n; state.orders.push({ orderId, input }); log.push(["order", orderId]); return { ok: true, orderId }; }
export async function storeAcceptedPlan(target, accepted) { state.stored.push({ target, accepted }); log.push(["store", target.orderId ?? target.requestId, accepted.required]); return true; }
const no = async () => { throw new Error("not used in this test"); };
export const createComplimentaryPlanRequest = no, deleteOwnSavedPlan = no, generateOwnerPersonalizedPlan = no, generatePersonalizedPlanForRequest = no;
