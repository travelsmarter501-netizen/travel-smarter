import type { Experience } from "../../guideTypes";
import type { CitySeason, SeasonDay } from "../cityPlannerModule";

/**
 * Prague Christmas season 2026/27 (owner, 2026-11-25). DATED plans only; a plan without dates gets nothing from here.
 *
 * - Each market has its OWN official dates and daily hours for this season only (never a yearly rule): a trip in a later season gets
 *   nothing until the next season's dates are checked and added.
 * - A date whose hours are not published (24, 25, 26 and 31 December, 1 January: no organiser or prague.eu page states them, checked
 *   2026-11-25) never says a market is open. The stop note then says the hours of that day are not published.
 * - The market on a square the plan already visits is a NOTE on that stop: the schedule does not change and the market is not counted as
 *   an extra visit.
 * - Evening suggestion: optional, at most once per market and at most two different markets in a trip, the market nearest the end of
 *   the day's program (at most MAX_EVENING_TRAVEL_MINUTES away) that can be reached at least MIN_STAY_MINUTES before it closes, on a date it is confirmed open. Never on a day
 *   whose program already visits that market's square.
 * - 31 December 2026: a day note, checked on the official sites (prague.eu event listings and search; praha.eu fireworks page) on
 *   2026-11-25: no official city show announced, and fireworks banned on 31 December and 1 January in most of the city.
 *
 * Sources (read 2026-11-25):
 *   Old Town Square, Wenceslas Square: trhypraha.cz/en/markets/list-of-markets/christmas-markets-2026 ("28. 11. 2026 - 6. 1. 2027",
 *     "10:00 - 22:00"), and prague.eu/en/christmas-markets/ (same dates; 10:00–22:00 for Wenceslas Square).
 *   Mariánské Square: prague.eu/en/christmas-markets/ ("27. 11. 2026—6. 1. 2027, 11:00—20:00").
 *   Náměstí Míru: prague.eu/en/christmas-markets/ ("20. 11. 2026—24. 12. 2026, 10:00—20:00"); vanocnitrhy.cz/namesti-miru (same dates).
 *   Anděl: prague.eu/en/christmas-markets/ ("27. 11. 2026—31. 12. 2026, 8:00—20:00").
 *   Not used: Náměstí Republiky (25. 11.–24. 12. 2026; no hours published on prague.eu or vanocnitrhy.cz) and one-day / weekend markets.
 *   Fireworks: praha.eu/pyrotechnika ("ve dnech 31. prosince a 1. ledna je zakázáno pyrotechnické výrobky odpalovat na většině území
 *     hlavního města Prahy"), praha.eu/pyrotechnika_eng (heritage sites, 50 m from the river, parks).
 */

const CHECKED = "2026-11-25";
const MIN_STAY_MINUTES = 45;
/** "Near the last stop": at most the plan's own walking threshold (a hop above 20 minutes is shown as public transport). */
const MAX_EVENING_TRAVEL_MINUTES = 20;
const MAX_MARKET_SUGGESTIONS = 2;
/** Dates with no published market hours (no organiser or prague.eu page states them). */
const HOURS_NOT_PUBLISHED = new Set(["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-31", "2027-01-01"]);

type Market = {
  id: string;
  name: string;
  /** The catalog place the market stands on, when the plan can visit it (its stop gets the note). */
  onPlaceId?: string;
  from: string;
  to: string;
  open: string;
  close: string;
  /** Google Maps point of the square (read 2026-11-25); omitted for a market on a catalog place, which uses that place's point. */
  coordinates?: { lat: number; lng: number };
  area: string;
  address: string;
  description: string;
  sourceUrl: string;
};

