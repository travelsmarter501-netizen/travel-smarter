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
import { loginHref } from "../../../../../lib/authRedirect";

/**
 * GET /smart-planner/barcelona-v2/saved/<id>/pdf?lang=ar|en|he -- the customer's saved plan as a PDF file to keep on the phone and use
 * without internet (owner decision 2026-12-04; plans first, guides later).
 *
 * Same access rule as the plan page: a signed-in session, and the row read through RLS (user_id = auth.uid()), so only the plan's owner
 * gets it; anyone else (or a wrong id) gets the same 404. The PDF shows exactly what the page shows: the frozen plan with the customer's
 * own edits applied. Nothing is stored; the file is made for this request only and never cached (private, no-store).
 *
 * `&view=1` (phones): the button navigates here directly instead of fetching the file in the background, because iPhone browsers drop a
 * save that does not come straight from the tap (2026-12-04, owner report: nothing happened on the phone). The file is then sent
 * `inline`, so Safari and in-app browsers open it in their PDF viewer (save from there) and Android Chrome downloads it. Errors in this
 * mode are pages, not JSON: signed out goes to the login page and back to the plan, a wrong id goes to "My plans".
 * `&save=1` (phones with a real browser): sent as `attachment` instead, so Safari asks "Download?" and keeps the file in Files >
 * Downloads (the owner found no save button in Safari's PDF viewer). In-app browsers cannot download, so they keep `inline`.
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
  const view = request.nextUrl.searchParams.get("view") === "1";
  const save = request.nextUrl.searchParams.get("save") === "1";
  const planPath = `/smart-planner/barcelona-v2/saved/${encodeURIComponent(id)}`;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    if (view) return NextResponse.redirect(new URL(loginHref(planPath), request.url), { status: 303, headers: noStore });
    return NextResponse.json({ error: "login_required" }, { status: 401, headers: noStore });
  }

  const { data: row } = await supabase.from("smart_planner_saved_plans").select("*").eq("id", id).maybeSingle();
  if (!isValidSmartPlannerV2SavedPlanRow(row)) {
    // Row-level security serves a plan only while its city is open to its owner (per-city purchase): no PDF without the city. The plan's
    // own page says why (a kept plan whose city is not open) or "not found".
    if (view) return NextResponse.redirect(new URL(planPath, request.url), { status: 303, headers: noStore });
    return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });
  }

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
    if (view) return failedPage(lang, planPath);
    return NextResponse.json({ error: "pdf_failed" }, { status: 500, headers: noStore });
  }

  const filename = `travel-smarter-${plan.destination}-${plan.days.length}-days.pdf`;
  return new NextResponse(Buffer.from(pdf), {
    status: 200,
    headers: {
      ...noStore,
      "Content-Type": "application/pdf",
      "Content-Disposition": `${view && !save ? "inline" : "attachment"}; filename="${filename}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

const FAILED: Record<PlanLanguage, { text: string; back: string }> = {
  ar: { text: "ما قدرنا نجهّز ملف الخطة. جرّب كمان مرة بعد شوي.", back: "ارجع للخطة" },
  en: { text: "We couldn't prepare the plan file. Please try again in a moment.", back: "Back to the plan" },
  he: { text: "לא הצלחנו להכין את קובץ התוכנית. נסו שוב בעוד רגע.", back: "חזרה לתוכנית" },
};

/** A plain page for the phone flow (the browser navigated here), in the plan's language. Nothing customer-specific is shown. */
function failedPage(lang: PlanLanguage, planPath: string): NextResponse {
  const c = FAILED[lang];
  const dir = lang === "en" ? "ltr" : "rtl";
  const html = `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Travel Smarter</title></head><body style="font-family:system-ui,sans-serif;padding:32px 20px;line-height:1.6;color:#0f172a"><p>${c.text}</p><p><a href="${planPath}" style="color:#1d4ed8;font-weight:600">${c.back}</a></p></body></html>`;
  return new NextResponse(html, { status: 500, headers: { "Cache-Control": "private, no-store", "Content-Type": "text/html; charset=utf-8" } });
}
