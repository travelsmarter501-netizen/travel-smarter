import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "../../../../../../utils/supabase/server";
import { isValidSmartPlannerV2SavedPlanRow } from "../../../../../lib/planner/smartPlannerV2SavedPlans";
import { applyPlanCustomizations, sanitizeCustomizations } from "../../../../../lib/planner/planCustomizations";
import { cityForSavedPlan } from "../../../../../lib/planner/savedPlanCity";
import { plannerDestinationName } from "../../../../../lib/planner/plannerDestinations";
import { personalizedTripDetails } from "../../../../../lib/planner/personalizedSummary";
import { formatDays, type PlanLanguage } from "../../../../../lib/i18n/planText";
import { planPdfHtml } from "../../../../../lib/pdf/planPdfHtml";
import { htmlToPdf } from "../../../../../lib/pdf/htmlToPdf";

/**
 * GET /smart-planner/barcelona-v2/saved/<id>/pdf?lang=ar|en|he -- the customer's saved plan as a PDF file to keep on the phone and use
 * without internet (owner decision 2026-12-04; plans first, guides later).
 *
 * Same access rule as the plan page: a signed-in session, and the row read through RLS (user_id = auth.uid()), so only the plan's owner
 * gets it; anyone else (or a wrong id) gets the same 404. The PDF shows exactly what the page shows: the frozen plan with the customer's
 * own edits applied. Nothing is stored; the file is made for this request only and never cached (private, no-store).
 */
export const maxDuration = 60;

const LANGS: PlanLanguage[] = ["ar", "en", "he"];

function madeOn(lang: PlanLanguage): string {
  const locale = lang === "ar" ? "ar-u-nu-latn" : lang === "he" ? "he-IL" : "en-GB";
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jerusalem" }).format(new Date());
}

export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const requested = request.nextUrl.searchParams.get("lang");
  const lang: PlanLanguage = LANGS.includes(requested as PlanLanguage) ? (requested as PlanLanguage) : "ar";
  const noStore = { "Cache-Control": "private, no-store" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "login_required" }, { status: 401, headers: noStore });

  const { data: row } = await supabase.from("smart_planner_saved_plans").select("*").eq("id", id).maybeSingle();
  if (!isValidSmartPlannerV2SavedPlanRow(row)) return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });

  const basePlan = row.generated_plan_json.plan;
  const customizations = sanitizeCustomizations((row.generated_plan_json as { customizations?: unknown }).customizations);
  const city = cityForSavedPlan(basePlan);
  const plan = city ? applyPlanCustomizations(city, basePlan, customizations) : basePlan;

  const preferences = row.preferences_json;
  const trip = personalizedTripDetails(
    { surpriseMe: preferences.surpriseMe, interests: preferences.interests, accommodation: preferences.accommodation, destinationId: preferences.destinationId },
    lang
  );
  const html = planPdfHtml(lang, plan, {
    cityName: plannerDestinationName(plan.destination, lang),
    daysLabel: formatDays(lang, plan.days.length),
    interests: trip.interests,
    accommodation: trip.accommodation,
    madeOn: madeOn(lang),
  });

  let pdf: Uint8Array;
  try {
    pdf = await htmlToPdf(html);
  } catch (error) {
    console.error("[plan-pdf] failed:", error instanceof Error ? error.message.slice(0, 200) : "unknown");
    return NextResponse.json({ error: "pdf_failed" }, { status: 500, headers: noStore });
  }

  const filename = `travel-smarter-${plan.destination}-${plan.days.length}-days.pdf`;
  return new NextResponse(Buffer.from(pdf), {
    status: 200,
    headers: {
      ...noStore,
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
