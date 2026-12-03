import type { V2PlannerInterest } from "./v2PlannerTypes";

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
 * An interest rule applies only when EVERY chosen interest is inside its list. "Surprise me" has no interest rule.
 */
export type TripLengthLimit =
  | { maxDays: number; reason: "destination" }
  /** `groupIds`: the questionnaire's interest groups the rule is about (V2_INTEREST_DISPLAY_GROUPS ids), for the message. */
  | { maxDays: number; reason: "interests"; groupIds: string[] };

type TripLengthRule = { maxDays: number; onlyInterests?: readonly V2PlannerInterest[]; groupIds?: string[] };

const TRIP_LENGTH_RULES: Record<string, TripLengthRule[]> = {
  budapest: [
    { maxDays: 7 },
    { maxDays: 1, onlyInterests: ["natureViews", "beachRelax"], groupIds: ["natureBeaches"] },
  ],
};

type Lang = "ar" | "en" | "he";

/**
 * Temporary launch scope by DATE (owner decision 2026-11-16): dated trips that touch these dates are not offered, because our plans do
 * not yet handle the opening-hour changes of these holidays well enough (a limit on our product's readiness, NOT a claim that the city or
 * every place is closed). Only these exact dates; not generalised to other years. Plans without dates get a short note instead.
 */
const UNAVAILABLE_DATES: Record<string, { dates: readonly string[]; unavailable: Record<Lang, string>; undatedNote: Record<Lang, string> }> = {
  budapest: {
    dates: ["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-31", "2027-01-01"],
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
  const rules = destinationId ? TRIP_LENGTH_RULES[destinationId] : undefined;
  if (!rules) return null;
  let best: TripLengthRule | null = null;
  for (const rule of rules) {
    if (rule.onlyInterests) {
      const only = rule.onlyInterests;
      if (surpriseMe || interests.length === 0 || !interests.every((interest) => only.includes(interest))) continue;
    }
    if (!best || rule.maxDays < best.maxDays) best = rule;
  }
  if (!best) return null;
  return best.onlyInterests ? { maxDays: best.maxDays, reason: "interests", groupIds: best.groupIds ?? [] } : { maxDays: best.maxDays, reason: "destination" };
}
