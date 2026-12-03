import { V2_PLANNER_INTERESTS, type V2PlannerInterest } from "./v2PlannerTypes";

/**
 * Per-destination trip-length limits for the Personalized Plan questionnaire (browser) and its server check
 * (normalizePersonalizedAnswers). Plain module: the same function decides in both places.
 *
 * A destination with no entry here keeps the general limit (MAX_PERSONALIZED_PLAN_DAYS). Prague and Barcelona have none.
 *
 * Budapest: at launch (owner decision 2026-11-16) at most 4 days, culture only / popular only 3, nature only 1. On 2026-11-21
 * (fix/budapest-experience; owner request: the Barcelona experience, the interest guiding the plan instead of shortening the trip)
 * the causes were fixed (9 more places and a lunch restaurant, trip caps that grow with the trip, core sights with a visible note
 * when the chosen interests cannot fill a trip, restaurant lunches tried before lunch breaks) and the INTEREST rules were removed.
 * Measured on 216 plans (docs/budapest/long-trips.md): 1-7 days meet the quality bar for every interest set; 8 days is borderline and
 * 9-10 days are thin (half of the days end their visits before 15:00). So Budapest stays at 7 days for every interest until the owner
 * decides on 8-10 days (more places, or lighter days with free time); changing `maxDays` here is the whole switch.
 * Release 2026-12-03 (owner): 1-7 days for every interest EXCEPT nature only, which keeps the launch rule of 1 day (the owner kept
 * nature-only 5-7 days closed on 2026-12-02: about 4 days of nature content for 7).
 * Up to 10 days (owner task 2026-12-03): 8+-day Budapest requests are judged day by day by the server BEFORE payment
 * (budapestPlanAcceptance.ts) and refused with the day and the reason when a day fails. The limits below open the lengths where that
 * check passes for most requests, measured on 150 plans (8, 9 and 10 days x 10 interest sets x 5 date cases: no dates, 7 Dec, 2 Jan,
 * 11 Feb, 17 Jul; docs/budapest/ten-days-2026-12-03.md): 9 days in general; 10 days only when EVERY interest is chosen (5 of 5 such
 * plans passed; every other set at most 2 of 5; owner 2026-12-03: open it for "all interests", with the check); culture only 7 (0 of 15
 * long plans passed), popular only and food only 8 (9 days: 0 and 2 of 5), nature only 1. Eligibility is per request: a request the
 * limits allow can still be refused by the check (for example most trips over 24-26 Dec), which the questionnaire says (tripLengthNote).
 * An interest rule applies only when EVERY chosen interest is inside its list. "Surprise me" has no interest rule.
 */
export type TripLengthLimit =
  | { maxDays: number; reason: "destination" }
  /** Longer only when every interest is chosen (Budapest: 10 days with all interests, 9 otherwise). */
  | { maxDays: number; reason: "allInterests" }
  /** `groupIds`: the questionnaire's interest groups the rule is about (V2_INTEREST_DISPLAY_GROUPS ids), for the message. */
  | { maxDays: number; reason: "interests"; groupIds: string[] };

/** `unlessAllInterests`: applies once interests are chosen (or "surprise me"), unless every interest is chosen. */
type TripLengthRule = { maxDays: number; onlyInterests?: readonly V2PlannerInterest[]; groupIds?: string[]; unlessAllInterests?: boolean };

/**
 * Budapest, 2026-12-03 (owner: "interests set the plan's priority, they don't fence it"): no length limit by interest any more; every
 * choice goes up to the general limit (10 days). The measured limits below are kept as the number of days the CHOSEN interests can fill
 * on their own (chosenInterestContentDays); beyond it the plan completes from related interests (budapestMetadata.ts, interest fill), and
 * the check before payment still judges every 8+-day and holiday trip.
 */
const TRIP_LENGTH_RULES: Record<string, TripLengthRule[]> = {};

