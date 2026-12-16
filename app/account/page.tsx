import { redirect } from "next/navigation";
import { plannerDestinationName } from "../lib/planner/plannerDestinations";
import Container from "../components/Container";
import Button from "../components/Button";
import SignOutButton from "../components/auth/SignOutButton";
import { AccountPlans, AccountPurchases } from "../components/account/AccountSections";
import AccountCities, { type AccountCity } from "../components/account/AccountCities";
import { ownedCityIds, savedPlanCountsByCity } from "../lib/commerce/cityAccess";
import { getPersonalizedPlanPriceIls } from "../lib/commerce/personalizedPlan";
import { PLANNER_DESTINATIONS, isAvailablePlannerDestinationId } from "../lib/planner/plannerDestinations";
import { includedGuideSlugForDestination } from "../lib/planner/personalizedPlanAnswers";
import type { PlanCardData } from "../components/planner/PlanCard";
import CustomPlanCheckoutButton from "../components/account/CustomPlanCheckoutButton";
import { INTEREST_OPTIONS } from "../components/smart-planner/InterestSelector";
import { createClient } from "../../utils/supabase/server";
import { getUserEntitlements, GUIDE_BUNDLE_PRODUCT_SLUGS } from "../lib/entitlements";
import { buildAccountPurchases } from "../lib/accountView";
import { PRODUCT_CONTENT_ROUTES, PRODUCT_SLUGS } from "../lib/commerce/catalog";
import { plannerEditPlanHref } from "../lib/planner/planLinks";
import PendingClaimBanner from "../components/account/PendingClaimBanner";
import PurchasesLinkedNotice from "../components/account/PurchasesLinkedNotice";
import { recoverGuestPurchases } from "../lib/commerce/recoverGuestPurchases";
import { hasLinkedNoticeCookie } from "../lib/commerce/linkedNoticeCookie";
import { getUserCustomPlanRequests } from "../lib/customPlanRequests";
import { CUSTOM_PLAN_REQUEST_STATUS_LABELS } from "../lib/customPlanRequest";
import { inclusiveDayCount } from "../lib/planner/dateOnly";
import { isValidSmartPlannerV2SavedPlanRow } from "../lib/planner/smartPlannerV2SavedPlans";
import { isValidSmartPlannerSavedPlanRow } from "../lib/planner/smartPlannerSavedPlans";


function interestsLabel(interests: string[]): string {
  return INTEREST_OPTIONS.filter((option) => interests.includes(option.key))
    .map((option) => option.label)
    .join(" + ");
}

/** How many days a V2 saved plan's own preferences describe -- read straight from what was
 * saved, never from the (also-saved) generated plan's day count, so this stays meaningful even
 * for an edge case where the two ever disagreed. Flexible mode already stores durationDays
 * directly; specific mode recomputes it from the stored arrival/departure pair, the same pure
 * calendar-date arithmetic the planner itself uses. */
function v2SavedPlanDayCount(preferences: { dateMode: "flexible" | "specific"; durationDays?: number; arrivalDate?: string; departureDate?: string }): number | null {
  if (preferences.dateMode === "flexible") return preferences.durationDays ?? null;
  if (!preferences.arrivalDate || !preferences.departureDate) return null;
  return inclusiveDayCount(preferences.arrivalDate, preferences.departureDate);
}

