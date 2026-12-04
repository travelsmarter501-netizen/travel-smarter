import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { V2Day, V2Plan } from "../planner/barcelonaV2Resolve";
import type { PlannerRouteLeg } from "../planner/plannerTransportTypes";
import { buildUnifiedTimelineEntries, type UnifiedTimelineEntry } from "../planner/v2TimelineItems";
import { PLAN_TEXT, formatDayHeader, formatMinutes, formatMinutesRange, storedTextDir, type PlanLanguage } from "../i18n/planText";

/**
 * The saved plan as one printable HTML document (A4), turned into the customer's PDF by htmlToPdf.ts. Everything a traveller needs
 * without internet: each day's order, clock times, visit lengths, how to get from one stop to the next, addresses, meals and the day's
 * notes. Text only (no photos): small file, fast to make, readable offline. The fonts are the site's own (Cairo for Arabic and Latin,
 * Rubik for Hebrew), embedded in the file, so Arabic letters join correctly whatever the device has installed.
 *
 * Built from the same frozen plan the page shows (customizations already applied) and the same timeline helper as the day screen
 * (buildUnifiedTimelineEntries), so the PDF and the screen never disagree. Every stored or customer-entered text is HTML-escaped.
 */

export type PlanPdfMeta = {
  cityName: string;
  daysLabel: string;
  interests: string | null;
  accommodation: string | null;
  /** "4 Dec 2026"-style date the file was made, already formatted for the language. */
  madeOn: string;
};

const LABELS = {
  ar: {
    plan: "خطتك المخصصة",
    day: "اليوم",
    visit: "مدة الزيارة",
    approx: "الوقت تقريبي",
    outside: "من برا بس",
    move: "التنقل",
    ideas: "أفكار قريبة إذا ضل وقت",
    notes: "ملاحظات اليوم",
    madeOn: "أُنشئت في",
    footer: "Travel Smarter · travelsmarters.com · أوقات التنقل والدوام تقريبية، تأكد قبل الذهاب.",
    optionalMeal: "اختياري",
  },
  en: {
    plan: "Your personalized plan",
    day: "Day",
    visit: "Visit",
    approx: "Times are approximate",
    outside: "Outside only",
    move: "Getting there",
    ideas: "Nearby ideas if you have time",
    notes: "Notes for the day",
    madeOn: "Made on",
    footer: "Travel Smarter · travelsmarters.com · Travel times and opening hours are approximate; check before you go.",
    optionalMeal: "optional",
  },
  he: {
    plan: "התוכנית האישית שלכם",
    day: "יום",
    visit: "משך הביקור",
    approx: "השעות משוערות",
    outside: "רק מבחוץ",
    move: "הגעה",
    ideas: "רעיונות קרובים אם נשאר זמן",
    notes: "הערות ליום",
    madeOn: "נוצר ב־",
    footer: "Travel Smarter · travelsmarters.com · זמני הנסיעה ושעות הפתיחה משוערים, כדאי לבדוק לפני היציאה.",
    optionalMeal: "לא חובה",
  },
} as const;