const CHOSEN_CONTENT_RULES: Record<string, TripLengthRule[]> = {
  budapest: [
    { maxDays: 9, unlessAllInterests: true },
    { maxDays: 7, onlyInterests: ["cultureHistory"], groupIds: ["cultureHistory"] },
    { maxDays: 8, onlyInterests: ["popular"], groupIds: ["popular"] },
    { maxDays: 8, onlyInterests: ["food"], groupIds: ["food"] },
    { maxDays: 1, onlyInterests: ["natureViews", "beachRelax"], groupIds: ["natureBeaches"] },
  ],
};

type Lang = "ar" | "en" | "he";

/**
 * Scope by DATE: dated trips that touch these dates are not offered. Budapest's 2026/27 year-end dates (blocked since the owner decision of
 * 2026-11-16) were replaced on 2026-12-03 by the server's check of the actual plan before payment (budapestPlanAcceptance.ts): a trip over
 * those dates is offered when every day passes, refused with its day and reason otherwise. Plans without dates get a short note instead.
 */
const UNAVAILABLE_DATES: Record<string, { dates: readonly string[]; unavailable: Record<Lang, string>; undatedNote: Record<Lang, string> }> = {
  budapest: {
    dates: [],
    // Arabic: the owner's wording. English / Hebrew: AI-written, not reviewed.
    unavailable: {
      ar: "خطط بودابست مش متاحة حاليًا لهالتواريخ بسبب تغيّر مواعيد الأماكن بالأعياد. اختار تواريخ ثانية أو مدينة ثانية.",
      en: "Budapest plans aren’t available for these dates right now, because places change their opening hours over the holidays. Choose other dates or another city.",
      he: "תוכניות לבודפשט לא זמינות כרגע לתאריכים האלה, כי שעות הפתיחה של המקומות משתנות בחגים. בחרו תאריכים אחרים או עיר אחרת.",
    },
    // Shortened 2026-11-21 (owner: no long list of dates in the questionnaire and the plan; details where they are needed, i.e. when
    // the chosen dates touch them). Shown on the plan only. Not reviewed.
    undatedNote: {
      ar: "الخطة بدون تواريخ ما بتفحص مواعيد الأعياد.",
      en: "A plan without dates does not check holiday opening hours.",
      he: "תוכנית בלי תאריכים לא בודקת שעות פתיחה בחגים.",
    },
  },
  // Prague (2026-11-24): no date is refused; only the note, so an undated plan never reads as date-checked. Not reviewed (proposal).
  prague: {
    dates: [],
    unavailable: {
      ar: "خطط براغ مش متاحة لهالتواريخ.",
      en: "Prague plans aren’t available for these dates.",
      he: "תוכניות לפראג לא זמינות לתאריכים האלה.",
    },
    undatedNote: {
      ar: "الخطة بدون تواريخ ما بتعرف أيام رحلتك، فما بتفحص مواعيد كل يوم ولا إغلاقات الأعياد. لتفحص المواعيد على أيام رحلتك، اختار تواريخ محددة.",
      en: "A plan without dates doesn’t know your trip days, so it doesn’t check each day’s opening hours or holiday closures. To check the hours for your trip days, choose specific dates.",
      he: "תוכנית בלי תאריכים לא יודעת את ימי הטיול שלכם, ולכן לא בודקת את שעות הפתיחה של כל יום או סגירות בחגים. כדי לבדוק את השעות לימי הטיול, בחרו תאריכים מסוימים.",
    },
  },
};

/** The trip's dates (inclusive, "YYYY-MM-DD") touch a date this destination does not offer: the dates it touches, or null. */
export function unavailableTripDates(destinationId: string | null | undefined, arrivalDate: string, departureDate: string): string[] | null {
  const rule = destinationId ? UNAVAILABLE_DATES[destinationId] : undefined;
  if (!rule || !arrivalDate || !departureDate || departureDate < arrivalDate) return null;
  const hit = rule.dates.filter((date) => date >= arrivalDate && date <= departureDate);
  return hit.length > 0 ? hit : null;
}

