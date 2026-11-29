import type { Attraction, Casino, DestinationGuideContent, Experience, Hotel, MustTryDish, NightlifeVenue, PhotoSpot, StayArea } from "./guideTypes";
import type { HoursInfo } from "./hours";
import { BUDAPEST_PLACES } from "./planner/budapest/budapestPlaces";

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
const COMMONS = "Wikimedia Commons";

function maps(query: string) {
  const q = encodeURIComponent(`${query}, Budapest`).replace(/%20/g, "+");
  return { mapsUrl: `https://www.google.com/maps/search/?api=1&query=${q}`, appleMapsUrl: `https://maps.apple.com/?q=${q}` };
}

/** Hours as the source states them (shown as text; the guide never plans with them). */
function statedHours(display: string, sourceUrl: string, source: string): HoursInfo {
  return { type: "variable", display, source, sourceUrl, lastVerified: CHECKED };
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
type VenueInput = Omit<NightlifeVenue, "mapsUrl" | "appleMapsUrl" | "lastVerified" | "hours"> & { hoursText?: string; sourceUrl: string; hoursSource: string };
function venue(v: VenueInput): NightlifeVenue {
  const { hoursText, sourceUrl, hoursSource, ...rest } = v;
  return { ...rest, ...maps(v.name), lastVerified: CHECKED, ...(hoursText ? { hours: statedHours(hoursText, sourceUrl, hoursSource) } : {}) };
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
    hoursText: "الإثنين–الجمعة 15:00–04:00 · السبت 12:00–04:00 · الأحد 9:00–04:00",
    sourceUrl: "https://maps.google.com/maps?cid=2771757573889662372",
    hoursSource: "Google Maps",
  }),
  venue({
    id: "instant-fogas",
    name: "Instant-Fogas",
    categoryId: "ruin-bars",
    area: "Erzsébetváros",
    address: "Akácfa u. 49–51, 1073 Budapest",
    description: "مجمّع ruin bars كبير بالحي السابع، فيه بارات وقاعات رقص بموسيقى مختلفة كل ليلة.",
    officialUrl: "https://www.instant-fogas.com",
    entryPriceText: "الدخول مجاني (حسب الموقع الرسمي)",
    tags: ["ruin-bar", "club"],
    hoursText: "يوميًا 18:00–06:00",
    sourceUrl: "https://www.instant-fogas.com",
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
];

// ── Guide-only: experiences (official sites, read 2026-11-29) ─────────────────────────────────────────────────────────────────────
export const BUDAPEST_GUIDE_EXPERIENCES: Experience[] = [
  {
    id: "rudas-baths",
    name: "Rudas Baths (Rudas Gyógyfürdő)",
    categoryId: "baths",
    tags: ["thermal", "historic"],
    description: "حمّام حراري تاريخي على ضفة Buda، فيه حمّام تركي ومسابح حرارية. الحمّام ممنوع تحت 14 سنة. الحمّام التركي: الإثنين والخميس والجمعة للرجال بس لحد 10:45 وبعدين مختلط من 11:00؛ الثلاثاء للنساء بس؛ الأربعاء للرجال بس؛ السبت والأحد مختلط (المختلط بلبس سباحة).",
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
];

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
    image: "",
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
    image: "",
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
  attractions: BUDAPEST_PLACES.attractions,
  // The planner's own area objects; an area with no planner attraction (Belváros, Erzsébetváros today) would open an empty page, so it is
  // left out of "حسب المنطقة" until the planner maps a place there (the restaurants and shops there still appear in their own sections).
  areas: BUDAPEST_PLACES.areas.filter((area) => area.attractionIds.length > 0),
  foodCategories: BUDAPEST_PLACES.foodCategories,
  foodPlaces: BUDAPEST_PLACES.foodPlaces,
  shoppingAreas: BUDAPEST_PLACES.shoppingAreas,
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
  ],
  nightlifeVenues: BUDAPEST_GUIDE_NIGHTLIFE_VENUES,

  photoSpots: PHOTO_SPOTS,
  freeExperiences: [
    { id: "chain-bridge-free", name: "جسر السلاسل", description: "المشي على الجسر من Pest لـBuda مجاني، وبيوصلك لتحت تلة القلعة." },
    { id: "fishermans-bastion-free", name: "تراسات حصن الصيادين", description: "التراسات مفتوحة كل السنة؛ الأبراج والتراسات العليا بتندفع بس من 9:00 لـ19:00 (من 1 يونيو لـ30 سبتمبر لـ21:00)، وببلاش برّا هالساعات." },
    { id: "shoes-on-the-danube-free", name: "الأحذية على ضفة الدانوب", description: "النصب التذكاري على الرصيف النهري جنب البرلمان، مفتوح دايمًا وببلاش." },
    { id: "heroes-square-free", name: "ساحة الأبطال", description: "ساحة عامة واسعة على آخر شارع Andrássy، وجنبها حديقة المدينة (Városliget)." },
    { id: "margaret-island-free", name: "جزيرة Margaret", description: "حديقة كبيرة بنص الدانوب، مناسبة للمشي أو الركض، والدخول مجاني." },
  ],

  experienceCategories: [
    { id: "baths", icon: "♨️", label: "حمّامات حرارية" },
    { id: "shows", icon: "🎭", label: "حفلات وعروض" },
    { id: "river", icon: "🛶", label: "نهر" },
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
    { id: "pay-in-huf", icon: "💳", title: "ادفع بالفورنت", tip: "إذا مكنة البطاقة أو الصراف عرض عليك تدفع بعملة بلدك، اختار الفورنت (HUF) — التحويل بعملتك غالبًا أغلى." },
  ],

  touristMistakes: [
    { id: "no-ticket", title: "تركب بدون تذكرة مختومة", explanation: "الغرامة 12,000 فورنت إذا دفعتها فورًا (كاش بالفورنت بس)، و25,000 إذا دفعتها بعدين." },
    { id: "metro-line", title: "تقطع خط المكنات بالمترو قبل ما تختم", explanation: "صف مكنات الختم على مدخل المترو هو حد المنصة: إذا قطعته بدون تذكرة مختومة ممكن تنغرّم حتى قبل ما تركب." },
    { id: "metro-return", title: "تستعمل نفس التذكرة للرجعة", explanation: "تذكرة المترو صالحة 80 دقيقة لرحلة وحدة مع تبديل بين خطوط المترو، بس مش للرجعة بالاتجاه المعاكس ولا إذا طلعت من المترو." },
    { id: "airport-ticket", title: "تفكر التذكرة العادية بتمشي على 100E", explanation: "باص المطار 100E إله تذكرة خاصة (2,500 فورنت)؛ التذكرة العادية مش صالحة عليه." },
    { id: "no-change", title: "تشتري تذكرة من السواق بورقة كبيرة", explanation: "سواق الباص ما معه فراطة: جهّز 700 فورنت بالمبلغ الدقيق، أو اشترِ قبل من المكنة أو التطبيق." },
    { id: "street-taxi", title: "تركب تاكسي مش مرخّص", explanation: "التاكسي المرخّص أصفر بلوحة صفرا وعليه جدول الأسعار الرسمي؛ اطلبه بتطبيق أو تلفون." },
    { id: "gellert-closed", title: "تخطط لحمّام Gellért", explanation: "حمّام Gellért مسكّر من 1 أكتوبر 2025، والافتتاح المتوقع سنة 2028. بدائله: Széchenyi أو Rudas." },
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
