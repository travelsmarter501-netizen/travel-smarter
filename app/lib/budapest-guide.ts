import type { Area, Attraction, Casino, DestinationGuideContent, Experience, FoodPlace, Hotel, MustTryDish, NightlifeVenue, PhotoSpot, ShoppingArea, StayArea } from "./guideTypes";
import type { HoursInfo, Weekday, WeeklySchedule } from "./hours";
import { BUDAPEST_PLACES } from "./planner/budapest/budapestPlaces";
import { centroidOf } from "./geo";
import { getNearbyPlaces } from "./nearby";

/**
 * The Budapest guide (owner, 2026-11-29): the same design, interaction and sections as the Barcelona and Prague guides, without beaches.
 *
 * Two sources, kept apart on purpose:
 * - PLANNER places (attractions, areas, food, shopping, the Danube cruise) are read from the planner's own data (`BUDAPEST_PLACES`, live
 *   main), with the SAME ids, so the plan and the guide can never disagree. Nothing here changes them. When the planner's Budapest data
 *   grows, the guide grows with it.
 * - GUIDE-ONLY content below (hotels, the casino, the evening venues, Rudas and Müpa, the practical sections) exists only in the guide: it
 *   is never added to the planner and never changes plans. Its ids never reuse a planner id (docs/budapest/guide-2026-11-29/tools).
 *
 * Sources for every fact are listed in docs/budapest/guide-2026-11-29/SOURCES.md (read 2026-11-29). Photos: Wikimedia Commons, licence read
 * from the Commons API and each photo looked at; local copies in /public/images-budapest/guide. A hotel without a licensed photo keeps the
 * plain tile. Guide pages are Arabic only, like Barcelona's and Prague's.
 */

const CHECKED = "2026-11-29";
/** Guide-only additions from the owner's research document (30 Nov 2026); each page re-read on 2026-11-30 unless SOURCES.md says otherwise. */
const CHECKED_30 = "2026-11-30";
const COMMONS = "Wikimedia Commons";

function maps(query: string) {
  const q = encodeURIComponent(`${query}, Budapest`).replace(/%20/g, "+");
  return { mapsUrl: `https://www.google.com/maps/search/?api=1&query=${q}`, appleMapsUrl: `https://maps.apple.com/?q=${q}` };
}

/** Hours as the source states them (shown as text; the guide never plans with them). */
function statedHours(display: string, sourceUrl: string, source: string, verified: string = CHECKED): HoursInfo {
  return { type: "variable", display, source, sourceUrl, lastVerified: verified };
}

const MON_THU: Weekday[] = ["monday", "tuesday", "wednesday", "thursday"];
const MON_FRI: Weekday[] = ["monday", "tuesday", "wednesday", "thursday", "friday"];
const MON_SAT: Weekday[] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const FRI_SUN: Weekday[] = ["friday", "saturday", "sunday"];
const SAT_SUN: Weekday[] = ["saturday", "sunday"];
/** A weekly schedule from [days, open, close] rows (the place's own published hours). */
function week(...rows: [Weekday[], string, string][]): WeeklySchedule {
  const s: Partial<WeeklySchedule> = {};
  for (const [days, open, close] of rows) for (const d of days) s[d] = [{ open, close }];
  return s as WeeklySchedule;
}
function fixedHours(schedule: WeeklySchedule, sourceUrl: string, source: string): HoursInfo {
  return { type: "fixed", schedule, source, sourceUrl, lastVerified: CHECKED_30 };
}

