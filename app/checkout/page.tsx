import Container from "../components/Container";
import { redirect } from "next/navigation";
import CheckoutClient from "./CheckoutClient";
import PersonalizedPlanCheckout from "../components/planner/PersonalizedPlanCheckout";
import { getPersonalizedPlanPriceIls } from "../lib/commerce/personalizedPlan";
import { ownedCityIds } from "../lib/commerce/cityAccess";
import { pendingClaimState } from "../claim-purchase/pendingClaimStatus";
import { isComplimentaryUser } from "../lib/commerce/complimentary";
import { isSellableProductSlug } from "../lib/commerce/catalog";
import { activePaymentProvider, paymentsAvailable, PAYMENTS_PAUSED_AR } from "../lib/payments/provider";
import { createClient } from "../../utils/supabase/server";

// The Personalized Plan check before payment builds the plan on the server, and a refused request also looks for the longest length that
// passes (planPreflight.ts suggestedPlanLength, up to ~20 s more; 2026-12-09). Server actions on this page get this limit.
export const maxDuration = 60;

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ product?: string; plan?: string }> }) {
  const { product, plan } = await searchParams;
  const extraProductSlug = product && isSellableProductSlug(product) ? product : undefined;

  // The "test mode" banner is shown ONLY when the server is actually in test mode, so real
  // customers are never told "no real payment" while being charged. Misconfigured mode -> no banner
  // (checkout itself fails closed in that case).
  let testMode = false;
  try {
    // The test-only mock provider (never on production) is "no real payment" by definition.
    testMode = activePaymentProvider() === "mock";
  } catch {
    testMode = false;
  }

  // Guests may check out; the form only needs to know whether to ask for an email. This is a UI hint
  // only -- startCartCheckout re-verifies the session on the server and ignores a client-claimed state.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Personalized Plan: a different checkout body (summary of the questionnaire the visitor just finished). The price shown
  // is display only; the order, its stored answers and the charge are all created server-side when the visitor pays.
  if (plan === "personalized") {
    // A city is bought ONCE. The city of this checkout lives in the tab's draft, so the page gets the list of cities already open to this
    // customer (from the database) and shows "already yours" instead of a pay button for one of them; the server action refuses to charge
    // for it whatever the page shows. A paid purchase still waiting to be attached to an account goes to the claim page.
    if ((await pendingClaimState(user?.id ?? null)) === "paid") redirect("/claim-purchase");

    return (
      <main className="theme-brand py-10">
        <Container className="max-w-lg">
          {!paymentsAvailable() && (
            <p role="status" className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold leading-6 text-amber-900">
              {PAYMENTS_PAUSED_AR}
            </p>
          )}
          <PersonalizedPlanCheckout
            testMode={testMode}
            signedIn={!!user}
            priceIls={await getPersonalizedPlanPriceIls()}
            ownedCityIds={user ? await ownedCityIds(user.id) : []}
            // One boolean about THIS session, decided on the server (COMPLIMENTARY_USER_IDS); the list itself never leaves the server.
            complimentary={!!user && isComplimentaryUser(user.id)}
          />
        </Container>
      </main>
    );
  }

  return (
    <main className="py-10">
      <Container className="max-w-lg">
        {!paymentsAvailable() && (
          <p role="status" className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold leading-6 text-amber-900">
            {PAYMENTS_PAUSED_AR}
          </p>
        )}
        <CheckoutClient extraProductSlug={extraProductSlug} testMode={testMode} signedIn={!!user} />
      </Container>
    </main>
  );
}
