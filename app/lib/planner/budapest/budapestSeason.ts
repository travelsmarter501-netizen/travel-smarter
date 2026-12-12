import type { Experience, FoodPlace } from "../../guideTypes";
import type { HoursDateException, HoursInfo } from "../../hours";
import type { CityPlaceData, CitySeason, SeasonDay } from "../cityPlannerModule";
import { budapestRoof, isYearEndHoliday } from "./budapestHolidays";
import { withBudapestPhoto } from "./budapestPhotos";

/**
 * Budapest Christmas / New Year season 2026/27. Data: the owner's research read on 2026-12-03 (Budapest-Holiday-Research-2026-12-03.md,
 * operators' pages; every entry keeps its source URL and read date). DATED plans only; a plan without dates gets nothing from here.
 * Only THIS season's published dates and hours: nothing is carried to 2027/28 or later years.
 *
 * Rules (owner, 2026-12-03):
 * - Ordinary December days keep their schedule: a market is a NOTE on a square the plan visits, or an optional evening idea (near the
 *   end of the day's program, reachable at least MIN_STAY_MINUTES before it closes, each market once, at most MAX_MARKET_SUGGESTIONS
 *   in a trip, never a market the trip already visits on the clock).
 * - On the year-end holiday dates only (24-26 Dec, 31 Dec, 1 Jan), a market can be planned ON THE CLOCK as an activity (60 min of
 *   browsing, our estimate) and its food stalls as a meal (documented by the organisers; no named restaurant, no per-stall hours, no
 *   halal / kosher claim). The meal is separate from the browse (never counted twice).
 * - The Gauguin exhibition (Museum of Fine Arts) is its own visit with its own hours and ticket, never together with the museum's
 *   permanent collections in one trip (similarity group in budapestCityModule.ts). Planned only on the dates its holiday table publishes.
 * - Evening events: stage 1 (owner) -- never on the clock; nothing unconfirmed is called a confirmed celebration and no fireworks are
 *   assumed. New Year's Eve options are day notes (the free celebration on Vörösmarty tér as the open default, paid dinners as
 *   options with their published times and prices); the customer is never assumed to attend.
 * - A date whose hours are not published never says "open".
 */

/** "YYYY-MM-DD" of the research read, per entry. */
type Sourced = { sourceUrl: string; checked: string };
/** Opening window; `nextDay`: the close is after midnight (e.g. 31 Dec 11:00 - 03:00 on 1 Jan). */
type Window = { open: string; close: string; nextDay?: true };

export type SeasonMarket = Sourced & {
  id: string;
  name: string;
  /** The catalog place it stands on, when the plan can visit it (that stop gets the note). */
  onPlaceId?: string;
  coordinates: { lat: number; lng: number };
  area: string;
  address: string;
  /** Arabic card text. */
  description: string;
  /** Arabic hours text for the card (the published hours, as published). */
  displayAr: string;
  from: string;
  to: string;
  /** Weekly hours in the season; Friday / Saturday when they differ. */
  weekly: { all: Window; friday?: Window; saturday?: Window };
  /** Dates in the season with other published hours, or closed. */
  byDate?: Record<string, Window | "closed">;
  /** Dates in the season whose hours are NOT published: never said to be open. */
  unpublishedDates?: readonly string[];
  /** A note on the market's own stop up to a date (e.g. crafts and the mini train until 28 Dec). */
  stopNoteUntil?: { until: string; textAr: string };
  /** The market's food stalls, as a planner meal place (holiday dates only). */
  food: { id: string; name: string; whyAr: string; sourceUrl: string };
};

/** A restaurant with published hours on given season dates only (planned on those dates, never on others: no weekly hours assumed). */
export type SeasonRestaurant = Sourced & {
  id: string;
  name: string;
  coordinates: { lat: number; lng: number };
  area: string;
  address: string;
  /** Arabic card text. */
  whyAr: string;
  /** Arabic hours text for the card. */
  displayAr: string;
  /** The meal service window per date (the kitchen, not the bar; for food stalls, the event's own hours). */
  byDate: Record<string, Window>;
  /** A table booking page; none for food stalls (the card links the source). */
  bookingUrl?: string;
  /** Food stalls of a free seasonal event (no booking, no hours per stall): a "local" meal like the markets' stalls. */
  stalls?: true;
};

export type SeasonEvent = Sourced & {
  id: string;
  name: string;
  /** The date it starts on (it belongs to that day). */
  date: string;
  start: string;
  /** Published end; at or before `start` means after midnight (next day). */
  end: string;
  coordinates: { lat: number; lng: number };
  area: string;
  address: string;
  description: string;
  priceText: string;
  priceType: "free" | "paid";
  bookingRequired: boolean;
  ageText?: string;
  returnText?: string;
};

/**
 * A dated note at the top of a day; `to`: every date from `date` to `to` (inclusive), except `exceptDates`; `whenStopIn`: only on a day
 * that visits one of these places. A note never changes the day's visits (ordinary days in the season get it too).
 */
export type SeasonDayNote = Sourced & { date: string; to?: string; exceptDates?: readonly string[]; textAr: string; whenStopIn?: readonly string[] };
const dayNoteOn = (n: SeasonDayNote, date: string) => (n.to ? n.date <= date && date <= n.to && !n.exceptDates?.includes(date) : n.date === date);