function commons(file: string, author: string, license: string, licenseUrl: string) {
  return { imageSource: COMMONS, imageAuthor: author, imageSourceUrl: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, "_"))}`, imageLicense: license, imageLicenseUrl: licenseUrl };
}

const CC_BY_SA_4 = "https://creativecommons.org/licenses/by-sa/4.0";
const CC_BY_SA_3 = "https://creativecommons.org/licenses/by-sa/3.0";
const CC_BY_SA_2 = "https://creativecommons.org/licenses/by-sa/2.0";
const CC0 = "https://creativecommons.org/publicdomain/zero/1.0/";
const SEASONAL_PRICE = "الأسعار تتغير حسب الموسم — شوف السعر الحالي بالموقع الرسمي";

/** A planner attraction's own photo and credit (already verified for the planner), for the photo spots. */
function attractionPhoto(id: string): Pick<Attraction, "image" | "imageSource" | "imageAuthor" | "imageSourceUrl" | "imageLicense" | "imageLicenseUrl" | "address"> {
  const a = BUDAPEST_PLACES.attractions.find((x) => x.id === id);
  if (!a) throw new Error(`budapest-guide: unknown attraction ${id}`);
  return { image: a.image, imageSource: a.imageSource, imageAuthor: a.imageAuthor, imageSourceUrl: a.imageSourceUrl, imageLicense: a.imageLicense, imageLicenseUrl: a.imageLicenseUrl, address: a.address };
}

// ── Guide-only: evening venues (each venue's own site where it publishes hours, otherwise Google Maps; read 2026-11-29) ─────────────
type VenueInput = Omit<NightlifeVenue, "mapsUrl" | "appleMapsUrl" | "lastVerified" | "hours"> & { hoursText?: string; sourceUrl: string; hoursSource: string; verified?: string };
function venue(v: VenueInput): NightlifeVenue {
  const { hoursText, sourceUrl, hoursSource, verified = CHECKED, ...rest } = v;
  return { ...rest, ...maps(v.name), lastVerified: verified, ...(hoursText ? { hours: statedHours(hoursText, sourceUrl, hoursSource, verified) } : {}) };
}

export const BUDAPEST_GUIDE_NIGHTLIFE_VENUES: NightlifeVenue[] = [
  venue({
    id: "szimpla-kert",
    name: "Szimpla Kert",
    categoryId: "ruin-bars",
    area: "Erzsébetváros",
    address: "Kazinczy u. 14, 1075 Budapest",
    description: "أشهر «ruin bar» ببودابست: بيت قديم مليان أثاث وديكورات مش متشابهة، فيه بار وموسيقى وأكل.",
    image: "/images-budapest/guide/night-szimpla.jpg",
    ...commons("Budapest, Szimpla Kert, 2.jpg", "Random photos 1989", "CC0", CC0),
    officialUrl: "https://szimpla.hu",
    tags: ["ruin-bar", "live-music"],
    // No hours: the operator publishes none we could read, and Google Maps hours are not used (owner research 2026-11-30). No age rule published.
    sourceUrl: "https://szimpla.hu",
    hoursSource: "szimpla.hu (official)",
  }),
  venue({
    id: "instant-fogas",
    image: "/images-budapest/guide/night-instant-fogas.jpg",
    ...commons("A Fogasház belső udvara.jpg", "Nikinikiniki3", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0"),
    name: "Instant-Fogas",
    categoryId: "ruin-bars",
    area: "Erzsébetváros",
    address: "Akácfa u. 49–51, 1073 Budapest",
    description: "مجمّع ruin bars كبير بالحي السابع، فيه بارات وقاعات رقص بموسيقى مختلفة كل ليلة.",
    officialUrl: "https://www.instant-fogas.com",
    entryPriceText: "الدخول مجاني، إلا الحفلات والفعاليات الخاصة",
    ageRequirement: "بعد 22:00 للبالغين 18+ بس (مع إثبات عمر)",
    tags: ["ruin-bar", "club"],
    hoursText: "يوميًا 18:00–06:00 (لصبح اليوم التالي)",
    sourceUrl: "https://instant-fogas.com/policy-of-instant-fogas-complex/",
    verified: CHECKED_30,
    hoursSource: "instant-fogas.com (official)",
  }),
  venue({
    id: "budapest-jazz-club",
    name: "Budapest Jazz Club",
    categoryId: "live-music",
    area: "Újlipótváros",
    address: "Hollán Ernő u. 7, 1136 Budapest",
    description: "نادي جاز بحفلات حية أغلب الليالي، وأمسيات Jam مجانية حسب البرنامج.",
    officialUrl: "https://www.bjc.hu/en/",
    tags: ["jazz", "live-music"],
    hoursText: "الإثنين 16:00–00:00 · الثلاثاء–الخميس 11:30–01:00 · الجمعة 11:30–02:00 · السبت 16:00–02:00",
    sourceUrl: "https://maps.google.com/maps?cid=1035523634994052976",
    hoursSource: "Google Maps",
  }),
  venue({
    id: "a38-ship",
    name: "A38",
    categoryId: "live-music",
    area: "Újbuda (عند جسر Petőfi)",
    address: "Petőfi híd, 1117 Budapest",
    description: "سفينة قديمة صارت مكان حفلات وموسيقى حية على الدانوب، وفيها مطعم وتراس.",
    image: "/images-budapest/guide/night-a38.jpg",
    ...commons("A38 total01.JPG", "Kulturharc", "CC BY 3.0", "https://creativecommons.org/licenses/by/3.0"),
    officialUrl: "https://www.a38.hu/en",
    tags: ["live-music", "river"],
    sourceUrl: "https://www.a38.hu/en",
    hoursSource: "a38.hu (official)",
  }),
  venue({
    id: "akvarium-klub",
    image: "/images-budapest/guide/night-akvarium.jpg",
    ...commons("Budapest, Erzsébet tér, Akvárium Klub.jpg", "Christo", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
    name: "Akvárium Klub",
    categoryId: "live-music",
    area: "Belváros (Erzsébet tér)",
    address: "Erzsébet tér 12, 1051 Budapest",
    description: "مكان حفلات بساحة Erzsébet بوسط المدينة؛ المواعيد بتتغير حسب البرنامج.",
    officialUrl: "https://akvariumklub.hu",
    tags: ["live-music", "club"],
    sourceUrl: "https://akvariumklub.hu",
    hoursSource: "akvariumklub.hu (official)",
  }),
  venue({
    id: "360-bar",
    image: "/images-budapest/guide/night-360-bar.jpg",
    ...commons("Andrássy Straße 39 von Andrássy Straße 36, 2023 Terézváros.jpg", "Globetrotter19", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0"),
    name: "360 Bar",
    categoryId: "views",
    area: "Terézváros (Andrássy út)",
    address: "Andrássy út 39, 1061 Budapest",
    description: "بار على سطح عمارة بشارع Andrássy بإطلالة على المدينة؛ بالشتا فيه قبب شفافة مدفّاة.",
    officialUrl: "https://360bar.hu",
    tags: ["views", "rooftop"],
    hoursText: "الإثنين–الأربعاء 14:00–00:00 · الخميس–السبت 14:00–02:00 · الأحد 14:00–00:00",
    sourceUrl: "https://360bar.hu",
    hoursSource: "360bar.hu (official)",
  }),
  venue({
    id: "high-note-skybar",
    name: "High Note SkyBar",
    categoryId: "views",
    area: "Lipótváros",
    address: "Hercegprímás u. 5, 1051 Budapest",
    description: "بار على سطح بإطلالة على المدينة، قريب من كاتدرائية St. Stephen.",
    tags: ["views", "rooftop"],
    hoursText: "الإثنين–الخميس 16:00–00:00 · الجمعة–الأحد 14:00–00:00",
    sourceUrl: "https://maps.google.com/maps?cid=1231243245169375730",
    hoursSource: "Google Maps",
  }),
  venue({
    id: "otkert",
    image: "/images-budapest/guide/night-otkert.jpg",
    ...commons("Zrínyi utca 4, Ötkert, Budapest (8397971428).jpg", "Steve Collis from Melbourne, Australia", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0"),
    name: "Ötkert",
    categoryId: "clubs",
    area: "Lipótváros",
    address: "Zrínyi u. 4/A, 1051 Budapest",
    description: "نادي ليلي بوسط المدينة، مفتوح آخر الأسبوع بس. الفعاليات إلها تذاكرها، والعمر حسب سياسة كل فعالية.",
    officialUrl: "https://otkert.hu",
    tags: ["club"],
    hoursText: "الخميس–السبت 23:00–05:00 (لصبح اليوم التالي)",
    sourceUrl: "https://otkert.hu/contact/",
    hoursSource: "otkert.hu (official)",
    verified: CHECKED_30,
  }),
];

// ── Guide-only: attractions (owner research 2026-11-30; each page re-read 2026-11-30) ─────────────────────────────────────────
// Ethnography and Memento Park are also among the places PROPOSED for the planner (docs/budapest/long-trips-8-10.md, not approved). If the
// planner adds them, it must use these ids and these entries are removed (the data check fails while both exist), so nothing is duplicated.
type GuideAttractionInput = Omit<Attraction, "mapsUrl" | "appleMapsUrl" | "lastVerified"> & { mapsQuery: string };
function guideAttraction(a: GuideAttractionInput): Attraction {
  const { mapsQuery, ...rest } = a;
  return { ...rest, ...maps(mapsQuery), lastVerified: CHECKED_30 };
}
export const BUDAPEST_GUIDE_ATTRACTIONS: Attraction[] = [
  guideAttraction({
    id: "museum-of-ethnography",
    image: "/images-budapest/guide/attr-ethnography.jpg",
    ...commons("Museum of Ethnography (Budapest) 05.jpg", "Lessormore", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0"),
    name: "Museum of Ethnography (Néprajzi Múzeum)",
    description: "متحف الإثنوغرافيا بمبناه الجديد بحديقة المدينة، عن ثقافات الشعوب وحياتها اليومية.",
    whyRecommend: "تجربة ثقافية مختلفة عن المتاحف الكلاسيكية، جنب ساحة الأبطال.",
    areaId: "city-park",
    duration: "1.5–2 ساعة (تقدير)",
    priceType: "paid",
    priceText: "ZOOM لحاله 1,700 HUF · المجموعة + ZOOM 4,900 · All-in 5,500 (بالغ)",
    bookingStatus: "بدون حجز",
    bestTime: "أي يوم من الثلاثاء للأحد",
    tip: "مسكّر الإثنين، وشباك التذاكر لحد 17:30. مسكّر 24–26 ديسمبر 2026 و31 ديسمبر و1 يناير 2027. ساعات السطح الأخضر مش نفس ساعات المعارض.",
    mustSee: false,
    address: "Dózsa György út 35, 1146 Budapest",
    coordinates: { lat: 47.5115051, lng: 19.081371 }, // Google Maps place, 2026-11-30
    officialUrl: "https://www.neprajz.hu/en/",
    // Shown as text, not a weekly table: the card's live "open now" badge reads the weekly table only and would call the museum open on
    // 24-26 Dec, 31 Dec and 1 Jan (checked 2026-11-30, see access/holiday-badge-test.txt).
    hours: statedHours("الثلاثاء–الأحد 10:00–18:00 (شباك التذاكر لحد 17:30) · الإثنين مسكّر · مسكّر 24–26 ديسمبر 2026 و31 ديسمبر و1 يناير 2027", "https://www.neprajz.hu/en/latogatasok/nyitvatartas.html", "neprajz.hu (official)", CHECKED_30),
    mapsQuery: "Néprajzi Múzeum Dózsa György út 35",
  }),
  guideAttraction({
    id: "dohany-street-synagogue",
    image: "/images-budapest/guide/attr-dohany.jpg",
    ...commons("Dohany-Street-Synagogue-Budapest.jpg", "Acediscovery", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0"),
    name: "Dohány Street Synagogue",
    description: "الكنيس الكبير بشارع Dohány، مع المتحف اليهودي جنبه، بالحي السابع.",
    whyRecommend: "معلم تاريخي وديني أساسي بالحي اليهودي القديم.",
    areaId: "erzsebetvaros",
    duration: "1 ساعة تقريبًا (تقدير)",
    priceType: "paid",
    priceText: "السعر حسب التذكرة — شوف الموقع الرسمي",
    bookingStatus: "يفضل مسبقًا",
    bestTime: "الصبح، ومش يوم السبت",
    tip: "السبت مسكّر دايمًا، ومسكّر 24–25 ديسمبر. من 27 ديسمبر لـ6 يناير في تمديد للساعات لسا ما انعلنت تفاصيله.",
    mustSee: false,
    address: "Dohány utca 2, 1074 Budapest",
    coordinates: { lat: 47.4959071, lng: 19.0606139 }, // Google Maps place, 2026-11-30
    officialUrl: "https://jewishtourhungary.com/en/opening",
    hours: statedHours("2 نوفمبر–31 ديسمبر 2026: الأحد–الخميس 10:00–16:00 (آخر دخول 15:00) · الجمعة 10:00–14:00 (آخر دخول 13:00) · السبت مسكّر", "https://jewishtourhungary.com/en/opening", "jewishtourhungary.com (official)", CHECKED_30),
    mapsQuery: "Dohány Street Synagogue",
  }),
  guideAttraction({
    id: "memento-park",
    image: "/images-budapest/guide/attr-memento.jpg",
    ...commons("Memento Park, Budapest 01.jpg", "Pudelek", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
    name: "Memento Park",
    description: "حديقة فيها تماثيل الحقبة الشيوعية اللي انشالت من شوارع المدينة، برّا المركز.",
    whyRecommend: "لمحبي التاريخ: قصة القرن العشرين بالمدينة بمكان واحد.",
    areaId: "budafok-teteny",
    duration: "60–90 دقيقة جوّا (تقدير، بدون المواصلات)",
    priceType: "paid",
    priceText: "3,000 HUF (بالغ) · طالب 1,800 · تحت 14 سنة 1,200 · تحت 6 ببلاش",
    bookingStatus: "بدون حجز",
    bestTime: "النهار، بالطقس الناشف",
    tip: "بعيد عن المركز (الحي 22). الأرض مش مستوية والمكان مش مجهّز لكراسي العجلات. التذكرة لزيارة وحدة بيوم الشراء.",
    mustSee: false,
    address: "Balatoni út – Szabadkai utca, 1223 Budapest",
    coordinates: { lat: 47.4263652, lng: 18.9989299 }, // Google Maps place, 2026-11-30
    officialUrl: "https://www.mementopark.hu/en/",
    hours: statedHours("نوفمبر–أبريل يوميًا 10:00–16:00 · مايو–أكتوبر يوميًا 10:00–18:00", "https://www.mementopark.hu/en/tickets/", "mementopark.hu (official)", CHECKED_30),
    mapsQuery: "Memento Park Budapest",
  }),
];

// ── Guide-only: experiences (official sites, read 2026-11-29) ─────────────────────────────────────────────────────────────────────
export const BUDAPEST_GUIDE_EXPERIENCES: Experience[] = [
  {
    id: "rudas-baths",
    image: "/images-budapest/guide/exp-rudas.jpg",
    ...commons("Rudas Fürdő.jpg", "Elekes Andor", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
    name: "Rudas Baths (Rudas Gyógyfürdő)",
    categoryId: "baths",
    tags: ["thermal", "historic"],
    description: "حمّام حراري تاريخي على ضفة Buda، فيه حمّام تركي ومسابح حرارية. الحمّام ممنوع تحت 14 سنة. الشباك بيسكّر قبل الإغلاق بساعة، والطلوع من الأحواض قبله بـ20 دقيقة، ويوم 8 ديسمبر 2026 بيسكّر 16:00. الحمّام التركي: الإثنين والخميس والجمعة للرجال بس لحد 10:45 وبعدين مختلط من 11:00؛ الثلاثاء للنساء بس؛ الأربعاء للرجال بس؛ السبت والأحد مختلط (المختلط بلبس سباحة).",
    ageRequirement: "14 سنة وفوق",
    area: "Tabán (جنب جسر Erzsébet)",
    address: "Döbrentei tér 9, 1013 Budapest",
    priceText: "12,000 فورنت (الإثنين–الخميس) · 15,000 (الجمعة–الأحد) · 16,000 (الفترات المميزة) — دخول كل الأقسام للكبار",
    priceVaries: false,
    bookingRequired: false,
    hours: statedHours("الحمّام: الإثنين 6:00–22:00 · الثلاثاء–الأحد 6:00–20:00. الحمّام التركي: الإثنين والخميس والجمعة للرجال بس لحد 10:45 وبعدين مختلط من 11:00؛ الثلاثاء للنساء بس؛ الأربعاء للرجال بس؛ السبت والأحد مختلط", "https://www.rudasfurdo.hu/en/opening-hours", "rudasfurdo.hu (official opening hours)"),
    // The official link opens the bath's own opening-hours table (Turkish bath men / women / mixed by day).
    officialUrl: "https://www.rudasfurdo.hu/en/opening-hours",
    lastVerified: CHECKED,
    ...maps("Rudas Gyógyfürdő Döbrentei tér 9"),
  },
  {
    id: "mupa-budapest",
    image: "/images-budapest/guide/exp-mupa.jpg",
    ...commons("Budapest Palace of Arts R01.jpg", "Marc Ryckaert (MJJR)", "CC BY 3.0", "https://creativecommons.org/licenses/by/3.0"),
    name: "Müpa Budapest",
    categoryId: "shows",
    tags: ["concerts", "classical"],
    description: "مركز فنون كبير جنب الدانوب: حفلات موسيقى كلاسيكية وجاز وعروض أوبرا ورقص.",
    area: "Ferencváros",
    address: "Komor Marcell u. 1, 1095 Budapest",
    priceText: "السعر حسب العرض — شوف الموقع الرسمي",
    priceVaries: true,
    bookingRequired: true,
    officialUrl: "https://www.mupa.hu/en",
    lastVerified: CHECKED,
    ...maps("Müpa Budapest"),
  },
  {
    id: "zugliget-chairlift",
    image: "/images-budapest/guide/exp-zugliget.jpg",
    ...commons("Budapest Chairlift 1.jpg", "kallerna", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
    name: "Zugliget Chairlift (Libegő)",
    categoryId: "outdoors",
    tags: ["views", "nature"],
    description: "تلفريك بمقاعد مكشوفة لتلال Buda (جنب Normafa). بيوقف بسبب الطقس أو الأعطال، فمش رحلة مضمونة، والدخول لبرج Elizabeth مش ضمنه.",
    area: "تلال Buda (Zugliget)",
    priceText: "اتجاه واحد 3,000 HUF · ذهاب وإياب 4,000 (بالغ) · طفل 3–14: 1,000 / 1,500 · طالب 15–25: 1,500 / 2,500",
    priceVaries: false,
    ageRequirement: "تحت 10 سنين مع بالغ",
    bookingRequired: false,
    hours: statedHours("نوفمبر وديسمبر ويناير 10:00–15:30 · صيانة يوم الإثنين بالأسابيع الزوجية · مسكّر 24 ديسمبر 2026 · كله حسب الطقس", "https://www.bkv.hu/en/content/chairlift_information", "bkv.hu (official)", CHECKED_30),
    officialUrl: "https://www.bkv.hu/en/content/chairlift_information",
    lastVerified: CHECKED_30,
    ...maps("Zugligeti Libegő"),
  },
  {
    id: "advent-bazilika",
    image: "/images-budapest/guide/exp-advent-bazilika.jpg",
    ...commons("Basilica Christmas Fair 2025.jpg", "Elekes Andor", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0"),
    name: "Advent Bazilika",
    categoryId: "seasonal",
    tags: ["christmas", "evening"],
    description: "سوق الكريسماس بساحة الكاتدرائية، من 13 نوفمبر 2026 لـ1 يناير 2027. فيه عرض ضوئي على الواجهة كل نص ساعة من 17:30 بالمسا. برّا هالتواريخ ما في سوق.",
    area: "Lipótváros (Szent István tér)",
    address: "Szent István tér, 1051 Budapest",
    priceText: "الدخول مجاني",
    priceVaries: false,
    bookingRequired: false,
    hours: statedHours("الإثنين–الخميس والأحد 11:00–22:00 · الجمعة–السبت 11:00–23:00 · 24 ديسمبر 11:00–15:00 · 25–26 ديسمبر 11:00–20:00 · 31 ديسمبر 11:00–03:00 (صبح 1 يناير) · 1 يناير 11:00–18:00", "https://adventbazilika.hu/en/contact", "adventbazilika.hu (official)", CHECKED_30),
    officialUrl: "https://adventbazilika.hu/en/",
    lastVerified: CHECKED_30,
    ...maps("Advent Bazilika Szent István tér"),
  },
  {
    id: "vorosmarty-classic-xmas",
    image: "/images-budapest/guide/exp-vorosmarty.jpg",
    ...commons("Budapest, Vörösmarty tér (2009 karácsonyi vásár) - panoramio (2)-crop.jpg", "ucsendre", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0"),
    name: "Vörösmarty Classic Xmas",
    categoryId: "seasonal",
    tags: ["christmas"],
    description: "سوق الكريسماس بساحة Vörösmarty من 13 نوفمبر 2026، ونشاط رأس السنة لفجر 1 يناير. أكشاك الحرف والقطار الصغير آخر يوم إلها 28 ديسمبر، فمش نفس السوق الكامل 29–31 ديسمبر.",
    area: "Belváros (Vörösmarty tér)",
    address: "Vörösmarty tér, 1051 Budapest",
    priceText: "الدخول مجاني",
    priceVaries: false,
    bookingRequired: false,
    hours: statedHours("الإثنين–الخميس والأحد 11:00–21:00 · الجمعة–السبت 11:00–22:00 · 24 ديسمبر 10:00–14:00 · 25–26 ديسمبر 11:00–18:00 · 27 ديسمبر 11:00–20:00 · 28–30 ديسمبر 11:00–21:00 · 31 ديسمبر 11:00–03:00 (صبح 1 يناير)", "https://vorosmartyclassicxmas.hu/en/opening-hours", "vorosmartyclassicxmas.hu (official)", CHECKED_30),
    officialUrl: "https://vorosmartyclassicxmas.hu/en/",
    lastVerified: CHECKED_30,
    ...maps("Vörösmarty tér"),
  },
];

// ── Guide-only: food and coffee (owner research 2026-11-30) ───────────────────────────────────────────────────────────────────
type GuideFoodInput = Omit<FoodPlace, "mapsUrl" | "appleMapsUrl" | "lastVerified"> & { mapsQuery: string };
function guideFood(p: GuideFoodInput): FoodPlace {
  const { mapsQuery, ...rest } = p;
  return { ...rest, ...maps(mapsQuery), lastVerified: CHECKED_30 };
}
export const BUDAPEST_GUIDE_FOOD_PLACES: FoodPlace[] = [
  guideFood({ id: "rosenstein", name: "Rosenstein", categoryId: "local", area: "Józsefváros (جنب محطة Keleti)", address: "Mosonyi u. 3, 1087 Budapest", why: "مطبخ مجري ويهودي محلي بوجبة جلوس. إرسال طلب الحجز مش تأكيد لحد ما المطعم يرد. المطبخ اليهودي مش إثبات كوشير أو حلال.", officialUrl: "https://rosenstein.hu/en/", dietaryTags: ["meat"], hours: fixedHours(week([MON_SAT, "12:00", "23:00"]), "https://rosenstein.hu/en/", "rosenstein.hu (official)"), mapsQuery: "Rosenstein Mosonyi utca 3" }),
  guideFood({ id: "retro-langos", image: "/images-budapest/guide/food-retro-langos.jpg", ...commons("Retró Lángos - 2015.05.13.JPG", "Derzsi Elekes Andor", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"), name: "Retro Lángos (Bajcsy-Zsilinszky út)", categoryId: "local", area: "Terézváros (جنب الكاتدرائية)", address: "Bajcsy-Zsilinszky út 25, 1065 Budapest", why: "Lángos (عجينة مقلية) أكلة شارع محلية سريعة. فرع تاني: Vécsey u. 3 جنب البرلمان، بنفس الساعات. مسكّر 24–26 ديسمبر. الحشوات والمكونات بتختلف، فاسأل.", officialUrl: "https://retrolangos.hu/en/", dietaryTags: ["pork-maybe", "vegetarian"], hours: statedHours("يوميًا 11:00–22:00 · مسكّر 24–26 ديسمبر", "https://retrolangos.hu/en/faq/", "retrolangos.hu (official contact + FAQ)", CHECKED_30), mapsQuery: "Retro Lángos Bajcsy-Zsilinszky út 25" }),
  guideFood({ id: "mazel-tov", image: "/images-budapest/guide/food-mazel-tov.jpg", ...commons("MazelTovFotoThalerTamas.jpg", "Thaler Tamas", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"), name: "Mazel Tov", categoryId: "restaurants", area: "Erzsébetváros (Akácfa utca)", address: "Akácfa u. 47, 1073 Budapest", why: "مطعم بطابع شرقي (حمص ومزّة) بالحي السابع، مش أكل مجري تقليدي. الحمص 3,200 HUF، وبيتضاف 15% خدمة. المطبخ لحد 22:00 (الجمعة والسبت 22:30). الطعم الشرقي مش إثبات حلال أو كوشير.", officialUrl: "https://mazeltov.hu/en/", dietaryTags: ["meat", "vegetarian"], hours: fixedHours(week([MON_THU, "12:00", "23:00"], [FRI_SUN, "12:00", "24:00"]), "https://mazeltov.hu/en/etlap", "mazeltov.hu (official)"), mapsQuery: "Mazel Tov Akácfa utca 47" }),
  guideFood({ id: "espresso-embassy", name: "Espresso Embassy", categoryId: "cafes", area: "Lipótváros (Arany János utca)", address: "Arany János u. 15, 1051 Budapest", why: "قهوة مختصة قريب من الكاتدرائية. بدون حجوزات.", officialUrl: "https://espressoembassy.hu/", dietaryTags: ["coffee"], hours: fixedHours(week([MON_FRI, "07:30", "17:00"], [SAT_SUN, "08:30", "17:00"]), "https://espressoembassy.hu/", "espressoembassy.hu (official)"), mapsQuery: "Espresso Embassy Arany János utca 15" }),
  guideFood({ id: "madal-cafe-alkotmany", name: "Madal Cafe (Alkotmány utca)", categoryId: "cafes", area: "Lipótváros (جنب البرلمان)", address: "Alkotmány u. 4, 1054 Budapest", why: "قهوة مختصة قريب من البرلمان. فروع تانية: Ferenciek tere 3 وHollán Ernő u. 3 بنفس الساعات.", officialUrl: "https://madalcafe.hu/", dietaryTags: ["coffee"], hours: fixedHours(week([MON_FRI, "07:30", "19:30"], [SAT_SUN, "08:30", "19:30"]), "https://madalcafe.hu/contact/", "madalcafe.hu (official, per the owner's research of 30 Nov)"), mapsQuery: "Madal Cafe Alkotmány utca 4" }),
];

// ── Guide-only: shopping ──────────────────────────────────────────────────────────────────────────────────────────────────────
const ECSERI: ShoppingArea = {
  id: "ecseri-flea-market",
  name: "Ecseri Flea Market (Nagykőrösi út)",
  image: "/images-budapest/guide/shop-ecseri.jpg",
  ...commons("Ecseri Használtcikk Piac - 2013.08.01 (1).JPG", "Derzsi Elekes Andor", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0"),
  bestFor: "تحف وأغراض مستعملة",
  description: "سوق التحف والمستعمل الأشهر ببودابست، برّا المركز. الدخول مجاني ومسكّر بالأعياد الرسمية. لمحبي التحف بس، مش محطة لازمة لأول زيارة.",
  address: "Nagykőrösi út 156, 1194 Budapest",
  hours: statedHours("الإثنين–الجمعة 8:00–16:00 · السبت 5:00–15:00 · الأحد 8:00–13:00 · مسكّر بالأعياد الرسمية", "https://piaconline.hu/en/nagykorosi-street-flea-market/", "piaconline.hu (official)", CHECKED_30),
  officialUrl: "https://piaconline.hu/en/nagykorosi-street-flea-market/",
  ...maps("Ecseri Flea Market Nagykőrösi út 156"),
};

// ── Guide-only: hotels (Google rating through Google Maps, read 2026-11-29), from luxury to budget ────────────────────────────────
export const BUDAPEST_GUIDE_HOTELS: Hotel[] = [
  {
    id: "four-seasons-gresham-palace",
    name: "Four Seasons Hotel Gresham Palace",
    image: "/images-budapest/guide/hotel-gresham.jpg",
    ...commons("Gresham Palace budapest IMG 1009.JPG", "Bjoertvedt", "CC BY-SA 4.0", CC_BY_SA_4),
    address: "Széchenyi István tér 5–6, 1051 Budapest",
    area: "Lipótváros",
    coordinates: { lat: 47.4999166, lng: 19.0479339 },
    bestFor: "فخامة بمبنى Art Nouveau قدّام جسر السلاسل، مع سبا",
    priceText: SEASONAL_PRICE,
    ...maps("Four Seasons Hotel Gresham Palace"),
    officialUrl: "https://www.fourseasons.com/budapest/",
    rating: 4.8,
    reviewCount: 4453,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=4256537124122161487",
    ratingLastVerified: CHECKED,
  },
  {
    id: "hilton-budapest",
    name: "Hilton Budapest",
    image: "/images-budapest/guide/hotel-hilton.jpg",
    ...commons("Budapest Hilton Hotel.jpg", "Darkone", "CC BY-SA 2.0", CC_BY_SA_2),
    address: "Hess András tér 1–3, 1014 Budapest",
    area: "Budavár (تلة القلعة)",
    coordinates: { lat: 47.5025844, lng: 19.0335969 },
    bestFor: "على تلة القلعة جنب حصن الصيادين، بمبنى فيه بقايا دير وكنيسة قديمة",
    priceText: SEASONAL_PRICE,
    ...maps("Hilton Budapest Hess András tér"),
    officialUrl: "https://www.hilton.com/en/hotels/budhitw-hilton-budapest/",
    rating: 4.6,
    reviewCount: 4299,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=8022386790742849476",
    ratingLastVerified: CHECKED,
  },
  {
    id: "hotel-moments-budapest",
    name: "Hotel Moments Budapest",
    image: "/images-budapest/guide/hotel-moments.jpg",
    ...commons("Andrássy út 8. bérpalota sarok1.jpg", "12akd", "CC0", "https://creativecommons.org/publicdomain/zero/1.0/"),
    address: "Andrássy út 8, 1061 Budapest",
    area: "Terézváros (Andrássy út)",
    coordinates: { lat: 47.5010548, lng: 19.056747 },
    bestFor: "فندق بوتيك على أول شارع Andrássy، ع المشي للأوبرا والكاتدرائية",
    priceText: SEASONAL_PRICE,
    ...maps("Hotel Moments Budapest"),
    officialUrl: "https://www.hotelmomentsbudapest.hu/",
    rating: 4.8,
    reviewCount: 1966,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=6724427382536786445",
    ratingLastVerified: CHECKED,
  },
  {
    id: "ibis-styles-budapest-city",
    name: "ibis Styles Budapest City",
    image: "/images-budapest/guide/hotel-ibis.jpg",
    ...commons("Accor Hotel Ibis Styles Budapest City, 2010-03-30. - panoramio.jpg", "Vasi Manó", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0"),
    address: "Soroksári út 12, 1095 Budapest",
    area: "Ferencváros",
    coordinates: { lat: 47.4791429, lng: 19.068545 },
    bestFor: "خيار اقتصادي بحي Ferencváros",
    priceText: SEASONAL_PRICE,
    ...maps("ibis Styles Budapest City"),
    rating: 4.3,
    reviewCount: 2316,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=15417917116959416148",
    ratingLastVerified: CHECKED,
  },
  {
    id: "maverick-budapest-soho",
    name: "Maverick Budapest Soho",
    image: "",
    address: "Kazinczy u. 24–26, 1075 Budapest",
    area: "Erzsébetváros",
    coordinates: { lat: 47.497721, lng: 19.062809 },
    bestFor: "هوستل بميزانية منخفضة فيه غرف خاصة، بقلب الحي السابع",
    priceText: SEASONAL_PRICE,
    ...maps("Maverick Budapest Soho"),
    officialUrl: "https://www.mavericklodges.com/",
    rating: 4.6,
    reviewCount: 3209,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=6903391891357247143",
    ratingLastVerified: CHECKED,
  },
];

// ── Guide-only: the casino (licence: SZTFH public register, read 2026-11-29) ──────────────────────────────────────────────────────
export const BUDAPEST_GUIDE_CASINOS: Casino[] = [
  {
    id: "las-vegas-casino-tropicana",
    name: "Las Vegas Casino Tropicana",
    image: "/images-budapest/guide/casino-tropicana.jpg",
    ...commons("Casino Leuchtreklame, Dorottya Straße, 2021 Lipótváros.jpg", "Globetrotter19", "CC BY-SA 3.0", CC_BY_SA_3),
    address: "Dorottya u. 2, 1051 Budapest",
    coordinates: { lat: 47.4964064, lng: 19.0493647 },
    description:
      "كازينو بوسط المدينة (Belváros)؛ مرخّص (موجود بالسجل الرسمي للرخص عند هيئة SZTFH الهنغارية). أول زيارة لازم تتسجل: لغير مواطني أوروبا (EEA) بجواز سفر ساري.",
    hours: statedHours("مفتوح 24 ساعة · طاولات اللعب الحية يوميًا 12:00–04:00", "https://lasvegascasino.hu/en/casinos/tropicana/", "lasvegascasino.hu (official)"),
    officialUrl: "https://lasvegascasino.hu/en/casinos/tropicana/",
    ...maps("Las Vegas Casino Tropicana Dorottya utca"),
    rating: 3.9,
    reviewCount: 1637,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=4964297199782474819",
    ratingLastVerified: CHECKED,
  },
];

// ── Guide-only: practical sections ──────────────────────────────────────────────────────────────────────────────────────────────
const DISHES: MustTryDish[] = [
  { name: "Gulyásleves", image: "/images-budapest/guide/dish-gulyas.jpg", ...commons("Hungarian goulash soup.jpg", "Hu Totya", "CC BY-SA 3.0", CC_BY_SA_3), description: "شوربة الغولاش الهنغارية: لحمة مع بطاطا وخضار وفلفل أحمر مطحون (paprika). مسجّلة رسميًا بقائمة «Hungarikum» للكنوز الوطنية.", dietary: "depends-ask" },
  { name: "Csirkepaprikás", image: "/images-budapest/guide/dish-paprikas.jpg", ...commons("Paprikahuhn.jpg", "Kobako", "CC BY-SA 2.5", "https://creativecommons.org/licenses/by-sa/2.5"), description: "دجاج بصلصة الـpaprika والقشطة، وبيتقدّم غالبًا مع nokedli (عجينة مسلوقة صغيرة).", dietary: "depends-ask" },
  { name: "Lángos", image: "/images-budapest/guide/dish-langos.jpg", ...commons("Hungarian Lángos.jpg", "MichalPL", "CC BY-SA 4.0", CC_BY_SA_4), description: "عجينة مقلية، والأشهر فوقها قشطة حامضة وجبنة مبشورة — أكلة شارع وأسواق.", dietary: "depends-ask" },
  { name: "Kürtőskalács", image: "/images-budapest/guide/dish-kurtos.jpg", ...commons("Kürtőskalács2011.jpg", "Cyril5555", "CC BY-SA 3.0", CC_BY_SA_3), description: "حلو أسطواني مشوي على النار ومغطى بالسكر. بقائمة «Hungarikum» الرسمية.", dietary: "depends-ask" },
  { name: "Dobostorta", image: "/images-budapest/guide/dish-dobos.jpg", ...commons("Dobos cake (Gerbeaud Confectionery Budapest Hungary).jpg", "Savannah Grandfather", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0"), description: "كيكة طبقات بكريمة الشوكولاتة ووجه كراميل. بقائمة «Hungarikum» الرسمية.", dietary: "depends-ask" },
];

const STAY_AREAS: StayArea[] = [
  { id: "stay-belvaros-lipotvaros", name: "Belváros / Lipótváros (وسط المدينة)", image: "/images-budapest/guide/stay-belvaros.jpg", ...commons("Vaci utca 2014 2.jpg", "Perituss", "CC0", CC0), bestFor: ["أول زيارة", "المشي لكل شي"], pros: ["البرلمان والكاتدرائية وجسر السلاسل ع المشي", "Váci utca والسوق المركزي قريبين"], cons: ["أغلى من الأحياء التانية", "زحمة سياح"], priceLevel: "$$$", ...maps("Belváros") },
  { id: "stay-terezvaros", name: "Terézváros (Andrássy út)", image: "/images-budapest/guide/stay-terezvaros.jpg", ...commons("Budapest, Andrássy út, 3.jpg", "Random photos 1989", "CC0", CC0), bestFor: ["مواصلات سهلة", "مطاعم ومسارح"], pros: ["شارع Andrássy ودار الأوبرا", "مترو M1 تحت الشارع لساحة الأبطال"], cons: ["الشوارع الرئيسية أزحم"], priceLevel: "$$–$$$", ...maps("Terézváros") },
  { id: "stay-erzsebetvaros", name: "Erzsébetváros (الحي السابع)", image: "/images-budapest/guide/stay-erzsebetvaros.jpg", ...commons("Kazinczy utca, Budapest.jpg", "tomasz przechlewski", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0"), bestFor: ["حياة ليلية", "ميزانية متوسطة"], pros: ["الـruin bars ومطاعم كثير", "قريب من الوسط"], cons: ["صوت بالليل، خصوصًا آخر الأسبوع"], priceLevel: "$$", ...maps("Erzsébetváros") },
  { id: "stay-budavar", name: "Budavár (تلة القلعة)", image: "/images-budapest/guide/stay-budavar.jpg", ...commons("Budapest, I. Úri St., 58 & 60.jpg", "Dezidor", "CC BY 3.0", "https://creativecommons.org/licenses/by/3.0"), bestFor: ["هادي ورومانسي", "إطلالات"], pros: ["حصن الصيادين وكنيسة Matthias ع المشي", "أهدى بالليل"], cons: ["طلعة للتلة", "خيارات أكل أقل بالليل"], priceLevel: "$$$", ...maps("Budavár") },
];

/** Photo spots built on planner attractions (their verified photos), with the guide's own tips. */
function spot(id: string, name: string, bestTime: string, whySpecial: string, tip: string): PhotoSpot {
  return { id: `${id}-photo`, name, ...attractionPhoto(id), bestTime, whySpecial, tip, ...maps(name) };
}
const PHOTO_SPOTS: PhotoSpot[] = [
  spot("fishermans-bastion", "Fisherman's Bastion", "☀️ الصباح الباكر", "التراسات البيضا مع البرلمان والدانوب وراها.", "التراسات العليا ببلاش قبل 9:00 (بساعات الدفع بتندفع)."),
  spot("parliament-exterior", "Hungarian Parliament", "🌇 آخر النهار", "واجهة البرلمان على ضفة الدانوب.", "المبنى كامل بيبيّن من ضفة Buda المقابلة."),
  spot("chain-bridge", "Széchenyi Chain Bridge", "🌃 أول الليل", "الجسر الحجري مع تلة القلعة وراه.", "صوّر من ضفة Pest عند ساحة Széchenyi."),
  spot("citadella", "Citadella (Gellért Hill)", "🌅 الغروب", "بانوراما على الجسور والمدينة من فوق التلة.", "فيه طلعة للتلة — روح قبل الغروب بشوي."),
  spot("heroes-square", "Heroes' Square", "☀️ الصبح", "الساحة الواسعة مع التماثيل والأعمدة.", "الصبح بدري الساحة شبه فاضية."),
  spot("st-stephens-basilica", "St. Stephen's Basilica", "🌇 آخر النهار", "واجهة الكاتدرائية من الساحة قدّامها.", "التراس فوق القبة بتذكرة، وبيعطيك إطلالة على كل Pest."),
];

/**
 * Area tiles (owner 2026-11-30: every place shown with a photo): each area uses the photo of its key landmark, the same file and credit
 * as that landmark's own card (no new file).
 */
const AREA_PHOTO_FROM: Record<string, string> = {
  lipotvaros: "parliament-exterior",
  "castle-hill": "fishermans-bastion",
  "gellert-hill": "citadella",
  terezvaros: "opera-house-tour",
  erzsebetvaros: "dohany-street-synagogue",
  palotanegyed: "hungarian-national-museum",
  "city-park": "heroes-square",
  "margaret-island": "margaret-island",
  "budafok-teteny": "memento-park",
  belvaros: "danube-promenade",
  "buda-hills": "normafa-loop",
  szemlohegy: "szemlo-hegyi-cave",
  ferencvaros: "fuveszkert",
};

/** A guide-only area for Memento Park (district XXII), which lies outside every planner area. */
const GUIDE_ONLY_AREAS: Area[] = [
  { id: "budafok-teteny", name: "Budafok-Tétény (الحي 22)", description: "جنوب غرب المدينة، برّا المركز.", image: "", attractionIds: [], ...maps("Budafok-Tétény") },
];

/**
 * The areas the guide shows: COPIES of the planner's areas (the planner's own objects are never changed) whose attractionIds also list the
 * guide-only attractions in that area, then the guide-only areas. Nothing here reaches the planner, so a guide-only place is never put in
 * a trip.
 *
 * The area page (AreaDetail) shows the area's must-see place and a "nearby" list computed from the attractions' coordinates around the
 * area's centre, which leaves out a place standing AT the centre (an area's only place). So an area that gains guide-only places gets
 * `nearbyOverrides`: its guide-only places first, then the same nearby list the page would compute (same function, radius 2 km, limit 5).
 */
function guideAreas(): Area[] {
  const allAttractions = [...BUDAPEST_PLACES.attractions, ...BUDAPEST_GUIDE_ATTRACTIONS];
  const all = [...BUDAPEST_PLACES.areas, ...GUIDE_ONLY_AREAS];
  return all
    .map((area) => {
      const extra = BUDAPEST_GUIDE_ATTRACTIONS.filter((a) => a.areaId === area.id).map((a) => a.id);
      const landmark = allAttractions.find((a) => a.id === AREA_PHOTO_FROM[area.id]);
      const photo = landmark?.image ? { image: landmark.image, imageSource: landmark.imageSource, imageAuthor: landmark.imageAuthor, imageSourceUrl: landmark.imageSourceUrl, imageLicense: landmark.imageLicense, imageLicenseUrl: landmark.imageLicenseUrl } : {};
      if (extra.length === 0) return { ...area, ...photo };
      const attractionIds = [...area.attractionIds, ...extra];
      const own = attractionIds.map((id) => allAttractions.find((a) => a.id === id)).filter((a): a is Attraction => Boolean(a));
      const anchor = centroidOf(own.map((a) => a.coordinates).filter((c): c is NonNullable<typeof c> => Boolean(c))) ?? area.coordinates;
      const computed = getNearbyPlaces({ id: area.id, coordinates: anchor }, allAttractions.map((a) => ({ id: a.id, name: a.name, coordinates: a.coordinates, image: a.image, href: a.officialUrl ?? a.mapsUrl })), { radiusKm: 2, limit: 5 }).map((n) => n.id);
      const nearbyOverrides = [...new Set([...extra, ...computed])].slice(0, 5);
      return { ...area, ...photo, attractionIds, nearbyOverrides };
    })
    .filter((area) => area.attractionIds.length > 0);
}

export const budapestGuide: DestinationGuideContent = {
  slug: "budapest",
  // Not sold separately: included with a Budapest plan purchase (the hero never shows a price: showPurchaseCta is false).
  priceILS: 0,
  subtitle: "كل اللي بتحتاجه لرحلتك لبودابست — بدون قراءة طويلة. افتح القسم اللي بيهمك وخلص.",

  quickFacts: [
    { icon: "💰", label: "العملة", value: "Hungarian forint (HUF)" },
    { icon: "🗣", label: "اللغة", value: "Hungarian" },
    { icon: "✈️", label: "المطار الرئيسي", value: "Budapest Ferenc Liszt International Airport (BUD)" },
    { icon: "📅", label: "أفضل مدة للزيارة", value: "3–4 أيام" },
    { icon: "☀️", label: "أفضل وقت للزيارة", value: "4–6 / 9–10" },
    { icon: "🚋", label: "التنقل", value: "مترو + ترام + مشي" },
    { icon: "🚶", label: "مناسبة للمشي؟", value: "نعم بـPest — تلة القلعة وGellért فيهم طلعات" },
    { icon: "💵", label: "متوسط مستوى الأسعار", value: "متوسط" },
  ],

  categories: [
    { id: "attractions", icon: "⭐", label: "أهم الأماكن", subtitle: "المعالم اللي ما لازم تفوّتها" },
    { id: "areas", icon: "🗺️", label: "حسب المنطقة", subtitle: "شو قريب من شو" },
    { id: "food", icon: "🍽️", label: "وين ناكل؟", subtitle: "مطبخ هنغاري، مقاهي ومطاعم" },
    { id: "stay", icon: "🏨", label: "وين تسكن؟", subtitle: "كل حي وشو بيناسبه" },
    { id: "hotels", icon: "🛏️", label: "أفضل الفنادق", subtitle: "من الفخم للاقتصادي" },
    { id: "transport", icon: "🚋", label: "كيف تتنقل؟", subtitle: "مترو، ترام، أو تاكسي؟" },
    { id: "shopping", icon: "🛍️", label: "التسوق", subtitle: "من السوق المركزي للمولات" },
    { id: "photo-spots", icon: "📸", label: "أماكن التصوير", subtitle: "أحلى Views وSunset spots" },
    { id: "nightlife", icon: "🌙", label: "بودابست بالليل", subtitle: "Ruin bars، جاز، وإطلالات" },
    { id: "casino", icon: "🎰", label: "الكازينو", subtitle: "مكان قمار مرخّص وحقيقي" },
    { id: "experiences", icon: "🔥", label: "فعاليات وتجارب", subtitle: "حمّامات حرارية، حفلات ونهر" },
    { id: "free", icon: "🆓", label: "بودابست ببلاش", subtitle: "تجارب حلوة بدون ما تدفع" },
    { id: "save-money", icon: "💸", label: "وفّر مصاري", subtitle: "نصائح عملية وسريعة" },
    { id: "mistakes", icon: "⚠️", label: "أخطاء تجنّبها", subtitle: "قبل ما تكررها" },
    { id: "checklist", icon: "✅", label: "قبل السفر", subtitle: "تشيك ليست جاهزة" },
    { id: "favorites", icon: "❤️", label: "المحفوظات", subtitle: "كل اللي حفظته بمكان واحد" },
  ],

  // Planner places (read from the planner's data, same ids).
  // The planner's attractions (same objects, same ids), then the guide-only ones.
  attractions: [...BUDAPEST_PLACES.attractions, ...BUDAPEST_GUIDE_ATTRACTIONS],
  // The guide's display areas (guideAreas below): the planner's areas with the guide-only attractions added to them, plus Memento Park's
  // own area; an area with no attraction at all (Belváros today) is left out so it never opens an empty page.
  areas: guideAreas(),
  foodCategories: BUDAPEST_PLACES.foodCategories,
  foodPlaces: [...BUDAPEST_PLACES.foodPlaces, ...BUDAPEST_GUIDE_FOOD_PLACES],
  shoppingAreas: [...BUDAPEST_PLACES.shoppingAreas, ECSERI],
  beaches: [],

  mustTryDishes: DISHES,
  stayAreas: STAY_AREAS,
  transportDecisions: [
    { situation: "مسافة قصيرة", choice: "امشِ 🚶" },
    { situation: "داخل المدينة", choice: "مترو أو ترام 🚋" },
    { situation: "شنط كثيرة أو بالليل", choice: "تاكسي مرخّص بتطبيق 🚕" },
    { situation: "من/إلى المطار", choice: "باص 100E ✈️" },
  ],
  transportModes: [
    { id: "bkk", icon: "🚋", name: "مترو + ترام + باص (BKK)", whenToUse: "أسهل طريقة بكل المدينة. تذكرة الركبة الوحدة 500 فورنت (700 إذا اشتريتها من سواق الباص)، 30 دقيقة 600، 90 دقيقة 850؛ تذكرة 24 ساعة 2,750 و72 ساعة 5,750 فورنت. التذاكر بتطبيق BudapestGO أو من المكنات.", officialUrl: "https://bkk.hu/en/tickets-and-passes/prices/" },
    { id: "airport", icon: "✈️", name: "من المطار للمركز", whenToUse: "باص 100E Airport Express لـKálvin tér وDeák Ferenc tér، حوالي 40 دقيقة، شغّال 24 ساعة. إله تذكرة خاصة 2,500 فورنت (بتدفعها بالبطاقة عالباص)، والتذاكر العادية مش صالحة عليه.", officialUrl: "https://bkk.hu/en/travel-information/airport-express/" },
    { id: "taxi", icon: "🚕", name: "تاكسي", whenToUse: "اركب بس تاكسي أصفر مرخّص، والأحسن تطلبه بتطبيق أو تلفون. التعرفة الرسمية نفسها بكل الأوقات ومع كل الشركات، ومن/للمطار التعرفة الأساسية 2,100 فورنت.", officialUrl: "https://bkk.hu/en/travel-information/taxi-services/" },
    { id: "walk", icon: "🚶", name: "مشي", whenToUse: "وسط Pest مسطّح ومناسب للمشي. تلة القلعة وتلة Gellért فيهم طلعات." },
  ],

  nightlifeCategories: [
    { id: "ruin-bars", icon: "🏚️", title: "Ruin bars", description: "بارات ببيوت ومحلات قديمة بالحي السابع — أشهر شي بليل بودابست." },
    { id: "live-music", icon: "🎷", title: "جاز وموسيقى حية", description: "نوادي جاز وقاعات حفلات، منها سفينة على الدانوب." },
    { id: "views", icon: "🌇", title: "إطلالات", description: "بارات على الأسطح بإطلالة على المدينة." },
    { id: "clubs", icon: "🪩", title: "نوادي ليلية", description: "نوادي للبالغين بآخر الأسبوع؛ الدخول والعمر حسب كل فعالية." },
  ],
  nightlifeVenues: BUDAPEST_GUIDE_NIGHTLIFE_VENUES,

  photoSpots: PHOTO_SPOTS,
  freeExperiences: [
    { id: "chain-bridge-free", name: "جسر السلاسل", description: "المشي على الجسر من Pest لـBuda مجاني، وبيوصلك لتحت تلة القلعة." },
    { id: "fishermans-bastion-free", name: "تراسات حصن الصيادين", description: "التراسات مفتوحة كل السنة. المستوى العلوي بس مدفوع (1,700 HUF) بفترة الدفع: من أكتوبر لـ23 ديسمبر 2026 من 9:00 لـ19:00، ومن يونيو لسبتمبر من 9:00 لـ21:00؛ برّا هالساعات ببلاش. جدول الدفع بعد 23 ديسمبر لسا ما انشر." },
    { id: "citadella-park-free", name: "حديقة Citadella وإطلالات تلة Gellért", description: "الحديقة والإطلالات العامة فوق التلة مفتوحة ببلاش: نوفمبر–مارس 8:00–22:00، أبريل–أكتوبر 6:00–24:00. المعرض وبعض التراسات المرتبطة فيه (منها Tetőkert360) بتذكرة 4,900 HUF." },
    { id: "shoes-on-the-danube-free", name: "الأحذية على ضفة الدانوب", description: "النصب التذكاري على الرصيف النهري جنب البرلمان، مفتوح دايمًا وببلاش." },
    { id: "heroes-square-free", name: "ساحة الأبطال", description: "ساحة عامة واسعة على آخر شارع Andrássy، وجنبها حديقة المدينة (Városliget)." },
    { id: "margaret-island-free", name: "جزيرة Margaret", description: "حديقة كبيرة بنص الدانوب، مناسبة للمشي أو الركض، والدخول مجاني." },
  ],

  experienceCategories: [
    { id: "baths", icon: "♨️", label: "حمّامات حرارية" },
    { id: "shows", icon: "🎭", label: "حفلات وعروض" },
    { id: "river", icon: "🛶", label: "نهر" },
    { id: "outdoors", icon: "🌲", label: "طبيعة وتلال" },
    { id: "seasonal", icon: "🎄", label: "أسواق الكريسماس (موسمية)" },
  ],
  // The planner's experience (the Danube cruise), then the guide-only ones. Széchenyi Baths is a planner place under "أهم الأماكن".
  experiences: [...BUDAPEST_PLACES.experiences, ...BUDAPEST_GUIDE_EXPERIENCES],

  saveMoneyTips: [
    { id: "day-tickets", icon: "🎫", title: "تذكرة 24 أو 72 ساعة إذا بتتنقل كثير", tip: "تذكرة 24 ساعة 2,750 فورنت و72 ساعة 5,750، مقابل 500 للركبة الوحدة — من 6 ركبات باليوم بتصير أوفر.", sourceUrl: "https://bkk.hu/en/tickets-and-passes/prices/" },
    { id: "buy-before", icon: "🎟️", title: "اشترِ التذكرة قبل ما تركب", tip: "من سواق الباص التذكرة 700 فورنت (كاش بالمبلغ الدقيق)، من المكنة أو التطبيق 500.", sourceUrl: "https://bkk.hu/en/tickets-and-passes/prices/" },
    { id: "block-of-10", icon: "🔟", title: "رزمة 10 تذاكر", tip: "10 تذاكر بـ4,500 فورنت، يعني 450 للتذكرة بدل 500.", sourceUrl: "https://bkk.hu/en/tickets-and-passes/prices/" },
    { id: "airport-bus", icon: "✈️", title: "من المطار بالباص 100E", tip: "تذكرة 100E بـ2,500 فورنت، والتاكسي بتبلّش تعرفته الأساسية بـ2,100 فورنت قبل العداد.", sourceUrl: "https://bkk.hu/en/travel-information/airport-express/" },
    { id: "over-65-free", icon: "👵", title: "فوق 65 سنة؟ الباص 100E ببلاش", tip: "حسب BKK، أي شخص فوق 65 من أي دولة بيركب Airport Express ببلاش (مع هوية).", sourceUrl: "https://bkk.hu/en/travel-information/airport-express/" },
    { id: "bath-weekday", icon: "♨️", title: "الحمّامات أرخص بنص الأسبوع", tip: "Széchenyi: 13,200 فورنت الإثنين–الخميس مقابل 14,800 الجمعة والويكند. Rudas: 12,000 مقابل 15,000.", sourceUrl: "https://www.szechenyifurdo.hu/arak-2026" },
    { id: "bath-morning", icon: "🌅", title: "Széchenyi الصبح بدري", tip: "تذكرة «Good morning» للدخول قبل 9:00: 10,500 فورنت بنص الأسبوع و11,800 بالويكند.", sourceUrl: "https://www.szechenyifurdo.hu/arak-2026" },
    { id: "service-charge", icon: "🧾", title: "انتبه لرسوم الخدمة", tip: "بمطاعم ومقاهي كثير بتنضاف رسوم خدمة على الفاتورة، مثلًا 15% بـMazel Tov وGerbeaud. اقرأ الفاتورة قبل ما تضيف بقشيش.", sourceUrl: "https://mazeltov.hu/en/etlap" },
    { id: "pay-in-huf", icon: "💳", title: "ادفع بالفورنت", tip: "إذا مكنة البطاقة أو الصراف عرض عليك تدفع بعملة بلدك، اختار الفورنت (HUF) — التحويل بعملتك غالبًا أغلى." },
  ],

  touristMistakes: [
    { id: "no-ticket", title: "تركب بدون تذكرة مختومة", explanation: "الغرامة 12,000 فورنت إذا دفعتها فورًا (كاش بالفورنت بس)، و25,000 إذا دفعتها بعدين." },
    { id: "metro-line", title: "تقطع خط المكنات بالمترو قبل ما تختم", explanation: "صف مكنات الختم على مدخل المترو هو حد المنصة: إذا قطعته بدون تذكرة مختومة ممكن تنغرّم حتى قبل ما تركب." },
    { id: "metro-return", title: "تستعمل نفس التذكرة للرجعة", explanation: "تذكرة المترو صالحة 80 دقيقة لرحلة وحدة مع تبديل بين خطوط المترو، بس مش للرجعة بالاتجاه المعاكس ولا إذا طلعت من المترو." },
    { id: "airport-ticket", title: "تفكر التذكرة العادية بتمشي على 100E", explanation: "باص المطار 100E إله تذكرة خاصة (2,500 فورنت)؛ التذكرة العادية مش صالحة عليه." },
    { id: "no-change", title: "تشتري تذكرة من السواق بورقة كبيرة", explanation: "سواق الباص ما معه فراطة: جهّز 700 فورنت بالمبلغ الدقيق، أو اشترِ قبل من المكنة أو التطبيق." },
    { id: "street-taxi", title: "تركب تاكسي مش مرخّص", explanation: "التاكسي المرخّص أصفر بلوحة صفرا وعليه جدول الأسعار الرسمي؛ اطلبه بتطبيق أو تلفون." },
    { id: "gellert-closed", title: "تخطط لحمّام Gellért", explanation: "حمّام Gellért مسكّر من 1 أكتوبر 2025. إعادة الفتح مخطط إلها سنة 2028، بس هاد مش موعد مؤكد. بدائله: Széchenyi أو Rudas." },
    { id: "baths-dec-8", title: "تروح على الحمّامات يوم 8 ديسمبر بعد الظهر", explanation: "يوم 8 ديسمبر 2026 حمّامات Széchenyi وRudas بتسكّر 16:00. وبالعادة الشباك بيسكّر قبل الإغلاق بساعة، والطلوع من الأحواض قبله بـ20 دقيقة. وما حدا تحت 14 سنة بيدخل." },
    { id: "szechenyi-holidays", title: "تتوقع Széchenyi يفتح 7:00 بالأعياد", explanation: "من 21 ديسمبر لـ3 يناير بيفتح 8:00، و25–26 ديسمبر و1 يناير من 10:00 (ويسكّر 20:00 يوم 25 ديسمبر و1 يناير). شيك تقويمه الرسمي قبل ما تروح." },
    { id: "monday-museums", title: "تخطط للمتاحف يوم الإثنين", explanation: "المتحف الوطني ومتحف الفنون الجميلة ومتحف الإثنوغرافيا والمعرض الوطني مسكّرين الإثنين، وكمان بيت الموسيقى. وتنتبه: إغلاق شباك التذاكر غير آخر دخول." },
    { id: "rudas-days", title: "تروح على الحمّام التركي بـRudas بوقت مش مناسب", explanation: "الحمّام التركي مش دايمًا مختلط: الإثنين والخميس والجمعة للرجال بس لحد 10:45 وبعدين مختلط من 11:00؛ الثلاثاء للنساء بس؛ الأربعاء للرجال بس؛ السبت والأحد مختلط. والحمّام كله ممنوع تحت 14 سنة. الجدول الرسمي: rudasfurdo.hu/en/opening-hours" },
  ],

  checklist: [
    { id: "passport", label: "جواز سفر ساري" },
    { id: "visa", label: "تأشيرة شنغن إذا جنسيتك بتحتاجها (شيك عند سفارة هنغاريا)" },
    { id: "ees", label: "نظام EES: بصمات وصورة على حدود شنغن الخارجية أول دخول" },
    { id: "etias", label: "ETIAS (لجنسيات معفية من التأشيرة): الاتحاد الأوروبي حدّد بدايته آخر 2026 بدون تاريخ مؤكد — شيك travel-europe.europa.eu قبل السفر" },
    { id: "insurance", label: "تأمين سفر صحي" },
    { id: "budapestgo-app", label: "نزّل تطبيق BudapestGO للتذاكر والمواصلات" },
    { id: "currency", label: "فورنت هنغاري (HUF) أو بطاقة" },
    { id: "emergency", label: "رقم الطوارئ الأوروبي: 112" },
    { id: "swimwear", label: "لبس سباحة وشبشب إذا ناوي على الحمّامات الحرارية" },
    { id: "book-shows", label: "احجز الحفلات (Müpa، الأوبرا) مسبقًا" },
  ],

  hotels: BUDAPEST_GUIDE_HOTELS,
  casinos: BUDAPEST_GUIDE_CASINOS,
};
