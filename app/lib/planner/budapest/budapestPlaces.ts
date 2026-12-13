import type { Area, Attraction, Experience, FoodCategory, FoodPlace, NightlifeVenue, ShoppingArea } from "../../guideTypes";
import type { HoursDateException, HoursInfo, RecurringMonthlyClosure, SeasonalSchedule, TimeRange, Weekday, WeeklySchedule } from "../../hours";
import type { CityPlaceData } from "../cityPlannerModule";
import { budapestSeasonCoordinates } from "./budapestSeason";
import { withBudapestPhoto } from "./budapestPhotos";
import { BUDAPEST_PLANNER_METADATA } from "./budapestMetadata";
import { SUNSET_ESTIMATE_BY_MONTH } from "./budapestDaylight";

/**
 * Budapest -- PLANNER place data (local review prototype, 2026-11-13). NOT public: plannerDestinations.ts keeps Budapest
 * `available: false`; only the local preview switch enables it.
 *
 * Only data verified on the place's own (or its operator's) site on 2026-11-13 is stored as fact; the source and its period are on
 * each entry. Where the source publishes no hours for the trip's dates, hours are left out or stored as `variable` text, never
 * assumed. The full research record (sources, periods, gaps) is the review file budapest-research.md.
 *
 * NOT schedulable here on purpose (owner decisions 2026-11-13): activities whose eligibility the questionnaire cannot know (age limits,
 * single-gender sessions: Széchenyi, Rudas, Hospital in the Rock), activities without verified times for the trip's dates (Hospital
 * in the Rock tour slots, Matthias Church interior, Parliament interior, Dohány Synagogue on flexible dates). They are suggestions
 * with their information and official link (no planner metadata, so they are never scheduled or offered by the "add" button).
 * Photos: only Wikimedia Commons files whose free license and author were checked (budapestPhotos.ts; credit under the photo in the place
 *   details, linked to its entry on the photo-credits page). A place without such a photo keeps `image: ""` (every card handles that).
 */

const VERIFIED = "2026-11-13";