/** A temporary exhibition inside a catalog museum, with its own dated hours (the museum's no-repeat key is in the city module). */
export type SeasonExhibition = Sourced & {
  id: string;
  name: string;
  insidePlaceId: string;
  coordinates: { lat: number; lng: number };
  area: string;
  address: string;
  description: string;
  displayAr: string;
  priceText: string;
  bookingUrl: string;
  /** Published hours per date; a date not listed is not planned. */
  byDate: Record<string, Window | "closed">;
  lastEntryBeforeCloseMinutes: number;
};

// ── The season's data (research read 2026-12-03) ──────────────────────────────────────────────────────────────────────────────
const READ = "2026-12-03";
const BASILICA_POINT = { lat: 47.5007189, lng: 19.0533363 }; // the catalog's St Stephen's Basilica point (OSM node/11172119967, west entrance), which faces Szent István tér where the market stands
const VOROSMARTY_POINT = { lat: 47.4964835, lng: 19.0507033 }; // Google Places "Vörösmarty Square" (ChIJ00o8iEDcQUcRBpbJv_s8n0w), read 2026-12-03

export const BUDAPEST_SEASON_MARKETS: readonly SeasonMarket[] = [
  {
    id: "advent-bazilika",
    name: "Advent Bazilika (Christmas market)",
    onPlaceId: "st-stephens-basilica",
    coordinates: BASILICA_POINT,
    area: "Lipótváros (Szent István tér)",
    address: "Szent István tér, 1051 Budapest",
    description:
      "سوق كريسماس على ساحة الكاتدرائية، الدخول مجاني. فيه أكشاك أكل (منها Országkonyha وLángos)، وعرض ضوئي على واجهة الكاتدرائية من 17:30 كل نص ساعة (يوم 24 ديسمبر السوق بيسكّر 15:00). زيارة الكاتدرائية من جوّا إلها مواعيدها وتذكرتها لحالها.",
    displayAr: "13 نوفمبر 2026 – 1 يناير 2027: الإثنين–الخميس والأحد 11:00–22:00، الجمعة والسبت 11:00–23:00 · 24 ديسمبر 11:00–15:00 · 25 و26 ديسمبر 11:00–20:00 · 31 ديسمبر 11:00–03:00 (فجر 1 يناير) · 1 يناير 11:00–18:00",
    from: "2026-11-13",
    to: "2027-01-01",
    weekly: { all: { open: "11:00", close: "22:00" }, friday: { open: "11:00", close: "23:00" }, saturday: { open: "11:00", close: "23:00" } },
    byDate: {
      "2026-12-24": { open: "11:00", close: "15:00" },
      "2026-12-25": { open: "11:00", close: "20:00" },
      "2026-12-26": { open: "11:00", close: "20:00" },
      "2026-12-31": { open: "11:00", close: "03:00", nextDay: true },
      "2027-01-01": { open: "11:00", close: "18:00" },
    },
    food: {
      id: "advent-bazilika-food",
      name: "Advent Bazilika food stalls",
      whyAr: "وجبة من أكشاك سوق الكريسماس (منها Országkonyha وLángos). ما في حجز ولا ساعة إغلاق خاصة لكل كشك، والأكل مش معتمد حلال أو كوشير.",
      sourceUrl: "https://adventbazilika.hu/en/exhibitors",
    },
    sourceUrl: "https://adventbazilika.hu/en/contact",
    checked: READ,
  },
  {
    id: "vorosmarty-xmas",
    name: "Vörösmarty Classic Xmas (Christmas market)",
    coordinates: VOROSMARTY_POINT,
    area: "Belváros (Vörösmarty tér)",
    address: "Vörösmarty tér, 1051 Budapest",
    description:
      "سوق الكريسماس الكلاسيكي على ساحة فوروشمارتي، الدخول مجاني، وفيه بائعين أكل. ليلة رأس السنة في حفلة بالساحة لحد الفجر، وبعدها السوق بيسكّر.",
    displayAr: "13 نوفمبر – 31 ديسمبر 2026: الإثنين–الخميس والأحد 11:00–21:00، الجمعة والسبت 11:00–22:00 · 24 ديسمبر 10:00–14:00 · 25 و26 ديسمبر 11:00–18:00 · 27 ديسمبر 11:00–20:00 · 31 ديسمبر 11:00–03:00 (فجر 1 يناير)",
    from: "2026-11-13",
    to: "2026-12-31",
    weekly: { all: { open: "11:00", close: "21:00" }, friday: { open: "11:00", close: "22:00" }, saturday: { open: "11:00", close: "22:00" } },
    byDate: {
      "2026-12-24": { open: "10:00", close: "14:00" },
      "2026-12-25": { open: "11:00", close: "18:00" },
      "2026-12-26": { open: "11:00", close: "18:00" },
      "2026-12-27": { open: "11:00", close: "20:00" },
      "2026-12-28": { open: "11:00", close: "21:00" },
      "2026-12-29": { open: "11:00", close: "21:00" },
      "2026-12-30": { open: "11:00", close: "21:00" },
      "2026-12-31": { open: "11:00", close: "03:00", nextDay: true },
    },
    stopNoteUntil: { until: "2026-12-28", textAr: "الحرف اليدوية والقطار الصغير بسوق فوروشمارتي لحد 28 ديسمبر." },
    food: {
      id: "vorosmarty-xmas-food",
      name: "Vörösmarty Christmas market food stalls",
      whyAr: "وجبة من أكشاك أكل سوق الكريسماس. ما في حجز ولا ساعة إغلاق خاصة لكل كشك، والأكل مش معتمد حلال أو كوشير.",
      sourceUrl: "https://vorosmartyclassicxmas.hu/en/home",
    },
    sourceUrl: "https://vorosmartyclassicxmas.hu/en/opening-hours",
    checked: READ,
  },
];

