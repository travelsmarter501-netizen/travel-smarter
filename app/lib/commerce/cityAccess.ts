import "server-only";
import { createServiceRoleClient } from "../../../utils/supabase/service-role";
import { V2_SAVED_PLAN_PRODUCT_SLUG } from "../planner/smartPlannerV2SavedPlans";
import type { PersonalizedPlanAnswers } from "../planner/personalizedPlanAnswers";

/**
 * City access (per-city purchase, owner decision 2026-12-13): 39 ILS buys ONE city: its personalized plans and its full guide.
 *
 * The one record of ownership is the table public.city_access_grants (migration 20261213180000): a customer may use a city while at
 * least one of their grants for it is not revoked. A grant has a source (a paid per-city order, the earlier "every city" offer, or a
 * manual grant by the owner) and the database keeps them in step with the order (paid -> granted, refunded -> that order's grants are
 * revoked). Nothing here knows the payment provider.
 *
 * Every function takes a user id that the CALLER read from the verified session; none accepts one from the browser. A database error
 * always answers "no access" (fail closed).
 */

/** The cities this customer may use right now. */
export async function ownedCityIds(userId: string): Promise<string[]> {
  const { data, error } = await createServiceRoleClient()
    .from("city_access_grants")
    .select("city_id")
    .eq("user_id", userId)
    .is("revoked_at", null)
    .returns<{ city_id: string }[]>();
  if (error) {
    console.error("[city] reading city access failed:", error.code ?? "no-code");
    return [];
  }
  return [...new Set((data ?? []).map((row) => row.city_id))];
}

export async function hasCityAccess(userId: string, cityId: string): Promise<boolean> {
  const { data, error } = await createServiceRoleClient().rpc("user_has_city_access", { p_user_id: userId, p_city_id: cityId });
  if (error) {
    console.error("[city] user_has_city_access failed:", error.code ?? "no-code");
    return false;
  }
  return data === true;
}

/**
 * What create_city_plan_order answers:
 *   created          a new pending order exists (with its stored answers): open ONE payment page for it;
 *   reuse            the buyer already has an open payment page for this city and these answers: send them to that same page;
 *   in_progress      another request of the same buyer is opening the payment page right now;
 *   already_owned    signed-in buyer who already has this city: nothing is charged;
 *   claimable        a PAID purchase of this city is waiting under the buyer's own confirmed email: attach it, charge nothing;
 *   sign_in_required a guest must sign in to continue with this email (the answer never says why);
 *   ok               dry run only: nothing blocks a checkout.
 */
export type CityCheckoutState = "created" | "reuse" | "in_progress" | "already_owned" | "claimable" | "sign_in_required" | "ok";
export type CityCheckout = { state: CityCheckoutState; orderId: string | null; paymentUrl: string | null };

const CITY_CHECKOUT_STATES: readonly string[] = ["created", "reuse", "in_progress", "already_owned", "claimable", "sign_in_required", "ok"];

/**
 * The ONE way a city is put up for payment. The database decides everything in one transaction, under a lock per buyer and city, so two
 * requests at the same moment never get two payment pages. `dryRun` answers only whether a checkout would be allowed (nothing is created):
 * it runs BEFORE the plan is built and checked, so an owner never waits for a check they do not need.
 *
 * `accountEmail` must be passed only when the account's email is CONFIRMED (it lets the database find a paid guest purchase of the same
 * mailbox). Returns null on a database error.
 */