export default async function AccountPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const name = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : null;
  // Attach any guest purchase made with this account's VERIFIED email first (server-side, idempotent), so it shows up below straight away.
  const linkedPurchases = await recoverGuestPurchases(user);
  const linkedFlag = await hasLinkedNoticeCookie();
  const ownedProducts = await getUserEntitlements();

  // A qualifying bundle product (5-day Ready Plan, Smart Planner) also grants Guide access
  // (see lib/entitlements.ts GUIDE_BUNDLE_PRODUCT_SLUGS) -- this is never a fake/duplicate
  // purchase row, just a small note pointing at the real bundle product that grants it.
  // Barcelona only: the bundles above are Barcelona products. Every guide the customer owns as a row (Barcelona, Prague) is listed under
  // the purchases with its own "Open guide" link (PRODUCT_CONTENT_ROUTES, see buildAccountPurchases).
  const ownsGuideDirectly = ownedProducts.some((product) => product.productSlug === PRODUCT_SLUGS.guide);
  const inheritedGuideFrom = ownedProducts.find((product) =>
    (GUIDE_BUNDLE_PRODUCT_SLUGS as readonly string[]).includes(product.productSlug)
  );
  const hasInheritedGuideAccess = !ownsGuideDirectly && !!inheritedGuideFrom;

  // RLS (user_id = auth.uid()) already scopes this to the current user alone -- the
  // .eq("user_id", ...) below is redundant with it, kept only for query clarity.
  //
  // Fetched loosely (not pre-typed as one row shape) because this table now holds BOTH V1 rows
  // (SmartPlannerSavedPlanRow: preferences_json.tripLength etc.) and V2 rows
  // (SmartPlannerV2SavedPlanRow: preferences_json.plannerVersion === "v2", a fully different
  // shape) -- see smartPlannerV2SavedPlans.ts. Each row is branched at render time via
  // isValidSmartPlannerV2SavedPlanRow; anything that isn't a valid V2 row is rendered as V1
  // (matching this table's only other real shape).
  const { data: savedPlansRaw } = await supabase.from("smart_planner_saved_plans").select("*").eq("user_id", user.id).order("created_at", { ascending: false });
  const savedPlans = savedPlansRaw ?? [];
  // Per-city purchase (owner decision 2026-12-13): "Your cities" shows, from the database, which cities are open to this customer (a new
  // plan, their saved plans, the city guide) and the one button that opens each of the others. A city is listed when it can be bought
  // now, or when the customer has it or has plans there (so nothing they have ever disappears from their account).
  const [ownedCities, planCounts, cityPriceIls] = await Promise.all([ownedCityIds(user.id), savedPlanCountsByCity(user.id), getPersonalizedPlanPriceIls()]);
  const cities: AccountCity[] = PLANNER_DESTINATIONS.filter(
    (destination) => isAvailablePlannerDestinationId(destination.id) || ownedCities.includes(destination.id) || (planCounts[destination.id] ?? 0) > 0
  ).map((destination) => {
    const guideSlug = includedGuideSlugForDestination(destination.id);
    return {
      id: destination.id,
      flag: destination.flag,
      owned: ownedCities.includes(destination.id),
      planCount: planCounts[destination.id] ?? 0,
      guideHref: guideSlug ? (PRODUCT_CONTENT_ROUTES[guideSlug] ?? null) : null,
    };
  });

  // "My purchases" keeps listing the products owned as rows (the Barcelona guide bought on its own, Ready Plans, a Personalized Plan of the
  // earlier offer). A city's guide is reached from the city's card above, so it is not repeated here.
  const purchases = buildAccountPurchases({ entitlements: ownedProducts });

  const plans: PlanCardData[] = [];
  for (const row of savedPlans) {
    if (isValidSmartPlannerV2SavedPlanRow(row)) {
      plans.push({
        id: row.id,
        destinationId: row.destination_slug,
        days: v2SavedPlanDayCount(row.preferences_json),
        details: { surpriseMe: !!row.preferences_json.surpriseMe, interests: row.preferences_json.interests, accommodation: row.preferences_json.accommodation },
        href: `/smart-planner/barcelona-v2/saved/${row.id}`,
        editHref: plannerEditPlanHref(row.id),
      });
      continue;
    }
    // This table is shared with V1 (distinguished only by shape): a row that fails BOTH validators is neither cleanly V1 nor V2
    // (e.g. a future interest-key rename could make an old row fail its own validator), so it is skipped rather than blindly cast.
    if (!isValidSmartPlannerSavedPlanRow(row)) continue;
    plans.push({
      id: row.id,
      destinationId: row.destination_slug,
      days: row.preferences_json.tripLength,
      interestsLine: interestsLabel(row.preferences_json.interests) || null,
      href: `/smart-planner/barcelona/saved/${row.id}`,
    });
  }

  const customPlanRequests = await getUserCustomPlanRequests();

  return (
    <main className="theme-brand py-10">
      <Container className="max-w-2xl">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h1 className="text-2xl font-bold text-slate-900">حسابي</h1>

          <div className="mt-5 flex items-center gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-teal-50 text-lg font-bold text-teal-700">
              {(name ?? user.email ?? "؟").charAt(0).toUpperCase()}
            </span>
            <div>
              {name && <p className="font-semibold text-slate-900">{name}</p>}
              <p dir="ltr" className="text-sm text-slate-600">
                {user.email}
              </p>
            </div>
          </div>

          <PurchasesLinkedNotice show={linkedPurchases > 0 || linkedFlag} />

          <PendingClaimBanner />

          <AccountCities cities={cities} priceIls={cityPriceIls} />

          {/* "My purchases" lists product rows (guides, Ready Plans, the earlier offer). A city bought on its own is shown in "Your cities" above, so
              an empty list next to open cities would read as "you bought nothing": the section is left out then (test finding 2026-12-16). */}
          {(purchases.length > 0 || hasInheritedGuideAccess || ownedCities.length === 0) && (
            <AccountPurchases purchases={purchases} inheritedGuideFrom={hasInheritedGuideAccess && inheritedGuideFrom ? { slug: inheritedGuideFrom.productSlug, name: inheritedGuideFrom.productName } : null} />
          )}

          <AccountPlans plans={plans} canCreate={ownedCities.length > 0} />

          {/* Unified Personalized Plan merge: this section is now historical/legacy only -- the
              new unified planner (/planner) never creates a custom_plan_requests row, it saves
              directly to smart_planner_saved_plans instead (see "خططي" above). Shown
              only when a user actually has old Custom Plan requests, so a brand-new customer
              never sees an empty section nudging them toward a product that no longer exists. */}
          {customPlanRequests.length > 0 && (
            <div className="mt-8 border-t border-slate-100 pt-6">
              <h2 className="text-lg font-bold text-slate-900">طلبات الخطط المخصصة</h2>

              <ul className="mt-3 space-y-3">
                {customPlanRequests.map((request) => (
                  <li key={request.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {plannerDestinationName(request.destination, "en")} · {request.durationDays} أيام
                      </p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium" }).format(new Date(request.createdAt))} · رقم الطلب:{" "}
                        <span dir="ltr">{request.id.slice(0, 8).toUpperCase()}</span>
                      </p>
                      {request.status === "pending_payment" && request.orderId && (
                        <p dir="ltr" className="mt-0.5 text-xs text-slate-400">
                          رقم طلب الدفع: {request.orderId.slice(0, 8).toUpperCase()}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <span className="shrink-0 rounded-full bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-700">
                        {CUSTOM_PLAN_REQUEST_STATUS_LABELS[request.status]}
                      </span>
                      {(request.status === "draft" || request.status === "pending_payment") && (
                        <CustomPlanCheckoutButton requestId={request.id} />
                      )}
                      {request.status === "delivered" && (
                        <Button href={`/account/custom-plans/${request.id}`} size="md">
                          افتح خطتك
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-8 border-t border-slate-100 pt-6">
            <SignOutButton />
          </div>
        </div>
      </Container>
    </main>
  );
}