// Owner 2026-12-03 (round 4): official page read the same day (HTTP 200). Lunch and dinner 12:00-22:00 on 25 and 26 Dec 2026 (bar to
// 23:00, not planned), à la carte or a Christmas menu, no published price, table booking. Inside Up Hotel Budapest (entrance through the
// hotel). Point: Google Places "Posner Bistro & Bar" (ChIJy9bedV_dQUcRsrap0XSIvGg), read 2026-12-03. Only these two dates are planned:
// the site's footer lists everyday hours, but the owner's source for the plan is the Christmas page.
const POSNER_URL = "https://posnerbistro.hu/termek/karacsony-a-posner-bisztroban-2026-12-25-26/";
export const BUDAPEST_SEASON_RESTAURANTS: readonly SeasonRestaurant[] = [
  {
    id: "posner-bistro",
    name: "Posner Bistro & Bar",
    coordinates: { lat: 47.5051276, lng: 19.0672965 },
    area: "Terézváros (Csengery utca, Up Hotel)",
    address: "Csengery utca 31, 1067 Budapest",
    whyAr: "بيسترو جوّا فندق Up Hotel Budapest (المدخل من باب الفندق الرئيسي). يومي 25 و26 ديسمبر بيقدّم غدا وعشا من 12:00 لـ22:00، من القائمة العادية أو قائمة الكريسماس. السعر حسب اللي بتطلبه، واحجز طاولة من صفحتهم قبل.",
    displayAr: "25 و26 ديسمبر 2026: غدا وعشا 12:00–22:00 (حسب المطعم)",
    byDate: { "2026-12-25": { open: "12:00", close: "22:00" }, "2026-12-26": { open: "12:00", close: "22:00" } },
    bookingUrl: POSNER_URL,
    sourceUrl: POSNER_URL,
    checked: READ,
  },
  // Owner 2026-12-03: VarázsLiget (City Park, next to Vajdahunyad Castle), official page read the same day (sections "Food at
  // VarázsLiget" and "Opening hours"): season 4 Dec 2026 - 1 Jan 2027, free entry, food stalls (lángos, BBQ, smash burgers, pizza and
  // more). Planned ONLY on 25-26 Dec (10:00-21:00, the page's row "25–27 December"; added 2026-12-03 after the 26 Dec lunch gap of the
  // 10-day check: 27 Dec stays out so dated 1-7-day plans stay unchanged), 31 Dec and 1 Jan (11:00-19:00) -- the event's hours; no
  // hours per stall, so no last order and no stall or dish is promised; the page's fixed-price menus are not repeated. Point: Google Places "Varázs-Liget" (ChIJcUQVPvvbQUcRtabB2irLwOY),
  // read 2026-12-03; that listing says "permanently closed" (last season's entry), the organiser's 2026 page is the source for the dates.
  {
    id: "varazsliget-food",
    name: "VarázsLiget food stalls (City Park)",
    coordinates: { lat: 47.5159137, lng: 19.0806742 },
    area: "Városliget (Vajdahunyad sétány)",
    address: "Vajdahunyad sétány, 1146 Budapest",
    whyAr: "وجبة من أكشاك أكل VarázsLiget بحديقة المدينة، جنب قلعة Vajdahunyad (الدخول مجاني). فيها لانغوش وBBQ وبرغر وبيتزا وغيرها، والأكل حسب الطلب. الساعات هي ساعات الفعالية، والأكشاك والأطباق بتتغيّر، والأكل مش معتمد حلال أو كوشير.",
    displayAr: "25 و26 ديسمبر 2026: 10:00–21:00؛ 31 ديسمبر 2026 و1 يناير 2027: 11:00–19:00 (ساعات الفعالية)",
    byDate: { "2026-12-25": { open: "10:00", close: "21:00" }, "2026-12-26": { open: "10:00", close: "21:00" }, "2026-12-31": { open: "11:00", close: "19:00" }, "2027-01-01": { open: "11:00", close: "19:00" } },
    stalls: true,
    sourceUrl: "https://varazs-liget.hu/en",
    checked: READ,
  },
];

// Stage 1 (owner): no timed event is suggested on the clock or as an evening card this season. Silverline (a paid dinner cruise) is not
// a default for every budget and the Vörösmarty programme has no published start, so both are New Year's Eve day notes below.
export const BUDAPEST_SEASON_EVENTS: readonly SeasonEvent[] = [];

const TRAM_NOTE_AR = "الترام المضيء (خدمة BKK الموسمية) بيشتغل من 16:00 بأجرة عادية؛ الخط والمحطة بيتغيّروا حسب اليوم، فشوف جدول BKK قبل.";
/**
 * Shopping streets on a year-end holiday (owner 2026-12-03, round 3): a walk outside, never a promise of open shops (no source for the
 * shops' holiday hours). Customer text: AI-written, not reviewed by the owner.
 */
