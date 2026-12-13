import "server-only";
import { hasProductAccess } from "./entitlements";
import { hasCityAccess, ownedCityIds } from "./commerce/cityAccess";
import { DESTINATION_INCLUDED_GUIDE_SLUG } from "./planner/personalizedPlanAnswers";

/**
 * Owner decision (2026-12-13, per-city purchase): 39 ILS for a city includes that city's FULL guide. A customer who may use a city
 * (city_access_grants: a paid purchase of that city, the earlier offer, or a grant by the owner) may open its guide -- whether or not they
 * have built a plan there yet.
 *
 * This access is worked out when a page is shown, from the database's own record of who may use which city. Nothing is written: no
 * entitlement row, no grant record. So a refunded purchase removes the guide at once. A guide owned as a row (the Barcelona guide bought on
 * its own, a Ready Plan bundle, a row from before per-city purchase) is unaffected and always kept.
 */

/** Guide slug -> the cities that include it. */
function destinationsForGuide(guideSlug: string): string[] {
  return Object.entries(DESTINATION_INCLUDED_GUIDE_SLUG)
    .filter(([, slug]) => slug === guideSlug)
    .map(([destination]) => destination);
}

export type PlanCityGuide = { guideSlug: string; cityId: string };

/** The guides this customer gets through the cities that are open to them. */
export async function planCityGuides(userId: string): Promise<PlanCityGuide[]> {
  const cities = await ownedCityIds(userId);
  const guides: PlanCityGuide[] = [];
  for (const cityId of cities) {
    const guideSlug = DESTINATION_INCLUDED_GUIDE_SLUG[cityId];
    if (guideSlug && !guides.some((guide) => guide.guideSlug === guideSlug)) guides.push({ guideSlug, cityId });
  }
  return guides;
}

/**
 * Server-only gate for a city guide: the guide owned as a product (exactly as before), OR the guide's city open to this customer.
 */
export async function hasCityGuideAccess(guideSlug: string, userId: string): Promise<boolean> {
  if (await hasProductAccess(guideSlug, userId)) return true;
  for (const cityId of destinationsForGuide(guideSlug)) {
    if (await hasCityAccess(userId, cityId)) return true;
  }
  return false;
}