export async function beginCityCheckout(params: {
  userId: string | null;
  cityId: string;
  answers: PersonalizedPlanAnswers;
  claimTokenHash?: string | null;
  guestEmail?: string | null;
  accountEmail?: string | null;
  dryRun?: boolean;
}): Promise<CityCheckout | null> {
  const { data, error } = await createServiceRoleClient()
    .rpc("create_city_plan_order", {
      p_user_id: params.userId,
      p_city_id: params.cityId,
      p_answers: params.answers,
      p_claim_token_hash: params.claimTokenHash ?? null,
      p_guest_email: params.guestEmail ?? null,
      p_account_email: params.accountEmail ?? null,
      p_dry_run: params.dryRun === true,
    })
    .single<{ state: string; order_id: string | null; payment_url: string | null }>();
  if (error || !data || !CITY_CHECKOUT_STATES.includes(data.state)) {
    console.error("[city] create_city_plan_order failed:", error?.code ?? "no-code");
    return null;
  }
  return { state: data.state as CityCheckoutState, orderId: data.order_id, paymentUrl: data.payment_url };
}

/** How long a stored payment page is treated as open. Default one week; a provider whose pages expire sooner passes its own lifetime. */
const PAYMENT_SESSION_DAYS = 7;

/**
 * Remembers the payment page of an order, so another attempt for the same city is sent to the SAME page (the first page stored wins; an
 * order never has two). Returns the stored page, or null when it could not be stored (the buyer is still sent to the page they got).
 */
export async function recordPaymentSession(orderId: string, provider: string, paymentUrl: string, lifetimeMinutes: number = PAYMENT_SESSION_DAYS * 24 * 60): Promise<string | null> {
  const { data, error } = await createServiceRoleClient().rpc("record_payment_session", {
    p_order_id: orderId,
    p_provider: provider,
    p_payment_url: paymentUrl,
    p_expires_at: new Date(Date.now() + lifetimeMinutes * 60 * 1000).toISOString(),
  });
  if (error || typeof data !== "string") {
    console.error("[city] record_payment_session failed:", error?.code ?? "no-code");
    return null;
  }
  return data;
}

/** The payment page of a pending city order could not be opened: close that checkout so the next attempt starts a fresh one at once. */
export async function releaseCityCheckout(orderId: string): Promise<void> {
  const { error } = await createServiceRoleClient().rpc("release_city_checkout", { p_order_id: orderId });
  if (error) console.error("[city] release_city_checkout failed:", error.code ?? "no-code");
}

/** Per city: how many saved plans this customer has there (the cap is 30 per city). Counted with the service role so plans of a city
 * that is no longer open (after a refund) are still counted: they are kept, only not served. */
export async function savedPlanCountsByCity(userId: string): Promise<Record<string, number>> {
  const { data, error } = await createServiceRoleClient()
    .from("smart_planner_saved_plans")
    .select("destination_slug")
    .eq("user_id", userId)
    .eq("product_slug", V2_SAVED_PLAN_PRODUCT_SLUG)
    .returns<{ destination_slug: string }[]>();
  if (error) return {};
  const counts: Record<string, number> = {};
  for (const row of data ?? []) counts[row.destination_slug] = (counts[row.destination_slug] ?? 0) + 1;
  return counts;
}

export type SavedPlanLock = { state: "usable" } | { state: "locked"; cityId: string } | { state: "missing" };

/**
 * Why a saved plan did not load for its owner: it does not exist (or is somebody else's), or it is theirs but its city is not open to them
 * any more (a refunded purchase). The plan is kept; its content is not served. Only the city id is returned.
 */
export async function savedPlanLock(userId: string, planId: string): Promise<SavedPlanLock> {
  const serviceRole = createServiceRoleClient();
  const { data: row, error } = await serviceRole
    .from("smart_planner_saved_plans")
    .select("destination_slug")
    .eq("id", planId)
    .eq("user_id", userId)
    .eq("product_slug", V2_SAVED_PLAN_PRODUCT_SLUG)
    .maybeSingle<{ destination_slug: string }>();
  if (error || !row) return { state: "missing" };
  const { data: usable, error: usableError } = await serviceRole.rpc("user_can_use_saved_plan", { p_user_id: userId, p_plan_id: planId });
  if (usableError) return { state: "missing" };
  return usable === true ? { state: "usable" } : { state: "locked", cityId: row.destination_slug };
}