export const HOLIDAY_STREET_STROLL_NOTE_AR = "بالعيد هالشارع جولة برّا، مش يوم تسوّق.";
const HOLIDAY_STROLL_STREETS: ReadonlySet<string> = new Set(["andrassy-avenue", "vaci-utca", "gozsdu-udvar"]);

/** 24, 25, 26 and 31 December (owner 2026-12-12): those days need 2 hours of visits instead of 3 (budapestPlanAcceptance.ts); the plan says why. */
export const BUDAPEST_HOLIDAY_DAY_NOTE_AR = "يوم عيد ببودابست: كتير أماكن مسكّرة أو بتسكّر بكّير، فحطّينا بالبرنامج بس اللي فاتح بهاليوم، وضل وقت للأسواق والمشي.";
const HOLIDAY_DAY_NOTES: SeasonDayNote[] = ["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-31"].map((date) => ({ date, textAr: BUDAPEST_HOLIDAY_DAY_NOTE_AR, sourceUrl: "https://www.vorosmartyclassicxmas.hu/en/opening-hours", checked: READ }));

export const BUDAPEST_SEASON_DAY_NOTES: readonly SeasonDayNote[] = [
  ...HOLIDAY_DAY_NOTES,
  {
    date: "2026-12-24",
    textAr: "24 ديسمبر عشية الكريسماس: سوق فوروشمارتي لحد 14:00 وسوق البازيليكا لحد 15:00، وحديقة الحيوانات لحد 13:00 (آخر دخول 12:00). ما في رحلات الدانوب المسائية ولا الترام المضيء بهاليوم.",
    sourceUrl: "https://vorosmartyclassicxmas.hu/en/opening-hours",
    checked: READ,
  },
  // The whole published season (research 2026-12-03: 27 Nov 2026 - 10 Jan 2027, from 16:00, except 24 and 31 Dec), ordinary days included
  // (owner 2026-12-03: a note may change on ordinary days of the season; the visits do not).
  { date: "2026-11-27", to: "2027-01-10", exceptDates: ["2026-12-24", "2026-12-31"], textAr: TRAM_NOTE_AR, sourceUrl: "https://bkk.hu/utazasi-informaciok/kozossegi-kozlekedes/unnepi-jaratok/", checked: READ },
  // Gundel's Christmas menu (gundel.hu/en/christmas-menu/, 25-26 Dec) and Spoon's New Year's Eve dinner (spoonboat.hu, reception 18:30,
  // no end time) are no longer day notes (owner 2026-12-03, round 3): their visiting hours that day are not confirmed, and unconfirmed
  // information stays out of the plan without exception. Kept in the research (docs/budapest/holiday-season-2026) and in the guide; the
  // catalog keeps both texts so plans saved earlier still translate.
  {
    date: "2026-12-31",
    // The owner's proposed text (research section 4a).
    textAr: "بدك تحتفل بوسط المدينة؟ ساحة فوروشمارتي عندها برنامج رأس سنة معلن. الأكل والمشروبات حسب الطلب، والرجعة بتحتاج تخطيط حسب موقع سكنك.",
    sourceUrl: "https://vorosmartyclassicxmas.hu/en/opening-hours",
    checked: READ,
  },
  {
    date: "2026-12-31",
    textAr: "بديل للاحتفال: سوق البازيليكا فاتح ليلة رأس السنة لحد 03:00 (فجر 1 يناير).",
    sourceUrl: "https://adventbazilika.hu/en/contact",
    checked: READ,
  },
  {
    date: "2026-12-31",
    // The owner's card text (research section 4b), with the published price, boarding point and the unverified child age.
    textAr: "عشاء واحتفال على الدانوب (Silverline) — تجربة اختيارية بتذكرة مستقلة، من 20:00 إلى 00:30–01:00 باليوم التالي. الصعود يبدأ 19:00 من رصيف 11 (Jane Haining). 340 يورو للشخص، وفي كمان تذكرة طفل. احجز مسبقًا ورتّب الرجعة.",
    sourceUrl: "https://silver-line.hu/product/budapest-new-years-eve-dinner-cruise/",
    checked: READ,
  },
  {
    date: "2026-12-31",
    // Owner 2026-12-03 (round 4); official page read the same day: buffet dinner 20:00-23:00, live music to 00:30, midnight buffet,
    // 46,000 Ft adult / 32,000 Ft child to 11.99 years (service and VAT included), booking at the hotel reception, webshop or e-mail.
    // Outside the schedule; no seat availability or night transport promised (the return note below stays).
    textAr: "عشاء رأس السنة بـPosner Bistro (جوّا Up Hotel، Csengery utca 31) — تجربة اختيارية بتذكرة مستقلة: عشا بوفيه 20:00–23:00، والبرنامج المنشور مستمر لحد 00:30 باليوم التالي. 46,000 فورنت للبالغ (للطفل لحد 11 سنة 32,000). الحجز من صفحتهم أو استقبال الفندق، والأماكن حسب التوفّر فاحجز بكّير.",
    sourceUrl: "https://posnerbistro.hu/termek/szilveszter-a-posner-bisztro-barban-2026/",
    checked: READ,
  },
  {
    date: "2026-12-31",
    textAr: "الرجعة ليلة رأس السنة: رتّب رجعتك للفندق من قبل على go.bkk.hu أو بتاكسي.",
    sourceUrl: "https://go.bkk.hu/",
    checked: READ,
  },
];

