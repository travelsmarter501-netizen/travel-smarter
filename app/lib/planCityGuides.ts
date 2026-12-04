import "server-only";
import { createClient } from "../../utils/supabase/server";
import { hasProductAccess } from "./entitlements";
import { ownsPersonalizedPlan } from "./commerce/personalizedPlan";
import { DESTINATION_INCLUDED_GUIDE_SLUG } from "./planner/personalizedPlanAnswers";

/**
 * Owner decision (2026-12-04): a customer who owns the Personalized Plan (₪39 once, a PAID order or an earlier entitlement, see
 * ownsPersonalizedPlan) gets the guide of EVERY supported city they have a saved plan for -- not only the city of the order they paid.
 *
 * This access is worked out when a page is shown, from two facts the customer cannot forge: ownership (database function, paid orders
 * only) and their own saved plans (RLS: user_id = auth.uid()). Nothing is written: no entitlement row, no grant record. So a refunded
 * purchase removes it at once, and a city's guide follows the customer's plans for that city. A guide owned as a row (bought, or granted
 * with the order's own city) is unaffected and always kept.
 */

/** Guide slug -> the plan destinations that include it. */
function destinationsForGuide(guideSlug: string): string[] {
  return Object.entries(DESTINATION_INCLUDED_GUIDE_SLUG)
    .filter(([, slug]) => slug === guideSlug)
    .map(([destination]) => destination);
}

export type PlanCityGuide = { guideSlug: string; firstPlanAt: string };

/** The guides this customer gets through their saved plans (empty when they do not own the Personalized Plan). */
export async function planCityGuides(userId: string): Promise<PlanCityGuide[]> {
  const destinations = Object.keys(DESTINATION_INCLUDED_GUIDE_SLUG);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("smart_planner_saved_plans")
    .select("destination_slug, created_at")
    .eq("user_id", userId)
    .in("destination_slug", destinations)
    .order("created_at", { ascending: true })
    .returns<{ destination_slug: string; created_at: string }[]>();
  if (error || !data || data.length === 0) return [];
  if (!(await ownsPersonalizedPlan(userId))) return [];

  const first = new Map<string, string>();
  for (const row of data) {
    const guideSlug = DESTINATION_INCLUDED_GUIDE_SLUG[row.destination_slug];
    if (guideSlug && !first.has(guideSlug)) first.set(guideSlug, row.created_at);
  }
  return [...first].map(([guideSlug, firstPlanAt]) => ({ guideSlug, firstPlanAt }));
}

/**
 * Server-only gate for a city guide: the guide owned as a product (exactly as before), OR -- for the guides included with a plan -- the
 * Personalized Plan owned AND at least one saved plan of this customer for that city.
 */
export async function hasCityGuideAccess(guideSlug: string, userId: string): Promise<boolean> {
  if (await hasProductAccess(guideSlug, userId)) return true;
  const destinations = destinationsForGuide(guideSlug);
  if (destinations.length === 0) return false;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("smart_planner_saved_plans")
    .select("id")
    .eq("user_id", userId)
    .in("destination_slug", destinations)
    .limit(1);
  if (error || !data || data.length === 0) return false;
  return ownsPersonalizedPlan(userId);
}
