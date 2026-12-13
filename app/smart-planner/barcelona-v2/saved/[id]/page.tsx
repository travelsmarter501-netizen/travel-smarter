import type { Metadata } from "next";
import { redirect } from "next/navigation";
import ScrollToTop from "../../../../components/ScrollToTop";
import SmartPlannerV2Result from "../../../../components/smart-planner-v2/SmartPlannerV2Result";
import { SavedPlanLocked, SavedPlanNav, SavedPlanNotFound } from "../../../../components/smart-planner-v2/SavedPlanNav";
import { savedPlanLock } from "../../../../lib/commerce/cityAccess";
import { createClient } from "../../../../../utils/supabase/server";
import { isValidSmartPlannerV2SavedPlanRow } from "../../../../lib/planner/smartPlannerV2SavedPlans";
import PlanPdfButton from "../../../../components/smart-planner-v2/PlanPdfButton";
import IncludedGuideCard from "../../../../components/planner/IncludedGuideCard";
import { includedGuideSlugForDestination } from "../../../../lib/planner/personalizedPlanAnswers";
import { hasCityGuideAccess } from "../../../../lib/planCityGuides";
import { withCurrentPlacePhotos } from "../../../../lib/planner/planPhotos";
import { addRequestFromPreferences, applyPlanCustomizations, planAddOptions, sanitizeCustomizations } from "../../../../lib/planner/planCustomizations";
import { cityForSavedPlan } from "../../../../lib/planner/savedPlanCity";

/**
 * Smart Planner V2 Phase 5 -- saved-plan reopen route, separate from V1's
 * /smart-planner/barcelona/saved/[id] (item 10: a new route was chosen over reusing V1's,
 * since the two rows are shaped completely differently -- V1 stores placeIds + presentation
 * copy and re-resolves guide content live; V2 stores an already-fully-resolved V2Plan and has
 * no guide-import path to re-resolve against even if it wanted to. Branching V1's page on
 * product_slug would have meant touching a file this phase must leave untouched).
 *
 * Ownership: identical pattern to V1's saved page -- requires a session (redirect to
 * /login?next=... otherwise), then a plain `.eq("id", id)` select with NO explicit
 * `.eq("user_id", ...)` filter, because RLS (`user_id = auth.uid()`) already guarantees this
 * can only ever return the current user's own row; a foreign or nonexistent id both resolve to
 * `row === null`, rendered as the same generic "not found" message (never a 403, never a raw
 * error) -- so a guessed id can't distinguish "exists but isn't yours" from "doesn't exist".
 *
 * Defense in depth beyond RLS: `isValidSmartPlannerV2SavedPlanRow` (item 11) re-validates the
 * row is actually V2-shaped (product_slug + preferences_json.plannerVersion agree, every
 * interest key is a real current V2PlannerInterest, generated_plan_json.plan looks like a real
 * V2Plan) before anything is rendered -- a row that fails this is treated exactly like "not
 * found", never rendered half-validated.
 *
 * A plan whose destination includes a guide (Barcelona, Prague) shows an "Included with your plan" card linking to that city's real guide,
 * but only when the signed-in owner actually has access to that guide (checked here on the server, hasCityGuideAccess) -- the guide is never duplicated.
 *
 * Renders the exact frozen V2Plan from generated_plan_json -- never regenerates. Reuses
 * SmartPlannerV2Result with no onEditSelections/onRegenerate/saveAction props (all optional),
 * so a reopened plan naturally shows no edit/regenerate/save controls -- it's already saved.
 */

export const metadata: Metadata = {
  title: "خطتك المحفوظة | Travel Smarter",
};

export default async function SavedSmartPlanV2Page(props: PageProps<"/smart-planner/barcelona-v2/saved/[id]">) {
  const { id } = await props.params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/smart-planner/barcelona-v2/saved/${id}`)}`);
  }

  const { data: row } = await supabase.from("smart_planner_saved_plans").select("*").eq("id", id).maybeSingle();
  const validRow = isValidSmartPlannerV2SavedPlanRow(row) ? row : null;

  if (!validRow) {
    // Row-level security serves a plan only while its city is open to its owner (per-city purchase). Tell the owner of a kept plan why it
    // did not open (its city, nothing else); anyone else gets the same "not found" as before.
    const lock = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? await savedPlanLock(user.id, id) : null;
    return (
      <main className="theme-brand pb-10">
        <div className="mx-auto w-full max-w-3xl px-5 pt-4 sm:px-8 lg:px-10">
          {lock?.state === "locked" ? <SavedPlanLocked cityId={lock.cityId} /> : <SavedPlanNotFound />}
        </div>
      </main>
    );
  }

  // The customer's own edits (start time, durations, order, removed / added places), kept beside the original plan.
  const basePlan = validRow.generated_plan_json.plan;
  const customizations = sanitizeCustomizations((validRow.generated_plan_json as { customizations?: unknown }).customizations);
  const city = cityForSavedPlan(basePlan);
  const plan = city ? applyPlanCustomizations(city, basePlan, customizations) : basePlan;
  const addOptions = city ? planAddOptions(city, basePlan, customizations, addRequestFromPreferences(validRow.preferences_json)) : undefined;

  // The guide of THIS plan's city (Barcelona -> barcelona-guide, Prague -> prague-guide, Budapest -> budapest-guide, others none), shown to a
  // customer who has that guide -- as a product of its own, or because the city is open to them (app/lib/planCityGuides.ts).
  const includedGuideSlug = includedGuideSlugForDestination(validRow.destination_slug);
  const showIncludedGuide = !!includedGuideSlug && (await hasCityGuideAccess(includedGuideSlug, user.id));

  return (
    <main className="theme-brand pb-10">
      <ScrollToTop />
      <div className="mx-auto w-full max-w-3xl px-5 pt-4 sm:px-8 lg:px-10">
        {/* Opening a saved plan is separate from starting a new one: back to the list, or a fresh questionnaire. */}
        <SavedPlanNav />
        {showIncludedGuide && includedGuideSlug && (
          <div className="mt-4">
            <IncludedGuideCard guideSlug={includedGuideSlug} />
          </div>
        )}
        {/* The plan as a PDF to keep on the phone and use offline (owner decision 2026-12-04). */}
        <div className="mt-4">
          <PlanPdfButton planId={validRow.id} />
        </div>
        <div className="mt-4">
          <SmartPlannerV2Result
            plan={withCurrentPlacePhotos(plan)}
            editablePlanId={city ? validRow.id : undefined}
            editedDays={Object.keys(customizations).map(Number)}
            addOptions={addOptions}
            interests={validRow.preferences_json.interests}
            accommodation={validRow.preferences_json.accommodation}
          />
        </div>
      </div>
    </main>
  );
}