export const BUDAPEST_SEASON_EXHIBITIONS: readonly SeasonExhibition[] = [
  {
    id: "mfab-gauguin",
    name: "Bonjour Monsieur Gauguin (Museum of Fine Arts)",
    insidePlaceId: "museum-of-fine-arts",
    coordinates: { lat: 47.515762, lng: 19.076938 },
    area: "Városliget (Museum of Fine Arts)",
    address: "Dózsa György út 41, 1146 Budapest",
    description:
      "Bonjour Monsieur Gauguin: معرض مؤقت بمتحف الفنون الجميلة، مدته المنشورة 90 دقيقة، بتذكرة المعرض نفسه. المعارض الدائمة للمتحف مسكّرة أيام 21 و24–27 و31 ديسمبر و1 يناير.",
    displayAr: "جدول العيد 2026: 21–23 ديسمبر 10:00–18:00 · 24 و25 ديسمبر مسكّر · 26–30 ديسمبر 09:00–19:00 · 31 ديسمبر 09:00–16:00 · 1 يناير 12:00–19:00 · 2 و3 يناير 09:00–19:00 · آخر دخول قبل الإغلاق بساعة",
    priceText: "6,800 فورنت أيام الأسبوع / 7,800 الويكند (بالغ، كامل) · المخفّض 3,400 / 3,900 · أسعار أيام العيد على موقع المتحف",
    bookingUrl: "https://www.mfab.hu/exhibitions/bonjour-monsieur-gauguin/",
    byDate: {
      "2026-12-21": { open: "10:00", close: "18:00" },
      "2026-12-22": { open: "10:00", close: "18:00" },
      "2026-12-23": { open: "10:00", close: "18:00" },
      "2026-12-24": "closed",
      "2026-12-25": "closed",
      "2026-12-26": { open: "09:00", close: "19:00" },
      "2026-12-27": { open: "09:00", close: "19:00" },
      "2026-12-28": { open: "09:00", close: "19:00" },
      "2026-12-29": { open: "09:00", close: "19:00" },
      "2026-12-30": { open: "09:00", close: "19:00" },
      "2026-12-31": { open: "09:00", close: "16:00" },
      "2027-01-01": { open: "12:00", close: "19:00" },
      "2027-01-02": { open: "09:00", close: "19:00" },
      "2027-01-03": { open: "09:00", close: "19:00" },
    },
    lastEntryBeforeCloseMinutes: 60,
    sourceUrl: "https://www.mfab.hu/changed-opening-hours/",
    checked: READ,
  },
];

export const BUDAPEST_SEASON_PLACE_IDS: readonly string[] = [
  ...BUDAPEST_SEASON_MARKETS.flatMap((m) => [m.id, m.food.id]),
  ...BUDAPEST_SEASON_RESTAURANTS.map((r) => r.id),
  ...BUDAPEST_SEASON_EXHIBITIONS.map((e) => e.id),
  ...BUDAPEST_SEASON_EVENTS.map((e) => e.id),
];

const MIN_STAY_MINUTES = 45;
const MAX_EVENING_TRAVEL_MINUTES = 20;
const MAX_MARKET_SUGGESTIONS = 2;

const minutesOf = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
const hmOf = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const closeMinutes = (w: Window) => minutesOf(w.close) + (w.nextDay ? 24 * 60 : 0);
const WEEKDAY_OF = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;
const weekdayOf = (iso: string) => WEEKDAY_OF[new Date(`${iso}T12:00:00Z`).getUTCDay()];

/** A market's hours on a date: confirmed hours, "closed", "unpublished", or null outside its season. */
export function marketHoursOn(m: SeasonMarket, date: string): Window | "closed" | "unpublished" | null {
  if (date < m.from || date > m.to) return null;
  if (m.unpublishedDates?.includes(date)) return "unpublished";
  const dated = m.byDate?.[date];
  if (dated) return dated;
  const wd = weekdayOf(date);
  return (wd === "friday" ? m.weekly.friday : wd === "saturday" ? m.weekly.saturday : undefined) ?? m.weekly.all;
}

// ── Customer texts (fixed shapes, so the translation templates in budapestCatalog.ts match them exactly) ─────────────────
export const marketOnSquareNote = (open: string, close: string) => `سوق الكريسماس على الساحة بهاليوم: ${open}–${close}.`;
export const marketOnSquareNoteNextDay = (open: string, close: string) => `سوق الكريسماس على الساحة بهاليوم: ${open}–${close} (بعد منتصف الليل).`;
export const MARKET_HOURS_NOT_PUBLISHED_NOTE_AR = "سوق الكريسماس على الساحة: المنظّمين ما نشروا مواعيد هاليوم، فاعتبره زيارة إضافية.";
export const marketEveningReason = (close: string) => `اختياري بالمسا: سوق كريسماس قريب من آخر محطة، فاتح لحد ${close}`;
export const marketEveningReasonNextDay = (close: string) => `اختياري بالمسا: سوق كريسماس قريب من آخر محطة، فاتح لحد ${close} بعد منتصف الليل`;
export const eventEveningReason = (start: string, end: string) =>
  minutesOf(end) <= minutesOf(start)
    ? `اختياري بالمسا: فعالية موسمية ${start}–${end}، بتخلص بعد منتصف الليل`
    : `اختياري بالمسا: فعالية موسمية ${start}–${end}`;