const ALL_WEEKDAYS: Weekday[] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const WEEKDAYS_ALL: Weekday[] = ["monday", "tuesday", "wednesday", "thursday", "friday"];
const TUE_TO_SUN: Weekday[] = ["tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

function everyDay(...ranges: [string, string][]): WeeklySchedule {
  const intervals = ranges.map(([open, close]) => ({ open, close }));
  return Object.fromEntries(ALL_WEEKDAYS.map((day) => [day, intervals])) as WeeklySchedule;
}
function days(list: Weekday[], ...ranges: [string, string][]): WeeklySchedule {
  const intervals = ranges.map(([open, close]) => ({ open, close }));
  return Object.fromEntries(list.map((day) => [day, intervals])) as WeeklySchedule;
}
function fixed(sched: WeeklySchedule, sourceUrl: string, source: string): HoursInfo {
  return { type: "fixed", schedule: sched, source, sourceUrl, lastVerified: VERIFIED };
}
function variable(display: string, sourceUrl: string, source: string, closedWeekdays?: Weekday[]): HoursInfo {
  return { type: "variable", display, ...(closedWeekdays ? { closedWeekdays } : {}), source, sourceUrl, lastVerified: VERIFIED };
}
function alwaysOpen(sourceUrl: string, source: string): HoursInfo {
  return { type: "always-open", source, sourceUrl, lastVerified: VERIFIED };
}
function maps(query: string) {
  const q = encodeURIComponent(`${query}, Budapest`).replace(/%20/g, "+");
  return { mapsUrl: `https://www.google.com/maps/search/?api=1&query=${q}`, appleMapsUrl: `https://maps.apple.com/?q=${q}` };
}

// ── Areas ──────────────────────────────────────────────────────────────────────────────────────────
export const BUDAPEST_AREAS: Area[] = [
  { id: "lipotvaros", name: "Lipótváros", description: "حي البرلمان والكاتدرائية على ضفة Pest.", image: "", ...maps("Lipótváros"), attractionIds: ["parliament-exterior", "shoes-on-the-danube", "st-stephens-basilica", "chain-bridge", "liberty-square", "budapest-eye"] },
  { id: "belvaros", name: "Belváros", description: "وسط Pest القديم: Váci utca والسوق المركزي.", image: "", ...maps("Belváros"), attractionIds: ["danube-promenade", "liberty-bridge"] },
  { id: "castle-hill", name: "Budavár", description: "تلة القلعة على ضفة Buda.", image: "", ...maps("Budavár"), attractionIds: ["fishermans-bastion", "matthias-church-exterior", "hungarian-national-gallery", "castle-museum", "buda-castle-terraces", "varkert-bazar"] },
  { id: "gellert-hill", name: "Gellért-hegy", description: "تلة Gellért وCitadella فوق النهر.", image: "", ...maps("Gellért Hill"), attractionIds: ["citadella", "buda-arboretum"] },
  { id: "terezvaros", name: "Terézváros", description: "شارع Andrássy ودار الأوبرا.", image: "", ...maps("Terézváros"), attractionIds: ["opera-house-tour", "house-of-terror"] },
  { id: "buda-hills", name: "Budai-hegység (Normafa)", description: "تلال Buda الحرجية: Normafa وتلة János.", image: "", ...maps("Normafa"), attractionIds: ["normafa-loop"] },
  { id: "szemlohegy", name: "Szemlőhegy", description: "تلة Szemlő بضفة Buda: مغارة Szemlő-hegyi.", image: "", ...maps("Szemlőhegy"), attractionIds: ["szemlo-hegyi-cave", "pal-volgyi-cave"] },
  { id: "ferencvaros", name: "Ferencváros – Józsefváros", description: "جنوب شرق وسط Pest: مركز ذكرى الهولوكوست والحديقة النباتية.", image: "", ...maps("Ferencváros"), attractionIds: ["holocaust-memorial-center", "fuveszkert", "ludwig-museum", "natural-history-museum", "fiumei-road-cemetery"] },
  { id: "erzsebetvaros", name: "Erzsébetváros", description: "الحي اليهودي التاريخي.", image: "", ...maps("Erzsébetváros"), attractionIds: ["dohany-street-synagogue"] },
  { id: "palotanegyed", name: "Palotanegyed", description: "حي المتحف الوطني.", image: "", ...maps("Palotanegyed"), attractionIds: ["hungarian-national-museum"] },
  { id: "city-park", name: "Városliget", description: "حديقة المدينة وساحة الأبطال.", image: "", ...maps("Városliget"), attractionIds: ["heroes-square", "vajdahunyad-castle", "budapest-zoo", "house-of-music", "museum-of-fine-arts", "museum-of-ethnography", "city-park-ice-rink"] },
  { id: "margaret-island", name: "Margitsziget", description: "الجزيرة الخضرا بنص الدانوب.", image: "", ...maps("Margaret Island"), attractionIds: ["margaret-island"] },
  // 2026-12-03 (up to 10 days): two areas for the places added for trips of 8+ days.
  { id: "ujlipotvaros", name: "Újlipótváros", description: "حي سكني بـPest قدّام جزيرة مارغريت: متحف الفليبر.", image: "", ...maps("Újlipótváros"), attractionIds: ["pinball-museum"] },
  // 2026-12-12: Memento Park's area (moved from the guide's own list with the park).
  { id: "budafok-teteny", name: "Budafok-Tétény (الحي 22)", description: "جنوب غرب المدينة، برّا المركز: Memento Park.", image: "", ...maps("Budafok-Tétény"), attractionIds: ["memento-park"] },
  { id: "obuda", name: "Óbuda", description: "شمال Buda: آثار Aquincum الرومانية.", image: "", ...maps("Óbuda"), attractionIds: ["aquincum"] },
];

type AttractionInput = Omit<Attraction, "image" | "mapsUrl" | "appleMapsUrl" | "lastVerified"> & { mapsQuery: string };
function attraction(input: AttractionInput): Attraction {
  const { mapsQuery, ...rest } = input;
  return { image: "", ...maps(mapsQuery), lastVerified: VERIFIED, ...rest };
}

// ── Attractions (schedulable) ──────────────────────────────────────────────────────────────────────
export const BUDAPEST_ATTRACTIONS: Attraction[] = [
  attraction({
    id: "st-stephens-basilica",
    name: "St. Stephen's Basilica (Szent István-bazilika)",
    mapsQuery: "St. Stephen's Basilica",
    description: "أكبر كنيسة ببودابست. الزيارة بالخطة: الكنيسة مع التراس البانورامي فوق القبة (تذكرة مشتركة).",
    whyRecommend: "من أعلى الإطلالات على Pest، وجنب البرلمان مشيًا.",
    areaId: "lipotvaros",
    duration: "ساعة وربع تقريبًا",
    priceType: "paid",
    bookingStatus: "بدون حجز",
    bestTime: "الصبح",
    tip: "الكنيسة الإثنين–السبت 9:00–18:00 والأحد من 13:00 بس؛ التراس والخزنة كل يوم 9:00–19:00. التذكرة المشتركة 6,800 HUF للبالغ (الكنيسة لحالها 2,600).",
    officialUrl: "https://bazilikabudapest.hu",
    mustSee: true,
    address: "Szent István tér 1, 1051 Budapest",
    priceText: "6,800 HUF (بالغ، الكنيسة والتراس) · الكنيسة لحالها 2,600 HUF",
    // bazilikabudapest.hu/jegyarak (footer + price list "valid from 1 December 2025"): church Mon-Sat 9-18, Sun 13-18; terrace daily 9-19.
    // The combined visit is planned on the CHURCH hours (the narrower of the two).
    hours: fixed({ ...days(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday"], ["09:00", "18:00"]), sunday: [{ open: "13:00", close: "18:00" }] }, "https://bazilikabudapest.hu/jegyarak/", "bazilikabudapest.hu (official)"),
    coordinates: { lat: 47.5007189, lng: 19.0533363 }, // OSM node/11172119967, entrance=yes (west façade)
  }),
  attraction({
    id: "parliament-exterior",
    name: "Hungarian Parliament (from outside, Kossuth tér)",
    mapsQuery: "Hungarian Parliament Building",
    description: "مبنى البرلمان من الخارج، من ساحة Kossuth وضفة الدانوب. الزيارة الداخلية بجولة وحجز، ومش ضمن الخطة.",
    whyRecommend: "أشهر مبنى ببودابست.",
    areaId: "lipotvaros",
    duration: "20 دقيقة تقريبًا",
    priceType: "free",
    bookingStatus: "بدون حجز",
    bestTime: "أي وقت",
    tip: "الجولة الداخلية بحجز مسبق من مركز الزوار، وسعرها ومواعيدها على صفحة الحجز؛ هي خيار إضافي إلك.",
    officialUrl: "https://www.parlament.hu",
    mustSee: true,
    address: "Kossuth Lajos tér 1-3, 1055 Budapest",
    locationLabel: "نقطة مقترحة للبدء",
    coordinates: { lat: 47.5057199, lng: 19.0449808 }, // OSM: Kossuth Lajos tér (square point), a public square
  }),
  attraction({
    id: "shoes-on-the-danube",
    name: "Shoes on the Danube Bank (Cipők a Duna-parton)",
    mapsQuery: "Shoes on the Danube Bank",
    description: "نصب تذكاري لضحايا 1944–1945 على ضفة الدانوب، جنب البرلمان.",
    whyRecommend: "محطة قصيرة ومؤثرة على طريق البرلمان.",
    areaId: "lipotvaros",
    duration: "10 دقائق",
    priceType: "free",
    bookingStatus: "بدون حجز",
    bestTime: "أي وقت",
    tip: "على الرصيف النهري، بين البرلمان وجسر السلاسل.",
    mustSee: false,
    address: "Id. Antall József rakpart, 1054 Budapest",
    coordinates: { lat: 47.5039715, lng: 19.0447906 }, // OSM node/260536715 historic=memorial
  }),
  attraction({
    id: "chain-bridge",
    name: "Széchenyi Chain Bridge (Széchenyi Lánchíd)",
    mapsQuery: "Széchenyi Chain Bridge",
    description: "أقدم جسر ثابت على الدانوب ببودابست، بين Pest وتلة القلعة.",
    whyRecommend: "المشي عليه طريق طبيعي من Pest للقلعة.",
    areaId: "lipotvaros",
    duration: "15 دقيقة",
    priceType: "free",
    bookingStatus: "بدون حجز",
    bestTime: "أي وقت",
    tip: "",
    mustSee: true,
    address: "Széchenyi István tér, 1051 Budapest",
    coordinates: { lat: 47.5000802, lng: 19.0466475 }, // OSM: Széchenyi István tér (Pest end of the bridge)
  }),
  attraction({
    id: "fishermans-bastion",
    name: "Fisherman's Bastion (Halászbástya)",
    mapsQuery: "Fisherman's Bastion",
    description: "تراسات وأبراج فوق تلة القلعة بإطلالة على البرلمان والدانوب.",
    whyRecommend: "أشهر إطلالة ببودابست.",
    areaId: "castle-hill",
    duration: "40 دقيقة تقريبًا",
    priceType: "paid",
    bookingStatus: "بدون حجز",
    bestTime: "الصبح بدري",
    tip: "التراسات مفتوحة كل السنة. الأبراج والتراسات العليا مدفوعة بس من 9:00 لـ19:00 (من 1 يونيو لـ30 سبتمبر لـ21:00)، وببلاش برّا هالساعات وبالأعياد الوطنية و24–31 ديسمبر (جدول 2026). الدفع بالكرت.",
    officialUrl: "https://fishermansbastion.com",
    mustSee: true,
    address: "Szentháromság tér, 1014 Budapest",
    priceText: "1,700 HUF (التراسات العليا بساعات الدفع؛ فئة السعر مش مكتوبة)",
    hours: alwaysOpen("https://fishermansbastion.com/", "fishermansbastion.com (operator)"),
    coordinates: { lat: 47.5023053, lng: 19.0346998 }, // OSM relation/17948384 (open terraces, no single entrance)
  }),
  attraction({
    id: "matthias-church-exterior",
    name: "Matthias Church (from outside, Szentháromság tér)",
    mapsQuery: "Matthias Church",
    description: "الكنيسة القوطية بسقفها الملون، من الساحة جنب حصن الصيادين. الدخول لجوا خيار إضافي.",
    whyRecommend: "من أجمل مباني تلة القلعة، وعلى بعد خطوات من الحصن.",
    areaId: "castle-hill",
    duration: "15 دقيقة",
    priceType: "free",
    bookingStatus: "بدون حجز",
    bestTime: "أي وقت",
    tip: "الدخول لجوا 3,400 HUF (بالغ). موقع الكنيسة بينشر ساعات «اليوم» بس (13 نوفمبر: 9:00–17:00، آخر دخول 16:45)، والطقوس والوفود لها أولوية، فما حطّينا الدخول بالجدول. البرج تذكرة بموعد (197 درجة).",
    officialUrl: "https://matyas-templom.hu",
    mustSee: false,
    address: "Szentháromság tér 2, 1014 Budapest",
    coordinates: { lat: 47.5020118, lng: 19.0342109 }, // OSM way/37135081
  }),
  attraction({
    id: "hungarian-national-gallery",
    name: "Hungarian National Gallery (Buda Castle)",
    mapsQuery: "Hungarian National Gallery",
    description: "الفن المجري من القرون الوسطى لليوم، بقصر بودا. التذكرة بتشمل القبة (54 درجة) حسب الطقس.",
    whyRecommend: "أكبر مجموعة فن مجري، ومن القبة إطلالة على المدينة.",
    areaId: "castle-hill",
    duration: "ساعتين تقريبًا (المتحف بيقترح 1.5–3 ساعات)",
    priceType: "paid",
    bookingStatus: "بدون حجز",
    bestTime: "بعد الظهر",
    tip: "القبة مفتوحة ضمن ساعات المتحف ولحد 17:00 بالأكثر، حسب الطقس، ولحد 15 شخص بالمرة. الدخول ببلاش للكل 15 مارس و20 أغسطس و23 أكتوبر.",
    officialUrl: "https://en.mng.hu",
    mustSee: false,
    address: "Szent György tér 2, 1014 Budapest",
    priceText: "5,800 HUF (بالغ، كامل) · مخفّض 2,900 حسب العمر",
    // `variable` (not `fixed`) so the plan can end visits at 17:30 (halls start closing) while the card shows the building's 10:00-18:00.
    // Customer text (2026-12-03): the 2026/27 holiday dates from the official holidays page, read 2026-12-03 (see PLANNING_HOURS).
    // English / Hebrew in budapestCatalog.ts.
    hours: variable("عطلة آخر السنة 2026/27 (حسب موقع المتحف، وممكن تتغيّر بدون إعلان): 24–25 ديسمبر مسكّر · 26–30 ديسمبر، مع الإثنين 28، 10:00–18:00 · 31 ديسمبر 10:00–16:00، آخر دخول 15:00 · 1 يناير 12:00–18:00 · 2 يناير 10:00–18:00 — المواعيد العادية: الثلاثاء–الأحد 10:00–18:00، آخر دخول 17:00، والقاعات بتبلش تسكّر 17:30 · الإثنين مسكّر", "https://en.mng.hu/opening-hours/", "en.mng.hu (official)", ["monday"]),
    coordinates: { lat: 47.496282, lng: 19.039849 }, // OSM node/5842060882 entrance=main ref=C
  }),
  attraction({
    id: "hungarian-national-museum",
    name: "Hungarian National Museum",
    mapsQuery: "Hungarian National Museum",
    description: "تاريخ هنغاريا من العصور القديمة لليوم، بمبنى كلاسيكي.",
    whyRecommend: "أهم متحف تاريخي بالمدينة.",
    areaId: "palotanegyed",
    duration: "ساعة ونص تقريبًا",
    priceType: "paid",
    bookingStatus: "بدون حجز",
    bestTime: "أي وقت بالنهار",
    tip: "الشباك لحد 17:00. في قاعات مسكّرة للترميم من 2 ديسمبر 2025، ومعطف التتويج مسكّر حاليًا (حسب موقع المتحف).",
    officialUrl: "https://mnm.hu/en",
    mustSee: false,
    address: "Múzeum krt. 14-16, 1088 Budapest",
    priceText: "3,500 HUF (بالغ، كامل) · المخفّض لمواطني هنغاريا وEEA بس",
    // `variable` (was `fixed`, 2026-11-16) so the card shows the holiday hours as text instead of a weekly table that would call the
    // museum "open" on a holiday date. Planning uses the same regular hours as before (PLANNING_HOURS). Customer text NOT yet reviewed.
    hours: variable("مواعيد العطلة: 24–26 ديسمبر 2026 مسكّر · 31 ديسمبر 2026 10:00–14:00 · 1 يناير 2027 مسكّر — المواعيد العادية: الثلاثاء–الأحد 10:00–18:00، الشباك بيسكّر 17:00، والقاعات بتبلش تسكّر 17:30 · الإثنين مسكّر", "https://mnm.hu/nyitvatartas", "mnm.hu (official)", ["monday"]),
    coordinates: { lat: 47.491101, lng: 19.062318 }, // OSM node/9195573290 entrance=main, Múzeum krt. 14-16
  }),
  attraction({
    id: "museum-of-fine-arts",
    name: "Museum of Fine Arts (Szépművészeti Múzeum)",
    mapsQuery: "Museum of Fine Arts Budapest",
    description: "مصر القديمة والعصور الكلاسيكية والفن الأوروبي لحد 1800، بساحة الأبطال.",
    whyRecommend: "من أكبر متاحف الفن بأوروبا الوسطى.",
    areaId: "city-park",
    duration: "ساعتين تقريبًا",
    priceType: "paid",
    bookingStatus: "بدون حجز",
    bestTime: "أي وقت بالنهار",
    tip: "الدخول لحد 17:00. جمعة واحدة بالشهر (Museum and Slow) من 12:00 والدخول لحد 19:00. المعارض الدائمة بعطلة آخر 2026: مسكّرة 21 و24–27 و31 ديسمبر و1 يناير؛ 22–23 و28–30 ديسمبر و2–3 يناير 10:00–18:00 (بعض القاعات مسكّرة) وآخر دخول 17:00.",
    officialUrl: "https://www.mfab.hu",
    mustSee: false,
    address: "Dózsa György út 41, 1146 Budapest",
    priceText: "5,800 HUF (بالغ، كامل) · المخفّض لمواطني EEA وأوكرانيا بس",
    hours: fixed(days(TUE_TO_SUN, ["10:00", "18:00"]), "https://www.mfab.hu/opening-hours-3/", "mfab.hu (official)"),
    coordinates: { lat: 47.515762, lng: 19.076938 }, // OSM node/10463806599 entrance=yes (museum way/25216718)
  }),
  attraction({
    id: "opera-house-tour",
    name: "Hungarian State Opera (OperaTour guided visit)",
    mapsQuery: "Hungarian State Opera House",
    description: "جولة مرشدة بالإنجليزي جوّا دار الأوبرا (60 دقيقة) مع حفلة قصيرة بالآخر.",
    whyRecommend: "من أجمل دور الأوبرا بأوروبا، والجولة بتورجيك القاعات من جوا.",
    areaId: "terezvaros",
    duration: "ساعة",
    priceType: "paid",
    bookingStatus: "يفضل مسبقًا",
    bestTime: "بعد الظهر",
    tip: "الجولات بالإنجليزي كل يوم 13:30 و15:00 و16:30، أقصى 30 شخص، وبتبدأ من مكتب المعلومات بالمدخل. التذاكر بتنزل قبل أسبوع. ما في جولات وقت العروض، والقاعة بتسكّر وقت البروفات (المسار بيتغير).",
    officialUrl: "https://www.opera.hu/en/services/operatour/",
    mustSee: false,
    address: "Andrássy út 22, 1061 Budapest",
    priceText: "12,000 HUF (للشخص، بالإنجليزي)",
    // opera.hu OperaTour: guided only at 13:30, 15:00, 16:30 (60 min). Planned as a window 13:30-17:30 with the start held to a tour slot.
    hours: fixed(everyDay(["13:30", "17:30"]), "https://www.opera.hu/en/services/operatour/", "opera.hu (official)"),
    coordinates: { lat: 47.502466, lng: 19.05868 }, // OSM node/12449555202 entrance=main (Andrássy út)
  }),
  attraction({
    id: "citadella",
    name: "Citadella & Liberty Statue (Gellért Hill)",
    mapsQuery: "Citadella Budapest",
    description: "الحديقة والإطلالات وتمثال الحرية فوق تلة Gellért. المعرض جوا تذكرة اختيارية.",
    whyRecommend: "إطلالة على الجسور والقلعة والبرلمان.",
    areaId: "gellert-hill",
    duration: "45 دقيقة",
    priceType: "free",
    bookingStatus: "بدون حجز",
    bestTime: "قبل الغروب",
    tip: "الحديقة ببلاش: نوفمبر–مارس 8:00–22:00، أبريل–أكتوبر 6:00–24:00. معرض «A Szabadság Bástyája» 4,900 HUF للبالغ بموعد دخول، آخر دخول 16:40 (الجمعة 18:40).",
    officialUrl: "https://citadella.hu",
    mustSee: false,
    address: "Citadella sétány 1, 1118 Budapest",
    hours: variable("الحديقة: نوفمبر–مارس 8:00–22:00 · أبريل–أكتوبر 6:00–24:00", "https://citadella.hu/hu/home", "citadella.hu (official, Várkapitányság)"),
    coordinates: { lat: 47.487191, lng: 19.046005 }, // OSM node/1488958235 entrance=yes (fortress way/829110605)
  }),
  attraction({
    id: "heroes-square",
    name: "Heroes' Square (Hősök tere)",
    mapsQuery: "Heroes' Square Budapest",
    description: "الساحة الكبيرة على مدخل حديقة المدينة، بنصب الألفية.",
    whyRecommend: "من أشهر ساحات المدينة، وبداية طبيعية لحديقة المدينة.",
    areaId: "city-park",
    duration: "20 دقيقة",
    priceType: "free",
    bookingStatus: "بدون حجز",
    bestTime: "أي وقت",
    tip: "",
    mustSee: true,
    address: "Hősök tere, 1146 Budapest",
    coordinates: { lat: 47.5152112, lng: 19.0764759 }, // OSM way/25217448 Hősök tere (square point)
  }),
  attraction({
    id: "vajdahunyad-castle",
    name: "Vajdahunyad Castle (from outside)",
    mapsQuery: "Vajdahunyad Castle",
    description: "قلعة رومانسية على بحيرة حديقة المدينة، من برا.",
    whyRecommend: "مشي جميل بالحديقة وصور.",
    areaId: "city-park",
    duration: "20 دقيقة",
    priceType: "free",
    bookingStatus: "بدون حجز",
    bestTime: "أي وقت",
    tip: "",
    mustSee: false,
    address: "Vajdahunyad sétány, 1146 Budapest",
    coordinates: { lat: 47.5153549, lng: 19.0818753 }, // OSM node/275019091 Vajdahunyad vára (attraction point)
  }),
  attraction({
    id: "budapest-zoo",
    name: "Budapest Zoo & Botanical Garden",
    mapsQuery: "Budapest Zoo",
    description: "من أقدم حدائق الحيوان بالعالم، وفيها Biodome وبيت النخيل وأكواريوم ضمن التذكرة.",
    whyRecommend: "نص يوم ممتع لكل الأعمار.",
    areaId: "city-park",
    duration: "ساعتين ونص تقريبًا",
    priceType: "paid",
    bookingStatus: "بدون حجز",
    bestTime: "الصبح",
    tip: "مفتوحة كل يوم من السنة. الساعات حسب الشهر (من 31 أكتوبر لآخر فبراير 9:00–16:00 وآخر دخول 15:00). 24 و31 ديسمبر 2026: 9:00–13:00 وآخر دخول 12:00. تحت 14 سنة ما بيدخلوا بدون بالغ.",
    officialUrl: "https://zoobudapest.com/en",
    mustSee: false,
    address: "Állatkerti krt. 6-12, 1146 Budapest",
    priceText: "5,900 HUF (بالغ) · طفل 2–18: 4,200",
    hours: variable("يناير–فبراير 9–16 · مارس 9–17 (ويكند 17:30) · أبريل 9–17:30 (ويكند 18) · مايو–أغسطس 9–18 (ويكند 19) · سبتمبر 9–17:30 (ويكند 18) · أكتوبر 9–17 (ويكند 17:30) · 31 أكتوبر–ديسمبر 9–16 · آخر دخول قبل ساعة", "https://zoobudapest.com/en/for-visitors/opening-hours/", "zoobudapest.com (official)"),
    coordinates: { lat: 47.517311, lng: 19.07734 }, // OSM node/9104208377 entrance=main, Állatkerti krt. 2-4
  }),
  attraction({
    id: "house-of-music",
    name: "House of Music Hungary: Dimensions of Sound",
    mapsQuery: "House of Music Hungary",
    description: "معرض تفاعلي عن تاريخ الموسيقى الأوروبية والمجرية، بسماعات وبمسارك، تحت مبنى بيت الموسيقى بحديقة المدينة.",
    whyRecommend: "تجربة صوتية مختلفة، وبدون حدود عمر.",
    areaId: "city-park",
    duration: "ساعتين (المتحف بيقترح 2–3 ساعات)",
    priceType: "paid",
    bookingStatus: "يفضل مسبقًا",
    bestTime: "أي وقت بالنهار",
    tip: "الدخول بفترات كل نص ساعة (10:15، 10:45...)؛ آخر دخول 16:15 (الجمعة 17:45). مسكّر الإثنين وأول ثلاثاء بكل شهر. تذاكر الويكند بتخلص بسرعة. خزانة الملابس إلزامية.",
    officialUrl: "https://zenehaza.hu/en/occasion/dimensions-of-sound-musical-journey-through-space-and-time",
    mustSee: false,
    address: "Olof Palme sétány 3, 1146 Budapest",
    // zenehaza.hu (occasion page): Tue-Thu, Sat, Sun 10:15-17:50, last admission 16:15; Fri 10:15-19:50, last 17:45; closed Monday.
    // Location page: also closed the first Tuesday of each month (stricter rule kept, as date exceptions below).
    // `variable` since 2026-11-16 (customer text NOT yet reviewed): planning hours unchanged (PLANNING_HOURS); the year-end holidays are unconfirmed.
    hours: variable("الثلاثاء–الأحد 10:15–17:50، الجمعة لحد 19:50 · آخر دخول 16:15 (الجمعة 17:45) · الإثنين وأول ثلاثاء بكل شهر مسكّر", "https://zenehaza.hu/en/opening-hours", "zenehaza.hu (official)", ["monday"]),
    coordinates: { lat: 47.512794, lng: 19.083528 }, // OSM node/9344029111 entrance=main
  }),
  // 2026-12-02 (owner: complete the short days with places whose data is complete; trips of 5+ days only, LONG_TRIP_PLACE_IDS). Moved
  // here from the guide's own list (same id and photo), so the guide shows this one entry.
  attraction({
    id: "museum-of-ethnography",
    name: "Museum of Ethnography (Néprajzi Múzeum)",
    mapsQuery: "Néprajzi Múzeum Dózsa György út 35",
    description: "متحف الإثنوغرافيا بمبناه الجديد بحديقة المدينة، عن ثقافات الشعوب وحياتها اليومية.",
    whyRecommend: "تجربة ثقافية مختلفة عن المتاحف الكلاسيكية، جنب ساحة الأبطال.",
    areaId: "city-park",
    duration: "ساعة ونص تقريبًا",
    priceType: "paid",
    bookingStatus: "بدون حجز",
    bestTime: "أي يوم من الثلاثاء للأحد",
    tip: "مسكّر الإثنين، وشباك التذاكر لحد 17:30. مسكّر 24–26 ديسمبر 2026 و31 ديسمبر و1 يناير 2027. ساعات السطح الأخضر مش نفس ساعات المعارض.",
    officialUrl: "https://www.neprajz.hu/en/",
    mustSee: false,
    address: "Dózsa György út 35, 1146 Budapest",
    priceText: "المجموعة + ZOOM 4,900 HUF (بالغ) · ZOOM لحاله 1,700 · All-in 5,500",
    // neprajz.hu/en/latogatasok/nyitvatartas.html (read 2026-12-02): exhibitions Tuesday-Sunday 10:00-18:00, ticket office until 17:30,
    // Monday closed (the entrance hall only). Holidays in PLANNING_HOURS.
    hours: fixed(days(TUE_TO_SUN, ["10:00", "18:00"]), "https://www.neprajz.hu/en/latogatasok/nyitvatartas.html", "neprajz.hu (official)"),
    coordinates: { lat: 47.5121673, lng: 19.0806567 }, // OSM relation/13957874 tourism=museum (no entrance node is tagged on the museum)
  }),
  attraction({
    id: "margaret-island",
    name: "Margaret Island (Margitsziget)",
    mapsQuery: "Margaret Island",
    description: "جزيرة خضرا بنص الدانوب: حدائق وممرات وبرج المي.",
    whyRecommend: "أكبر مساحة خضرا بوسط المدينة، ومشي هادي.",
    areaId: "margaret-island",
    duration: "ساعة ونص تقريبًا",
    priceType: "free",
    bookingStatus: "بدون حجز",
    bestTime: "بعد الظهر",
    tip: "النقطة بالخطة عند النافورة.",
    mustSee: false,
    address: "Margitsziget, 1007 Budapest",
    locationLabel: "نقطة مقترحة للبدء",
    coordinates: { lat: 47.5187875, lng: 19.0448154 }, // OSM way/180740489 Zenélő szökőkút
  }),
  // ── Suggestions only (no planner metadata: never scheduled, never offered by "add") ──────────────
  attraction({
    id: "szechenyi-bath",
    name: "Széchenyi Thermal Bath",
    mapsQuery: "Széchenyi Thermal Bath",
    description: "أشهر حمّام حراري ببودابست، مسابح داخلية وخارجية، مختلط بلباس سباحة.",
    whyRecommend: "تجربة الحمّامات الحرارية.",
    areaId: "city-park",
    duration: "2.5–3 ساعات",
    priceType: "paid",
    bookingStatus: "يفضل مسبقًا",
    bestTime: "بعد الظهر",
    tip: "⚠️ بشرط: ممنوع تحت 14 سنة من 1 أغسطس 2025 (إلا بشهادة طبية موافق عليها مسبقًا). مختلط، بلباس سباحة مخصص بس (منه البوركيني). التذاكر الأونلاين ما بترجع ولا بتتغير.",
    officialUrl: "https://www.szechenyibath.hu",
    mustSee: false,
    address: "Állatkerti krt. 9-11, 1146 Budapest",
    priceText: "13,200 HUF (الإثنين–الخميس) · 14,800 (الجمعة والويكند) · 15,800 (الأعياد)",
    hours: fixed({ ...days(["monday", "tuesday", "wednesday", "thursday"], ["07:00", "20:00"]), friday: [{ open: "07:00", close: "22:00" }], ...days(["saturday", "sunday"], ["08:00", "20:00"]) }, "https://www.szechenyibath.hu/", "szechenyibath.hu (official)"),
    coordinates: { lat: 47.519251, lng: 19.081139 }, // OSM node/2753450424 entrance=main
  }),
  attraction({
    id: "hospital-in-the-rock",
    name: "Hospital in the Rock (conditional)",
    mapsQuery: "Hospital in the Rock",
    description: "مستشفى وملجأ نووي تحت تلة القلعة، بجولة مرشدة 60 دقيقة.",
    whyRecommend: "تاريخ الحرب العالمية الثانية والحرب الباردة.",
    areaId: "castle-hill",
    duration: "ساعة",
    priceType: "paid",
    bookingStatus: "يفضل مسبقًا",
    bestTime: "أي وقت بالنهار",
    tip: "⚠️ بشرط: ممنوع تحت 6 سنين، ومش منصوح فيه تحت 12. بجولة بس، كل يوم 10:00–19:00 وآخر جولة 18:00؛ الجولات بمواعيد ثابتة بتنحجز، فما انحطت بالجدول. البرنامج بالإنجليزي 30 EUR للبالغ بيندفع بالفورنت.",
    officialUrl: "https://www.sziklakorhaz.eu/en",
    mustSee: false,
    address: "Lovas út 4/c, 1012 Budapest",
    priceText: "30 EUR (بالغ، بالإنجليزي، بيندفع بالفورنت)",
    coordinates: { lat: 47.500722, lng: 19.031529 }, // OSM node/5124313362 entrance=main
  }),

  // ── Added 2026-11-21 (fix/budapest-experience): longer trips and single-interest trips. Hours and prices read on the official site
  // that day (each source on its entry); coordinates from OpenStreetMap (Nominatim, same day). Holiday hours not published there are
  // planning exclusions on the year-end dates (PLANNING_HOURS), never called closed.
  attraction({
    id: "house-of-terror",
    name: "House of Terror (Terror Háza)",
    mapsQuery: "House of Terror Museum",
    description: "متحف عن الحكم النازي والشيوعي بهنغاريا، بالمبنى اللي كان مقر الشرطة السياسية على شارع Andrássy.",
    whyRecommend: "من أقوى متاحف التاريخ الحديث بالمدينة.",
    areaId: "terezvaros",
    duration: "ساعة ونص تقريبًا",
    priceType: "paid",
    bookingStatus: "بدون حجز",
    bestTime: "أي وقت بالنهار",
    tip: "الشباك بيسكّر 17:30. التذاكر من المتحف بس، ما في شراء أونلاين. ممكن يكون في دور على المدخل.",
    officialUrl: "https://www.terrorhaza.hu/en",
    mustSee: false,
    address: "Andrássy út 60, 1062 Budapest",
    priceText: "4,000 HUF (بالغ، كامل)",
    hours: variable("الثلاثاء–الأحد 10:00–18:00، الشباك بيسكّر 17:30 · الإثنين مسكّر", "https://www.terrorhaza.hu/en/visitor-information", "terrorhaza.hu (official)", ["monday"]),
    coordinates: { lat: 47.5068969, lng: 19.0650193 }, // OSM relation/2203495 tourism=museum, Andrássy út 60
  }),
  attraction({
    id: "holocaust-memorial-center",
    name: "Holocaust Memorial Center (Holokauszt Emlékközpont)",
    mapsQuery: "Holocaust Memorial Center Budapest",
    description: "معرض دائم عن الهولوكوست بهنغاريا، حوالين كنيس Páva utca المرمَّم.",
    whyRecommend: "معرض موثّق ومؤثّر، وبعيد عن زحمة الوسط.",
    areaId: "ferencvaros",
    duration: "ساعة وربع تقريبًا",
    priceType: "paid",
    bookingStatus: "بدون حجز",
    bestTime: "أي وقت بالنهار",
    tip: "الشباك بيسكّر 17:00. الدخول ببلاش بأيام وطنية بيعلن عنها المتحف (مثلًا 20 أغسطس و23 أكتوبر).",
    officialUrl: "https://hdke.hu/en",
    mustSee: false,
    address: "Páva u. 39, 1094 Budapest",
    priceText: "3,600 HUF (بالغ، كامل)",
    hours: variable("الثلاثاء–الأحد 10:00–18:00، الشباك بيسكّر 17:00 · الإثنين مسكّر", "https://hdke.hu/en/about-us/visitors/opening-hours/", "hdke.hu (official)", ["monday"]),
    coordinates: { lat: 47.4836634, lng: 19.0738402 }, // OSM way/106079286 tourism=museum, Páva utca 39
  }),
  attraction({
    id: "castle-museum",
    name: "Budapest History Museum – Castle Museum (Vármúzeum)",
    mapsQuery: "Budapest History Museum Castle Museum",
    description: "تاريخ بودابست من البدايات لليوم، مع قاعات القصر الملكي القديم، بمبنى E بقصر Buda.",
    whyRecommend: "بيكمّل زيارة تلة القلعة بقصة المدينة نفسها.",
    areaId: "castle-hill",
    duration: "ساعة ونص تقريبًا",
    priceType: "paid",
    bookingStatus: "بدون حجز",
    bestTime: "أي وقت بالنهار",
    tip: "آخر دخول 17:30. المدخل من ساحة الأسود (Oroszlános udvar) بقصر Buda.",
    officialUrl: "https://varmuzeum.hu/en/",
    mustSee: false,
    address: "Szent György tér 2, Buda Castle Building E, 1014 Budapest",
    priceText: "3,800 HUF (بالغ)",
    hours: variable("كل يوم 10:00–18:00 · آخر دخول 17:30 · مسكّر 10 و24 و25 و26 ديسمبر 2026", "https://varmuzeum.hu/en/visit/", "varmuzeum.hu (official, BHM)"),
    coordinates: { lat: 47.4954582, lng: 19.0404987 }, // OSM node/735191228 tourism=museum, Szent György tér 2
  }),
  attraction({
    id: "buda-castle-terraces",
    name: "Buda Castle Palace terraces (Savoy Terrace)",
    mapsQuery: "Savoy Terrace Buda Castle",
    description: "ساحات وتراسات قصر Buda الملكي من برا، مع تمثال الأمير Eugene of Savoy وإطلالة على الدانوب وPest.",
    whyRecommend: "من أوسع الإطلالات على النهر، ومجانية.",
    areaId: "castle-hill",
    duration: "40 دقيقة تقريبًا",
    priceType: "free",
    bookingStatus: "بدون حجز",
    bestTime: "قبل الغروب",
    tip: "ساحات مفتوحة؛ الدخول لجوا المتاحف بتذكرة.",
    mustSee: false,
    address: "Savoyai terasz, 1013 Budapest",
    coordinates: { lat: 47.4961937, lng: 19.040256 }, // OSM way/420323794 Savoyai terasz (pedestrian terrace)
  }),
  attraction({
    id: "varkert-bazar",
    name: "Castle Garden Bazaar (Várkert Bazár)",
    mapsQuery: "Várkert Bazár",
    description: "حديقة ودرج نيو-رينيسانس على سفح تلة القلعة جنب النهر، مع مصاعد وأدراج لفوق.",
    whyRecommend: "طريق جميل ومريح بين ضفة النهر وقصر Buda.",
    areaId: "castle-hill",
    duration: "30 دقيقة تقريبًا",
    priceType: "free",
    bookingStatus: "بدون حجز",
    bestTime: "أي وقت",
    tip: "الحديقة مفتوحة كل يوم 6:00–24:00.",
    officialUrl: "https://varkertbazar.hu/en",
    mustSee: false,
    address: "Ybl Miklós tér 6, 1013 Budapest",
    hours: fixed(everyDay(["06:00", "23:59"]), "https://varkertbazar.hu/en", "varkertbazar.hu (official: Neo-renaissance Garden every day 6:00-24:00)"),
    coordinates: { lat: 47.4943043, lng: 19.0425436 }, // OSM way/429676482 leisure=park "Neoreneszánsz kert"
  }),
  attraction({
    id: "liberty-square",
    name: "Liberty Square (Szabadság tér)",
    mapsQuery: "Szabadság tér Budapest",
    description: "ساحة كبيرة بين البنوك والسفارات، فيها نصب الجيش السوفيتي ونصب ضحايا الاحتلال الألماني.",
    whyRecommend: "محطة قصيرة على طريق البرلمان، فيها تاريخ القرن العشرين.",
    areaId: "lipotvaros",
    duration: "20 دقيقة",
    priceType: "free",
    bookingStatus: "بدون حجز",
    bestTime: "أي وقت",
    tip: "",
    mustSee: false,
    address: "Szabadság tér, 1054 Budapest",
    coordinates: { lat: 47.503786, lng: 19.0497472 }, // OSM way/24000762 Szabadság tér (a point on the square)
  }),
  attraction({
    id: "danube-promenade",
    name: "Danube Promenade (Dunakorzó)",
    mapsQuery: "Dunakorzó Budapest",
    description: "ممشى على ضفة Pest بين ساحة Vigadó وجسر Elisabeth، مقابل تلة القلعة.",
    whyRecommend: "أحلى مشي على النهر، وبالليل القلعة مضوية.",
    areaId: "belvaros",
    duration: "30 دقيقة تقريبًا",
    priceType: "free",
    bookingStatus: "بدون حجز",
    bestTime: "أي وقت",
    tip: "",
    mustSee: false,
    address: "Dunakorzó, 1052 Budapest",
    coordinates: { lat: 47.4940715, lng: 19.0494647 }, // OSM way/473576972 Dunakorzó (pedestrian, Vigadó tér stretch)
  }),
  attraction({
    id: "liberty-bridge",
    name: "Liberty Bridge (Szabadság híd)",
    mapsQuery: "Liberty Bridge Budapest",
    description: "الجسر الأخضر بين السوق المركزي وتلة Gellért.",
    whyRecommend: "عبور قصير بإطلالة على النهر وتلة Gellért.",
    areaId: "belvaros",
    duration: "15 دقيقة",
    priceType: "free",
    bookingStatus: "بدون حجز",
    bestTime: "أي وقت",
    tip: "",
    mustSee: false,
    address: "Szabadság híd, 1093 Budapest",
    coordinates: { lat: 47.4857237, lng: 19.0549035 }, // OSM way/197315957 man_made=bridge (the bridge's point)
  }),
  attraction({
    id: "fuveszkert",
    name: "ELTE Botanical Garden (Füvészkert)",
    mapsQuery: "ELTE Füvészkert",
    description: "أقدم حديقة نباتية بهنغاريا، فيها دفيئات وبحيرة صغيرة بوسط Józsefváros.",
    whyRecommend: "استراحة خضرا وهادية بنص المدينة.",
    areaId: "ferencvaros",
    duration: "ساعة تقريبًا",
    priceType: "paid",
    bookingStatus: "بدون حجز",
    bestTime: "أي وقت بالنهار",
    tip: "الحديقة بتستقبل مناسبات وتصوير، وممكن تسكّر للزوار بأيام معيّنة: شوف الموقع قبل ما تروح.",
    officialUrl: "https://www.fuveszkert.org",
    mustSee: false,
    address: "Illés u. 25, 1083 Budapest",
    priceText: "2,200 HUF (بالغ)",
    hours: variable("كل يوم: من 1 أبريل لـ31 أكتوبر 9:00–17:00 (آخر دخول 16:30) · من 1 نوفمبر لـ31 مارس 9:00–16:00 (آخر دخول 15:30) · مسكّرة 21 ديسمبر 2026–3 يناير 2027", "https://www.fuveszkert.org/nyitvatartas/", "fuveszkert.org (official)"),
    coordinates: { lat: 47.4845424, lng: 19.0841915 }, // OSM relation/18561789 leisure=garden, Illés utca 25
  }),
  // 2026-12-02 (owner: complete the short nature days with real nature places whose data is complete; 5+ days only).
  attraction({
    id: "buda-arboretum",
    name: "Buda Arboretum (Budai Arborétum)",
    mapsQuery: "Budai Arborétum",
    description: "حديقة أشجار ونباتات تابعة لجامعة MATE، على سفح تلة Gellért الجنوبي، فيها بحيرة صغيرة.",
    whyRecommend: "مشي هادي بين الأشجار، والدخول ببلاش.",
    areaId: "gellert-hill",
    duration: "ساعة تقريبًا",
    priceType: "free",
    bookingStatus: "بدون حجز",
    bestTime: "بالنهار",
    tip: "الحديقة السفلى (المدخل من Villányi út) مفتوحة كل يوم، والحديقة العليا (Ménesi út 44) أيام الأسبوع بس. ممنوع الكلاب والدراجات. في قراد كتير: البس طويل.",
    officialUrl: "https://budaiarboretum.uni-mate.hu/",
    mustSee: false,
    address: "Villányi út 29-43, 1118 Budapest",
    // budaiarboretum.uni-mate.hu/nyitvatartas (updated 22 Oct 2026, read 2026-12-02): lower garden every day incl. Sundays and holidays,
    // 24 Oct-28 Feb 8:00-16:00, 1 Mar-23 Oct 8:00-18:00; upper garden weekdays only. /latogatasi-szabalyok: free entry during opening hours.
    hours: variable("الحديقة السفلى كل يوم: من 24 أكتوبر لآخر فبراير 8:00–16:00 · من 1 مارس لـ23 أكتوبر 8:00–18:00 · الحديقة العليا أيام الأسبوع بس", "https://budaiarboretum.uni-mate.hu/nyitvatartas", "budaiarboretum.uni-mate.hu (official, updated 2026-10-22)"),
    coordinates: { lat: 47.4809181, lng: 19.040175 }, // OSM node/4576600501 barrier=gate, Villányi út 29-43 (opening_hours Mo-Su 08:00-16:00)
  }),

  // ── Nature inside the city (2026-11-21, round 3; owner: real nature places, no padding, no trips outside the city) ──
  attraction({
    id: "normafa-loop",
    name: "Normafa forest loop (János Hill)",
    mapsQuery: "Normafa",
    description: "حلقة مشي رسمية بغابات تلة János، من Normafa باتجاه برج Elizabeth: 6.6 كم بساعتين تقريبًا، وصعود 234 متر.",
    whyRecommend: "غابة وإطلالات على أعلى تلة ببودابست، جوا المدينة.",
    areaId: "buda-hills",
    duration: "ساعتين تقريبًا",
    priceType: "free",
    bookingStatus: "بدون حجز",
    bestTime: "الصبح أو قبل الظهر",
    tip: "المسار متوسط الصعوبة (صعود متواصل، وقطعة أشد قبل البرج). الحلقة بتوصل لبرج Elizabeth وبتكمّل من الساحة اللي تحته، وما بتحتاج دخوله. البرج نفسه مسكّر من فبراير 2026 حسب مصادر محلية، والقمة والمسارات حواليه مفتوحة. لبس مريح للمشي.",
    officialUrl: "https://normafapark.hu/turautvonalak/korut-normafanal",
    mustSee: false,
    address: "Normafa, 1121 Budapest",
    // Open-air forest, no opening hours: planned in daylight only (PLANNING_HOURS: a window up to the monthly sunset estimate).
    hours: variable("غابة مفتوحة؛ بالخطة بضوّ النهار بس", "https://normafapark.hu/turautvonalak/korut-normafanal", "normafapark.hu (official park site of the district): route «Körút a Normafánál», 6.6 km, 2.0 h, +234 m"),
    coordinates: { lat: 47.5027982, lng: 18.9664716 }, // OSM way/304437438 "Normafa Síház" (the route's start, per the official route page)
  }),
  attraction({
    id: "szemlo-hegyi-cave",
    name: "Szemlő-hegyi Cave (guided tour)",
    mapsQuery: "Szemlő-hegyi-barlang",
    description: "مغارة كلسية تحت تلال Buda، بتنزار بجولة مرشدة ساعة تقريبًا.",
    whyRecommend: "طبيعة تحت الأرض جوا المدينة، وأسهل من مغاور بودابست التانية.",
    areaId: "szemlohegy",
    duration: "ساعة",
    priceType: "paid",
    bookingStatus: "بدون حجز",
    bestTime: "أي وقت بالنهار",
    tip: "جولة كل ساعة من 10:00 لـ16:00، والجولة بالهنغاري. الحرارة جوا 12°م: خذ جاكيت حتى بالصيف. مسكّرة الثلاثاء (إلا بالأعياد الرسمية).",
    officialUrl: "https://www.dunaipoly.hu/en/places/interpretation-sites/szemlo-hegyi-cave",
    mustSee: false,
    address: "Pusztaszeri út 35, 1025 Budapest",
    priceText: "3,900 HUF (بالغ)",
    hours: fixed(days(["monday", "wednesday", "thursday", "friday", "saturday", "sunday"], ["10:00", "17:00"]), "https://www.dunaipoly.hu/en/places/interpretation-sites/szemlo-hegyi-cave", "dunaipoly.hu (official, Duna-Ipoly National Park): every day except Tuesday; tours on the hour 10:00-16:00, about 1 hour"),
    coordinates: { lat: 47.5284842, lng: 19.0257467 }, // OSM node/871138885 natural=cave_entrance, Pusztaszeri út 35
  }),

  // ── 2026-12-03 (owner: Budapest up to 10 days). Planned on trips of TEN_DAY_FROM_DAYS+ days only (budapestCityModule.ts), so trips of
  // 1-7 days are built exactly as before; the "add" button may still offer them. Dohány moved here from the guide's own list (same id,
  // photo and source), so the guide shows this one entry. Sources read 2026-12-03 (docs/budapest/ten-days-2026-12-03.md).
  attraction({
    id: "dohany-street-synagogue",
    name: "Dohány Street Synagogue",
    mapsQuery: "Dohány Street Synagogue",
    description: "الكنيس الكبير بشارع Dohány، مع المتحف اليهودي جنبه، بالحي السابع.",
    whyRecommend: "معلم تاريخي وديني أساسي بالحي اليهودي القديم.",
    areaId: "erzsebetvaros",
    duration: "1 ساعة تقريبًا",
    priceType: "paid",
    bookingStatus: "يفضل مسبقًا",
    bestTime: "الصبح، ومش يوم السبت",
    tip: "السبت مسكّر دايمًا، ومسكّر 24–25 ديسمبر. آخر دخول قبل الإغلاق بساعة. لازم لبس محتشم (بدون شورت أو بلوزة بلا أكمام)، والرجال بيغطّوا راسهم، وفي تفتيش أمني على الباب.",
    officialUrl: "https://jewishtourhungary.com/en/opening",
    mustSee: false,
    address: "Dohány utca 2, 1074 Budapest",
    priceText: "السعر حسب التذكرة — شوف الموقع الرسمي",
    // jewishtourhungary.com/en/opening (read 2026-12-03): 2 Nov-31 Dec 2026 Sun-Thu 10:00-16:00, Fri 10:00-14:00, last entry one hour
    // before closing; closed every Saturday; closed 24-25 Dec. 2027 hours not published (exclusions in PLANNING_HOURS).
    hours: fixed({ ...days(["sunday", "monday", "tuesday", "wednesday", "thursday"], ["10:00", "16:00"]), friday: [{ open: "10:00", close: "14:00" }] }, "https://jewishtourhungary.com/en/opening", "jewishtourhungary.com (official)"),
    coordinates: { lat: 47.4959071, lng: 19.0606139 }, // Google Maps place, 2026-11-30 (the guide's point)
  }),
  attraction({
    id: "ludwig-museum",
    name: "Ludwig Museum (Müpa)",
    mapsQuery: "Ludwig Museum Komor Marcell utca 1",
    description: "متحف الفن المعاصر بمبنى Müpa على ضفة الدانوب بجنوب Pest: فن البوب الأمريكي وفن أوروبا الوسطى والشرقية.",
    whyRecommend: "فن حديث بعيد عن المتاحف الكلاسيكية، بمبنى حديث على النهر.",
    areaId: "ferencvaros",
    duration: "ساعة ونص تقريبًا",
    priceType: "paid",
    bookingStatus: "بدون حجز",
    bestTime: "أي يوم من الثلاثاء للأحد",
    tip: "مسكّر الإثنين. المجموعة الدائمة لحد 18:00 والمعارض المؤقتة لحد 20:00، والمعارض بتتغيّر: شوف شو معروض بتاريخك. مواعيد الأعياد مش مأكدة.",
    officialUrl: "https://www.ludwigmuseum.hu/en/opening-hours-and-ticket-prices",
    mustSee: false,
    address: "Komor Marcell utca 1, 1095 Budapest",
    priceText: "من 3,300 HUF (معرض واحد) — شوف الموقع الرسمي",
    // ludwigmuseum.hu/en/opening-hours-and-ticket-prices (owner research read 2026-12-03): Monday closed; temporary exhibitions to 20:00,
    // permanent collection to 18:00. Planned on the narrower 10:00-18:00. The special-opening-hours page names weekdays that do not match
    // the 2026 dates: not used (holidays unconfirmed, PLANNING_HOURS).
    hours: fixed(days(TUE_TO_SUN, ["10:00", "18:00"]), "https://www.ludwigmuseum.hu/en/opening-hours-and-ticket-prices", "ludwigmuseum.hu (official)"),
    coordinates: { lat: 47.4696514, lng: 19.0709855 }, // Google Maps place "Ludwig Museum", 2026-12-03
  }),
  attraction({
    id: "pinball-museum",
    name: "Budapest Pinball Museum (Flippermúzeum)",
    mapsQuery: "Flippermúzeum Radnóti Miklós utca 18",
    description: "قبو فيه أكتر من 140 آلة فليبر وألعاب أركيد قديمة، والتذكرة بتشمل اللعب.",
    whyRecommend: "تجربة مرحة وتفاعلية، مش متحف تتفرج فيه بس.",
    areaId: "ujlipotvaros",
    duration: "ساعة ونص تقريبًا",
    priceType: "paid",
    bookingStatus: "بدون حجز",
    bestTime: "العصر أو المسا",
    tip: "مسكّر الإثنين والثلاثاء. الأربعاء–الجمعة من 16:00، السبت من 13:00، الأحد من 11:00. تحت 14 سنة مع الأهل. مواعيد الأعياد مش مأكدة.",
    officialUrl: "https://flippermuzeum.hu/en/contact-prices/",
    mustSee: false,
    address: "Radnóti Miklós utca 18, 1137 Budapest",
    priceText: "5,500 HUF (بالغ، مع اللعب)",
    // flippermuzeum.hu/en/contact-prices/ and /en/house-rules/ (owner research read 2026-12-03): Wed-Fri 16:00-24:00, Sat 13:00-24:00,
    // Sun 11:00-22:00, Mon-Tue closed; adult 5,500 HUF with play; under 14 with parents. Holiday hours not published.
    hours: fixed({ ...days(["wednesday", "thursday", "friday"], ["16:00", "24:00"]), saturday: [{ open: "13:00", close: "24:00" }], sunday: [{ open: "11:00", close: "22:00" }] }, "https://flippermuzeum.hu/en/contact-prices/", "flippermuzeum.hu (official)"),
    coordinates: { lat: 47.5146449, lng: 19.0544052 }, // Google Maps place "Flippermúzeum", 2026-12-03
  }),
  attraction({
    id: "aquincum",
    name: "Aquincum Museum and Archaeological Park",
    mapsQuery: "Aquincum Museum Szentendrei út 135",
    description: "آثار مدينة Aquincum الرومانية بـÓbuda: حديقة أثرية كبيرة ومتحف.",
    whyRecommend: "أقدم تاريخ بودابست، من أيام الرومان.",
    areaId: "obuda",
    duration: "ساعتين تقريبًا",
    priceType: "paid",
    bookingStatus: "بدون حجز",
    bestTime: "الصبح، بيوم ناشف",
    tip: "مسكّر الإثنين. بالشتا 10:00–16:00 وآخر دخول 15:30، والحديقة الأثرية بتفتح إذا الطقس ناشف ومش زلق. مسكّر من 1 لـ31 يناير 2027 للصيانة، ومسكّر 24–26 و28 و31 ديسمبر.",
    officialUrl: "https://www.aquincum.hu/en/latogatoknak/hasznos-informaciok/nyitva-tartas/",
    mustSee: false,
    address: "Szentendrei út 135, 1031 Budapest",
    priceText: "3,000 HUF (بالغ)",
    // aquincum.hu/en/latogatoknak/hasznos-informaciok/nyitva-tartas/ (read 2026-12-03): Monday closed; 1 Nov-31 Mar exhibitions and park
    // Tue-Sun 10:00-16:00, last entry 15:30 (park only if dry and not slippery). Summer (1 Apr-31 Oct): museum 10:00-18:00, last entry 17:30
    // (same site, read 2026-11-29). Dated closures in PLANNING_HOURS. Price: /jegyarak/ (read 2026-12-03) adult 3,000 HUF.
    hours: fixed(days(TUE_TO_SUN, ["10:00", "16:00"]), "https://www.aquincum.hu/en/latogatoknak/hasznos-informaciok/nyitva-tartas/", "aquincum.hu (official)"),
    coordinates: { lat: 47.5627729, lng: 19.0487021 }, // Google Maps place "Aquincum Museum", 2026-12-03
  }),
  // ── 2026-12-12 (owner: «حط الحمامات بلخطط», reversing the 2026-11-13 rule for these baths): Rudas and Lukács for judged trips only
  // (JUDGED_ONLY_PLACE_IDS, the second build before payment), like Széchenyi. Moved from the guide's own lists (same ids and photos); the guide
  // keeps showing them with the baths (budapest-guide.ts). Hours from each bath's official opening-hours page (read 2026-12-12; the same
  // holiday hours are on Google Maps). The planner uses the pool hours (pools vacated 20 min before closing) and the cash desk (closes 1 h
  // before closing): PLANNING_HOURS.
  attraction({
    id: "rudas-baths",
    name: "Rudas Baths (Rudas Gyógyfürdő)",
    mapsQuery: "Rudas Gyógyfürdő Döbrentei tér 9",
    description: "حمّام حراري تاريخي من القرن 16 على ضفة Buda، فيه حمّام تركي تحت قبة، ومسابح حرارية وجاكوزي على السطح بإطلالة على الدانوب.",
    whyRecommend: "أجمل حمّام تركي ببودابست، والجاكوزي على السطح من أحلى الإطلالات على المدينة.",
    areaId: "gellert-hill",
    duration: "ساعتين ونص",
    priceType: "paid",
    bookingStatus: "يفضل مسبقًا",
    bestTime: "بعد الظهر",
    tip: "ممنوع تحت 14 سنة. مختلط بلباس سباحة: من 14 ديسمبر 2026 لـ6 يناير 2027 كل يوم، وبباقي السنة الحمّام التركي للرجال بس الأربعاء وصبح الإثنين والخميس والجمعة، وللنساء بس الثلاثاء. الشباك بيسكّر قبل الإغلاق بساعة، والطلوع من الأحواض قبله بـ20 دقيقة.",
    officialUrl: "https://www.rudasfurdo.hu/en/opening-hours",
    mustSee: false,
    address: "Döbrentei tér 9, 1013 Budapest",
    priceText: "12,000 HUF (الإثنين–الخميس) · 15,000 (الجمعة–الأحد) · 16,000 (الفترات المميزة)",
    hours: fixed({ monday: [{ open: "06:00", close: "22:00" }], ...days(["tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"], ["06:00", "20:00"]) }, "https://www.rudasfurdo.hu/en/opening-hours", "rudasfurdo.hu (official opening hours)"),
    coordinates: { lat: 47.4891599, lng: 19.0479716 }, // Google Maps place "Rudas Thermal Bath", 2026-12-12
  }),
  attraction({
    id: "lukacs-baths",
    name: "Lukács Baths (Lukács Gyógyfürdő)",
    mapsQuery: "Lukács Gyógyfürdő Frankel Leó út 25",
    description: "حمّام حراري بضفة Buda قريب من جسر Margaret، فيه مسابح داخلية وخارجية وساونا، أهدى وأقل سيّاح من Széchenyi.",
    whyRecommend: "حمّام حراري محلي وهادي، بيستعمله أهل المدينة.",
    areaId: "margaret-island",
    duration: "ساعتين",
    priceType: "paid",
    bookingStatus: "بدون حجز",
    bestTime: "بعد الظهر",
    tip: "مختلط بلباس سباحة. الشباك بيسكّر قبل الإغلاق بساعة، والطلوع من الأحواض قبله بـ20 دقيقة. من 18 ديسمبر 2026 لـ6 يناير 2027 بساعات وأسعار نهاية الأسبوع.",
    officialUrl: "https://www.lukacsfurdo.hu/en/opening-hours",
    mustSee: false,
    address: "Frankel Leó út 25–29, 1023 Budapest",
    priceText: "7,000 HUF (الإثنين–الخميس) · 8,000 (الجمعة–الأحد والأعياد)",
    hours: fixed({ ...days(["monday", "wednesday", "thursday", "friday", "saturday", "sunday"], ["07:00", "19:00"]), tuesday: [{ open: "07:00", close: "22:00" }] }, "https://www.lukacsfurdo.hu/en/opening-hours", "lukacsfurdo.hu (official opening hours)"),
    coordinates: { lat: 47.5177775, lng: 19.0368998 }, // Google Maps place "Lukacs Baths", 2026-12-12
  }),
  // ── 2026-12-12 (owner: «زيد اماكن بودابست»): six places for the trips judged before payment only (8+ days, dated trips over the year-end
  // holidays, nature-only trips of 3+ days: budapestCityModule.ts JUDGED_ONLY_PLACE_IDS), so every other trip is built as before. Hours
  // read on each place's own site on 2026-12-12 (docs/budapest/places-2026-12-12.md). Memento Park and the Pál-völgyi Cave moved here from
  // the guide's own lists (same ids, photos and sources), so the guide shows one entry each.
  attraction({
    id: "budapest-eye",
    name: "Budapest Eye (Óriáskerék)",
    mapsQuery: "Budapest Eye Erzsébet tér",
    description: "عجلة دوّارة بارتفاع 65 متر بساحة Erzsébet، جنب الكاتدرائية. الدورة حوالي 8 دقايق بكابينة مسكّرة ودافية.",
    whyRecommend: "إطلالة على وسط Pest والكاتدرائية من فوق، وأحلى بالمسا مع الأضواء.",
    areaId: "lipotvaros",
    duration: "نص ساعة مع الدور",
    priceType: "paid",
    bookingStatus: "بدون حجز",
    bestTime: "المسا",
    tip: "فاتحة كل أيام السنة: الأحد–الخميس 11:00–23:00، الجمعة والسبت 11:00–24:00. التذكرة من الشباك جنب العجلة.",
    officialUrl: "https://oriaskerek.com/",
    mustSee: false,
    address: "Erzsébet tér, 1051 Budapest",
    priceText: "4,900 HUF (بالغ)",
    // oriaskerek.com, /latogatoi-informaciok/ and /gyakran-ismetelt-kerdesek/ (read 2026-12-12): Mon-Thu and Sun 11:00-23:00, Fri-Sat
    // 11:00-24:00, "open every day of the year (365 days)"; standard ticket 4,900 HUF; the ride about 8 minutes.
    hours: fixed({ ...days(["monday", "tuesday", "wednesday", "thursday", "sunday"], ["11:00", "23:00"]), ...days(["friday", "saturday"], ["11:00", "24:00"]) }, "https://oriaskerek.com/latogatoi-informaciok/", "oriaskerek.com (official): open every day of the year"),
    coordinates: { lat: 47.4981503, lng: 19.0520441 }, // Google Maps place "Ferris Wheel of Budapest", 2026-12-12
  }),
  attraction({
    id: "city-park-ice-rink",
    name: "City Park Ice Rink (Városligeti Műjégpálya)",
    mapsQuery: "Városligeti Műjégpálya Olof Palme sétány 5",
    description: "حلبة تزلج على الجليد بالهوا الطلق بحديقة المدينة، قدّام قلعة Vajdahunyad. من أكبر حلبات أوروبا وأقدمها.",
    whyRecommend: "تجربة شتوية ممتعة للكل، والمكان حلو كتير بالليل مع الأضواء.",
    areaId: "city-park",
    duration: "ساعة ونص",
    priceType: "paid",
    bookingStatus: "يفضل مسبقًا",
    bestTime: "العصر أو المسا",
    tip: "بتفتح بموسم الشتا بس، لحد آخر فبراير 2027. التزلج بفترتين باليوم، والحلبة بتسكّر بيناتهن. الشباك بيسكّر قبل آخر الفترة بساعة. استئجار الزلاجات 3,500 HUF مع تأمين 2,000 HUF. بفترة الأعياد بتنصح الحلبة تشتري التذكرة أونلاين.",
    officialUrl: "https://mujegpalya.hu/jegyarak-es-nyitvatartas/",
    mustSee: false,
    address: "Olof Palme sétány 5, 1146 Budapest",
    priceText: "3,500 HUF (بالغ) · 4,500 HUF بالويكند وعطلة الأعياد",
    // mujegpalya.hu/jegyarak-es-nyitvatartas/ and /teli-szuneti-nyitvatartas-2026/ (the holiday table is an image, read 2026-12-12; the same
    // hours are on the Google Maps place): sessions Mon-Fri 9:00-13:00 and 17:00-21:00, Sat 10:00-14:00 and 16:00-21:00, Sun 10:00-14:00 and
    // 16:00-20:00; tickets valid to the end of the ice season, no later than 1 March 2027. Dated hours: PLANNING_HOURS.
    hours: fixed({ ...days(WEEKDAYS_ALL, ["09:00", "13:00"], ["17:00", "21:00"]), ...days(["saturday"], ["10:00", "14:00"], ["16:00", "21:00"]), ...days(["sunday"], ["10:00", "14:00"], ["16:00", "20:00"]) }, "https://mujegpalya.hu/jegyarak-es-nyitvatartas/", "mujegpalya.hu (official): winter season 2026/27"),
    coordinates: { lat: 47.5147653, lng: 19.0799971 }, // Google Maps place "City Park Ice Rink & Boating", 2026-12-12
  }),
  attraction({
    id: "natural-history-museum",
    name: "Hungarian Natural History Museum (Magyar Természettudományi Múzeum)",
    mapsQuery: "Magyar Természettudományi Múzeum Ludovika tér",
    description: "متحف التاريخ الطبيعي: هيكل حوت كبير معلّق بالمدخل، حديقة ديناصورات، وقاعات عن الحيوانات والنباتات وطبيعة حوض الكاربات.",
    whyRecommend: "متحف تفاعلي بيحبه الكبار والصغار، وبيكمّل أي رحلة طبيعة جوّا المدينة.",
    areaId: "ferencvaros",
    duration: "ساعتين",
    priceType: "paid",
    bookingStatus: "بدون حجز",
    bestTime: "أي وقت بالنهار",
    tip: "الثلاثاء–الأحد 9:00–17:00، آخر دخول 16:30. مسكّر الإثنين.",
    officialUrl: "https://www.nhmus.hu/",
    mustSee: false,
    address: "Ludovika tér 2-6, 1083 Budapest",
    priceText: "3,000 HUF (بالغ)",
    // nhmus.hu/kapcsolat/ and /araink/ (read 2026-12-12): Tue-Sun 9:00-17:00, last entry 16:30, Monday closed; adult 3,000 HUF.
    hours: fixed(days(TUE_TO_SUN, ["09:00", "17:00"]), "https://www.nhmus.hu/kapcsolat/", "nhmus.hu (official)"),
    coordinates: { lat: 47.4827268, lng: 19.0852419 }, // Google Maps place, 2026-12-12
  }),
  attraction({
    id: "fiumei-road-cemetery",
    name: "Fiumei Road Cemetery (Fiumei úti sírkert / Kerepesi temető)",
    mapsQuery: "Fiumei úti sírkert",
    description: "مقبرة تاريخية كبيرة متل حديقة، فيها مدافن كبار شخصيات المجر ومنحوتات فنية بين الشجر.",
    whyRecommend: "مشوار هادي بين الفن والتاريخ، وقليل السيّاح.",
    areaId: "ferencvaros",
    duration: "ساعة وربع",
    priceType: "free",
    bookingStatus: "بدون حجز",
    bestTime: "النهار",
    tip: "الدخول مجاني. من نوفمبر لفبراير 7:30–17:00، ومن مايو ليوليو 7:00–20:00. المدخل الرئيسي على Fiumei út.",
    officialUrl: "https://fiumeiutisirkert.nori.gov.hu/",
    mustSee: false,
    address: "Fiumei út 16-18, 1086 Budapest",
    priceText: "مجاني",
    // fiumeiutisirkert.nori.gov.hu (read 2026-12-12): monthly hours (PLANNING_HOURS); free entry. Holiday dates not on the page.
    hours: fixed(everyDay(["07:30", "17:00"]), "https://fiumeiutisirkert.nori.gov.hu/", "fiumeiutisirkert.nori.gov.hu (official, NÖRI)"),
    coordinates: { lat: 47.4959556, lng: 19.0844018 }, // Google Maps place "Fiumei Road Graveyard" (main gate, Fiumei út), 2026-12-12
  }),
  attraction({
    id: "pal-volgyi-cave",
    name: "Pál-völgyi Cave (guided tour)",
    mapsQuery: "Pál-völgyi-barlang Szépvölgyi út 162",
    description: "مغارة كلسية بتلال Buda: جولة مع دليل حوالي ساعة و500 متر بين الصواعد والهوابط، فيها درج وممرات ضيقة.",
    whyRecommend: "أجمل مغاور بودابست، وتجربة طبيعة مختلفة تحت الأرض.",
    areaId: "szemlohegy",
    duration: "ساعة",
    priceType: "paid",
    bookingStatus: "بدون حجز",
    bestTime: "أي وقت بالنهار",
    tip: "جولة كل ساعة على الربع (10:15، 11:15…)، اشتري التذكرة قبلها بـ10 دقايق. الحرارة جوّا 11°م: خذ جاكيت. ممنوع تحت 5 سنين وتحت 115 سم. مسكّرة الإثنين.",
    officialUrl: "https://www.dunaipoly.hu/en/places/interpretation-sites/pal-volgyi-cave",
    mustSee: false,
    address: "Szépvölgyi út 162, 1025 Budapest",
    priceText: "3,900 HUF (بالغ) · مخفّض 2,800",
    // dunaipoly.hu (Duna-Ipoly National Park, official; read 2026-12-12): Tue-Sun, guided tours hourly at :15 from 10:15, about 1 hour; closed
    // Mondays (except holidays) and 24-26 Dec, 31 Dec, 1 Jan. Planned with the last start at 15:15 (the page also says 10:00-16:00).
    hours: fixed(days(TUE_TO_SUN, ["10:15", "16:15"]), "https://www.dunaipoly.hu/en/places/interpretation-sites/pal-volgyi-cave", "dunaipoly.hu (official, Duna-Ipoly National Park): tours on the quarter hour"),
    coordinates: { lat: 47.5328767, lng: 19.0161206 }, // Google Maps place "Palvolgyi Cave", 2026-12-12
  }),
  attraction({
    id: "memento-park",
    name: "Memento Park",
    mapsQuery: "Memento Park Budapest",
    description: "حديقة فيها تماثيل الحقبة الشيوعية اللي انشالت من شوارع المدينة، برّا المركز.",
    whyRecommend: "لمحبي التاريخ: قصة القرن العشرين بالمدينة بمكان واحد.",
    areaId: "budafok-teteny",
    duration: "ساعة ونص",
    priceType: "paid",
    bookingStatus: "بدون حجز",
    bestTime: "النهار، بالطقس الناشف",
    tip: "من نوفمبر لأبريل كل يوم 10:00–16:00، ومن مايو لأكتوبر 10:00–18:00. بالحي 22، جنوب غرب المدينة. الأرض مش مستوية والمكان مش مجهّز لكراسي العجلات.",
    officialUrl: "https://www.mementopark.hu/en/",
    mustSee: false,
    address: "Balatoni út – Szabadkai utca, 1223 Budapest",
    priceText: "3,000 HUF (بالغ) · طالب 1,800 · تحت 14 سنة 1,200 · تحت 6 مجاني",
    // mementopark.hu/jegyek/ and /en/tickets/ (read 2026-12-12): Nov-Apr daily 10:00-16:00, May-Oct daily 10:00-18:00 (PLANNING_HOURS).
    hours: fixed(everyDay(["10:00", "16:00"]), "https://www.mementopark.hu/en/tickets/", "mementopark.hu (official)"),
    coordinates: { lat: 47.4263652, lng: 18.9989299 }, // Google Maps place, 2026-11-30
  }),
];

// ── Experiences ────────────────────────────────────────────────────────────────────────────────────
export const BUDAPEST_EXPERIENCES: Experience[] = [
  {
    id: "danube-legend-cruise",
    name: "Danube Legend evening cruise (Legenda)",
    image: "",
    categoryId: "river",
    tags: ["river", "views", "evening"],
    description: "رحلة مسائية ساعة على الدانوب بدليل صوتي، فيها مشروب واحد (منها مي أو مشروب غازي).",
    area: "Belváros (Jane Haining rakpart)",
    address: "Jane Haining rakpart, Dock 7, 1052 Budapest",
    duration: "ساعة",
    priceText: "25 EUR (بالغ) · تحت 10 ببلاش",
    priceVaries: false,
    bookingRequired: false,
    lastVerified: VERIFIED,
    // legenda.hu timetable 2026: evening departures every 20 minutes from a first departure that changes by period, last 21:00 or 22:00.
    hours: variable("رحلات مسائية كل 20 دقيقة (جدول 2026 حسب الفترة): 25 أكتوبر–22 نوفمبر من 16:20 لـ21:00 · 23 نوفمبر–31 ديسمبر من 15:40 لـ21:00 · 24 ديسمبر بدون رحلات مسائية", "https://legenda.hu/en/timetable", "legenda.hu (operator)"),
    ...maps("Legenda kikötő Jane Haining rakpart"),
    officialUrl: "https://legenda.hu/en/danube-legend",
  },
];

// ── Food (official hours only) ───────────────────────────────────────────────────────────────────────
export const BUDAPEST_FOOD_CATEGORIES: FoodCategory[] = [
  { id: "cafes", icon: "☕", label: "مقاهي" },
  { id: "local", icon: "🍲", label: "مطبخ هنغاري" },
  { id: "restaurants", icon: "🍴", label: "مطاعم" },
];

/**
 * hoursSchedule: the restaurant's own opening hours (what the customer sees). planningSchedule (optional): a narrower window the
 * planner keeps meals inside (e.g. the kitchen closes before the doors), never shown as the restaurant's hours (same pattern as
 * Prague's mlynec; tripHours.ts keeps it).
 */
type FoodInput = Omit<FoodPlace, "mapsUrl" | "appleMapsUrl" | "lastVerified" | "hours"> & { hoursSchedule: WeeklySchedule; planningSchedule?: WeeklySchedule; sourceUrl: string; hoursSource: string; verified?: string };
function food(input: FoodInput): FoodPlace {
  const { hoursSchedule, planningSchedule, sourceUrl, hoursSource, verified = VERIFIED, ...rest } = input;
  return { ...maps(input.name), lastVerified: verified, hours: { type: "fixed", schedule: hoursSchedule, ...(planningSchedule ? { planningSchedule } : {}), source: hoursSource, sourceUrl, lastVerified: verified }, ...rest };
}

export const BUDAPEST_FOOD_PLACES: FoodPlace[] = [
  food({ id: "hungarikum-bisztro", name: "Hungarikum Bisztró", categoryId: "local", area: "Lipótváros (near Parliament)", address: "Steindl Imre u. 13, 1051 Budapest", why: "مطبخ هنغاري بيتي قرب البرلمان، بحجز من موقعه.", officialUrl: "https://hungarikumbisztro.hu", dietaryTags: ["meat", "pork-maybe"], hoursSchedule: everyDay(["12:00", "14:30"], ["18:00", "22:00"]), sourceUrl: "https://hungarikumbisztro.hu/", hoursSource: "hungarikumbisztro.hu (official)" }),
  food({ id: "menza", name: "Menza", categoryId: "restaurants", area: "Terézváros (Liszt Ferenc tér)", address: "Liszt Ferenc tér 2, 1061 Budapest", why: "مطعم هنغاري وعالمي بساحة Liszt Ferenc، وقائمة غدا يومية. المطعم مفتوح 11:00–23:30، والساعات المعروضة هي ساعات المطبخ.", officialUrl: "https://menzaetterem.hu", dietaryTags: ["meat", "pork-maybe"], hoursSchedule: everyDay(["11:30", "22:30"]), sourceUrl: "https://menzaetterem.hu/", hoursSource: "menzaetterem.hu (official; kitchen 11:30-22:30)" }),
  food({ id: "frici-papa", name: "Frici Papa", categoryId: "local", area: "Erzsébetváros (Király utca)", address: "Király u. 55, 1077 Budapest", why: "أكل هنغاري بيتي بسيط.", officialUrl: "https://www.fricipapa.hu", dietaryTags: ["meat", "pork-maybe"], hoursSchedule: days(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday"], ["11:00", "22:00"]), sourceUrl: "https://www.fricipapa.hu/", hoursSource: "fricipapa.hu (official; Sunday not listed)" }),
  food({ id: "21-restaurant", name: "21 Restaurant", categoryId: "local", area: "Budavár (Fortuna utca)", address: "Fortuna u. 21, 1014 Budapest", why: "مطبخ هنغاري معاصر بتلة القلعة.", officialUrl: "https://zsidai.com/hu/21-restaurant/", dietaryTags: ["meat", "pork-maybe"], hoursSchedule: everyDay(["11:30", "23:00"]), sourceUrl: "https://zsidai.com/hu/21-restaurant/", hoursSource: "zsidai.com (official group site)" }),
  food({ id: "pierrot", name: "Pierrot", categoryId: "local", area: "Budavár (Fortuna utca)", address: "Fortuna u. 14, 1014 Budapest", why: "مطعم هنغاري عائلي بتلة القلعة.", officialUrl: "https://zsidai.com/hu/pierrot/", dietaryTags: ["meat", "pork-maybe"], hoursSchedule: days(["wednesday", "thursday", "friday", "saturday", "sunday"], ["11:30", "23:00"]), sourceUrl: "https://zsidai.com/hu/pierrot/", hoursSource: "zsidai.com (official group site)" }),
  food({ id: "new-york-cafe", name: "New York Café", categoryId: "restaurants", area: "Erzsébetváros (Blaha Lujza tér)", address: "Erzsébet krt. 9-11, 1073 Budapest", why: "مقهى تاريخي فخم، وفيه مطبخ ساخن من 12:00.", officialUrl: "https://newyorkcafe.hu", dietaryTags: ["meat", "pork-maybe", "dessert"], hoursSchedule: { ...days(["monday", "tuesday", "wednesday"], ["12:00", "23:00"]), ...days(["thursday", "friday", "saturday", "sunday"], ["12:00", "23:59"]) }, sourceUrl: "https://newyorkcafe.hu/", hoursSource: "newyorkcafe.hu (official; hot kitchen)" }),
  // City Park (Városliget), added 2026-11-15 for the museum days there (Museum of Fine Arts, House of Music, Heroes' Square).
  // Evidence of LUNCH service from the official sites, read 2026-11-15. Arabic "why" texts approved by the owner (2026-11-15).
  // Gundel: shown hours = the restaurant's (every day 11:30-22:00); the kitchen closes at 21:00, so meals are PLANNED to end by 21:00
  // (planningSchedule), which is never shown as the closing time.
  // Robinson (official site: lunch 12:00-16:00, dinner 18:00-23:00) is NOT added: its page publishes no days, and days are not assumed.
  food({ id: "gundel", name: "Gundel", categoryId: "local", area: "Városliget (City Park, next to the Zoo)", address: "Gundel Károly út 4, 1146 Budapest", why: "مطعم للمأكولات الهنغارية قرب حديقة الحيوانات في حديقة المدينة، يقدّم قائمة غداء يومية.", officialUrl: "https://gundel.hu/en/", dietaryTags: ["meat", "pork-maybe"], hoursSchedule: everyDay(["11:30", "22:00"]), planningSchedule: everyDay(["11:30", "21:00"]), sourceUrl: "https://gundel.hu/en/", hoursSource: "gundel.hu (official): open every day 11:30-22:00; lunch menu 11:30-18:00, dinner menu 18:00-22:00; kitchen closes 21:00", verified: "2026-11-15" }),
  food({ id: "varosliget-cafe", name: "Városliget Café", categoryId: "restaurants", area: "Városliget (City Park, by the lake)", address: "Olof Palme sétány 5, 1146 Budapest", why: "مطعم ومقهى قرب البحيرة وقلعة فاجداهونياد في حديقة المدينة، يقدّم شوربات وأطباقًا رئيسية.", officialUrl: "https://varosligetcafe.hu/", dietaryTags: ["meat", "pork-maybe"], hoursSchedule: everyDay(["12:00", "22:00"]), sourceUrl: "https://varosligetcafe.hu/etlap/", hoursSource: "varosligetcafe.hu (official): Monday to Sunday 12:00-22:00; menu autumn / winter 2026 with soups and main courses (a meal, not only a cafe)", verified: "2026-11-15" }),
  // Belváros had no lunch restaurant at all (its days took a lunch break). Added 2026-11-21: official site read that day (traditional
  // Hungarian restaurant on the gallery of the Great Market Hall; Mon 9:00-16:30, Tue-Fri 9:00-17:30, Sat 9:00-14:30, Sun closed).
  // Arabic "why" NOT yet reviewed by the owner.
  food({ id: "fakanal", name: "Fakanál", categoryId: "local", area: "Belváros (Great Market Hall, gallery)", address: "Vámház krt. 1-3, 1093 Budapest", why: "مطعم هنغاري تقليدي بطابق المعرض فوق السوق المركزي، بأكل بيتي وموسيقى حيّة.", officialUrl: "https://fakanaletterem.hu", dietaryTags: ["meat", "pork-maybe"], hoursSchedule: { monday: [{ open: "09:00", close: "16:30" }], ...days(["tuesday", "wednesday", "thursday", "friday"], ["09:00", "17:30"]), saturday: [{ open: "09:00", close: "14:30" }] }, sourceUrl: "https://fakanaletterem.hu/", hoursSource: "fakanaletterem.hu (official): Hétfő 9:00-16:30, Kedd-Péntek 9:00-17:30, Szombat 9:00-14:30, Vasárnap zárva", verified: "2026-11-21" }),
  food({ id: "gerbeaud", name: "Gerbeaud", categoryId: "cafes", area: "Belváros (Vörösmarty tér)", address: "Vörösmarty tér 7-8, 1051 Budapest", why: "مقهى وحلويات تاريخي من القرن 19.", officialUrl: "https://gerbeaud.hu/en/", dietaryTags: ["coffee", "dessert"], hoursSchedule: { ...days(["monday", "tuesday", "wednesday", "thursday", "sunday"], ["09:00", "20:00"]), ...days(["friday", "saturday"], ["09:00", "21:00"]) }, sourceUrl: "https://gerbeaud.hu/en/", hoursSource: "gerbeaud.hu (official)" }),
  // Up to 10 days (2026-12-03): lunch near the 8+-day places (Pinball Museum / Margaret Island, Aquincum, Ferencváros / the market
  // hall end of Belváros), whose days took a lunch break. Planned only in trips of TEN_DAY_FROM_DAYS+ days (budapestCityModule.ts
  // TEN_DAY_FOOD_IDS); shorter trips plan exactly as before. Official sites read 2026-12-03; none publishes year-end hours, so the
  // holiday rule (budapestHolidays.ts) never plans them on 24-26 Dec, 31 Dec or 1 Jan. Arabic "why" NOT yet reviewed by the owner.
  // Kiskakukk: kiskakukk.hu/elerhetosegek: Pozsonyi út 12, every day 12:00-23:00 (no separate kitchen hours published, so meals are
  // planned to end by 22:00, never shown as its closing time).
  food({ id: "kiskakukk", name: "Kiskakukk", categoryId: "local", area: "Újlipótváros (Pozsonyi út, near Margaret Island)", address: "Pozsonyi út 12, 1137 Budapest", why: "مطعم هنغاري عريق بشارع Pozsonyi قرب جزيرة مارغريت، بمطبخ هنغاري كلاسيكي.", officialUrl: "https://kiskakukk.hu", dietaryTags: ["meat", "pork-maybe"], hoursSchedule: everyDay(["12:00", "23:00"]), planningSchedule: everyDay(["12:00", "22:00"]), sourceUrl: "https://kiskakukk.hu/elerhetosegek", hoursSource: "kiskakukk.hu (official): every day 12:00-23:00; 13% service charge", verified: "2026-12-03" }),
  // Kéhli Vendéglő: kehli.hu: Mon-Fri 12:00-23:00 (kitchen to 22:00), Sat 12:00-22:30 (kitchen closed 16:00-17:30, to 22:00), Sun
  // 12:00-22:00 (kitchen to 21:30). The official page shows no street address; Mókus u. 22 (Google Maps, 2026-12-03).
  food({ id: "kehli", name: "Kéhli Vendéglő", categoryId: "local", area: "Óbuda (Mókus utca)", address: "Mókus u. 22, 1036 Budapest", why: "مطعم هنغاري تقليدي قديم في Óbuda، على طريق Aquincum، بموسيقى حيّة مساءً.", officialUrl: "https://kehli.hu", dietaryTags: ["meat", "pork-maybe"], hoursSchedule: { ...days(["monday", "tuesday", "wednesday", "thursday", "friday"], ["12:00", "23:00"]), saturday: [{ open: "12:00", close: "22:30" }], sunday: [{ open: "12:00", close: "22:00" }] }, planningSchedule: { ...days(["monday", "tuesday", "wednesday", "thursday", "friday"], ["12:00", "22:00"]), saturday: [{ open: "12:00", close: "16:00" }, { open: "17:30", close: "22:00" }], sunday: [{ open: "12:00", close: "21:30" }] }, sourceUrl: "https://kehli.hu", hoursSource: "kehli.hu (official): Mon-Fri 12-23 (kitchen to 22), Sat 12-22:30 (kitchen 12-16, 17:30-22), Sun 12-22 (kitchen to 21:30)", verified: "2026-12-03" }),
  // Púder Bárszínház: puderbar.hu: Ráday u. 8; open Mon, Tue, Sun 12:00-00:00, Wed-Thu 12:00-01:00, Fri-Sat 12:00-02:00. Kitchen hours
  // are not published; the only published food time is the weekday lunch menu (puderbar.hu/programok/ebedmenu/: every weekday except
  // public holidays, 12:00-15:00, from 3,490 HUF, 15% service charge). Meals are planned only inside that window.
  food({ id: "puder", name: "Púder Bárszínház", categoryId: "restaurants", area: "Ferencváros (Ráday utca, near Kálvin tér)", address: "Ráday u. 8, 1092 Budapest", why: "مطعم وبار فني بشارع Ráday قرب السوق المركزي، بقائمة غداء أيام الأسبوع.", officialUrl: "https://puderbar.hu", dietaryTags: ["meat", "pork-maybe"], hoursSchedule: { ...days(["monday", "tuesday", "sunday"], ["12:00", "00:00"]), ...days(["wednesday", "thursday"], ["12:00", "01:00"]), ...days(["friday", "saturday"], ["12:00", "02:00"]) }, planningSchedule: days(["monday", "tuesday", "wednesday", "thursday", "friday"], ["12:00", "15:00"]), sourceUrl: "https://puderbar.hu/", hoursSource: "puderbar.hu (official): opening hours; lunch menu weekdays 12:00-15:00 except public holidays (puderbar.hu/programok/ebedmenu/)", verified: "2026-12-03" }),
];
// Púder serves its published lunch menu on weekdays except public holidays: those dates are planning exclusions (not closures; the bar
// itself may open), so no meal there is planned on a Hungarian public holiday.
// Fakanál (review 2026-12-06): its own contact page (fakanaletterem.hu/en/contact-es-ajanlatkeres/, FAQ "When is the restaurant open?",
// read 2026-12-06) says "On Sundays and red-letter holidays, the restaurant is closed." The weekly hours above keep Sunday closed; these
// entries close every Hungarian public holiday. The years to 2040 extend that published rule; the restaurant does not confirm each year.
for (const place of BUDAPEST_FOOD_PLACES) if (place.id === "fakanal" && place.hours?.type === "fixed") place.hours = { ...place.hours, dateExceptions: hungarianPublicHolidaysClosed(2026, 2040, "closed on public holidays (official fakanaletterem.hu/en/contact-es-ajanlatkeres/, read 2026-12-06: \"On Sundays and red-letter holidays, the restaurant is closed.\"); later years extend the published rule") };
for (const place of BUDAPEST_FOOD_PLACES) if (place.id === "puder" && place.hours?.type === "fixed") place.hours = { ...place.hours, dateExceptions: hungarianPublicHolidaysClosed(2026, 2040, "PLANNING EXCLUSION (not a closure): the lunch menu is not served on public holidays (puderbar.hu/programok/ebedmenu/)") };

// 2026-12-12 (owner «اعمل الاتنين»: restaurants with official holiday hours): 2026/27 notices on each restaurant's own site (read 2026-12-12).
// Only what the notice states; every other year-end date keeps the "not confirmed" rule (budapestHolidays.ts).
const OFFICIAL_YEAR_END_2026: Record<string, NonNullable<Extract<HoursInfo, { type: "fixed" }>["dateExceptions"]>> = {
  // menzaetterem.hu holiday flyer 2026: "december 24. ZÁRVA – december 25-26. 12:00-23:30".
  menza: [
    { from: "2026-12-24", to: "2026-12-24", closed: true, note: "official menzaetterem.hu holiday flyer 2026: closed 24 Dec" },
    { from: "2026-12-25", to: "2026-12-26", hours: [{ open: "12:00", close: "23:30" }], override: true, note: "official menzaetterem.hu holiday flyer 2026: 25-26 Dec 12:00-23:30" },
  ],
  // kehli.hu homepage: "12.24-26: Zárva".
  kehli: [{ from: "2026-12-24", to: "2026-12-26", closed: true, note: "official kehli.hu holiday notice 2026: closed 24-26 Dec" }],
  // gundel.hu/adventi-menu/: "2026. november 29. – december 30." "Minden nap 11:30–22:00 … Ebédre és vacsorára is"; gundel.hu/karacsonyi-menu/:
  // the Christmas menu on 25 and 26 Dec 2026 "for lunch and dinner".
  gundel: [{ from: "2026-12-24", to: "2026-12-26", hours: [{ open: "11:30", close: "22:00" }], override: true, note: "official gundel.hu advent menu: every day 29 Nov-30 Dec 2026 11:30-22:00, lunch and dinner; Christmas menu 25-26 Dec lunch and dinner" }],
  // puderbar.hu holiday notice: "2026.12. 24-25-26: ZÁRVA / CLOSED – 2026.12.31: 12:00 – 01:00 – 2027.01.01: 13:00 – 02:00". 24-26 Dec and 1 Jan
  // are public holidays, already out for lunch (no lunch menu on public holidays, above); 31 Dec is a working day.
  puder: [{ from: "2026-12-24", to: "2026-12-26", closed: true, note: "official puderbar.hu holiday notice: closed 24-26 Dec 2026" }, { from: "2026-12-31", to: "2026-12-31", hours: [{ open: "12:00", close: "01:00" }], override: true, note: "official puderbar.hu holiday notice: 31 Dec 2026 12:00-01:00" }],
};
for (const place of BUDAPEST_FOOD_PLACES) {
  const extra = OFFICIAL_YEAR_END_2026[place.id];
  if (extra && place.hours?.type === "fixed") place.hours = { ...place.hours, dateExceptions: [...extra, ...(place.hours.dateExceptions ?? [])] };
}

// ── Shopping ─────────────────────────────────────────────────────────────────────────────────────────
/**
 * Hungarian public holidays (munkaszüneti napok), as the Labour Code lists them (2012. évi I. törvény, 102. § (1), read on net.jogtar.hu
 * 2026-11-30): 1 Jan, 15 Mar, Good Friday, Easter Monday, 1 May, Whit Monday, 20 Aug, 23 Oct, 1 Nov, 24-26 Dec. The moveable ones are
 * computed from the Gregorian Easter date. Used for places whose operator says they are closed on public holidays.
 */
function hungarianPublicHolidaysClosed(fromYear: number, toYear: number, note: string): HoursDateException[] {
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const out: HoursDateException[] = [];
  for (let y = fromYear; y <= toYear; y++) {
    // Anonymous Gregorian algorithm (Meeus / Jones / Butcher): Easter Sunday.
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    const easter = Date.UTC(y, month - 1, day);
    const shift = (n: number) => iso(new Date(easter + n * 86400000));
    const dates = [`${y}-01-01`, `${y}-03-15`, shift(-2), shift(1), `${y}-05-01`, shift(50), `${y}-08-20`, `${y}-10-23`, `${y}-11-01`, `${y}-12-24`, `${y}-12-25`, `${y}-12-26`];
    for (const date of dates) out.push({ from: date, to: date, closed: true, note });
  }
  return out;
}

export const BUDAPEST_SHOPPING_AREAS: ShoppingArea[] = [
  // Hours corrected 2026-11-30 (owner review): the operator's Central Market Hall page (piaconline.hu/en/central-market-hall/, read 2026-11-30)
  // says Mon-Fri 6:00-18:00, Sat 6:00-16:00, Sun 10:00-16:00, closed on public holidays, free entry (the old data had Sunday closed, Monday
  // to 17:00, Saturday to 15:00). The card shows the hours as text (a weekly table would call the hall "open" on a holiday); the planner
  // plans against the same weekly hours with every public holiday closed.
  { id: "great-market-hall", name: "Great Market Hall (Központi Vásárcsarnok)", image: "", bestFor: "منتجات مجرية: فلفل أحمر وحلويات وتذكارات", description: "السوق المركزي الكبير: طابق أرضي للمنتجات وطابق علوي للتذكارات.", ...maps("Great Market Hall"), officialUrl: "https://piaconline.hu/en/central-market-hall/", address: "Vámház krt. 1-3, 1093 Budapest", hours: { type: "variable", display: "الإثنين–الجمعة 6:00–18:00 · السبت 6:00–16:00 · الأحد 10:00–16:00 · مسكّر بالأعياد الرسمية", seasonalSchedules: [{ from: "01-01", to: "12-31", schedule: { ...days(["monday", "tuesday", "wednesday", "thursday", "friday"], ["06:00", "18:00"]), saturday: [{ open: "06:00", close: "16:00" }], sunday: [{ open: "10:00", close: "16:00" }] } }], dateExceptions: hungarianPublicHolidaysClosed(2026, 2040, "closed on public holidays (operator; dates per the Labour Code 102. §)"), source: "piaconline.hu (official, Central Market Hall page)", sourceUrl: "https://piaconline.hu/en/central-market-hall/", lastVerified: "2026-11-30" } },
  { id: "vaci-utca", name: "Váci utca", image: "", bestFor: "شارع مشاة ومحلات", description: "أشهر شارع مشاة للتسوق بوسط Pest.", ...maps("Váci utca"), address: "Váci utca, 1052 Budapest", locationLabel: "نقطة مقترحة للبدء" },
  { id: "andrassy-avenue", name: "Andrássy út", image: "", bestFor: "ماركات عالمية", description: "الجادة الكبيرة من وسط المدينة لساحة الأبطال، فيها محلات ماركات بأولها.", ...maps("Andrássy út"), address: "Andrássy út, 1061 Budapest", locationLabel: "نقطة مقترحة للبدء" },
  { id: "gozsdu-udvar", name: "Gozsdu Udvar", image: "", bestFor: "ممر محلات ومقاهي", description: "ممر بين Király utca وDob utca بالحي اليهودي.", ...maps("Gozsdu udvar"), officialUrl: "https://www.gozsduudvar.hu", address: "Király u. 13 – Dob u. 16, 1075 Budapest" },
  { id: "arena-mall", name: "Arena Mall", image: "", bestFor: "مول كبير بمكان واحد", description: "مركز تسوق كبير جنب محطة Keleti.", ...maps("Arena Mall Budapest"), officialUrl: "https://www.arenamall.hu", address: "Kerepesi út 9, 1087 Budapest", hours: fixed({ ...days(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday"], ["10:00", "21:00"]), sunday: [{ open: "10:00", close: "19:00" }] }, "https://www.arenamall.hu/", "arenamall.hu (official, shops)") },
];

export const BUDAPEST_NIGHTLIFE_VENUES: NightlifeVenue[] = [];

// ── Planning hours: seasons, dated exceptions, last entry (official sources, 2026-11-13) ─────────────────
type PlanningHours = { seasonalSchedules?: SeasonalSchedule[]; dateExceptions?: HoursDateException[]; recurringClosures?: RecurringMonthlyClosure[]; startsAtOpening?: true; lastEntry?: string; conflict?: string };
const R = (open: string, close: string): TimeRange[] => [{ open, close }];
const season = (from: string, to: string, schedule: WeeklySchedule, lastEntry?: string): SeasonalSchedule => ({ from, to, schedule, ...(lastEntry ? { lastEntry } : {}) });
const WEEKDAYS: Weekday[] = ["monday", "tuesday", "wednesday", "thursday", "friday"];
const WEEKEND: Weekday[] = ["saturday", "sunday"];
/** Each departure is its own interval [departure, departure + 60 min] (startsAtOpening: the visit starts exactly at one of them). */
const departures = (...times: string[]): WeeklySchedule => everyDay(...times.map((t): [string, string] => { const [h, m] = t.split(":").map(Number); const end = h * 60 + m + 60; return [t, `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`]; }));
/** Every 20 minutes from `first` to `last` inclusive, "HH:MM". */
const every20 = (first: string, last: string): string[] => {
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const out: string[] = [];
  for (let m = toMin(first); m <= toMin(last); m += 20) out.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  return out;
};

/**
 * PLANNING EXCLUSIONS, NOT CLOSURES (2026-11-16): the year-end holidays (24-26 Dec, 31 Dec, 1 Jan) from `fromYear` on, for a place whose
 * hours on those dates are not confirmed by a source we read and kept (the National Museum's 2026 table showed these are the dates that
 * change). The planner does not put the place on the clock on those dates; it is offered as a conditional suggestion instead
 * (budapestCityModule.ts), never called closed. Other trip days are not affected. Generated to 2040, like the House of Music rule.
 */
function yearEndHolidaysUnconfirmed(fromYear: number, why: string): HoursDateException[] {
  const out: HoursDateException[] = [];
  for (let year = fromYear; year <= 2040; year++) {
    const note = `PLANNING EXCLUSION (not a closure): ${year}/${year + 1} year-end holiday hours not confirmed (${why})`;
    out.push({ from: `${year}-12-24`, to: `${year}-12-26`, closed: true, note }, { from: `${year}-12-31`, to: `${year + 1}-01-01`, closed: true, note });
  }
  return out;
}

const PLANNING_HOURS: Record<string, PlanningHours> = {
  // ── 2026-12-12: the baths (pools vacated 20 min before closing; cash desk closes 1 h before).
  "rudas-baths": {
    // Outside 14 Dec-6 Jan the Turkish bath is single-gender on Tuesday (women), Wednesday (men) and Monday, Thursday, Friday to 10:45 (men):
    // the planner uses only the mixed times (Mon from 11:00 to 21:40, Thu-Fri 11:00-19:40, Sat-Sun 6:00-19:40), never Tuesday or Wednesday.
    seasonalSchedules: [season("01-01", "12-31", { monday: [{ open: "11:00", close: "21:40" }], ...days(["thursday", "friday"], ["11:00", "19:40"]), ...days(WEEKEND, ["06:00", "19:40"]) })],
    lastEntry: "19:00",
    dateExceptions: [
      { from: "2026-12-14", to: "2026-12-23", hours: R("06:00", "19:40"), override: true, note: "official rudasfurdo.hu: co-ed every day 14 Dec 2026-6 Jan 2027 (pools to 19:40)" },
      { from: "2026-12-24", to: "2026-12-24", hours: R("06:00", "12:40"), override: true, note: "official: 24 Dec 6:00-13:00" },
      { from: "2026-12-25", to: "2026-12-26", hours: R("10:00", "19:40"), override: true, note: "official: 25-26 Dec 10:00-20:00" },
      { from: "2026-12-27", to: "2026-12-30", hours: R("06:00", "19:40"), override: true, note: "official: co-ed every day" },
      { from: "2026-12-31", to: "2026-12-31", hours: R("06:00", "17:40"), override: true, note: "official: 31 Dec 6:00-18:00 (the night session is not planned)" },
      { from: "2027-01-01", to: "2027-01-01", hours: R("10:00", "19:40"), override: true, note: "official: 1 Jan 10:00-20:00" },
      { from: "2027-01-02", to: "2027-01-06", hours: R("06:00", "19:40"), override: true, note: "official: co-ed every day to 6 Jan" },
      // 2026-12-13: later year-end holidays are not published yet; the 2026/27 hours above never repeat.
      ...yearEndHolidaysUnconfirmed(2027, "official bath hours published per season"),
    ],
    conflict: "Age 14+. Single-gender Turkish bath sessions outside 14 Dec-6 Jan (planned only at mixed times).",
  },
  "lukacs-baths": {
    seasonalSchedules: [season("01-01", "12-31", { ...days(["monday", "wednesday", "thursday", "friday", "saturday", "sunday"], ["07:00", "18:40"]), tuesday: [{ open: "07:00", close: "21:40" }] })],
    lastEntry: "18:00",
    dateExceptions: [
      { from: "2026-12-24", to: "2026-12-24", hours: R("07:00", "12:40"), override: true, note: "official lukacsfurdo.hu: 24 Dec 7:00-13:00" },
      { from: "2026-12-25", to: "2026-12-26", hours: R("10:00", "18:40"), override: true, note: "official: 25-26 Dec 10:00-19:00" },
      { from: "2026-12-31", to: "2026-12-31", hours: R("07:00", "17:40"), override: true, note: "official: 31 Dec 7:00-18:00" },
      { from: "2027-01-01", to: "2027-01-01", hours: R("08:00", "19:40"), override: true, note: "official: 1 Jan 8:00-20:00" },
      // 2026-12-13: later year-end holidays are not published yet; the 2026/27 hours above never repeat.
      ...yearEndHolidaysUnconfirmed(2027, "official bath hours published per season"),
    ],
  },
  // ── 2026-12-12: the six places for judged trips (see BUDAPEST_ATTRACTIONS). Holiday dates a site does not publish are planning exclusions.
  "city-park-ice-rink": {
    dateExceptions: [
      { from: "2026-12-15", to: "2026-12-15", hours: [{ open: "09:00", close: "13:00" }, { open: "16:00", close: "20:00" }], override: true, note: "official holiday table (mujegpalya.hu, read 2026-12-12)" },
      { from: "2026-12-16", to: "2026-12-18", hours: R("17:00", "21:00"), override: true, note: "official: mornings closed to individual visitors" },
      { from: "2026-12-21", to: "2026-12-23", hours: [{ open: "10:00", close: "14:00" }, { open: "16:00", close: "21:00" }], override: true, note: "official winter-break hours" },
      { from: "2026-12-24", to: "2026-12-24", closed: true, note: "official: closed 24 December" },
      { from: "2026-12-25", to: "2026-12-26", hours: [{ open: "10:00", close: "14:00" }, { open: "16:00", close: "21:00" }], override: true, note: "official winter-break hours" },
      { from: "2026-12-27", to: "2026-12-27", hours: [{ open: "10:00", close: "14:00" }, { open: "16:00", close: "20:30" }], override: true, note: "official (night skating 21:30-00:30 is a separate ticket, not planned)" },
      { from: "2026-12-28", to: "2026-12-30", hours: [{ open: "10:00", close: "14:00" }, { open: "16:00", close: "21:00" }], override: true, note: "official winter-break hours" },
      { from: "2026-12-31", to: "2026-12-31", hours: R("10:00", "14:00"), override: true, note: "official: 31 December 10:00-14:00 only" },
      { from: "2027-01-01", to: "2027-01-01", hours: R("16:00", "21:00"), override: true, note: "official: 1 January 16:00-21:00 only" },
      { from: "2027-01-02", to: "2027-01-03", hours: [{ open: "10:00", close: "14:00" }, { open: "16:00", close: "21:00" }], override: true, note: "official winter-break hours" },
      { from: "2027-03-01", to: "2099-12-31", closed: true, note: "PLANNING EXCLUSION (not a closure): the 2026/27 ice season ends no later than 1 March 2027; no later season published" },
    ],
    conflict: "Outdoor ice; sessions with a midday break. Planned on dated trips only (the season).",
  },
  "natural-history-museum": {
    lastEntry: "16:30",
    dateExceptions: [...yearEndHolidaysUnconfirmed(2026, "nhmus.hu publishes no holiday hours, checked 2026-12-12")],
  },
  "fiumei-road-cemetery": {
    // fiumeiutisirkert.nori.gov.hu (read 2026-12-12): Nov-Feb 7:30-17:00; Mar 7:00-17:30; Apr 7:00-19:00; May-Jul 7:00-20:00; Aug 7:00-19:00;
    // Sep 7:00-18:00; Oct 7:00-17:00.
    seasonalSchedules: [
      season("11-01", "02-29", everyDay(["07:30", "17:00"])), season("03-01", "03-31", everyDay(["07:00", "17:30"])), season("04-01", "04-30", everyDay(["07:00", "19:00"])),
      season("05-01", "07-31", everyDay(["07:00", "20:00"])), season("08-01", "08-31", everyDay(["07:00", "19:00"])), season("09-01", "09-30", everyDay(["07:00", "18:00"])),
      season("10-01", "10-31", everyDay(["07:00", "17:00"])),
    ],
    dateExceptions: [...yearEndHolidaysUnconfirmed(2026, "fiumeiutisirkert.nori.gov.hu publishes no holiday hours, checked 2026-12-12")],
  },
  "pal-volgyi-cave": {
    dateExceptions: Array.from({ length: 15 }, (_, k) => 2026 + k).flatMap((year): HoursDateException[] => [
      { from: `${year}-12-24`, to: `${year}-12-26`, closed: true, note: "official: closed 24-26 December" },
      { from: `${year}-12-31`, to: `${year + 1}-01-01`, closed: true, note: "official: closed 31 December and 1 January" },
    ]),
    conflict: "Guided tours only (Hungarian, English audio app); minimum age 5 and height 115 cm; not for reduced mobility.",
  },
  "memento-park": {
    seasonalSchedules: [season("11-01", "04-30", everyDay(["10:00", "16:00"])), season("05-01", "10-31", everyDay(["10:00", "18:00"]))],
    dateExceptions: [...yearEndHolidaysUnconfirmed(2026, "mementopark.hu publishes no holiday hours, checked 2026-12-12")],
  },
  "hungarian-national-gallery": {
    // Planning hours: the building is open 10:00-18:00, but the halls start closing at 17:30 (top floor), so a visit is planned to END by
    // 17:30; last entry 17:00 (en.mng.hu/opening-hours/, read by us 2026-11-13). Customers see the hours text of the place.
    seasonalSchedules: [season("01-01", "12-31", days(TUE_TO_SUN, ["10:00", "17:30"]), "17:00")],
    // Holidays 2026/27: the official holidays page (en.mng.hu/opening-hours-during-holidays/), read by us 2026-12-03 (HTTP 200) and relayed
    // by the owner the same day: 24-25 Dec closed; 26-30 Dec 10:00-18:00 (Monday 28 included); 31 Dec 10:00-16:00; 1 Jan 12:00-18:00;
    // 2 Jan 10:00-18:00; last admission 17:00 (31 Dec: 15:00). As on ordinary days a visit is planned to END 30 minutes before closing
    // (halls start closing): 17:30, and 15:30 on 31 Dec (our planning margin, not on the page). Monday 28 Dec needs `override` (Mondays are
    // closed). The page warns that holiday hours "may change without notice" (events at Buda Castle, crowds). From 2027/28: unconfirmed.
    dateExceptions: [
      { from: "2026-12-24", to: "2026-12-25", closed: true, note: "official en.mng.hu/opening-hours-during-holidays/ (read 2026-12-03)" },
      { from: "2026-12-26", to: "2026-12-30", hours: R("10:00", "17:30"), lastEntry: "17:00", override: true, note: "official en.mng.hu holidays page: 10-18, last admission 17:00, Monday 28 open" },
      { from: "2026-12-31", to: "2026-12-31", hours: R("10:00", "15:30"), lastEntry: "15:00", override: true, note: "official en.mng.hu holidays page: 10-16, last admission 15:00" },
      { from: "2027-01-01", to: "2027-01-01", hours: R("12:00", "17:30"), lastEntry: "17:00", override: true, note: "official en.mng.hu holidays page: 12-18, last admission 17:00" },
      { from: "2027-01-02", to: "2027-01-02", hours: R("10:00", "17:30"), lastEntry: "17:00", note: "official en.mng.hu holidays page: 10-18, last admission 17:00" },
      ...yearEndHolidaysUnconfirmed(2027, "en.mng.hu publishes the 2027/28 holiday hours later"),
    ],
    conflict: "Holiday hours 2026/27 from the official holidays page (read 2026-12-03), which says they may change without notice. Before 2026-12-03 the page failed for us (Cloudflare 520 on 13, 14 and 16 Nov 2026). Regular hours and the 17:30 hall closing: en.mng.hu/opening-hours/, read by us 13 Nov.",
  },
  "hungarian-national-museum": {
    // Regular planning hours unchanged from the former `fixed` record: Tuesday-Sunday 10:00-18:00, last entry 17:00 (ticket office).
    seasonalSchedules: [season("01-01", "12-31", days(TUE_TO_SUN, ["10:00", "18:00"]), "17:00")],
    // Holidays 2026/27: the museum's own table «Magyar Nemzeti Múzeum ünnepi nyitvatartása 2026-ban» on https://mnm.hu/nyitvatartas
    // (Hungarian page; read by us 2026-11-16; the English opening-hours page has no holiday table). Other 2026 holidays in that table
    // (15 Mar, Easter, 1 May, Whitsun, 20 Aug, 23 Oct, 1 Nov) are open or fall on a Monday, as the regular hours. 27, 29, 30 Dec: open.
    dateExceptions: [
      { from: "2026-12-24", to: "2026-12-26", closed: true, note: "official mnm.hu/nyitvatartas 2026 table: zárva (closed)" },
      { from: "2026-12-31", to: "2026-12-31", hours: R("10:00", "14:00"), lastEntry: "13:00", note: "official 10:00-14:00; last entry not published for 31 Dec: one hour before closing assumed (as the regular ticket office)" },
      { from: "2027-01-01", to: "2027-01-01", closed: true, note: "official mnm.hu/nyitvatartas 2026 table: zárva (closed)" },
      ...yearEndHolidaysUnconfirmed(2027, "not published yet on mnm.hu/nyitvatartas, checked 2026-11-16"),
    ],
    conflict: "mnm.hu: ticket office closes 17:00, exhibitions close from 17:30. Holiday table 2026 read on mnm.hu/nyitvatartas 2026-11-16; later years not published.",
  },
  "museum-of-fine-arts": {
    lastEntry: "17:00",
    dateExceptions: [
      { from: "2026-11-13", to: "2026-11-13", hours: R("12:00", "20:00"), lastEntry: "19:00", note: "Museum and Slow Friday" },
      { from: "2026-12-11", to: "2026-12-11", hours: R("12:00", "20:00"), lastEntry: "19:00", note: "Museum and Slow Friday" },
      // Permanent collections, year-end 2026/27 (official mfab.hu/changed-opening-hours/, read 2026-12-03 for the owner's research):
      // closed 21, 24-27 and 31 Dec and 1 Jan; 10:00-18:00 (some halls excepted) on 22-23 and 28-30 Dec and 2-3 Jan, last entry one hour
      // before closing. This replaces the earlier 26 Dec / 31 Dec / 1 Jan openings. The Gauguin exhibition has its own table
      // (budapestSeason.ts, mfab-gauguin) and is never planned with the collections (similarity group mfa-building).
      { from: "2026-12-21", to: "2026-12-21", closed: true, note: "official mfab.hu changed opening hours 2026/27: permanent collections closed" },
      { from: "2026-12-22", to: "2026-12-23", hours: R("10:00", "18:00"), lastEntry: "17:00", note: "official: 10-18, some halls excepted" },
      { from: "2026-12-24", to: "2026-12-27", closed: true, note: "official mfab.hu changed opening hours 2026/27: permanent collections closed" },
      { from: "2026-12-28", to: "2026-12-30", hours: R("10:00", "18:00"), lastEntry: "17:00", note: "official: 10-18, some halls excepted" },
      { from: "2026-12-31", to: "2027-01-01", closed: true, note: "official mfab.hu changed opening hours 2026/27: permanent collections closed" },
      { from: "2027-01-02", to: "2027-01-03", hours: R("10:00", "18:00"), lastEntry: "17:00", note: "official: 10-18, some halls excepted" },
    ],
  },
  "opera-house-tour": {
    lastEntry: "16:30",
    // Holidays (2026-11-16): opera.hu's OperaTour page and its FAQ publish no holiday tour hours.
    dateExceptions: [...yearEndHolidaysUnconfirmed(2026, "opera.hu OperaTour page and FAQ publish no holiday tour hours, checked 2026-11-16")],
    conflict: "opera.hu: tours only at 13:30, 15:00, 16:30 (60 min); no tours during performances (per date, not published here).",
  },
  "house-of-music": {
    // The RULE "closed the first Tuesday of each month" was read on the location page on 2026-11-13; it is computed for the trip's own dates.
    // Individual future first Tuesdays are not confirmed one by one by the source (only the rule is).
    recurringClosures: [{ nth: 1, weekday: "tuesday", note: "rule read 2026-11-13 on zenehaza.hu/en/location/permanent-exhibition" }],
    // `variable` since 2026-11-16 (the card shows a text, not a weekly table that would say "open" on an unconfirmed holiday): the last
    // entry moves into the season, where a `variable` record reads it; the planning hours stay the same.
    seasonalSchedules: [season("01-01", "12-31", { ...days(["tuesday", "wednesday", "thursday", "saturday", "sunday"], ["10:15", "17:50"]), friday: R("10:15", "19:50") }, "16:15")],
    lastEntry: "16:15",
    // Holidays (2026-11-16): zenehaza.hu's opening-hours pages (English and Hungarian) publish no holiday hours.
    dateExceptions: [...yearEndHolidaysUnconfirmed(2026, "zenehaza.hu opening hours (en, hu) publish no holiday hours, checked 2026-11-16")],
    conflict: "zenehaza.hu occasion page: last admission 16:15 (Friday 17:45). The planner stores 16:15 for every day (Friday's later entry not used). Location page lists 10:00-18:00 and adds 'closed first Tuesday': the occasion page's 10:15 slots and the first-Tuesday closure are both kept.",
  },
  "budapest-zoo": {
    seasonalSchedules: [
      season("01-01", "02-28", everyDay(["09:00", "16:00"]), "15:00"),
      season("03-01", "03-31", { ...days(WEEKDAYS, ["09:00", "17:00"]), ...days(WEEKEND, ["09:00", "17:30"]) }, "16:00"),
      season("04-01", "04-30", { ...days(WEEKDAYS, ["09:00", "17:30"]), ...days(WEEKEND, ["09:00", "18:00"]) }, "16:30"),
      season("05-01", "08-31", { ...days(WEEKDAYS, ["09:00", "18:00"]), ...days(WEEKEND, ["09:00", "19:00"]) }, "17:00"),
      season("09-01", "09-30", { ...days(WEEKDAYS, ["09:00", "17:30"]), ...days(WEEKEND, ["09:00", "18:00"]) }, "16:30"),
      season("10-01", "10-30", { ...days(WEEKDAYS, ["09:00", "17:00"]), ...days(WEEKEND, ["09:00", "17:30"]) }, "16:00"),
      season("10-31", "12-31", everyDay(["09:00", "16:00"]), "15:00"),
    ],
    dateExceptions: [
      { from: "2026-12-24", to: "2026-12-24", hours: R("09:00", "13:00"), lastEntry: "12:00" },
      { from: "2026-12-31", to: "2026-12-31", hours: R("09:00", "13:00"), lastEntry: "12:00" },
      // zoobudapest.com holiday hours (read 2026-12-03 for the owner's research): 25-26 Dec and 1 Jan 9:00-16:00, last entry 15:00.
      { from: "2026-12-25", to: "2026-12-26", hours: R("09:00", "16:00"), lastEntry: "15:00", note: "official zoobudapest.com holiday hours 2026/27" },
      { from: "2027-01-01", to: "2027-01-01", hours: R("09:00", "16:00"), lastEntry: "15:00", note: "official zoobudapest.com holiday hours 2026/27" },
    ],
    conflict: "Weekend last entry differs from weekday in Mar/Apr/May-Aug/Sep/Oct (one hour before closing); the season records the WEEKDAY (earlier) last entry, the safe side. Public holidays use weekend hours (not modelled).",
  },
  citadella: {
    seasonalSchedules: [season("11-01", "03-31", everyDay(["08:00", "22:00"])), season("04-01", "10-31", everyDay(["06:00", "23:59"]))],
  },
  // ── Added 2026-11-21 (see the attraction entries) ──
  // Normafa sources (read 2026-11-21): the route = normafapark.hu/turautvonalak/korut-normafanal (official park site of District XII):
  // from Normafa Síház along the ridge to the Elizabeth Lookout, then on "from the gravel area below the lookout" (the route does not need
  // the tower); 6.6 km, 2.0 h, +234 m. The TOWER is closed since February 2026 per local sources, not an official page: welovebudapest.com
  // (2026-03-19) and hungaryunlocked.com (updated 2026-11-18), which also say the summit area and paths are open; the tower's own site
  // (janoshegyikilato.hu) did not answer. Open: the forest paths and the summit area. Closed: the tower. The planned visit is the walk only.
  // Normafa: a forest walk has no opening hours; it is PLANNED in daylight only, from 09:00 to the monthly sunset estimate (a planning
  // window, never shown as opening hours: the card says "open forest; planned in daylight only").
  "normafa-loop": {
    seasonalSchedules: SUNSET_ESTIMATE_BY_MONTH.slice(1).map((sunset, i) => {
      const month = String(i + 1).padStart(2, "0");
      const last = new Date(Date.UTC(2027, i + 1, 0)).getUTCDate();
      const close = Math.floor(sunset / 15) * 15;
      return season(`${month}-01`, `${month}-${String(last).padStart(2, "0")}`, everyDay(["09:00", `${String(Math.floor(close / 60)).padStart(2, "0")}:${String(close % 60).padStart(2, "0")}`]));
    }),
  },
  // Szemlő-hegyi Cave (dunaipoly.hu, read 2026-11-21): closed every year on 24-26 December, 31 December and 1 January (official, stated
  // without a year); tours on the hour 10:00-16:00 (the planner holds the start to a tour: metadata showWindow).
  "szemlo-hegyi-cave": {
    dateExceptions: Array.from({ length: 15 }, (_, k) => 2026 + k).flatMap((year): HoursDateException[] => [
      { from: `${year}-12-24`, to: `${year}-12-26`, closed: true, note: "official: closed 24-26 December" },
      { from: `${year}-12-31`, to: `${year + 1}-01-01`, closed: true, note: "official: closed 31 December and 1 January" },
    ]),
    conflict: "Tours in Hungarian. Closed on Tuesdays except on public holidays (holiday Tuesdays not modelled: the cave is simply not planned on a Tuesday).",
  },
  "house-of-terror": {
    // terrorhaza.hu/en/visitor-information (read 2026-11-21): every day except Monday 10:00-18:00, cash desk closes 17:30.
    seasonalSchedules: [season("01-01", "12-31", days(TUE_TO_SUN, ["10:00", "18:00"]), "17:30")],
    dateExceptions: [...yearEndHolidaysUnconfirmed(2026, "terrorhaza.hu publishes no holiday hours, checked 2026-11-21")],
    conflict: "The home page also carries an older notice (temporary closure for technical reasons, reopening 22 September, fees again from Tuesday 29 September = 2026). Read as reopened; the visitor page lists regular hours.",
  },
  "holocaust-memorial-center": {
    // hdke.hu (read 2026-11-21): Monday closed; Tuesday-Sunday 10:00-18:00, ticket office closes 17:00.
    seasonalSchedules: [season("01-01", "12-31", days(TUE_TO_SUN, ["10:00", "18:00"]), "17:00")],
    dateExceptions: [...yearEndHolidaysUnconfirmed(2026, "hdke.hu publishes no year-end holiday hours, checked 2026-11-21")],
  },
  "castle-museum": {
    // varmuzeum.hu/en/ticket-informations (read 2026-11-21): Monday-Sunday 10:00-18:00, closing time and last entry 17:30. Its "special /
    // festive opening days" list was not readable. varmuzeum.hu/en/visit/ (read 2026-12-03): "The museum will be closed on 10, 24, 25 and
    // 26 December 2026." No hours for 31 Dec 2026 / 1 Jan 2027 there: those stay unconfirmed.
    seasonalSchedules: [season("01-01", "12-31", everyDay(["10:00", "18:00"]), "17:30")],
    dateExceptions: [
      { from: "2026-12-10", to: "2026-12-10", closed: true, note: "official varmuzeum.hu/en/visit/ (read 2026-12-03): closed 10 December 2026" },
      { from: "2026-12-24", to: "2026-12-26", closed: true, note: "official varmuzeum.hu/en/visit/ (read 2026-12-03): closed 24, 25 and 26 December 2026" },
      ...yearEndHolidaysUnconfirmed(2026, "varmuzeum.hu/en/visit/ publishes no hours for 31 Dec 2026 / 1 Jan 2027, checked 2026-12-03").filter((e) => e.from !== "2026-12-24"),
    ],
  },
  fuveszkert: {
    // fuveszkert.org/nyitvatartas (read 2026-11-21): every day, holidays included: 1 Apr-31 Oct 9:00-17:00 (entry until 16:30); 1 Nov-31 Mar
    // 9:00-16:00 (entry until 15:30). Winter closure 21 Dec 2026 - 3 Jan 2027 (reopens Monday 4 Jan). Later winter closures: not published.
    seasonalSchedules: [season("04-01", "10-31", everyDay(["09:00", "17:00"]), "16:30"), season("11-01", "03-31", everyDay(["09:00", "16:00"]), "15:30")],
    dateExceptions: [
      { from: "2026-12-21", to: "2027-01-03", closed: true, note: "official: téli zárás 2026-12-21 - 2027-01-03" },
      ...yearEndHolidaysUnconfirmed(2027, "fuveszkert.org has not published a winter closure after 2026/27, checked 2026-11-21"),
    ],
    conflict: "The garden is also an event and filming venue and may be closed to visitors on some days (official notice); those days are not published in advance.",
  },
  "museum-of-ethnography": {
    // neprajz.hu/en/latogatasok/nyitvatartas.html (read 2026-12-02): ticket office until 17:30; holidays 2026/27: 24-26 Dec, 31 Dec, 1 Jan closed.
    lastEntry: "17:30",
    dateExceptions: [
      { from: "2026-12-24", to: "2026-12-26", closed: true, note: "official neprajz.hu holiday list 2026/27: closed" },
      { from: "2026-12-31", to: "2027-01-01", closed: true, note: "official neprajz.hu holiday list 2026/27: closed" },
      ...yearEndHolidaysUnconfirmed(2027, "neprajz.hu publishes the 2026/27 holidays only, checked 2026-12-02"),
    ],
  },
  "buda-arboretum": {
    // The lower garden (the planned one): every day incl. Sundays and holidays; no closure dates published.
    seasonalSchedules: [season("03-01", "10-23", everyDay(["08:00", "18:00"])), season("10-24", "02-29", everyDay(["08:00", "16:00"]))],
    conflict: "Upper garden (Ménesi út 44) weekdays only; the planner uses the lower garden's hours. No year-end closure published (the page lists holidays as open for the lower garden).",
  },
  "szechenyi-bath": {
    // 2026-12-12 (owner: baths in plans; judged trips only, JUDGED_ONLY_PLACE_IDS). Official szechenyibath.hu/opening-hours (read 2026-12-12):
    // pools Mon-Thu 7:00-19:40, Fri 7:00-21:40, Sat-Sun 8:00-19:40; cash desks close 1 h before closing. 21 Dec-3 Jan from 8:00; 25 Dec and
    // 1 Jan 10:00-20:00; 26 Dec from 10:00 and 24, 31 Dec without a published closing time: planning exclusions.
    seasonalSchedules: [season("01-01", "12-31", { ...days(["monday", "tuesday", "wednesday", "thursday"], ["07:00", "19:40"]), friday: [{ open: "07:00", close: "21:40" }], ...days(WEEKEND, ["08:00", "19:40"]) })],
    lastEntry: "19:00",
    dateExceptions: [
      { from: "2026-12-21", to: "2026-12-23", hours: R("08:00", "19:40"), override: true, note: "official: from 8:00 in the holiday season (21 Dec-3 Jan)" },
      { from: "2026-12-24", to: "2026-12-24", closed: true, note: "PLANNING EXCLUSION (not a closure): 24 Dec closing time not published (szechenyibath.hu, read 2026-12-12)" },
      { from: "2026-12-25", to: "2026-12-25", hours: R("10:00", "19:40"), override: true, note: "official: 25 Dec 10:00-20:00" },
      { from: "2026-12-26", to: "2026-12-26", closed: true, note: "PLANNING EXCLUSION (not a closure): 26 Dec opens 10:00, closing time not published" },
      { from: "2026-12-27", to: "2026-12-30", hours: R("08:00", "19:40"), override: true, note: "official: from 8:00 in the holiday season" },
      { from: "2026-12-31", to: "2026-12-31", closed: true, note: "PLANNING EXCLUSION (not a closure): 31 Dec closing time not published" },
      { from: "2027-01-01", to: "2027-01-01", hours: R("10:00", "19:40"), override: true, note: "official: 1 Jan 10:00-20:00" },
      { from: "2027-01-02", to: "2027-01-03", hours: R("08:00", "19:40"), override: true, note: "official: from 8:00 in the holiday season" },
      // 2026-12-13: later year-end holidays are not published yet; the 2026/27 hours above never repeat.
      ...yearEndHolidaysUnconfirmed(2027, "official bath hours published per season"),
    ],
    conflict: "Age 14+ (since 1 August 2025). Mixed, in swimwear.",
  },
  // ── 2026-12-03 (up to 10 days; sources in the places' own comments above) ──
  "dohany-street-synagogue": {
    // Last entry one hour before closing (15:00 Sun-Thu; on Friday a visit has to end by 14:00 anyway). Closed 24-25 Dec. 26 and 31 Dec,
    // 1 Jan: no entry on the page, so the holiday rule keeps them unconfirmed. "Extended hours from 27 Dec to 6 Jan, details soon": the
    // regular hours are inside them. No 2027 table is published: not planned on 2027 dates.
    lastEntry: "15:00",
    dateExceptions: [
      { from: "2026-12-24", to: "2026-12-25", closed: true, note: "official jewishtourhungary.com/en/opening (read 2026-12-03): closed 24-25 December" },
      { from: "2027-01-01", to: "2099-12-31", closed: true, note: "PLANNING EXCLUSION (not a closure): no opening table published for 2027 (jewishtourhungary.com, checked 2026-12-03)" },
    ],
    conflict: "Closed every Saturday and on Jewish holidays (the 2026 list on the page). Dress code and security check at the entrance.",
  },
  "ludwig-museum": {
    dateExceptions: [...yearEndHolidaysUnconfirmed(2026, "ludwigmuseum.hu special-opening-hours: the weekday names next to 24-26 Dec do not match 2026, not used; checked 2026-12-03")],
    conflict: "Temporary exhibitions change; planned on the permanent collection's hours (to 18:00).",
  },
  "pinball-museum": {
    dateExceptions: [...yearEndHolidaysUnconfirmed(2026, "flippermuzeum.hu publishes no holiday hours, checked 2026-12-03")],
  },
  aquincum: {
    seasonalSchedules: [season("11-01", "03-31", days(TUE_TO_SUN, ["10:00", "16:00"]), "15:30"), season("04-01", "10-31", days(TUE_TO_SUN, ["10:00", "18:00"]), "17:30")],
    dateExceptions: [
      { from: "2026-12-24", to: "2026-12-26", closed: true, note: "official aquincum.hu holiday hours 2026 (read 2026-12-03): closed" },
      { from: "2026-12-27", to: "2026-12-27", closed: true, note: "PLANNING EXCLUSION (not a closure): listed OPEN without hours (aquincum.hu, read 2026-12-03)" },
      { from: "2026-12-28", to: "2026-12-28", closed: true, note: "official aquincum.hu holiday hours 2026: closed" },
      { from: "2026-12-29", to: "2026-12-30", closed: true, note: "PLANNING EXCLUSION (not a closure): listed OPEN without hours (aquincum.hu, read 2026-12-03)" },
      { from: "2026-12-31", to: "2027-01-31", closed: true, note: "official aquincum.hu: closed 31 Dec, 1 Jan, and 1-31 January 2027 for maintenance; winter hours again from 2 February" },
      ...yearEndHolidaysUnconfirmed(2027, "aquincum.hu publishes the 2026 holidays only, checked 2026-12-03"),
    ],
    conflict: "The archaeological park opens only when it is dry and not slippery (official page).",
  },
  // STAGE 2 -- legenda.hu/en/timetable, Danube Legend evening cruise, timetable for the year 2026 (read 2026-11-13/14). Every published
  // departure is stored as it is (including :20 / :40 and the irregular summer list); each departure is one interval [departure, +60 min]
  // and `startsAtOpening` makes the plan start the cruise EXACTLY at one of them (never moved by the quarter-hour rounding, never between).
  // Last entry = the period's last departure. The month-day periods below are the 2026 timetable only (see the exclusions).
  // Arrival before sailing: the operator's FAQ publishes NO check-in / arrival time (read 2026-11-14); the plan keeps only its own shared
  // 15-minute margin before a visit (a planning margin, not an operator rule).
  "danube-legend-cruise": {
    startsAtOpening: true,
    seasonalSchedules: [
      season("01-01", "01-04", departures("15:40", ...every20("16:20", "21:00")), "21:00"),
      season("01-05", "02-11", departures(...every20("16:20", "21:00")), "21:00"),
      season("02-12", "02-24", departures(...every20("16:40", "21:00")), "21:00"),
      season("02-25", "03-09", departures(...every20("17:00", "21:00")), "21:00"),
      season("03-10", "03-28", departures(...every20("17:40", "21:00")), "21:00"),
      season("03-29", "04-05", departures(...every20("19:00", "22:00")), "22:00"),
      season("04-06", "05-21", departures(...every20("19:20", "22:00")), "22:00"),
      // 22 May - 23 Jul: the published list is irregular (not every 20 minutes): stored departure by departure.
      season("05-22", "07-23", departures("19:30", "20:15", "20:20", "20:30", "20:45", "21:30", "21:40", "21:45", "22:00"), "22:00"),
      season("07-24", "09-03", departures(...every20("19:20", "22:00")), "22:00"),
      season("09-04", "09-13", departures(...every20("19:00", "22:00")), "22:00"),
      season("09-14", "09-22", departures(...every20("18:40", "22:00")), "22:00"),
      season("09-23", "10-02", departures(...every20("18:20", "22:00")), "22:00"),
      season("10-03", "10-24", departures(...every20("17:40", "22:00")), "22:00"),
      season("10-25", "11-22", departures(...every20("16:20", "21:00")), "21:00"),
      season("11-23", "12-31", departures("15:40", ...every20("16:20", "21:00")), "21:00"),
    ],
    dateExceptions: [
      // Published: on 24 December only daytime cruises run (11:00, 12:30, 14:00, 15:30); the evening product has no departure that day.
      { from: "2026-12-24", to: "2026-12-24", closed: true, note: "published: daytime cruises only on 24 December" },
      // PLANNING EXCLUSIONS, NOT CLOSURES: the operator says the 20 August timetable "might change", and has published no timetable for 2027
      // or later. The planner does not put a departure on the clock for those dates (unknown time = not scheduled); nothing tells the
      // customer the cruise is closed. These entries bind the 2026 periods above to the year 2026.
      { from: "2026-08-20", to: "2026-08-20", closed: true, note: "PLANNING EXCLUSION (not a closure): timetable 'might change' on 20 August" },
      { from: "2027-01-01", to: "2099-12-31", closed: true, note: "PLANNING EXCLUSION (not a closure): no timetable published after 2026" },
    ],
    conflict: "A published departure is not a guaranteed seat (online booking by availability; reservations 'not required' but recommended). Boarding point (checked 2026-11-14): the operator's address is 'Dock 7 Jane Haining rakpart' (legenda.hu/en/contact); OSM names that floating pontoon 'Vigadó 7. ponton' (name:en Vigadó Dock 7, way/375465291), and the stored point (node/4816567424 'Legenda kikötő', Jane Haining rakpart 7) is its shore end, 21-25 m from the pontoon's nodes. Walking routes end there on the riverside sidewalk (way/246187225). Open: the FAQ says ~50 m from the signal crossing below Vigadó tér; the nearest signal crossing (node/2532573591) is ~124 m away in a straight line. Which gangway on the pontoon is used is not published.",
  },
};

function withPlanningHours<T extends { id: string; hours?: HoursInfo }>(items: T[]): T[] {
  for (const item of items) {
    const extra = PLANNING_HOURS[item.id];
    if (extra && item.hours) item.hours = { ...item.hours, ...extra } as HoursInfo;
  }
  return items;
}
/** The places added on 2026-12-03 were read that day (the shared VERIFIED date is the first research round's). */
const TEN_DAY_PLACES_CHECKED = "2026-12-03";
for (const item of BUDAPEST_ATTRACTIONS) if (["dohany-street-synagogue", "ludwig-museum", "pinball-museum", "aquincum"].includes(item.id)) { item.lastVerified = TEN_DAY_PLACES_CHECKED; if (item.hours && "lastVerified" in item.hours) item.hours = { ...item.hours, lastVerified: TEN_DAY_PLACES_CHECKED }; }
withPlanningHours(BUDAPEST_ATTRACTIONS);
withPlanningHours(BUDAPEST_EXPERIENCES);

/**
 * Display only: a place whose metadata marks its show window as sessions (`listSessions`: a tour at set times) gets the session starts
 * inside its stored schedule (a start every `everyMinutes` from `offsetMinutes`, with the whole visit inside the interval), so the card
 * lists the tour times instead of the window as opening hours. Nothing the planner reads changes.
 */
function withSessionStarts(items: Attraction[]): void {
  const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  for (const item of items) {
    const meta = BUDAPEST_PLANNER_METADATA.find((m) => m.placeId === item.id);
    const show = meta?.showWindow;
    if (!show?.listSessions || item.hours?.type !== "fixed") continue;
    const starts = new Set<number>();
    for (const intervals of Object.values(item.hours.schedule)) {
      for (const iv of intervals ?? []) {
        const offset = show.offsetMinutes ?? 0;
        let t = offset + Math.ceil((min(iv.open) - offset) / show.everyMinutes) * show.everyMinutes;
        for (; t + meta!.visitDurationMinutes <= min(iv.close); t += show.everyMinutes) starts.add(t);
      }
    }
    if (starts.size > 0) item.hours = { ...item.hours, sessionStarts: [...starts].sort((a, b) => a - b).map(hm) };
  }
}
withSessionStarts(BUDAPEST_ATTRACTIONS);

function addPhotos<T extends { id: string; image?: string }>(items: T[]): void {
  items.forEach((item, i) => {
    items[i] = withBudapestPhoto(item);
  });
}
addPhotos(BUDAPEST_ATTRACTIONS);
addPhotos(BUDAPEST_EXPERIENCES);
addPhotos(BUDAPEST_FOOD_PLACES);
addPhotos(BUDAPEST_SHOPPING_AREAS);

export const BUDAPEST_PLACES: CityPlaceData = {
  attractions: BUDAPEST_ATTRACTIONS,
  experiences: BUDAPEST_EXPERIENCES,
  areas: BUDAPEST_AREAS,
  foodPlaces: BUDAPEST_FOOD_PLACES,
  foodCategories: BUDAPEST_FOOD_CATEGORIES,
  nightlifeVenues: BUDAPEST_NIGHTLIFE_VENUES,
  shoppingAreas: BUDAPEST_SHOPPING_AREAS,
};

/**
 * Coordinates of every Budapest place id: OpenStreetMap (Nominatim / Overpass, 2026-11-13). Entrance nodes where the review pinned
 * one (marked), otherwise the OSM object's point. Used for transfers and accommodation proximity only, never shown as exact data.
 */
export const BUDAPEST_PLACE_COORDINATES: Record<string, { lat: number; lng: number }> = {
  ...Object.fromEntries(BUDAPEST_ATTRACTIONS.filter((a) => a.coordinates).map((a) => [a.id, a.coordinates!])),
  // Season markets and events (budapestSeason.ts): their own point, or the catalog place a market stands on. Empty until the research.
  ...budapestSeasonCoordinates(),
  "danube-legend-cruise": { lat: 47.4941437, lng: 19.0488902 }, // OSM node/4816567424 "Legenda kikötő", Jane Haining rakpart 7: shore end of Dock 7 (way/375465291 "Vigadó 7. ponton"); operator address "Dock 7"
  "hungarikum-bisztro": { lat: 47.5034621, lng: 19.0480568 }, // OSM node/3074802455
  menza: { lat: 47.5039614, lng: 19.0627699 }, // OSM node/419017260
  "frici-papa": { lat: 47.5024568, lng: 19.0639715 }, // OSM address node Király u. 55
  "21-restaurant": { lat: 47.5041419, lng: 19.0312808 }, // OSM building Fortuna u. 21
  fakanal: { lat: 47.487118, lng: 19.058369 }, // OSM node/813172019 "Fakanál", Vámház körút 3 (Great Market Hall) (Overpass 2026-11-21)
  pierrot: { lat: 47.503897, lng: 19.0309623 }, // OSM node/2330643555 Restaurant Pierrot
  "new-york-cafe": { lat: 47.4986468, lng: 19.0707893 }, // OSM way/1267688599 (New York Palace)
  gerbeaud: { lat: 47.4972059, lng: 19.0505484 }, // OSM address node Vörösmarty tér 7
  gundel: { lat: 47.5174498, lng: 19.0770866 }, // OSM way/25227262 "Gundel Restaurant" (Nominatim 2026-11-15)
  "varosliget-cafe": { lat: 47.5144894, lng: 19.0801818 }, // OSM node/3409063948 "Városliget Cafe & Restaurant" (Nominatim 2026-11-15; OSM address no. 6, official site no. 5)
  kiskakukk: { lat: 47.5152935, lng: 19.049213 }, // Google Maps (Places API) "Kiskakukk Étterem", Pozsonyi út 12 (2026-12-03)
  kehli: { lat: 47.5378851, lng: 19.0434356 }, // Google Maps (Places API) "Kéhli Vendéglő", Mókus u. 22 (2026-12-03)
  puder: { lat: 47.4883904, lng: 19.0625173 }, // Google Maps (Places API) "Púder Bárszínház", Ráday u. 8 (2026-12-03)
  "great-market-hall": { lat: 47.487212, lng: 19.058966 }, // OSM node/2508882191 entrance=main (Fővám tér side)
  "vaci-utca": { lat: 47.4921923, lng: 19.0534903 }, // OSM way/246920614 (a point on the street)
  "andrassy-avenue": { lat: 47.50287, lng: 19.05816 }, // the Opera end of the avenue (OSM, Andrássy út 22)
  "gozsdu-udvar": { lat: 47.4980304, lng: 19.0601215 }, // OSM way/348493867
  "arena-mall": { lat: 47.4984954, lng: 19.0918628 }, // OSM way/25268421
};