function esc(value: string | number | null | undefined): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Emoji have no glyph in the embedded fonts (they would print as empty boxes): drop them from labels and stored text. */
const ARROW_DOWN = `<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 1v7M2 5.5 5 8.5 8 5.5" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function plain(text: string | null | undefined): string {
  return (text ?? "").replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "").replace(/\s{2,}/g, " ").trim();
}

let fontCss: string | null = null;
/** @font-face rules with the font files inlined (read once per server instance). */
function embeddedFonts(): string {
  if (fontCss) return fontCss;
  const root = process.cwd();
  const face = (family: string, pkg: string, file: string, weight: number, range: string) => {
    const data = readFileSync(path.join(root, "node_modules", "@fontsource", pkg, "files", file)).toString("base64");
    return `@font-face{font-family:"${family}";font-weight:${weight};font-style:normal;src:url(data:font/woff2;base64,${data}) format("woff2");unicode-range:${range};}`;
  };
  const ARABIC = "U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC";
  const LATIN = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
  const LATIN_EXT = "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF";
  const HEBREW = "U+0307-0308,U+0590-05FF,U+200C-2010,U+20AA,U+25CC,U+FB1D-FB4F";
  fontCss = [400, 700]
    .flatMap((w) => [
      face("PlanFont", "cairo", `cairo-arabic-${w}-normal.woff2`, w, ARABIC),
      face("PlanFont", "cairo", `cairo-latin-${w}-normal.woff2`, w, LATIN),
      face("PlanFont", "cairo", `cairo-latin-ext-${w}-normal.woff2`, w, LATIN_EXT),
      face("PlanFont", "rubik", `rubik-hebrew-${w}-normal.woff2`, w, HEBREW),
    ])
    .join("\n");
  return fontCss;
}

/** The leg between two consecutive timeline entries (main-stop legs, or the meal connectors), when the plan has one. */
function legBetween(day: V2Day, fromId: string, toId: string): PlannerRouteLeg | undefined {
  return day.mealLegs?.[`${fromId}::${toId}`] ?? day.legs.find((leg) => leg.fromPlaceId === fromId && leg.toPlaceId === toId);
}

function legText(lang: PlanLanguage, leg: PlannerRouteLeg | undefined): string | null {
  if (!leg || leg.options.length === 0) return null;
  const option = leg.options.find((o) => o.mode === leg.recommendedMode) ?? leg.options[0];
  const modes = PLAN_TEXT[lang].modes as Record<string, string>;
  return `${modes[option.mode] ?? option.mode} · ${formatMinutesRange(lang, option.durationMinutesMin, option.durationMinutesMax)}`;
}

function dayHtml(lang: PlanLanguage, day: V2Day): string {
  const L = LABELS[lang];
  const mealNames = PLAN_TEXT[lang].mealType as Record<string, string>;
  const entries = buildUnifiedTimelineEntries(day).filter((e): e is Exclude<UnifiedTimelineEntry, { kind: "freeTime" }> => e.kind !== "freeTime");
  const rows: string[] = [];
  let previousId: string | null = null;

  for (const entry of entries) {
    const id = entry.kind === "place" ? entry.place.id : entry.meal.id;
    if (previousId) {
      const move = legText(lang, legBetween(day, previousId, id));
      // The arrow is drawn (SVG), not a character: the embedded fonts have no arrow glyph, and Chromium on Vercel would borrow one from a system font.
      if (move) rows.push(`<div class="move">${ARROW_DOWN}${esc(move)}</div>`);
    }
    previousId = id;

    if (entry.kind === "place") {
      const stop = entry.place;
      const chips = [
        stop.visitDurationMinutes > 0 ? `${L.visit}: ${formatMinutes(lang, stop.visitDurationMinutes)}` : null,
        stop.visitMode === "outside" ? L.outside : null,
      ].filter(Boolean);
      rows.push(`<div class="stop">
        <div class="time">${esc(entry.timeRange ?? "")}</div>
        <div class="body">
          <div class="name"><span class="num">${entry.number}</span><bdi>${esc(plain(stop.name))}</bdi></div>
          ${chips.length ? `<div class="meta">${chips.map((c) => esc(c)).join(" · ")}</div>` : ""}
          ${stop.address ? `<div class="addr"><bdi>${esc(stop.address)}</bdi></div>` : ""}
        </div>
      </div>`);
    } else {
      const meal = entry.meal;
      const label = `${mealNames[meal.mealType] ?? meal.mealType}${meal.optional ? ` (${L.optionalMeal})` : ""}`;
      rows.push(`<div class="stop meal">
        <div class="time">${esc(entry.timeRange ?? "")}</div>
        <div class="body">
          <div class="name">${entry.number ? `<span class="num">${entry.number}</span>` : ""}${esc(label)}: <bdi>${esc(plain(meal.name))}</bdi></div>
          ${meal.address ? `<div class="addr"><bdi>${esc(meal.address)}</bdi></div>` : ""}
        </div>
      </div>`);
    }
  }

  const header = day.actualDate && day.weekday ? formatDayHeader(lang, day.actualDate, day.weekday) : "";
  const notes = (day.notes ?? []).map(plain).filter(Boolean);
  const ideas = (day.optionalNearby ?? []).map((n) => plain(n.name)).filter(Boolean);

  return `<section class="day">
    <h2><span>${L.day} ${day.dayNumber}</span>${header ? `<small>${esc(header)}</small>` : ""}</h2>
    ${day.title ? `<p class="title"${storedTextDir(day.title, lang) ? ` dir="rtl"` : ""}><bdi>${esc(plain(day.title))}</bdi></p>` : ""}
    ${notes.length ? `<div class="notes"><b>${L.notes}</b>${notes.map((n) => `<p>${esc(n)}</p>`).join("")}</div>` : ""}
    <div class="timeline">${rows.join("\n")}</div>
    ${day.timeline?.approximate ? `<p class="approx">${L.approx}</p>` : ""}
    ${ideas.length ? `<p class="ideas"><b>${L.ideas}:</b> ${ideas.map((n) => `<bdi>${esc(n)}</bdi>`).join(lang === "ar" ? "، " : ", ")}</p>` : ""}
  </section>`;
}

export function planPdfHtml(lang: PlanLanguage, plan: V2Plan, meta: PlanPdfMeta): string {
  const L = LABELS[lang];
  const dir = lang === "en" ? "ltr" : "rtl";
  return `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8" />