const squareNote = (w: Window) => (w.nextDay ? marketOnSquareNoteNextDay(w.open, w.close) : marketOnSquareNote(w.open, w.close));
const eveningReason = (w: Window) => (w.nextDay ? marketEveningReasonNextDay(w.close) : marketEveningReason(w.close));

function dayMonth(iso: string): string {
  const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  return `${Number(iso.slice(8, 10))} ${MONTHS_AR[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
}

// ── Places (planner only, per trip) ───────────────────────────────────────────────────────────────────────────────────────────
/** Planning window of one date: a close after midnight is planned to the end of the day (nothing is ever planned past 24:00). */
const planningException = (date: string, w: Window, lastEntry?: string): HoursDateException => ({
  from: date,
  to: date,
  hours: [{ open: w.open, close: w.nextDay ? "23:59" : w.close }],
  // The season's weekly schedule is empty (closed): `override` opens this one date (tripHours.applyExceptions); a plain exception
  // would only narrow the closed day.
  override: true,
  ...(lastEntry ? { lastEntry } : {}),
  note: "season research 2026-12-03 (official organisers' hours)",
});

/**
 * `variable` hours: the card shows the published hours as text; the planner gets a closed season plus the dates it may plan. Outside
 * those dates (ordinary December days, other years) nothing is plannable, so ordinary schedules never change.
 */
function seasonHours(displayAr: string, from: string, to: string, planned: HoursDateException[], sourceUrl: string, checked: string): HoursInfo {
  return {
    type: "variable",
    display: displayAr,
    seasonalSchedules: [{ from: from.slice(5), to: to.slice(5), schedule: {} }],
    dateExceptions: planned,
    source: new URL(sourceUrl).hostname,
    sourceUrl,
    lastVerified: checked,
  } as HoursInfo;
}

/** A market is planned on the clock (activity and food stalls) only on the year-end holiday dates. */
function marketPlannedDates(m: SeasonMarket): HoursDateException[] {
  return Object.entries(m.byDate ?? {})
    .filter((entry): entry is [string, Window] => entry[1] !== "closed" && isYearEndHoliday(entry[0]))
    .map(([date, w]) => planningException(date, w));
}

function exhibitionPlannedDates(e: SeasonExhibition): HoursDateException[] {
  return Object.entries(e.byDate)
    .filter((entry): entry is [string, Window] => entry[1] !== "closed")
    .map(([date, w]) => planningException(date, w, hmOf(closeMinutes(w) - e.lastEntryBeforeCloseMinutes)));
}

const mapsUrl = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${q}, Budapest`)}`;

function marketExperience(m: SeasonMarket): Experience {
  return withBudapestPhoto({
    id: m.id,
    name: m.name,
    image: "",
    categoryId: "seasonal-market",
    tags: ["christmas", "market"],
    description: m.description,
    area: m.area,
    address: m.address,
    duration: "حوالي ساعة",
    priceText: "مجاني",
    priceVaries: false,
    priceType: "free",
    bookingRequired: false,
    lastVerified: m.checked,
    hours: seasonHours(m.displayAr, m.from, m.to, marketPlannedDates(m), m.sourceUrl, m.checked),
    mapsUrl: mapsUrl(m.name),
    officialUrl: m.sourceUrl,
  } as Experience);
}

function marketFood(m: SeasonMarket): FoodPlace {
  return withBudapestPhoto({
    id: m.food.id,
    name: m.food.name,
    image: "",
    categoryId: "local",
    area: m.area,
    address: m.address,
    why: m.food.whyAr,
    mapsUrl: mapsUrl(m.name),
    appleMapsUrl: `https://maps.apple.com/?q=${encodeURIComponent(`${m.name}, Budapest`)}`,
    officialUrl: m.food.sourceUrl,
    dietaryTags: ["meat", "pork-maybe"],
    hours: seasonHours(m.displayAr, m.from, m.to, marketPlannedDates(m), m.sourceUrl, m.checked),
    lastVerified: m.checked,
  } as FoodPlace);
}

function restaurantFood(r: SeasonRestaurant): FoodPlace {
  const dates = Object.keys(r.byDate).sort();
  return withBudapestPhoto({
    id: r.id,
    name: r.name,
    image: "",
    categoryId: r.stalls ? "local" : "restaurants",
    area: r.area,
    address: r.address,
    why: r.whyAr,
    mapsUrl: mapsUrl(r.name),
    appleMapsUrl: `https://maps.apple.com/?q=${encodeURIComponent(`${r.name}, Budapest`)}`,
    officialUrl: r.bookingUrl ?? r.sourceUrl,
    dietaryTags: ["meat", "pork-maybe"],
    hours: seasonHours(r.displayAr, dates[0], dates[dates.length - 1], Object.entries(r.byDate).map(([date, w]) => planningException(date, w)), r.sourceUrl, r.checked),
    lastVerified: r.checked,
  } as FoodPlace);
}

function exhibitionExperience(e: SeasonExhibition): Experience {
  const dates = Object.keys(e.byDate).sort();
  return withBudapestPhoto({
    id: e.id,
    name: e.name,
    image: "",
    categoryId: "seasonal-exhibition",
    tags: ["museum", "exhibition"],
    description: e.description,
    area: e.area,
    address: e.address,
    duration: "90 دقيقة (حسب المتحف)",
    priceText: e.priceText,
    priceVaries: true,
    priceType: "paid",
    bookingRequired: false,
    bookingUrl: e.bookingUrl,
    lastVerified: e.checked,
    hours: seasonHours(e.displayAr, dates[0], dates[dates.length - 1], exhibitionPlannedDates(e), e.sourceUrl, e.checked),
    mapsUrl: mapsUrl("Museum of Fine Arts"),
    officialUrl: e.bookingUrl,
  } as Experience);
}

