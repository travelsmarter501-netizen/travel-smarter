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
 * Sources for every fact are listed in docs/budapest/SOURCES.md (read 2026-11-29 to 2026-12-06). Photos: Wikimedia Commons, licence read
 * from the Commons API and each photo looked at; local copies in /public/images-budapest/guide. A hotel without a licensed photo keeps the
 * plain tile. Guide pages are Arabic only, like Barcelona's and Prague's.
 */

const CHECKED = "2026-11-29";
/** Guide-only additions from the owner's research document (30 Nov 2026); each page re-read on 2026-11-30 unless SOURCES.md says otherwise. */
const CHECKED_30 = "2026-11-30";
/** Batch B of the Budapest review (2026-12-06): pages read that day; listed in docs/budapest/SOURCES.md. */
const CHECKED_06 = "2026-12-06";
const CHECKED_09 = "2026-12-09";
/** Places added from the owner's Wanderlog screenshots (2026-12-12): only the names came from there; every fact below was read on the place's
 *  own site, or on Google Maps where the site publishes no hours, and the Michelin stars on guide.michelin.com (Hungary 2026 list). */
const CHECKED_12 = "2026-12-12";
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

/** A Flickr photo's credit (photo page read for the licence and author; the file is a resized copy of the photo). */
function flickr(pageUrl: string, author: string, license: string, licenseUrl: string) {
  return { imageSource: "Flickr", imageAuthor: author, imageSourceUrl: pageUrl, imageLicense: license, imageLicenseUrl: licenseUrl };
}

const CC_BY_SA_4 = "https://creativecommons.org/licenses/by-sa/4.0";
const CC_BY_SA_3 = "https://creativecommons.org/licenses/by-sa/3.0";
const CC_BY_SA_2 = "https://creativecommons.org/licenses/by-sa/2.0";
const CC0 = "https://creativecommons.org/publicdomain/zero/1.0/";
const CC_BY_2 = "https://creativecommons.org/licenses/by/2.0";
// Hotel price tiers (2026-12-06, the Prague guide's wording): a tier, never a number; a hostel says a bed and a private room are priced apart.
const PRICE_LUXURY = "فاخر — السعر بيتغيّر حسب التاريخ ونوع الغرفة؛ شوف السعر الحالي بالموقع الرسمي وقت الحجز";
const PRICE_MID = "متوسط — السعر بيتغيّر حسب التاريخ ونوع الغرفة؛ شوف السعر الحالي بالموقع الرسمي وقت الحجز";
const PRICE_BUDGET_HOTEL = "اقتصادي — فندق بغرف خاصة؛ السعر بيتغيّر حسب التاريخ ونوع الغرفة؛ شوف السعر الحالي بالموقع الرسمي وقت الحجز";
const PRICE_HOSTEL = "اقتصادي — سعر السرير بغرفة مشتركة غير سعر الغرفة الخاصة، والاتنين بيتغيّروا حسب التاريخ؛ شوف السعر الحالي بالموقع الرسمي وقت الحجز";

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
    description: "أشهر بار من بارات الأطلال (ruin bars) ببودابست: بيت قديم مليان أثاث وديكورات مش متشابهة، فيه بار وموسيقى وأكل.",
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
    description: "مجمّع كبير من بارات الأطلال بالحي السابع، فيه بارات وقاعات رقص بموسيقى مختلفة كل ليلة.",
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
    image: "/images-budapest/guide/night-bjc.jpg",
    ...commons("KollektívBudapestJazzClub.jpg", "Szucsantalmor", "CC BY-SA 4.0", CC_BY_SA_4),
    description: "نادي جاز بحفلات حية أغلب الليالي، بتبلّش الساعة 20:00 حسب البرنامج، وبعد 22:00 أمسيات عزف مفتوح.",
    officialUrl: "https://www.bjc.hu/en/",
    entryPriceText: "الحفلات بتذاكر حسب الحفل · أمسيات العزف المفتوح ببلاش، بس الخميس–السبت في حد أدنى للطلب: 5,000 فورنت للشخص بالشرفة و4,000 بالجوانب",
    tags: ["jazz", "live-music"],
    hoursText: "الإثنين 16:00–00:00 · الثلاثاء–الخميس 11:30–01:00 · الجمعة 11:30–02:00 · السبت 16:00–02:00 · الأحد بيختلف",
    sourceUrl: "https://www.bjc.hu/contact-tickets/",
    hoursSource: "bjc.hu (official)",
    verified: CHECKED_06,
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
    // 2026-12-06 (owner): the terrace at sunset with the basilica, "#ARIA HOTEL BUDAPEST" on the rail, from the bar's site; screenshot only
    // (enlarged 2x, lightly cleaned). No licence.
    image: "/images-budapest/guide/night-high-note-skybar.jpg",
    imageSource: "highnoteskybar.hu",
    imageAuthor: "High Note SkyBar",
    imageSourceUrl: "https://highnoteskybar.hu/en/",
    imageLicense: "© all rights reserved",
    categoryId: "views",
    area: "Lipótváros",
    address: "Hercegprímás u. 5, 1051 Budapest",
    description: "بار على سطح فندق Aria بإطلالة على المدينة، قريب من كاتدرائية St. Stephen. مفتوح كل السنة حسب موقعهم.",
    officialUrl: "https://highnoteskybar.hu/en/",
    entryPriceText: "الدخول للداخل والتراس ببلاش؛ مناطق البانوراما الخاصة بحجز وحد أدنى للطلب",
    tags: ["views", "rooftop"],
    hoursText: "الإثنين–الخميس 16:00–00:00 · الجمعة–الأحد 14:00–00:00",
    sourceUrl: "https://highnoteskybar.hu/en/",
    hoursSource: "highnoteskybar.hu (official)",
    verified: CHECKED_06,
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
  // 2026-12-06 (Budapest review, batch B): guide-only additions, each from its own official site (read 2026-12-06); never in the planner.
  venue({
    id: "koleves-kert",
    image: "/images-budapest/guide/night-koleves.jpg",
    ...commons("Kőleves kert.jpg", "Elekes Andor", "CC BY-SA 4.0", CC_BY_SA_4),
    name: "Kőleves Kert",
    categoryId: "ruin-bars",
    area: "Erzsébetváros (Kazinczy utca)",
    address: "Kazinczy u. 37–41, 1075 Budapest",
    description: "حديقة بار مكشوفة بالحي السابع بين البيوت القديمة، تبع مطعم Kőleves. موسمية بس: من آخر أبريل لأول أكتوبر، وبالشتا مسكّرة.",
    officialUrl: "https://kolevesvendeglo.hu/garden/",
    tags: ["ruin-bar", "courtyard"],
    hoursText: "موسمية: من آخر أبريل لأول أكتوبر · مسكّرة بالشتا (موقعهم بيكتب «مسكّر» لكل الأيام بديسمبر)",
    sourceUrl: "https://kolevesvendeglo.hu/garden/",
    hoursSource: "kolevesvendeglo.hu (official)",
    verified: CHECKED_06,
  }),
  venue({
    id: "opus-jazz-club",
    image: "/images-budapest/guide/night-opus.jpg",
    ...commons("Mátyásstrasse 8, 2024 Ferencváros.jpg", "Globetrotter19", "CC BY-SA 4.0", CC_BY_SA_4),
    name: "Opus Jazz Club (Budapest Music Center)",
    categoryId: "live-music",
    area: "Ferencváros (Mátyás utca)",
    address: "Mátyás u. 8, 1093 Budapest",
    description: "نادي جاز ومطعم جوّا مبنى Budapest Music Center، بحفلات حية حسب البرنامج.",
    officialUrl: "https://opusjazzclub.hu/",
    entryPriceText: "التذاكر حسب الحفل",
    tags: ["jazz", "live-music"],
    hoursText: "الإثنين–الثلاثاء 11:00–16:00 · الأربعاء–الجمعة 11:00–23:00 · السبت 18:00–23:00 · الأحد مسكّر",
    sourceUrl: "https://opusjazzclub.hu/rolunk",
    hoursSource: "opusjazzclub.hu (official)",
    verified: CHECKED_06,
  }),
  venue({
    id: "st-andrea-skybar",
    image: "/images-budapest/guide/night-st-andrea.jpg",
    ...commons("Váci Straße 1-3, NW, St. Andrea Skybar, 2021 Belváros-Lipótváros.jpg", "Globetrotter19", "CC BY-SA 3.0", CC_BY_SA_3),
    name: "St. Andrea Wine & Skybar",
    categoryId: "views",
    area: "Belváros (ساحة Vörösmarty)",
    address: "Deák Ferenc u. 5, 1052 Budapest",
    description: "بار نبيذ على سطح عمارة بساحة Vörösmarty، بإطلالة على وسط المدينة. اللبس عادي.",
    officialUrl: "https://standreaskybar.hu/",
    entryPriceText: "بدون رسم دخول منشور؛ للمجموعات من 8 وفوق حد أدنى للطلب",
    tags: ["views", "wine bar"],
    hoursText: "يوميًا 15:00–24:00 · آخر دخول 23:00",
    sourceUrl: "https://standreaskybar.hu/",
    hoursSource: "standreaskybar.hu (official)",
    verified: CHECKED_06,
  }),
  venue({
    id: "leo-rooftop",
    image: "/images-budapest/guide/night-leo.jpg",
    ...commons("Hotel Clark Budapest 20180309 160941.jpg", "Vauia Rex", "CC0", CC0),
    name: "Leo Rooftop (Hotel Clark)",
    categoryId: "views",
    area: "Víziváros (Clark Ádám tér)",
    address: "Clark Ádám tér 1, 1013 Budapest",
    description: "بار على سطح فندق Clark بضفة Buda، قدّام جسر السلاسل. الحجز لساعتين. الصورة للفندق من برّا.",
    officialUrl: "https://leobudapest.hu/en/leo-rooftop-budapest",
    tags: ["views", "rooftop"],
    // No hours: the official pages publish none (read 2026-12-06).
    sourceUrl: "https://leobudapest.hu/en/leo-rooftop-budapest",
    hoursSource: "leobudapest.hu (official)",
    verified: CHECKED_06,
  }),
  venue({
    id: "doboz",
    name: "Doboz",
    categoryId: "clubs",
    area: "Erzsébetváros (Klauzál utca)",
    address: "Klauzál u. 10, 1072 Budapest",
    image: "/images-budapest/guide/night-doboz.jpg",
    ...flickr("https://www.flickr.com/photos/jmilles/6601415749/", "James G. Milles", "CC BY 2.0", CC_BY_2),
    description: "نادي ليلي بالحي السابع فيه حديقة؛ بالشتا الحديقة مسقوفة ومدفّاة.",
    officialUrl: "https://doboz.co.hu/",
    ageRequirement: "18+ بس",
    tags: ["club"],
    hoursText: "الأربعاء–السبت 18:00–06:00 (لصبح اليوم التالي)",
    sourceUrl: "https://doboz.co.hu/gyakori-kerdesek/",
    hoursSource: "doboz.co.hu (official FAQ)",
    verified: CHECKED_06,
  }),
  venue({
    id: "morrisons-2",
    name: "Morrison's 2",
    categoryId: "clubs",
    area: "Lipótváros (Szent István körút، جنب جسر Margit)",
    address: "Szent István krt. 11, 1055 Budapest",
    image: "/images-budapest/guide/night-morrisons-2.jpg",
    ...commons("Morrison's 2.jpg", "Elekes Andor", "CC BY-SA 4.0", CC_BY_SA_4),
    description: "نادي كبير فيه 4 حلبات رقص (ديسكو وتكنو)، كاريوكي، وحديقة مدفّاة طول السنة.",
    entryPriceText: "الدخول مجاني قبل 21:00 (إلا الخميس) · مجاني طول الليل لمن عمره فوق 30",
    officialUrl: "https://morrisons2.hu/en/",
    tags: ["club"],
    hoursText: "الإثنين–السبت 18:00–05:00 (لصبح اليوم التالي) · مسكّر الأحد",
    sourceUrl: "https://morrisons2.hu/",
    hoursSource: "morrisons2.hu (official)",
    verified: CHECKED_12,
  }),
];