<title>${esc(`${meta.cityName} · ${meta.daysLabel} · Travel Smarter`)}</title>
<style>
${embeddedFonts()}
@page { size: A4; margin: 14mm 13mm 16mm; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { font-family: "PlanFont", sans-serif; color: #17243b; font-size: 10.5pt; line-height: 1.55; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
header { border-bottom: 2px solid #2557d6; padding-bottom: 8px; margin-bottom: 10px; }
.brand { color: #2557d6; font-weight: 700; font-size: 10pt; letter-spacing: .3px; }
h1 { margin: 2px 0 4px; font-size: 19pt; line-height: 1.3; }
.sub { margin: 0; color: #4b5873; font-size: 10pt; }
.day { break-inside: auto; margin-top: 14px; }
.day h2 { display: flex; align-items: baseline; gap: 10px; margin: 0 0 4px; padding: 6px 10px; background: #eef3ff; border-radius: 8px; font-size: 13pt; break-after: avoid; }
.day h2 small { font-size: 9.5pt; color: #4b5873; font-weight: 400; }
.title { margin: 2px 2px 6px; font-weight: 700; color: #2b3954; }
.notes { margin: 4px 0 8px; padding: 6px 10px; border: 1px solid #f2d18b; background: #fff9ec; border-radius: 8px; font-size: 9.5pt; break-inside: avoid; }
.notes p { margin: 2px 0 0; }
.timeline { border-inline-start: 2px solid #d5def0; margin-inline-start: 6px; padding-inline-start: 10px; }
.stop { display: flex; gap: 10px; padding: 5px 0; break-inside: avoid; }
.time { flex: 0 0 74px; font-weight: 700; color: #2557d6; direction: ltr; text-align: start; font-size: 9.5pt; padding-top: 1px; }
.body { flex: 1; min-width: 0; }
.name { font-weight: 700; }
.num { display: inline-block; min-width: 18px; height: 18px; line-height: 18px; margin-inline-end: 6px; border-radius: 9px; background: #17243b; color: #fff; text-align: center; font-size: 8.5pt; }
.meal .name { color: #8a4b0f; }
.meal .num { background: #c46a12; }
.meta { color: #4b5873; font-size: 9pt; }
.addr { color: #6b7790; font-size: 8.5pt; }
.move { color: #6b7790; font-size: 8.5pt; padding-inline-start: 84px; }
.move svg { width: 8pt; height: 8pt; vertical-align: -1pt; margin-inline-end: 3pt; }
.approx { margin: 4px 0 0; color: #6b7790; font-size: 8.5pt; }
.ideas { margin: 6px 0 0; font-size: 9pt; color: #2b3954; }
footer { margin-top: 18px; padding-top: 6px; border-top: 1px solid #d5def0; color: #6b7790; font-size: 8pt; }
bdi { unicode-bidi: isolate; }
</style>
</head>
<body>
<header>
  <div class="brand">Travel Smarter</div>
  <h1>${esc(L.plan)} · ${esc(meta.cityName)}</h1>
  <p class="sub">${esc(meta.daysLabel)}${plain(meta.interests) ? ` · ${esc(plain(meta.interests))}` : ""}</p>
  ${plain(meta.accommodation) ? `<p class="sub">${esc(plain(meta.accommodation))}</p>` : ""}
  <p class="sub">${esc(L.madeOn)} ${esc(meta.madeOn)}</p>
</header>
${plan.days.map((day) => dayHtml(lang, day)).join("\n")}
<footer>${esc(L.footer)}</footer>
</body>
</html>`;
}