function eventExperience(e: SeasonEvent): Experience {
  return withBudapestPhoto({
    id: e.id,
    name: e.name,
    image: "",
    categoryId: "seasonal-event",
    tags: [],
    description: [e.description, e.ageText, e.returnText].filter(Boolean).join(" "),
    area: e.area,
    address: e.address,
    priceText: e.priceText,
    priceVaries: false,
    priceType: e.priceType,
    bookingRequired: e.bookingRequired,
    lastVerified: e.checked,
    hours: {
      type: "variable",
      display: `${dayMonth(e.date)}، ${e.start}–${e.end}${minutesOf(e.end) <= minutesOf(e.start) ? " (بعد منتصف الليل)" : ""}`,
      source: new URL(e.sourceUrl).hostname,
      sourceUrl: e.sourceUrl,
      lastVerified: e.checked,
    },
    mapsUrl: mapsUrl(e.name),
    officialUrl: e.sourceUrl,
  } as Experience);
}

const overlaps = (from: string, to: string, first: string, last: string) => from <= last && first <= to;

/**
 * The trip's place data with the season's places of its dates (markets, their food stalls, the exhibition, events). Planner only, per
 * trip (CityPlannerModule.placesForDates): the guide's data never gets them. A trip outside the season gets the same object back.
 */
export function withBudapestSeasonPlaces(places: CityPlaceData, dates: readonly string[] | null): CityPlaceData {
  if (!dates || dates.length === 0) return places;
  const first = dates[0];
  const last = dates[dates.length - 1];
  const markets = BUDAPEST_SEASON_MARKETS.filter((m) => overlaps(m.from, m.to, first, last));
  const exhibitions = BUDAPEST_SEASON_EXHIBITIONS.filter((e) => { const d = Object.keys(e.byDate).sort(); return overlaps(d[0], d[d.length - 1], first, last); });
  const events = BUDAPEST_SEASON_EVENTS.filter((e) => first <= e.date && e.date <= last);
  const restaurants = BUDAPEST_SEASON_RESTAURANTS.filter((r) => Object.keys(r.byDate).some((d) => first <= d && d <= last));
  if (markets.length + exhibitions.length + events.length + restaurants.length === 0) return places;
  return {
    ...places,
    experiences: [...places.experiences, ...markets.map(marketExperience), ...exhibitions.map(exhibitionExperience), ...events.map(eventExperience)],
    foodPlaces: markets.length + restaurants.length ? [...places.foodPlaces, ...markets.map(marketFood), ...restaurants.map(restaurantFood)] : places.foodPlaces,
  };
}

/** Every seasonal place as the planner shows it (names, prices), whatever the trip. */
export const BUDAPEST_SEASON_PLACES: readonly (Experience | FoodPlace)[] = [
  ...BUDAPEST_SEASON_MARKETS.map(marketExperience),
  ...BUDAPEST_SEASON_MARKETS.map(marketFood),
  ...BUDAPEST_SEASON_RESTAURANTS.map(restaurantFood),
  ...BUDAPEST_SEASON_EXHIBITIONS.map(exhibitionExperience),
  ...BUDAPEST_SEASON_EVENTS.map(eventExperience),
];

/** Each seasonal place's point. */
export function budapestSeasonCoordinates(): Record<string, { lat: number; lng: number }> {
  const out: Record<string, { lat: number; lng: number }> = {};
  for (const m of BUDAPEST_SEASON_MARKETS) out[m.id] = out[m.food.id] = m.coordinates;
  for (const r of BUDAPEST_SEASON_RESTAURANTS) out[r.id] = r.coordinates;
  for (const e of BUDAPEST_SEASON_EXHIBITIONS) out[e.id] = e.coordinates;
  for (const e of BUDAPEST_SEASON_EVENTS) out[e.id] = e.coordinates;
  return out;
}

/**
 * All-outdoor year-end holiday day (owner 2026-12-03): never presented as fit for any weather. With an indoor suggestion of confirmed
 * hours that day (budapestCityModule.ts withHolidayIndoorAlternative) the note points to it; without one it says there is none.
 * Customer texts: AI-written, not reviewed by the owner.
 */
export const OUTDOOR_DAY_WITH_ALTERNATIVE_NOTE_AR = "كل محطات هاليوم برّا. إذا الطقس سيء، في متحف داخلي بالاقتراحات تحت.";
export const OUTDOOR_DAY_NO_ALTERNATIVE_NOTE_AR = "كل محطات هاليوم برّا، فشوف الطقس قبل ما تطلع.";
function outdoorDayNote(date: string, stopIds: readonly string[] | undefined, optionalIds: readonly string[] | undefined): string[] {
  if (!isYearEndHoliday(date) || !stopIds?.length || stopIds.some((id) => budapestRoof(id) !== "outdoor")) return [];
  return [optionalIds?.some((id) => budapestRoof(id) === "indoor") ? OUTDOOR_DAY_WITH_ALTERNATIVE_NOTE_AR : OUTDOOR_DAY_NO_ALTERNATIVE_NOTE_AR];
}