const MARKETS: Market[] = [
  {
    id: "christmas-market-old-town-square",
    name: "Old Town Square Christmas Market",
    onPlaceId: "old-town-square",
    from: "2026-11-28",
    to: "2027-01-06",
    open: "10:00",
    close: "22:00",
    area: "Staré Město",
    address: "Staroměstské náměstí, 110 00 Praha 1",
    description: "سوق الكريسماس الكبير بساحة البلدة القديمة: منتجات تشيكية يدوية وشجرة كريسماس مضوّية.",
    sourceUrl: "https://trhypraha.cz/en/markets/list-of-markets/christmas-markets-2026",
  },
  {
    id: "christmas-market-wenceslas-square",
    name: "Wenceslas Square Christmas Market",
    onPlaceId: "wenceslas-square",
    from: "2026-11-28",
    to: "2027-01-06",
    open: "10:00",
    close: "22:00",
    area: "Nové Město",
    address: "Václavské náměstí, 110 00 Praha 1",
    description: "سوق كريسماس بساحة Wenceslas: أكواخ خشب فيها حرف تقليدية وأكل.",
    sourceUrl: "https://trhypraha.cz/en/markets/list-of-markets/christmas-markets-2026",
  },
  {
    id: "christmas-market-marianske-square",
    name: "Christmas at Mariánské Square",
    from: "2026-11-27",
    to: "2027-01-06",
    open: "11:00",
    close: "20:00",
    coordinates: { lat: 50.087063, lng: 14.4177008 },
    area: "Staré Město",
    address: "Mariánské náměstí, 110 00 Praha 1",
    description: "سوق كريسماس بساحة Mariánské: بسطات لمؤسسات المدينة وجمعيات غير ربحية وورش محمية.",
    sourceUrl: "https://prague.eu/en/akce/marianske-square-christmas/",
  },
  {
    id: "christmas-market-namesti-miru",
    name: "Náměstí Míru Christmas Market",
    from: "2026-11-20",
    to: "2026-12-24",
    open: "10:00",
    close: "20:00",
    coordinates: { lat: 50.074682, lng: 14.4367538 },
    area: "Vinohrady",
    address: "náměstí Míru, 120 00 Praha 2",
    description: "سوق كريسماس بساحة Míru بحي Vinohrady.",
    sourceUrl: "https://prague.eu/en/christmas-markets/",
  },
  {
    id: "christmas-market-andel",
    name: "Anděl Christmas Market",
    from: "2026-11-27",
    to: "2026-12-31",
    open: "08:00",
    close: "20:00",
    coordinates: { lat: 50.07193, lng: 14.4036309 },
    area: "Smíchov",
    address: "Anděl, 150 00 Praha 5",
    description: "سوق كريسماس بمنطقة المشاة بـAnděl بحي Smíchov.",
    sourceUrl: "https://prague.eu/en/christmas-markets/",
  },
];

/** Note on the square's stop on a date the market is confirmed open (same text for both squares, so one translation). */
export const MARKET_ON_SQUARE_NOTE_AR = "موسم الكريسماس: سوق الكريسماس على الساحة من 28 نوفمبر 2026 لـ6 يناير 2027، يوميًا 10:00–22:00 حسب المنظّمين.";
/** Note on the square's stop on a date inside the market's season whose hours are not published. */
export const MARKET_HOURS_NOT_PUBLISHED_NOTE_AR = "سوق الكريسماس على الساحة: مواعيده بهاليوم مش منشورة رسميًا، فما منقدر نأكد إنه فاتح.";
/** Evening suggestion reasons, one per closing time (fixed texts, so they translate exactly). */
const EVENING_REASON_AR: Record<string, string> = {
  "22:00": "اختياري بالمسا: سوق كريسماس قريب من آخر محطة، فاتح لحد 22:00 حسب المنظّمين",
  "20:00": "اختياري بالمسا: سوق كريسماس قريب من آخر محطة، فاتح لحد 20:00 حسب المنظّمين",
};
/** 31 December 2026, checked 2026-11-25 on prague.eu and praha.eu. */
export const NEW_YEARS_EVE_NOTE_AR =
  "ليلة رأس السنة: لحد 25 نوفمبر 2026 ما انعلن رسميًا عن عرض ألعاب نارية بالمدينة. وحسب بلدية براغ، إطلاق الألعاب النارية ممنوع يومي 31 ديسمبر و1 يناير بأغلب مناطق المدينة، ومن ضمنها المركز التاريخي وضفاف النهر.";
const NEW_YEARS_EVE = "2026-12-31";

const minutesOf = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
const inSeason = (m: Market, date: string) => date >= m.from && date <= m.to;
const confirmedOpen = (m: Market, date: string) => inSeason(m, date) && !HOURS_NOT_PUBLISHED.has(date);