/** The message for a dated request on those dates, and the note for a plan without dates (null for other destinations). */
export function tripDateMessages(destinationId: string | null | undefined, language: Lang): { unavailable: string; undatedNote: string } | null {
  const rule = destinationId ? UNAVAILABLE_DATES[destinationId] : undefined;
  return rule ? { unavailable: rule.unavailable[language], undatedNote: rule.undatedNote[language] } : null;
}

/** The tightest limit that applies to this destination and these interests, or null when only the general limit applies. */
export function tripLengthLimit(destinationId: string | null | undefined, interests: readonly V2PlannerInterest[], surpriseMe: boolean): TripLengthLimit | null {
  return tightestRule(destinationId ? TRIP_LENGTH_RULES[destinationId] : undefined, interests, surpriseMe);
}

/**
 * How many days the chosen interests fill on their own (the measured limits of 2026-12-03, CHOSEN_CONTENT_RULES), or null when they are
 * not known to run short (other cities, every interest, nothing chosen). A longer trip completes from related interests.
 */
export function chosenInterestContentDays(destinationId: string | null | undefined, interests: readonly V2PlannerInterest[], surpriseMe: boolean): number | null {
  return tightestRule(destinationId ? CHOSEN_CONTENT_RULES[destinationId] : undefined, interests, surpriseMe)?.maxDays ?? null;
}

function tightestRule(rules: TripLengthRule[] | undefined, interests: readonly V2PlannerInterest[], surpriseMe: boolean): TripLengthLimit | null {
  if (!rules) return null;
  let best: TripLengthRule | null = null;
  for (const rule of rules) {
    if (rule.unlessAllInterests) {
      const chosen = surpriseMe || interests.length > 0;
      const all = !surpriseMe && V2_PLANNER_INTERESTS.every((interest) => interests.includes(interest));
      if (!chosen || all) continue;
    }
    if (rule.onlyInterests) {
      const only = rule.onlyInterests;
      if (surpriseMe || interests.length === 0 || !interests.every((interest) => only.includes(interest))) continue;
    }
    if (!best || rule.maxDays < best.maxDays) best = rule;
  }
  if (!best) return null;
  if (best.onlyInterests) return { maxDays: best.maxDays, reason: "interests", groupIds: best.groupIds ?? [] };
  return best.unlessAllInterests ? { maxDays: best.maxDays, reason: "allInterests" } : { maxDays: best.maxDays, reason: "destination" };
}

/**
 * A destination whose long trips are judged before payment: the line the questionnaire shows on the length step (null elsewhere), so
 * no length reads as guaranteed for every request. Arabic and English/Hebrew by Claude, not reviewed.
 */
const TRIP_LENGTH_NOTES: Record<string, Record<Lang, string>> = {};

/**
 * Budapest (owner wording 2026-12-03, Arabic; English / Hebrew by Claude, not reviewed): under the interest choices, since a long trip
 * completes from related interests (chosenInterestContentDays).
 */
const INTEREST_FILL_NOTES: Record<string, Record<Lang, string>> = {
  budapest: {
    ar: "بنركّز على اهتماماتك وبنكمّلها بتجارب متنوعة.",
    en: "We focus on your interests and round them out with varied experiences.",
    he: "אנחנו מתמקדים בתחומי העניין שלכם ומשלימים אותם בחוויות מגוונות.",
  },
};

export function interestFillNote(destinationId: string | null | undefined, language: Lang): string | null {
  return destinationId ? (INTEREST_FILL_NOTES[destinationId]?.[language] ?? null) : null;
}

export function tripLengthNote(destinationId: string | null | undefined, language: Lang): string | null {
  return destinationId ? (TRIP_LENGTH_NOTES[destinationId]?.[language] ?? null) : null;
}