export type BudapestSeasonData = { markets: readonly SeasonMarket[]; events: readonly SeasonEvent[]; dayNotes: readonly SeasonDayNote[] };
const SEASON_DATA: BudapestSeasonData = { markets: BUDAPEST_SEASON_MARKETS, events: BUDAPEST_SEASON_EVENTS, dayNotes: BUDAPEST_SEASON_DAY_NOTES };

/** The Budapest season rules, given the city's own travel minutes; `data` defaults to this season's data (tests pass their own). */
export function budapestSeason(travelMinutes: (fromPlaceId: string, toPlaceId: string) => number | null, data: BudapestSeasonData = SEASON_DATA): CitySeason {
  const marketReachable = (m: SeasonMarket, day: SeasonDay): number | null => {
    const hours = marketHoursOn(m, day.date);
    if (!day.lastStopId || day.programEnd === null || !hours || typeof hours === "string") return null;
    const travel = travelMinutes(day.lastStopId, m.id);
    if (travel === null || travel > MAX_EVENING_TRAVEL_MINUTES) return null;
    const arrival = Math.max(day.programEnd + travel, minutesOf(hours.open));
    return arrival + MIN_STAY_MINUTES <= closeMinutes(hours) ? travel : null;
  };
  const eventFits = (e: SeasonEvent, day: SeasonDay) => e.date === day.date && (day.programEnd === null || day.programEnd <= minutesOf(e.start));
  const windows = (m: SeasonMarket) => [m.weekly.all, m.weekly.friday, m.weekly.saturday, ...Object.values(m.byDate ?? {})].filter((w): w is Window => !!w && w !== "closed");
  const noteTexts = [
    MARKET_HOURS_NOT_PUBLISHED_NOTE_AR,
    ...data.markets.flatMap((m) => windows(m).map(squareNote)),
    ...data.markets.flatMap((m) => (m.stopNoteUntil ? [m.stopNoteUntil.textAr] : [])),
    HOLIDAY_STREET_STROLL_NOTE_AR,
  ];
  return {
    stopNote: (placeId, date) => {
      for (const m of data.markets) {
        if (m.id === placeId && m.stopNoteUntil && date <= m.stopNoteUntil.until) return m.stopNoteUntil.textAr;
        if (m.onPlaceId !== placeId) continue;
        const hours = marketHoursOn(m, date);
        if (!hours || hours === "closed") continue;
        // Owner 2026-12-12: no note on a date whose hours are unpublished (never "the organisers didn't publish").
        return hours === "unpublished" ? null : squareNote(hours);
      }
      if (HOLIDAY_STROLL_STREETS.has(placeId) && isYearEndHoliday(date)) return HOLIDAY_STREET_STROLL_NOTE_AR;
      return null;
    },
    seasonNoteTexts: [...new Set(noteTexts)],
    dayNotes: (date, stopIds, optionalIds) => [
      ...outdoorDayNote(date, stopIds, optionalIds),
      ...data.dayNotes.filter((n) => dayNoteOn(n, date) && (!n.whenStopIn || n.whenStopIn.some((id) => stopIds?.includes(id)))).map((n) => n.textAr),
    ],
    eveningSuggestions: (days) => {
      const picked = new Map<number, { placeId: string; reason: string }>();
      for (const day of days) {
        const event = data.events.find((e) => eventFits(e, day));
        if (event) picked.set(day.dayNumber, { placeId: event.id, reason: eventEveningReason(event.start, event.end) });
      }
      // A market the trip already visits on the clock (any day) is never suggested again: no repeated market.
      const visited = new Set(days.flatMap((d) => d.stopIds));
      const options: { dayNumber: number; market: SeasonMarket; travel: number }[] = [];
      for (const day of days) {
        if (picked.has(day.dayNumber)) continue;
        for (const m of data.markets) {
          if (visited.has(m.id) || (m.onPlaceId && day.stopIds.includes(m.onPlaceId))) continue;
          const travel = marketReachable(m, day);
          if (travel !== null) options.push({ dayNumber: day.dayNumber, market: m, travel });
        }
      }
      options.sort((a, b) => a.travel - b.travel || a.dayNumber - b.dayNumber || a.market.id.localeCompare(b.market.id));
      const usedMarkets = new Set<string>();
      for (const o of options) {
        if (usedMarkets.size >= MAX_MARKET_SUGGESTIONS) break;
        if (usedMarkets.has(o.market.id) || picked.has(o.dayNumber)) continue;
        const hours = marketHoursOn(o.market, days.find((d) => d.dayNumber === o.dayNumber)!.date) as Window;
        picked.set(o.dayNumber, { placeId: o.market.id, reason: eveningReason(hours) });
        usedMarkets.add(o.market.id);
      }
      return picked;
    },
    isSeasonalSuggestion: (placeId) => data.markets.some((m) => m.id === placeId) || data.events.some((e) => e.id === placeId),
    stillSuggested: (placeId, day) => {
      const event = data.events.find((e) => e.id === placeId);
      if (event) return eventFits(event, day);
      const m = data.markets.find((x) => x.id === placeId);
      return !!m && !day.stopIds.includes(m.id) && !(m.onPlaceId && day.stopIds.includes(m.onPlaceId)) && marketReachable(m, day) !== null;
    },
  };
}
