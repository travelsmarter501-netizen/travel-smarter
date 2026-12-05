import type { PlanLanguage } from "./planText";

/**
 * Display labels for the short tags on guide cards (nightlife venues, experiences). The data keeps its tags as they are (filters and
 * the planner match on them); only what the card shows is translated, in the display language. A tag that is not listed here is
 * shown unchanged: Arabic tags (already Arabic in the guide, and translated by the plan catalog in English / Hebrew plans) and
 * proper names such as a neighbourhood ("Gràcia"). Keys are lower-case.
 */
const TAG_LABELS: Record<string, Record<PlanLanguage, string>> = {
  architecture: { ar: "عمارة", en: "Architecture", he: "אדריכלות" },
  ballet: { ar: "باليه", en: "Ballet", he: "בלט" },
  bar: { ar: "بار", en: "Bar", he: "בר" },
  beach: { ar: "شاطئ", en: "Beach", he: "חוף" },
  "beach club": { ar: "نادي شاطئ", en: "Beach club", he: "מועדון חוף" },
  beachfront: { ar: "على البحر", en: "Beachfront", he: "על קו המים" },
  "beer-hall": { ar: "بيت بيرة", en: "Beer hall", he: "בית בירה" },
  "black-light": { ar: "مسرح الضوء الأسود", en: "Black-light theatre", he: "תיאטרון אור שחור" },
  central: { ar: "بالمركز", en: "Central", he: "מרכזי" },
  christmas: { ar: "عيد الميلاد", en: "Christmas", he: "חג המולד" },
  classical: { ar: "كلاسيكي", en: "Classical", he: "קלאסי" },
  club: { ar: "نادي ليلي", en: "Club", he: "מועדון" },
  cocktail: { ar: "كوكتيل", en: "Cocktails", he: "קוקטיילים" },
  commercial: { ar: "موسيقى تجارية", en: "Commercial music", he: "מוזיקה מסחרית" },
  concerts: { ar: "حفلات", en: "Concerts", he: "קונצרטים" },
  couples: { ar: "للأزواج", en: "Couples", he: "לזוגות" },
  courtyard: { ar: "فناء", en: "Courtyard", he: "חצר" },
  cozy: { ar: "مريح", en: "Cozy", he: "נעים" },
  design: { ar: "تصميم", en: "Design", he: "עיצוב" },
  drinks: { ar: "مشروبات", en: "Drinks", he: "משקאות" },
  electronic: { ar: "إلكتروني", en: "Electronic", he: "אלקטרוני" },
  evening: { ar: "مساء", en: "Evening", he: "ערב" },
  exhibition: { ar: "معرض", en: "Exhibition", he: "תערוכה" },
  family: { ar: "للعائلات", en: "Family", he: "למשפחות" },
  gin: { ar: "جِن", en: "Gin", he: "ג׳ין" },
  historic: { ar: "تاريخي", en: "Historic", he: "היסטורי" },
  horses: { ar: "خيول", en: "Horses", he: "סוסים" },
  iconic: { ar: "أيقوني", en: "Iconic", he: "איקוני" },
  jazz: { ar: "جاز", en: "Jazz", he: "ג׳אז" },
  "live + dj": { ar: "عزف حي + DJ", en: "Live + DJ", he: "הופעה חיה + DJ" },
  "live music": { ar: "موسيقى حيّة", en: "Live music", he: "מוזיקה חיה" },
  "live-music": { ar: "موسيقى حيّة", en: "Live music", he: "מוזיקה חיה" },
  local: { ar: "محلي", en: "Local", he: "מקומי" },
  market: { ar: "سوق", en: "Market", he: "שוק" },
  museum: { ar: "متحف", en: "Museum", he: "מוזיאון" },
  music: { ar: "موسيقى", en: "Music", he: "מוזיקה" },
  nature: { ar: "طبيعة", en: "Nature", he: "טבע" },
  opera: { ar: "أوبرا", en: "Opera", he: "אופרה" },
  premium: { ar: "راقٍ", en: "Premium", he: "יוקרתי" },
  relaxed: { ar: "أجواء مريحة", en: "Relaxed", he: "רגוע" },
  "restaurant + club": { ar: "مطعم + نادي ليلي", en: "Restaurant + club", he: "מסעדה + מועדון" },
  river: { ar: "النهر", en: "River", he: "נהר" },
  rooftop: { ar: "على السطح", en: "Rooftop", he: "גג" },
  "ruin-bar": { ar: "بار الأطلال", en: "Ruin bar", he: "רואין בר" },
  "sea view": { ar: "إطلالة على البحر", en: "Sea view", he: "נוף לים" },
  speakeasy: { ar: "بار مخفي", en: "Speakeasy", he: "בר נסתר" },
  sunset: { ar: "الغروب", en: "Sunset", he: "שקיעה" },
  techno: { ar: "تكنو", en: "Techno", he: "טכנו" },
  terrace: { ar: "تراس", en: "Terrace", he: "מרפסת" },
  thermal: { ar: "حمّامات حرارية", en: "Thermal baths", he: "מרחצאות תרמיים" },
  tradition: { ar: "تقاليد", en: "Tradition", he: "מסורת" },
  unique: { ar: "مميّز", en: "Unique", he: "ייחודי" },
  views: { ar: "إطلالة", en: "Views", he: "נוף" },
  "wine bar": { ar: "بار نبيذ", en: "Wine bar", he: "בר יין" },
};

/** The tag as the card shows it in `lang`; unchanged when it has no entry. */
export function guideTagLabel(tag: string, lang: PlanLanguage = "ar"): string {
  return TAG_LABELS[tag.toLowerCase()]?.[lang] ?? tag;
}