// ── Guide-only: attractions (owner research 2026-11-30; each page re-read 2026-11-30) ─────────────────────────────────────────
// The Museum of Ethnography (2026-12-02) and the Dohány Street Synagogue (2026-12-03, up to 10 days) moved to the planner (same ids, texts and photos). Memento Park is also PROPOSED for the planner (docs/budapest/long-trips-8-10.md, not approved). If the
// planner adds them, it must use these ids and these entries are removed (the data check fails while both exist), so nothing is duplicated.
type GuideAttractionInput = Omit<Attraction, "mapsUrl" | "appleMapsUrl" | "lastVerified"> & { mapsQuery: string };
function guideAttraction(a: GuideAttractionInput): Attraction {
  const { mapsQuery, ...rest } = a;
  return { ...rest, ...maps(mapsQuery), lastVerified: CHECKED_30 };
}
export const BUDAPEST_GUIDE_ATTRACTIONS: Attraction[] = [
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
    priceText: "3,000 فورنت (بالغ) · طالب 1,800 · تحت 14 سنة 1,200 · تحت 6 ببلاش",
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
    priceText: "اتجاه واحد 3,000 فورنت · ذهاب وإياب 4,000 (بالغ) · طفل 3–14: 1,000 / 1,500 · طالب 15–25: 1,500 / 2,500",
    priceVaries: false,
    ageRequirement: "تحت 10 سنين مع بالغ",
    bookingRequired: false,
    hours: statedHours("نوفمبر وديسمبر ويناير 10:00–15:30 · صيانة يوم الإثنين بالأسابيع الزوجية · مسكّر 24 ديسمبر 2026 · كله حسب الطقس", "https://www.bkv.hu/en/content/chairlift_information", "bkv.hu (official)", CHECKED_30),
    officialUrl: "https://www.bkv.hu/en/content/chairlift_information",
    lastVerified: CHECKED_30,
    ...maps("Zugligeti Libegő"),
  },
  // 2026-12-06 (Budapest review, batch B): guide-only, each from its own official site (read 2026-12-06); never in the planner.
  // Baths (Széchenyi is a planner place; Gellért is closed; Király is closed "for an indefinite period" per kiralyfurdo.hu, so not listed).
  {
    id: "lukacs-baths",
    image: "/images-budapest/guide/exp-lukacs.jpg",
    ...commons("Lukacs-Furdo.jpg", "Vadaro", "CC BY-SA 3.0", CC_BY_SA_3),
    name: "Lukács Baths (Lukács Gyógyfürdő)",
    categoryId: "baths",
    tags: ["thermal", "local"],
    description: "حمّام حراري بضفة Buda قريب من جسر Margaret، أهدى وأقل سياح من Széchenyi. الشباك بيسكّر قبل الإغلاق بساعة، والطلوع من الأحواض قبله بـ20 دقيقة. من 18 ديسمبر 2026 لـ6 يناير 2027 بساعات وأسعار نهاية الأسبوع.",
    area: "Felhévíz (ضفة Buda)",
    address: "Frankel Leó út 25–29, 1023 Budapest",
    priceText: "7,000 فورنت (الإثنين–الخميس) · 8,000 (الجمعة–الأحد والأعياد) · كبار السن والطلاب 3,800 / 4,900",
    priceVaries: false,
    bookingRequired: false,
    hours: statedHours("الإثنين 7:00–19:00 · الثلاثاء 7:00–22:00 · الأربعاء–الأحد 7:00–19:00 · 8 ديسمبر 2026 لحد 16:00 · 24 ديسمبر 7:00–13:00 · 25–26 ديسمبر 10:00–19:00 · 31 ديسمبر 7:00–18:00 · 1 يناير 8:00–20:00", "https://www.lukacsfurdo.hu/en/opening-hours", "lukacsfurdo.hu (official opening hours)", CHECKED_06),
    officialUrl: "https://www.lukacsfurdo.hu/en",
    bookingUrl: "https://tickets.lukacsfurdo.hu/",
    lastVerified: CHECKED_06,
    ...maps("Lukács Gyógyfürdő Frankel Leó út 25"),
  },
  {
    id: "veli-bej-baths",
    image: "/images-budapest/guide/exp-veli-bej.jpg",
    ...commons("Budapest, Veli Bej fürdő.jpg", "Christo", "CC BY-SA 4.0", CC_BY_SA_4),
    name: "Veli Bej Baths (Veli Bej Fürdő)",
    categoryId: "baths",
    tags: ["thermal", "historic"],
    description: "حمّام عثماني صغير من القرن الـ16 بقبب حجرية، بضفة Buda. التذكرة لفترة وحدة (3 ساعات)، بتنشرى من الشباك بس (ما في بيع أونلاين)، وممنوع تحت 14 سنة. مسكّر 24 و25 ديسمبر 2026، و1 يناير 2027 بس بعد الظهر.",
    ageRequirement: "14 سنة وفوق",
    area: "Felhévíz (ضفة Buda)",
    address: "Árpád fejedelem útja 7, 1023 Budapest",
    priceText: "5,700 فورنت (فترة الصبح، الأربعاء–الجمعة) · 6,700 (بعد الظهر، الإثنين–الخميس) · 7,200 (الجمعة بعد الظهر والسبت والأحد) — لحد 22 ديسمبر 2026؛ من 26 ديسمبر 2026 لـ15 مارس 2027: ‏7,200 لكل فترة",
    priceVaries: false,
    bookingRequired: false,
    hours: statedHours("الإثنين–الثلاثاء 15:00–21:00 · الأربعاء–الأحد 6:00–12:00 و15:00–21:00 · مسكّر 24–25 ديسمبر 2026 · 1 يناير 2027 بس 15:00–21:00", "https://www.irgalmasrend.hu/hu/velibej/sprachen/en/openinghours", "Veli Bej (official, irgalmasrend.hu)", CHECKED_06),
    officialUrl: "https://www.irgalmasrend.hu/hu/velibej/sprachen/en/openinghours",
    lastVerified: CHECKED_06,
    ...maps("Veli Bej Fürdő Árpád fejedelem útja 7"),
  },
  {
    id: "dandar-baths",
    image: "/images-budapest/guide/exp-dandar.jpg",
    ...commons("Dandár Bath (1930). Entrance. - Vaskapu Street, Budapest.JPG", "Globetrotter19", "CC BY-SA 3.0", CC_BY_SA_3),
    name: "Dandár Baths (Dandár Gyógyfürdő)",
    categoryId: "baths",
    tags: ["thermal", "local"],
    description: "حمّام حراري صغير ومحلي بحي Ferencváros، أرخص حمّامات المدينة الحرارية، بمسبح خارجي. الشباك بيسكّر قبل الإغلاق بساعة.",
    area: "Ferencváros",
    address: "Dandár u. 5–7, 1095 Budapest",
    priceText: "الأحواض الحرارية 3,500 فورنت (أيام الأسبوع) · 4,000 (الويكند والأعياد) · مع الساونا والمسبح الخارجي 4,500 / 5,000",
    priceVaries: false,
    bookingRequired: false,
    hours: statedHours("الإثنين–الأربعاء والجمعة–الأحد 9:00–19:00 · الخميس 9:00–22:00 · 8 ديسمبر 2026 لحد 16:00", "https://www.dandarfurdo.hu/en", "dandarfurdo.hu (official)", CHECKED_06),
    officialUrl: "https://www.dandarfurdo.hu/en",
    bookingUrl: "https://tickets.dandarfurdo.hu/",
    lastVerified: CHECKED_06,
    ...maps("Dandár Gyógyfürdő"),
  },
  // Shows (Müpa above). The opera's performances are separate from the planner's OperaTour (a guided visit, not a show).
  {
    id: "opera-performances",
    ...attractionPhoto("opera-house-tour"),
    name: "عروض الأوبرا والباليه (Hungarian State Opera)",
    categoryId: "shows",
    tags: ["opera", "ballet"],
    description: "عروض أوبرا وباليه بدار الأوبرا على شارع Andrássy. هاد غير جولة OperaTour: العرض إله تذكرته الخاصة. قبل العروض المسائية بساعتين في تذاكر وقوف رخيصة بعدد محدود (اتنين للشخص).",
    area: "Terézváros (Andrássy út)",
    priceText: "السعر حسب العرض والطلب — شوف الموقع الرسمي · خصم 50% للطلاب على مقاعد الطابق التالت بالنص",
    priceVaries: true,
    bookingRequired: true,
    officialUrl: "https://www.opera.hu/en/",
    lastVerified: CHECKED_06,
    ...maps("Hungarian State Opera Andrássy út 22"),
  },
  {
    id: "liszt-academy-concerts",
    image: "/images-budapest/guide/exp-liszt-academy.jpg",
    ...commons("Budapest - Zeneakadémia Liszt Ferenc Zeneművészeti Egyetem (2).jpg", "Fred Romero from Paris, France", "CC BY 2.0", CC_BY_2),
    name: "Liszt Academy (Zeneakadémia) — حفلات",
    categoryId: "shows",
    tags: ["concerts", "classical"],
    description: "قاعة الحفلات التاريخية لأكاديمية Liszt للموسيقى، بمبنى Art Nouveau. حفلات كلاسيكية أغلب الأسبوع. شباك التذاكر: الإثنين–الجمعة 14:00–18:00، ومسكّر 24–27 ديسمبر.",
    area: "Terézváros (Liszt Ferenc tér)",
    address: "Liszt Ferenc tér 8, 1061 Budapest",
    priceText: "السعر حسب الحفل — شوف الموقع الرسمي · تذكرة طالب 900 فورنت لحفلات الأكاديمية",
    priceVaries: true,
    bookingRequired: true,
    officialUrl: "https://concert.lisztacademy.hu/en",
    lastVerified: CHECKED_06,
    ...maps("Liszt Academy Liszt Ferenc tér 8"),
  },
  {
    id: "budapest-operetta-theatre",
    image: "/images-budapest/guide/exp-operett.jpg",
    ...commons("Budapest - Budapesti Operettszínház (38418193271).jpg", "Fred Romero from Paris, France", "CC BY 2.0", CC_BY_2),
    name: "Budapest Operetta Theatre (Operettszínház)",
    categoryId: "shows",
    tags: ["music", "historic"],
    description: "مسرح الأوبريت والمسرحيات الموسيقية بشارع Nagymező. العروض بالهنغاري بأغلبها؛ التذكرة بتوصلك بالإيميل وبتفرجيها عالتلفون.",
    area: "Terézváros (Nagymező utca)",
    address: "Nagymező u. 17, 1065 Budapest",
    priceText: "السعر حسب العرض — شوف الموقع الرسمي",
    priceVaries: true,
    bookingRequired: true,
    officialUrl: "https://www.operett.hu/en",
    bookingUrl: "https://operett.jegy.hu/",
    lastVerified: CHECKED_06,
    ...maps("Budapesti Operettszínház Nagymező utca 17"),
  },
  {
    id: "hungarian-state-folk-ensemble",
    image: "/images-budapest/guide/exp-heritage-house.jpg",
    ...commons("Budai Vigadó Front 0001.jpg", "Akela3", "CC BY-SA 3.0", CC_BY_SA_3),
    name: "Hungarian State Folk Ensemble (بيت التراث الهنغاري)",
    categoryId: "shows",
    tags: ["tradition", "music"],
    description: "عروض رقص وموسيقى شعبية هنغارية لفرقة الدولة الشعبية، بمبنى Budai Vigadó على ضفة Buda؛ بعض العروض بقاعات تانية (مثلًا Müpa)، فشيك مكان كل عرض. شباك التذاكر: الثلاثاء–الأحد 10:00–18:00.",
    area: "Víziváros (Corvin tér)",
    address: "Corvin tér 8, 1011 Budapest",
    priceText: "السعر حسب العرض — شوف الموقع الرسمي",
    priceVaries: true,
    bookingRequired: true,
    officialUrl: "https://hagyomanyokhaza.hu/en",
    lastVerified: CHECKED_06,
    ...maps("Hagyományok Háza Corvin tér 8"),
  },
  // River (the planner's Danube cruise is listed from the planner data).
  {
    id: "bkv-city-centre-cruise",
    image: "/images-budapest/guide/exp-bkv-boat.jpg",
    ...commons("Budapest, BKV hajó.jpg", "Christo", "CC BY-SA 4.0", CC_BY_SA_4),
    name: "BKV City Centre Cruise",
    categoryId: "river",
    tags: ["river", "views"],
    description: "رحلة نهرية ساعة بقارب شركة المواصلات العامة BKV، دايرية من ساحة Kossuth: جزيرة Margaret، ساحة Batthyány، Várkert Bazár، ساحة Petőfi. بتطلع وبتنزل على المحطات. بسبب انخفاض مستوى الدانوب القارب مؤقتًا ما بيوقف عند جزيرة Margaret وساحة Petőfi. التذاكر العادية للمواصلات مش صالحة عليها.",
    area: "الدانوب (من ساحة Kossuth)",
    priceText: "السعر على موقع BKV",
    priceVaries: true,
    bookingRequired: false,
    hours: statedHours("جدول الشتا من 1 نوفمبر 2026 منشور كصورة على موقع BKV؛ شيكه قبل ما تروح", "https://www.bkv.hu/en/content/riverboat-service", "bkv.hu (official)", CHECKED_06),
    officialUrl: "https://www.bkv.hu/en/content/riverboat-service",
    bookingUrl: "https://www.bkvhajo.jegy.eu/",
    lastVerified: CHECKED_06,
    ...maps("Kossuth Lajos tér hajóállomás"),
  },
  // Outdoors (the chairlift above).
  {
    id: "pal-volgyi-cave",
    image: "/images-budapest/guide/exp-pal-volgyi.jpg",
    ...commons("Pál-völgyi-barlang, 38.jpg", "Christo", "CC BY-SA 4.0", CC_BY_SA_4),
    name: "Pál-völgyi Cave (Pál-völgyi-barlang)",
    categoryId: "outdoors",
    tags: ["nature", "unique"],
    description: "مغارة كلسية بتلال Buda، جولة مع دليل حوالي ساعة و500 متر، فيها درج وممرات ضيقة. الحرارة جوّا 11 درجة. الجولات بالهنغاري ومع تطبيق صوتي بالإنجليزي. مش مناسبة لصعوبات الحركة. اشترِ التذكرة قبل الجولة بـ10 دقايق على الأقل.",
    ageRequirement: "ممنوع تحت 5 سنين وتحت طول 115 سم",
    area: "Pálvölgy (تلال Buda)",
    address: "Szépvölgyi út 162, 1025 Budapest",
    priceText: "3,900 فورنت · مخفّض 2,800 · مع مغارة Szemlő-hegyi 5,900 / 4,700",
    priceVaries: false,
    bookingRequired: false,
    hours: statedHours("الثلاثاء–الأحد 10:00–16:00 (جولة كل ساعة) · مسكّر الإثنين إلا بالأعياد · مسكّر 24–26 و31 ديسمبر و1 يناير", "https://www.dunaipoly.hu/en/places/interpretation-sites/pal-volgyi-cave", "dunaipoly.hu (Duna-Ipoly National Park, official)", CHECKED_06),
    officialUrl: "https://www.dunaipoly.hu/en/places/interpretation-sites/pal-volgyi-cave",
    lastVerified: CHECKED_06,
    ...maps("Pál-völgyi-barlang Szépvölgyi út 162"),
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
type GuideFoodInput = Omit<FoodPlace, "mapsUrl" | "appleMapsUrl" | "lastVerified"> & { mapsQuery: string; verified?: string };
function guideFood(p: GuideFoodInput): FoodPlace {
  const { mapsQuery, verified = CHECKED_30, ...rest } = p;
  return { ...rest, ...maps(mapsQuery), lastVerified: verified };
}
export const BUDAPEST_GUIDE_FOOD_PLACES: FoodPlace[] = [
  // 2026-12-06 (owner): the front with the name, from the restaurant's site; no licence.
  guideFood({ id: "rosenstein", name: "Rosenstein", image: "/images-budapest/guide/food-rosenstein.jpg", imageSource: "rosenstein.hu", imageAuthor: "Rosenstein", imageSourceUrl: "https://rosenstein.hu/", imageLicense: "© all rights reserved", categoryId: "local", area: "Józsefváros (جنب محطة Keleti)", address: "Mosonyi u. 3, 1087 Budapest", why: "مطبخ مجري ويهودي محلي بوجبة جلوس. إرسال طلب الحجز مش تأكيد لحد ما المطعم يرد. المطبخ اليهودي مش إثبات كوشير أو حلال.", officialUrl: "https://rosenstein.hu/en/", dietaryTags: ["meat"], hours: fixedHours(week([MON_SAT, "12:00", "23:00"]), "https://rosenstein.hu/en/", "rosenstein.hu (official)"), mapsQuery: "Rosenstein Mosonyi utca 3" }),
  guideFood({ id: "retro-langos", image: "/images-budapest/guide/food-retro-langos.jpg", ...commons("Retró Lángos - 2015.05.13.JPG", "Derzsi Elekes Andor", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"), name: "Retro Lángos (Bajcsy-Zsilinszky út)", categoryId: "local", area: "Terézváros (جنب الكاتدرائية)", address: "Bajcsy-Zsilinszky út 25, 1065 Budapest", why: "Lángos (عجينة مقلية) أكلة شارع محلية سريعة. فرع تاني: Vécsey u. 3 جنب البرلمان، بنفس الساعات. مسكّر 24–26 ديسمبر. الحشوات والمكونات بتختلف، فاسأل.", officialUrl: "https://retrolangos.hu/en/", dietaryTags: ["pork-maybe", "vegetarian"], hours: statedHours("يوميًا 11:00–22:00 · مسكّر 24–26 ديسمبر", "https://retrolangos.hu/en/faq/", "retrolangos.hu (official contact + FAQ)", CHECKED_30), mapsQuery: "Retro Lángos Bajcsy-Zsilinszky út 25" }),
  guideFood({ id: "mazel-tov", image: "/images-budapest/guide/food-mazel-tov.jpg", ...commons("MazelTovFotoThalerTamas.jpg", "Thaler Tamas", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"), name: "Mazel Tov", categoryId: "restaurants", area: "Erzsébetváros (Akácfa utca)", address: "Akácfa u. 47, 1073 Budapest", why: "مطعم بطابع شرقي (حمص ومزّة) بالحي السابع، مش أكل مجري تقليدي. الحمص 3,200 فورنت، وبيتضاف 15% خدمة. المطبخ لحد 22:00 (الجمعة والسبت 22:30). الطعم الشرقي مش إثبات حلال أو كوشير.", officialUrl: "https://mazeltov.hu/en/", dietaryTags: ["meat", "vegetarian"], hours: fixedHours(week([MON_THU, "12:00", "23:00"], [FRI_SUN, "12:00", "24:00"]), "https://mazeltov.hu/en/etlap", "mazeltov.hu (official)"), mapsQuery: "Mazel Tov Akácfa utca 47" }),
  guideFood({ id: "espresso-embassy", image: "/images-budapest/guide/food-espresso-embassy.jpg", ...flickr("https://www.flickr.com/photos/bexwalton/28087851207/", "Bex.Walton", "CC BY 2.0", CC_BY_2), name: "Espresso Embassy", categoryId: "cafes", area: "Lipótváros (Arany János utca)", address: "Arany János u. 15, 1051 Budapest", why: "قهوة مختصة قريب من الكاتدرائية. بدون حجوزات.", officialUrl: "https://espressoembassy.hu/", dietaryTags: ["coffee"], hours: fixedHours(week([MON_FRI, "07:30", "17:00"], [SAT_SUN, "08:30", "17:00"]), "https://espressoembassy.hu/", "espressoembassy.hu (official)"), mapsQuery: "Espresso Embassy Arany János utca 15" }),
  // 2026-12-07 (owner's decision): the window with "Madal COFFEE CO." and the outside table, from specialty.hu's "Madal - Alkotmány" page;
  // phone screenshot only (enlarged 2x, lightly cleaned). No licence. Anchored high so the name stays in small crops.
  guideFood({ id: "madal-cafe-alkotmany", name: "Madal Cafe (Alkotmány utca)", image: "/images-budapest/guide/food-madal-cafe-alkotmany.jpg", imagePosition: "center 20%", imageSource: "specialty.hu", imageAuthor: "specialty.hu", imageSourceUrl: "https://specialty.hu/", imageLicense: "© all rights reserved", categoryId: "cafes", area: "Lipótváros (جنب البرلمان)", address: "Alkotmány u. 4, 1054 Budapest", why: "قهوة مختصة قريب من البرلمان. فروع تانية: Ferenciek tere 3 وHollán Ernő u. 3 بنفس الساعات.", officialUrl: "https://madalcafe.hu/", dietaryTags: ["coffee"], hours: fixedHours(week([MON_FRI, "07:30", "19:30"], [SAT_SUN, "08:30", "19:30"]), "https://madalcafe.hu/contact/", "madalcafe.hu (official, per the owner's research of 30 Nov)"), mapsQuery: "Madal Cafe Alkotmány utca 4" }),
  // 2026-12-12 (owner, from the Wanderlog lists): Michelin stars as listed in the Michelin Guide Hungary 2026 (guide.michelin.com, 10 Dec 2026).
  guideFood({ id: "borkonyha", name: "Borkonyha Winekitchen", image: "/images-budapest/guide/food-borkonyha.jpg", ...commons("Sas Straße 3, Borkonyha, 2021 Lipótváros.jpg", "Globetrotter19", "CC BY-SA 3.0", CC_BY_SA_3), categoryId: "restaurants", area: "Lipótváros (Sas utca، قريب من الكاتدرائية)", address: "Sas u. 3, 1051 Budapest", priceLevel: "$$", why: "مطعم بنجمة Michelin (دليل Michelin هنغاريا 2026): مطبخ هنغاري حديث مع لائحة نبيذ هنغاري كبيرة. احجز طاولة من موقعهم. الغدا بس الجمعة والسبت.", officialUrl: "https://borkonyha.hu/en/", dietaryTags: ["meat", "pork-maybe"], hours: statedHours("الإثنين–الخميس 18:00–24:00 · الجمعة–السبت 12:00–24:00 · مسكّر الأحد والأعياد الرسمية", "https://borkonyha.hu/", "borkonyha.hu (official)", CHECKED_12), mapsQuery: "Borkonyha Winekitchen Sas utca 3", verified: CHECKED_12 }),
  guideFood({ id: "cafe-kor", name: "Café Kör", image: "/images-budapest/guide/food-cafe-kor.jpg", imagePosition: "center 45%", ...commons("Sas Straße 17, Café, 2021 Lipótváros.jpg", "Globetrotter19", "CC BY-SA 3.0", CC_BY_SA_3), categoryId: "local", area: "Lipótváros (Sas utca، قريب من الكاتدرائية)", address: "Sas u. 17, 1051 Budapest", priceLevel: "$", why: "مطعم هنغاري تقليدي بسقف مقبّب، على بعد دقايق مشي من كاتدرائية St. Stephen. أكل بيتي بسعر متوسط. مسكّر الأحد.", dietaryTags: ["meat", "pork-maybe"], hours: statedHours("الإثنين–السبت 12:00–22:00 · مسكّر الأحد", "https://maps.google.com/maps?cid=8099983012573539692", "Google Maps (المطعم ما إله موقع بينشر الساعات)", CHECKED_12), mapsQuery: "Café Kör Sas utca 17", verified: CHECKED_12 }),
  // Photo: the square in front, cropped to the restaurant's front and its name (the full Commons file shows the whole square).
  guideFood({ id: "deryne", name: "Déryné", image: "/images-budapest/guide/food-deryne.jpg", ...commons("Szűz Mária-szobor és éttermek, 2017 Krisztinaváros.jpg", "Globetrotter19", "CC BY-SA 3.0", CC_BY_SA_3), categoryId: "restaurants", area: "Krisztinaváros (Krisztina tér، تحت تلة القلعة)", address: "Krisztina tér 3, 1013 Budapest", priceLevel: "$$", why: "بيسترو بجهة Buda تحت تلة القلعة، فيه مخبز وحلويات من صنع البيت، وبيفتح من الصبح: فطور وبرانش من 9:00 لآخر العصر. منيح قبل أو بعد طلعة القلعة. ليلة رأس السنة بنظام خاص بحد أدنى 70,000 فورنت للشخص.", officialUrl: "https://www.deryne.com/en", dietaryTags: ["meat", "dessert", "coffee"], hours: statedHours("الإثنين 8:00–23:00 · الثلاثاء–الخميس 8:00–23:30 · الجمعة 8:00–01:00 · السبت 9:00–01:00 · الأحد 9:00–23:00", "https://www.deryne.com/", "deryne.com (official)", CHECKED_12), mapsQuery: "Déryné Krisztina tér 3", verified: CHECKED_12 }),
  guideFood({ id: "budapest-baristas", name: "Budapest Baristas", image: "/images-budapest/guide/food-budapest-baristas.jpg", ...flickr("https://www.flickr.com/photos/bexwalton/42907578632/", "Bex.Walton", "CC BY 2.0", CC_BY_2), categoryId: "cafes", area: "Belváros (Múzeum körút، جنب المتحف الوطني)", address: "Múzeum krt. 15, 1053 Budapest", why: "قهوة مختصة مع فطور وبرانش، جنب المتحف الوطني الهنغاري. المطبخ لحد 16:00.", officialUrl: "https://www.budapestbaristas.hu/", dietaryTags: ["coffee", "vegetarian"], hours: statedHours("الإثنين–الجمعة 7:30–18:00 · السبت–الأحد 9:00–18:00 · مسكّر 24–26 ديسمبر", "https://maps.google.com/maps?cid=17883785705261390799", "Google Maps (موقع المقهى ما بيعرض الساعات)", CHECKED_12), mapsQuery: "Budapest Baristas Múzeum körút 15", verified: CHECKED_12 }),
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

const PALOMA: ShoppingArea = {
  id: "paloma-artspace",
  name: "Paloma Artspace",
  image: "/images-budapest/guide/shop-paloma.jpg",
  ...commons("Budapest Paloma Artspace (54188802986).jpg", "Jorge Franganillo", "CC BY 2.0", CC_BY_2),
  bestFor: "هدايا وتصاميم هنغارية",
  description: "باحة مبنى من القرن الـ19 بقلب Pest، فيها 12 محل صغير لأكتر من 100 مصمم هنغاري: مجوهرات، ملابس، وأغراض للبيت. الدخول مجاني، ومنيح لهدية مش متل غيرها.",
  address: "Kossuth Lajos u. 14-16, 1052 Budapest",
  hours: statedHours("الإثنين–الجمعة 11:00–19:00 · السبت 11:00–15:00 · مسكّر الأحد", "http://www.palomaartspace.com/", "palomaartspace.com (official)", CHECKED_12),
  officialUrl: "http://www.palomaartspace.com/",
  ...maps("Paloma Artspace Kossuth Lajos utca 14"),
};

const SZIMPLA_SUNDAY_MARKET: ShoppingArea = {
  id: "szimpla-sunday-market",
  name: "Szimpla Sunday Farmers' Market (Szimpla Kert)",
  image: "/images-budapest/guide/shop-szimpla-market.jpg",
  ...commons("Szimpla Kert Farmers' Market (30579287874).jpg", "Jorge Franganillo", "CC BY 2.0", CC_BY_2),
  bestFor: "أكل محلي ومنتجات مزارعين",
  description: "كل أحد الصبح بتصير Szimpla Kert سوق مزارعين: عسل، مربيات، أجبان وخبز من منتجين هنغاريين. منيح لفطور خفيف ولهدايا أكل.",
  address: "Kazinczy u. 14, 1075 Budapest",
  hours: statedHours("الأحد بس 9:00–14:00", "https://maps.google.com/maps?cid=6144346400054210780", "Google Maps (موقع Szimpla ما بينشر ساعات السوق)", CHECKED_12),
  officialUrl: "https://szimpla.hu/",
  ...maps("Szimpla Kert Kazinczy utca 14"),
};

// ── Guide-only: hotels from luxury to budget (Google rating read 2026-11-29; the three added 2026-12-06 carry none) ────────────────────────────────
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
    priceText: PRICE_LUXURY,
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
    priceText: PRICE_LUXURY,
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
    bestFor: "فندق بوتيك 4 نجوم على أول شارع Andrássy، ع المشي للأوبرا والكاتدرائية",
    priceText: PRICE_MID,
    ...maps("Hotel Moments Budapest"),
    officialUrl: "https://www.hotelmomentsbudapest.hu/",
    rating: 4.8,
    reviewCount: 1966,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=6724427382536786445",
    ratingLastVerified: CHECKED,
  },
  {
    id: "hotel-victoria-budapest",
    name: "Hotel Victoria Budapest",
    image: "/images-budapest/guide/hotel-victoria.jpg",
    ...commons("Hotel Victoria, 2020 Víziváros.jpg", "Globetrotter19", "CC BY-SA 3.0", CC_BY_SA_3),
    address: "Bem rakpart 11, 1011 Budapest",
    area: "Víziváros (ضفة Buda)",
    coordinates: { lat: 47.5015472, lng: 19.039772 }, // OSM node/7889717311
    bestFor: "فندق بوتيك 4 نجوم على ضفة Buda تحت تلة القلعة؛ غرف بإطلالة على الدانوب والبرلمان، وغرف أرخص على الشارع بدون إطلالة",
    priceText: PRICE_MID,
    ...maps("Hotel Victoria Bem rakpart 11"),
    officialUrl: "https://www.victoria.hu/",
  },
  {
    id: "medos-hotel",
    name: "Medos Hotel",
    image: "/images-budapest/guide/hotel-medos.jpg",
    ...commons("Medosz Hotel entrance and ATM, 9 Jokai square, 2016 Terezvaros.jpg", "Globetrotter19", "CC BY-SA 3.0", CC_BY_SA_3),
    address: "Jókai tér 9, 1061 Budapest",
    area: "Terézváros (جنب شارع Andrássy)",
    coordinates: { lat: 47.5054112, lng: 19.0611445 }, // OSM way/261301437 (Jókai tér 9)
    bestFor: "فندق 3 نجوم (مش هوستل) بغرف خاصة، منها غرف عائلية، بساحة Jókai الصغيرة جنب شارع Andrássy، قريب من Oktogon",
    priceText: PRICE_BUDGET_HOTEL,
    ...maps("Medos Hotel Jókai tér 9"),
    officialUrl: "https://medoshotel.hu/",
  },
  {
    id: "ibis-styles-budapest-city",
    name: "ibis Styles Budapest City",
    image: "/images-budapest/guide/hotel-ibis.jpg",
    ...commons("Accor Hotel Ibis Styles Budapest City, 2010-03-30. - panoramio.jpg", "Vasi Manó", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0"),
    address: "Soroksári út 12, 1095 Budapest",
    area: "Ferencváros",
    coordinates: { lat: 47.4791429, lng: 19.068545 },
    bestFor: "فندق 3 نجوم (مش هوستل) بغرف خاصة بس، بحي Ferencváros، حوالي كيلومتر مشي من السوق المركزي",
    priceText: PRICE_BUDGET_HOTEL,
    ...maps("ibis Styles Budapest City"),
    officialUrl: "https://all.accor.com/hotel/2025/index.en.shtml",
    rating: 4.3,
    reviewCount: 2316,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=15417917116959416148",
    ratingLastVerified: CHECKED,
  },
  {
    id: "wombats-city-hostel-budapest",
    name: "Wombat's City Hostel Budapest",
    image: "/images-budapest/guide/hotel-wombats.jpg",
    ...flickr("https://www.flickr.com/photos/wombatshostels/13617759623/", "wombats.hostels", "CC BY-SA 2.0", CC_BY_SA_2),
    address: "Király u. 20, 1061 Budapest",
    area: "Terézváros (شارع Király)",
    coordinates: { lat: 47.4991383, lng: 19.0580138 }, // OSM node/443886731
    bestFor: "هوستل، مش فندق: أسرّة بغرف مشتركة (منها غرف للنساء بس وغرف هادية) وغرف خاصة مزدوجة، وكل الغرف بحمّام داخلي حسب موقعهم؛ أقل عمر بالغرف المشتركة 18 سنة. على شارع Király، قريب من ممر Gozsdu",
    priceText: PRICE_HOSTEL,
    ...maps("Wombat's City Hostel Budapest"),
    officialUrl: "https://www.wombats-hostels.com/budapest/",
  },
  {
    id: "maverick-budapest-soho",
    name: "Maverick Budapest Soho",
    // Owner's decision 2026-12-06: the lobby with MAVERICK on the desk, from the Booking.com listing (no licence; only a phone screenshot
    // was available: cropped, enlarged and lightly cleaned, nothing added). Credited to the listing as "© all rights reserved".
    image: "/images-budapest/guide/hotel-maverick-budapest-soho.jpg",
    imageSource: "Booking.com",
    imageAuthor: "Maverick Budapest Soho",
    imageLicense: "© all rights reserved",
    address: "Kazinczy u. 24–26, 1075 Budapest",
    area: "Erzsébetváros",
    coordinates: { lat: 47.497721, lng: 19.062809 },
    bestFor: "هوستل، مش فندق: أسرّة بغرف مشتركة (مختلطة، ومنها غرف للنساء بس)، وغرف خاصة؛ الغرف الخاصة العادية والعائلية بحمّام داخلي، ونوع الحمّام بباقي الغرف مش مكتوب على موقعهم. بقلب الحي السابع",
    priceText: PRICE_HOSTEL,
    ...maps("Maverick Budapest Soho"),
    officialUrl: "https://mavericklodges.com/hostel/budapest-soho/",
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
  // 2026-12-09 (owner: up to 3 casinos per guide). Both on the SZTFH register (Játékkaszinók tab, last change 2026-12-01; operator
  // LVC Diamond Játékkaszinó Üzemeltető Kft.): permit 255 "SOFISTIQ CASINO, Széchenyi István tér 2." and permit 233 "Las Vegas Casino
  // Corvin Sétány, Leonardo da Vinci u. 23.". Sofistiq's own site sits behind an age gate, so its hours are Google Maps' (as Ambassador's
  // in Prague); its Commons photo (2023) still shows the former "Las Vegas" sign, which the description says.
  {
    id: "sofistiq-casino",
    name: "Sofistiq Casino",
    image: "/images-budapest/guide/casino-sofistiq.jpg",
    ...commons("Budapest, Széchenyi István tér 2, Las Vegas Casino, karácsonyfa.jpg", "Random photos 1989", "CC0", CC0),
    address: "Széchenyi István tér 2, 1051 Budapest",
    coordinates: { lat: 47.4979977, lng: 19.0478457 },
    description:
      "كازينو جنب جسر السلاسل (بمبنى فندق Sofitel)، كان اسمه Las Vegas Casino؛ مرخّص (بالسجل الرسمي لهيئة SZTFH الهنغارية). روليت وبلاك جاك وبوكر وماكينات. سن الدخول 18+، وأول زيارة بتتسجل بجواز سفر.",
    hours: statedHours("مفتوح 24 ساعة", "https://maps.google.com/maps?cid=14393057793223436914", "Google Maps", CHECKED_09),
    officialUrl: "https://www.sofistiq.hu/",
    ...maps("Széchenyi István tér 2 casino"),
    rating: 3.7,
    reviewCount: 2854,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=14393057793223436914",
    ratingLastVerified: CHECKED_09,
  },
  {
    id: "las-vegas-casino-corvin",
    name: "Las Vegas Casino Corvin Sétány",
    image: "/images-budapest/guide/casino-corvin.jpg",
    ...commons("Las Vegas Casino. E. - Budapest.JPG", "Globetrotter19", "CC BY-SA 3.0", CC_BY_SA_3),
    address: "Corvin sétány 4 (Leonardo da Vinci u. 23), 1082 Budapest",
    coordinates: { lat: 47.4860426, lng: 19.0762853 },
    description:
      "كازينو كبير على ممشى Corvin بالحي التامن، قريب من مترو M3 (Corvin-negyed)؛ مرخّص (بالسجل الرسمي لهيئة SZTFH الهنغارية). أول زيارة لازم تتسجل: لغير مواطني أوروبا (EEA) بجواز سفر ساري.",
    hours: statedHours("مفتوح 24 ساعة · طاولات اللعب الحية يوميًا 12:00–04:00", "https://lasvegascasino.hu/en/casinos/corvin-setany/", "lasvegascasino.hu (official)", CHECKED_09),
    officialUrl: "https://lasvegascasino.hu/en/casinos/corvin-setany/",
    ...maps("Las Vegas Casino Corvin Sétány"),
    rating: 3.9,
    reviewCount: 1762,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=6071667621381403233",
    ratingLastVerified: CHECKED_09,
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
  { id: "stay-erzsebetvaros", name: "Erzsébetváros (الحي السابع)", image: "/images-budapest/guide/stay-erzsebetvaros.jpg", ...commons("Kazinczy utca, Budapest.jpg", "tomasz przechlewski", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0"), bestFor: ["حياة ليلية", "ميزانية متوسطة"], pros: ["بارات الأطلال ومطاعم كثير", "قريب من الوسط"], cons: ["صوت بالليل، خصوصًا آخر الأسبوع"], priceLevel: "$$", ...maps("Erzsébetváros") },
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
  // 2026-12-03 (up to 10 days): the two areas of the places added for 8+-day trips.
  ujlipotvaros: "pinball-museum",
  obuda: "aquincum",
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
    { icon: "💰", label: "العملة", value: "الفورنت الهنغاري (HUF)" },
    { icon: "🗣", label: "اللغة", value: "الهنغارية" },
    { icon: "✈️", label: "المطار الرئيسي", value: "Budapest Ferenc Liszt International Airport (BUD)" },
    { icon: "📅", label: "أفضل مدة للزيارة", value: "3–4 أيام" },
    { icon: "☀️", label: "أفضل وقت للزيارة", value: "أبريل–يونيو وسبتمبر–أكتوبر · ديسمبر للأسواق" },
    { icon: "🚋", label: "التنقل", value: "مترو + ترام + مشي" },
    { icon: "🚶", label: "مناسبة للمشي؟", value: "نعم بـPest — تلة القلعة وGellért فيهم طلعات" },
    { icon: "💵", label: "متوسط مستوى الأسعار", value: "متوسط" },
  ],

  categories: [
    { id: "attractions", icon: "⭐", label: "أهم الأماكن", subtitle: "المعالم اللي ما لازم تفوّتها" },
    { id: "areas", icon: "🗺️", label: "حسب المنطقة", subtitle: "شو قريب من شو" },
    { id: "food", icon: "🍽️", label: "وين ناكل؟", subtitle: "مطبخ هنغاري، مقاهي ومطاعم" },
    { id: "stay", icon: "🏨", label: "وين تسكن؟", subtitle: "كل حي وشو بيناسبه" },
    { id: "hotels", icon: "🛏️", label: "أفضل الفنادق", subtitle: "خيارات مختارة بكل الميزانيات، من الهوستل للفخم" },
    { id: "transport", icon: "🚋", label: "كيف تتنقل؟", subtitle: "مترو، ترام، أو تاكسي؟" },
    { id: "shopping", icon: "🛍️", label: "التسوق", subtitle: "من السوق المركزي للمولات" },
    { id: "photo-spots", icon: "📸", label: "أماكن التصوير", subtitle: "أحلى الإطلالات وأماكن الغروب" },
    { id: "nightlife", icon: "🌙", label: "بودابست بالليل", subtitle: "بارات الأطلال، جاز، وإطلالات" },
    { id: "casino", icon: "🎰", label: "كازينوهات", subtitle: "أماكن قمار مرخّصة وحقيقية" },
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
  shoppingAreas: [...BUDAPEST_PLACES.shoppingAreas, ECSERI, PALOMA, SZIMPLA_SUNDAY_MARKET],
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
    { id: "ruin-bars", icon: "🏚️", title: "بارات الأطلال", description: "بارات ببيوت ومحلات قديمة مهجورة بالحي السابع (معروفة باسم ruin bars) — أشهر شي بليل بودابست." },
    { id: "live-music", icon: "🎷", title: "جاز وموسيقى حية", description: "نوادي جاز وقاعات حفلات، منها سفينة على الدانوب." },
    { id: "views", icon: "🌇", title: "إطلالات", description: "بارات على الأسطح بإطلالة على المدينة." },
    { id: "clubs", icon: "🪩", title: "نوادي ليلية", description: "نوادي للبالغين بآخر الأسبوع؛ الدخول والعمر حسب كل فعالية." },
  ],
  nightlifeVenues: BUDAPEST_GUIDE_NIGHTLIFE_VENUES,

  photoSpots: PHOTO_SPOTS,
  freeExperiences: [
    { id: "chain-bridge-free", name: "جسر السلاسل", description: "المشي على الجسر من Pest لـBuda مجاني، وبيوصلك لتحت تلة القلعة." },
    { id: "fishermans-bastion-free", name: "تراسات حصن الصيادين", description: "التراسات مفتوحة كل السنة. المستوى العلوي بس مدفوع (1,700 فورنت) بفترة الدفع: من أكتوبر لـ23 ديسمبر 2026 من 9:00 لـ19:00، ومن يونيو لسبتمبر من 9:00 لـ21:00؛ برّا هالساعات ببلاش. جدول الدفع بعد 23 ديسمبر لسا ما انشر." },
    { id: "citadella-park-free", name: "حديقة Citadella وإطلالات تلة Gellért", description: "الحديقة والإطلالات العامة فوق التلة مفتوحة ببلاش: نوفمبر–مارس 8:00–22:00، أبريل–أكتوبر 6:00–24:00. المعرض وبعض التراسات المرتبطة فيه (منها Tetőkert360) بتذكرة 4,900 فورنت." },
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
    { id: "currency", label: "فورنت هنغاري (HUF) أو بطاقة دفع" },
    { id: "emergency", label: "رقم الطوارئ الأوروبي: 112" },
    { id: "swimwear", label: "لبس سباحة وشبشب إذا ناوي على الحمّامات الحرارية" },
    { id: "book-shows", label: "احجز الحفلات (Müpa، الأوبرا) مسبقًا" },
  ],

  hotels: BUDAPEST_GUIDE_HOTELS,
  casinos: BUDAPEST_GUIDE_CASINOS,
};