/** The markets as places, so a suggestion opens the usual place card (free entry; not planner places, never a stop). */
export const PRAGUE_MARKET_PLACES: (Experience & { priceType: "free" })[] = MARKETS.map((m) => ({
  id: m.id,
  name: m.name,
  image: "",
  categoryId: "seasonal-market",
  tags: [],
  description: m.description,
  area: m.area,
  address: m.address,
  priceText: "مجاني",
  priceVaries: false,
  priceType: "free",
  bookingRequired: false,
  lastVerified: CHECKED,
  hours: {
    type: "variable",
    display: `${dayMonth(m.from)} – ${dayMonth(m.to)}، يوميًا ${m.open}–${m.close} (حسب المنظّمين؛ مواعيد أيام العيد مش منشورة)`,
    source: new URL(m.sourceUrl).hostname,
    sourceUrl: m.sourceUrl,
    lastVerified: CHECKED,
  },
  mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${m.name}, Prague`)}`,
  officialUrl: m.sourceUrl,
}));

function dayMonth(iso: string): string {
  const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  return `${Number(iso.slice(8, 10))} ${MONTHS_AR[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
}

/** Each market's point: its own, or the point of the catalog place it stands on (given by the caller, so this file needs no place data). */
export function pragueMarketCoordinates(placePoint: (placeId: string) => { lat: number; lng: number } | undefined): Record<string, { lat: number; lng: number }> {
  const out: Record<string, { lat: number; lng: number }> = {};
  for (const m of MARKETS) {
    const point = m.coordinates ?? (m.onPlaceId ? placePoint(m.onPlaceId) : undefined);
    if (point) out[m.id] = point;
  }
  return out;
}

/** The Prague season rules, given the city's own travel minutes (the plan's recommended option between two places). */
export function pragueSeason(travelMinutes: (fromPlaceId: string, toPlaceId: string) => number | null): CitySeason {
  const reachable = (m: Market, day: SeasonDay) => {
    if (!day.lastStopId || day.programEnd === null || !confirmedOpen(m, day.date)) return false;
    const travel = travelMinutes(day.lastStopId, m.id);
    if (travel === null || travel > MAX_EVENING_TRAVEL_MINUTES) return false;
    const arrival = Math.max(day.programEnd + travel, minutesOf(m.open));
    return arrival + MIN_STAY_MINUTES <= minutesOf(m.close);
  };
  return {
    stopNote: (placeId, date) => {
      const m = MARKETS.find((x) => x.onPlaceId === placeId && inSeason(x, date));
      if (!m) return null;
      return HOURS_NOT_PUBLISHED.has(date) ? MARKET_HOURS_NOT_PUBLISHED_NOTE_AR : MARKET_ON_SQUARE_NOTE_AR;
    },
    seasonNoteTexts: [MARKET_ON_SQUARE_NOTE_AR, MARKET_HOURS_NOT_PUBLISHED_NOTE_AR],
    dayNotes: (date) => (date === NEW_YEARS_EVE ? [NEW_YEARS_EVE_NOTE_AR] : []),
    eveningSuggestions: (days) => {
      const options: { dayNumber: number; marketId: string; travel: number; reason: string }[] = [];
      for (const day of days) {
        for (const m of MARKETS) {
          if (m.onPlaceId && day.stopIds.includes(m.onPlaceId)) continue;
          if (!reachable(m, day)) continue;
          options.push({ dayNumber: day.dayNumber, marketId: m.id, travel: travelMinutes(day.lastStopId!, m.id) ?? 0, reason: EVENING_REASON_AR[m.close] });
        }
      }
      options.sort((a, b) => a.travel - b.travel || a.dayNumber - b.dayNumber || a.marketId.localeCompare(b.marketId));
      const picked = new Map<number, { placeId: string; reason: string }>();
      const usedMarkets = new Set<string>();
      for (const o of options) {
        if (picked.size >= MAX_MARKET_SUGGESTIONS) break;
        if (usedMarkets.has(o.marketId) || picked.has(o.dayNumber)) continue;
        picked.set(o.dayNumber, { placeId: o.marketId, reason: o.reason });
        usedMarkets.add(o.marketId);
      }
      return picked;
    },
    isSeasonalSuggestion: (placeId) => MARKETS.some((m) => m.id === placeId),
    stillSuggested: (placeId, day) => {
      const m = MARKETS.find((x) => x.id === placeId);
      return !!m && !(m.onPlaceId && day.stopIds.includes(m.onPlaceId)) && reachable(m, day);
    },
  };
}
