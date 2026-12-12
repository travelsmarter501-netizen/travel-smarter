import type { Attraction, DestinationGuideContent, Experience, FoodPlace, Hotel, Casino, MustTryDish, NightlifeVenue, PhotoSpot, ShoppingArea, StayArea } from "./guideTypes";
import type { HoursInfo } from "./hours";
import { PRAGUE_PLACES } from "./planner/prague/praguePlaces";

/**
 * The Prague guide (owner, 2026-11-29): the same design, interaction and sections as the Barcelona guide, without beaches.
 *
 * Two sources, kept apart on purpose:
 * - PLANNER places (attractions, areas, food, the planner's shopping places, the river cruise, Reduta) are read from the planner's own
 *   data (`PRAGUE_PLACES`), so the plan and the guide can never disagree. Nothing here changes them.
 * - GUIDE-ONLY content below (hotels, the casino, the other evening venues, the outlet, the theatres, the practical sections) exists only
 *   in the guide: it is never added to the planner and never changes plans.
 *
 * Sources for every fact are listed in docs/prague/SOURCES.md (first read 2026-11-29; additions 2026-12-05). Photos: Wikimedia Commons, licence read
 * from the Commons API and each photo looked at; local copies in /public/images-prague/guide. Guide pages are Arabic only, like Barcelona's.
 */

const CHECKED = "2026-11-29";
const COMMONS = "Wikimedia Commons";
const PRAGUE_EU = "prague.eu";

function maps(query: string) {
  const q = encodeURIComponent(`${query}, Prague`).replace(/%20/g, "+");
  return { mapsUrl: `https://www.google.com/maps/search/?api=1&query=${q}`, appleMapsUrl: `https://maps.apple.com/?q=${q}` };
}

/** Hours as the source states them (shown as text; the guide never plans with them). */
function statedHours(display: string, sourceUrl: string, source = PRAGUE_EU, checked = CHECKED): HoursInfo {
  return { type: "variable", display, source, sourceUrl, lastVerified: checked };
}

function commons(file: string, author: string, license: string, licenseUrl: string) {
  return { imageSource: COMMONS, imageAuthor: author, imageSourceUrl: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, "_"))}`, imageLicense: license, imageLicenseUrl: licenseUrl };
}

const CC_BY_SA_4 = "https://creativecommons.org/licenses/by-sa/4.0";
const CC_BY_SA_3 = "https://creativecommons.org/licenses/by-sa/3.0";
const CC_BY_SA_25 = "https://creativecommons.org/licenses/by-sa/2.5";
const CC0 = "https://creativecommons.org/publicdomain/zero/1.0/";
const CC_BY_2 = "https://creativecommons.org/licenses/by/2.0";
/** Day the 2026-12-12 additions (owner's Wanderlog lists) were read. */
const CHECKED_12 = "2026-12-12";

function flickr(pageUrl: string, author: string, license: string, licenseUrl: string) {
  return { imageSource: "Flickr", imageAuthor: author, imageSourceUrl: pageUrl, imageLicense: license, imageLicenseUrl: licenseUrl };
}
/** Owner's decision 2026-12-06: a photo from the place's own site or a listing, no licence, credited to the site (see praguePhotos.ts). */
const OWNER_SITE_RIGHTS = "© all rights reserved";

/**
 * Area tiles (2026-12-06): photos already in the project, each licensed and credited on /photo-credits under the place or stay area that
 * uses the same file. Guide only; the planner's area data is unchanged.
 */
const AREA_PHOTOS: Record<string, string> = {
  hradcany: "/images-prague/prague-castle.jpg",
  "mala-strana": "/images-prague/guide/stay-mala-strana.jpg",
  "stare-mesto": "/images-prague/guide/stay-stare-mesto.jpg",
  josefov: "/images-prague/jewish-museum.jpg",
  "nove-mesto": "/images-prague/guide/stay-nove-mesto.jpg",
  "zizkov-vinohrady": "/images-prague/riegrovy-sady.jpg",
  "letna-holesovice": "/images-prague/letna-park.jpg",
  troja: "/images-prague/troja-chateau.jpg",
  hvezda: "/images-prague/obora-hvezda.jpg",
  // 2026-12-07: the Vyšehrad attraction's photo (fortress, Commons; credited under the attraction), the last area tile without one.
  vysehrad: "/images-prague/vysehrad.jpg",
};

/** A planner attraction's own photo and credit (already verified for the planner), for the photo spots. */
function attractionPhoto(id: string): Pick<Attraction, "image" | "imageSource" | "imageAuthor" | "imageSourceUrl" | "imageLicense" | "imageLicenseUrl" | "address"> {
  const a = PRAGUE_PLACES.attractions.find((x) => x.id === id);
  if (!a) throw new Error(`prague-guide: unknown attraction ${id}`);
  return { image: a.image, imageSource: a.imageSource, imageAuthor: a.imageAuthor, imageSourceUrl: a.imageSourceUrl, imageLicense: a.imageLicense, imageLicenseUrl: a.imageLicenseUrl, address: a.address };
}

// ── Guide-only: evening venues (prague.eu detail pages, read 2026-11-29) ─────────────────────────────────────────
/** hoursSource: who states the hours when it is not prague.eu (e.g. the venue's own site); checked: the day the source was read. */
type VenueInput = Omit<NightlifeVenue, "mapsUrl" | "appleMapsUrl" | "lastVerified" | "hours"> & { hoursText?: string; sourceUrl: string; hoursSource?: string; checked?: string };
function venue(v: VenueInput): NightlifeVenue {
  const { hoursText, sourceUrl, hoursSource, checked = CHECKED, ...rest } = v;
  return { ...rest, ...maps(v.name), lastVerified: checked, ...(hoursText ? { hours: statedHours(hoursText, sourceUrl, hoursSource ?? PRAGUE_EU, checked) } : {}) };
}

export const PRAGUE_GUIDE_NIGHTLIFE_VENUES: NightlifeVenue[] = [
  venue({ id: "jazz-ungelt", image: "/images-prague/guide/night-jazz-ungelt.jpg", ...commons("Praha Stare Mesto Tynska 10 Jazz Club Ungelt.jpg", "JiriMatejicek", "CC BY-SA 3.0", CC_BY_SA_3), name: "Jazz & Blues Club Ungelt", categoryId: "jazz", area: "Staré Město", address: "Týn 2, 110 00 Praha 1", description: "نادي جاز وبلوز بقلب البلدة القديمة، خطوات من ساحة البلدة القديمة.", officialUrl: "https://www.jazzungelt.cz", entryPriceText: "300 كرونة (250 كرونة بالحجز المسبق أونلاين)", tags: ["jazz", "live-music"], hoursText: "يوميًا 20:00–00:00", sourceUrl: "https://prague.eu/en/objevujte/jazz-blues-club-ungelt/" }),
  venue({ id: "u-maleho-glena", image: "/images-prague/guide/night-u-maleho-glena.jpg", ...commons("Karmelitska 23 - U Maleho Glena.jpg", "Matěj Baťha", "CC BY-SA 2.5", CC_BY_SA_25), name: "Jazz & Blues Club – U Malého Glena", categoryId: "jazz", area: "Malá Strana", address: "Karmelitská 23, 110 00 Praha 1", description: "نادي جاز صغير بأجواء مريحة بـMalá Strana؛ الحفلات بتبلّش 21:00.", officialUrl: "https://malyglen.cz", tags: ["jazz", "live-music"], hoursText: "يوميًا 19:30–02:00 (الحفلات من 21:00)", sourceUrl: "https://prague.eu/en/objevujte/u-maleho-glena/" }),
  venue({ id: "jazz-dock", image: "/images-prague/guide/night-jazz-dock.jpg", ...commons("Praha, Jazz Dock.jpg", "Palickap", "CC BY-SA 4.0", CC_BY_SA_4), name: "Jazz Dock", categoryId: "jazz", area: "Smíchov", address: "Janáčkovo nábřeží 2, 150 00 Praha 5", description: "نادي جاز حديث على ضفة نهر Vltava.", officialUrl: "https://www.jazzdock.cz", tags: ["jazz", "river"], hoursText: "الإثنين–الأربعاء 17:00–02:00 · الخميس–الجمعة 15:00–03:00 · السبت 13:00–03:00 · الأحد 13:00–02:00", sourceUrl: "https://prague.eu/en/objevujte/jazz-dock/" }),
  venue({ id: "lucerna-music-bar", image: "/images-prague/guide/night-lucerna-music-bar.jpg", ...commons("Kapela Balthazar.jpg", "Radek Schenk", "CC BY-SA 4.0", CC_BY_SA_4), name: "Lucerna Music Bar", categoryId: "live-music", area: "Nové Město", address: "Vodičkova 36, 110 00 Praha 1", description: "من أشهر نوادي الموسيقى الحية ببراغ، وإله تاريخ طويل.", officialUrl: "https://www.musicbar.cz", tags: ["live-music"], sourceUrl: "https://prague.eu/en/objevujte/lucerna-music-bar/" }),
  // 2026-12-06 (owner): a concert inside Roxy (The Silver Spoons, 10 Mar 2019). It shows the stage and the band, not the hall as it looks today.
  venue({ id: "roxy", image: "/images-prague/guide/night-roxy-hall.jpg", imageSource: "technoairlines.com", imageAuthor: "Techno Airlines", imageSourceUrl: "https://www.technoairlines.com/club/roxy-prague", imageLicense: OWNER_SITE_RIGHTS, name: "Roxy", categoryId: "live-music", area: "Staré Město", address: "Dlouhá 33, 110 00 Praha 1", description: "نادي موسيقى عريق بوسط المدينة؛ المواعيد حسب الحفلات.", officialUrl: "https://www.roxy.cz", tags: ["live-music", "club"], sourceUrl: "https://prague.eu/en/objevujte/roxy/" }),
  venue({ id: "cross-club", image: "/images-prague/guide/night-cross-club.jpg", ...commons("Cross Club Prague, Praha 7 - Holešovice.jpg", "Fry72", "CC BY-SA 4.0", CC_BY_SA_4), name: "Cross Club", categoryId: "live-music", area: "Holešovice", address: "Plynární 23, 170 00 Praha 7", description: "مركز ثقافي بتصميم مميز جدًا، بيخلط أنواع موسيقى وفنون مختلفة.", officialUrl: "https://www.crossclub.cz", tags: ["live-music", "design"], hoursText: "المقهى: الإثنين–الخميس 14:00–00:00 · الجمعة–السبت 14:00–01:30 · الأحد 14:00–23:00", sourceUrl: "https://prague.eu/en/objevujte/cross-club/" }),
  // 2026-12-06 (owner): an evening on the terrace (crowd, the towers behind), from Resident Advisor's listing; screenshot only.
  venue({ id: "sky-lounge-360", image: "/images-prague/guide/night-sky-lounge-360.jpg", imageSource: "ra.co", imageAuthor: "Resident Advisor", imageSourceUrl: "https://ra.co/", imageLicense: OWNER_SITE_RIGHTS, name: "Sky Lounge 360", categoryId: "views", area: "Nové Město", address: "náměstí Republiky 3/4, 110 00 Praha 1", description: "لاونج على سطح بإطلالة بانورامية، حلو وقت الغروب.", officialUrl: "https://skylounge360.cz", tags: ["views", "rooftop"], hoursText: "يوميًا حسب الطقس، تقريبًا 11:00–20:00", sourceUrl: "https://prague.eu/en/objevujte/sky-lounge-360/" }),
  // 2026-12-06 (owner): the terrace with the CLOUD sign, from therooftopguide.com (original 600 px, enlarged 2x). Anchored left: the sign stays.
  venue({ id: "cloud-9", image: "/images-prague/guide/night-cloud-9.jpg", imagePosition: "30% center", imageSource: "therooftopguide.com", imageAuthor: "The Rooftop Guide", imageSourceUrl: "https://www.therooftopguide.com/", imageLicense: OWNER_SITE_RIGHTS, name: "Cloud 9 sky bar & lounge", categoryId: "views", area: "Karlín", address: "Pobřežní 1, 180 00 Praha 8", description: "بار على سطح فندق Hilton Prague، على ارتفاع 40 متر فوق نهر Vltava.", officialUrl: "https://cloud9.cz/en", tags: ["views", "rooftop"], hoursText: "الإثنين–السبت 18:00–01:00 · الأحد مسكّر", sourceUrl: "https://prague.eu/en/objevujte/cloud-9-sky-bar-lounge/" }),
  // 2026-12-06 (owner): the Dancing House building (the planner attraction's photo); the bar is on its top floor, not visible as such.
  venue({ id: "glass-bar-dancing-house", image: "/images-prague/dancing-house.jpg", imagePosition: "center 10%", ...commons("Tančící dům, Prague 01.jpg", "John Samuel", "CC BY-SA 4.0", CC_BY_SA_4), name: "Glass Bar (Dancing House)", categoryId: "views", area: "Nové Město", address: "Jiráskovo náměstí 6, 120 00 Praha 2", description: "بار بالطابق الأخير من Dancing House بإطلالة على النهر والقلعة.", officialUrl: "https://www.glassbar.cz", tags: ["views"], hoursText: "يوميًا 10:00–22:00", sourceUrl: "https://prague.eu/en/objevujte/ginger-fred-dancing-house/" }),
  venue({ id: "u-fleku", image: "/images-prague/guide/night-u-fleku.jpg", ...commons("U Fleků (2).jpg", "Elekes Andor", "CC BY-SA 4.0", CC_BY_SA_4), name: "U Fleků", categoryId: "beer-halls", area: "Staré Město", address: "Křemencova 11, 110 00 Praha 1", description: "مصنع بيرة ومطعم بيرة بيتصنّع فيه بشكل متواصل من أكثر من 500 سنة؛ من أشهر بيوت البيرة.", officialUrl: "https://www.ufleku.cz", tags: ["beer-hall", "historic"], hoursText: "يوميًا 10:00–23:00", sourceUrl: "https://prague.eu/en/objevujte/u-fleku-brewery-and-restaurant/" }),
  venue({ id: "u-zlateho-tygra", image: "/images-prague/guide/night-u-zlateho-tygra.jpg", ...commons("U zlatého tygra (Staré Město).jpg", "Yair Haklai", "CC BY-SA 4.0", CC_BY_SA_4), name: "U Zlatého tygra", categoryId: "beer-halls", area: "Staré Město", address: "Husova 17, 110 00 Praha 1", description: "بيت بيرة تشيكي كلاسيكي، اشتهر من قصص الكاتب Bohumil Hrabal.", officialUrl: "https://www.uzlatehotygra.cz", tags: ["beer-hall", "local"], hoursText: "يوميًا 15:00–23:00", sourceUrl: "https://prague.eu/en/objevujte/u-zlateho-tygra-beerhall/" }),
  // Added 2026-12-05 (Prague review, batch 1): categories with two or three places. Sources: prague.eu detail pages or the venue's own site.
  venue({ id: "u-medvidku", image: "/images-prague/guide/night-u-medvidku.jpg", ...commons("Praha Staré Město U Medvídků.jpg", "Ewwwa", "CC BY-SA 3.0", CC_BY_SA_3), name: "U Medvídků", categoryId: "beer-halls", area: "Staré Město", address: "Na Perštýně 7, 110 00 Praha 1", description: "بيت بيرة ومطعم فيه مصنع بيرة صغير، بيخمّر بيرة غير مفلترة ببراميل خشب (prague.eu).", officialUrl: "https://www.umedvidku.cz", tags: ["beer-hall", "historic"], hoursText: "الإثنين–السبت 11:30–23:00 · الأحد 12:00–22:00", sourceUrl: "https://prague.eu/en/objevujte/u-medvidku-restaurant-and-brewery/", checked: "2026-12-05" }),
  venue({ id: "lokal-dlouhaaa", image: "/images-prague/guide/night-lokal-dlouhaaa.jpg", imagePosition: "center 85%", ...commons("Praha Stare Mesto Dlouha 33.jpg", "JiriMatejicek", "CC BY-SA 4.0", CC_BY_SA_4), name: "Lokál Dlouhááá", categoryId: "beer-halls", area: "Staré Město", address: "Dlouhá 33, 110 00 Praha 1", description: "حانة ومطعم تشيكي تقليدي بقاعة طويلة، بيرة Pilsner على الحنفية. بالمسا الأفضل تحجز.", officialUrl: "https://lokal-dlouha.ambi.cz", tags: ["beer-hall", "local"], hoursText: "الإثنين–السبت 11:00–00:00 · الأحد 11:00–22:00", sourceUrl: "https://prague.eu/en/objevujte/lokal-dlouhaaa/", checked: "2026-12-05" }),
  // 2026-12-06 (owner): the Ječná 16 front, 15 Dec 2009, with the old «Pivovarský dům» signs (before the Benedict name).
  venue({ id: "pivovarsky-dum-benedict", image: "/images-prague/guide/night-pivovarsky-dum-benedict.jpg", imagePosition: "center 90%", ...commons("Pivovarský dům, Ječná Street, Prague.JPG", "Juan de Vojníkov", "CC BY-SA 3.0", CC_BY_SA_3), name: "Pivovarský dům Benedict", categoryId: "beer-halls", area: "Nové Město", address: "Ječná 511/16, 120 00 Praha 2", description: "مصنع بيرة صغير ومطعم تشيكي بشارع Ječná من 1998، بيصبّ بيرته هو وبيرة دير Břevnov، ومنها بيرة بنكهات فواكه. هاي ساعات المكان؛ المطبخ ممكن يسكّر قبلها.", officialUrl: "https://www.pivo-dum.cz/en/", tags: ["beer-hall", "local"], hoursText: "يوميًا 11:00–23:30 · مسكّر 24 ديسمبر", sourceUrl: "https://www.pivo-dum.cz/en/", hoursSource: "pivo-dum.cz (official)", checked: "2026-12-05" }),
  venue({ id: "rock-cafe", image: "/images-prague/guide/night-rock-cafe.jpg", ...commons("Rock Café music club (Prague).01.jpg", "Nenea hartia", "CC BY-SA 4.0", CC_BY_SA_4), name: "Rock Café", categoryId: "live-music", area: "Nové Město", address: "Národní 20, 110 00 Praha 1", description: "نادي حفلات حية بشارع Národní، وفيه كمان مسرح وسينما وغاليري؛ البرنامج على موقعهم.", officialUrl: "https://www.rockcafe.cz", tags: ["live-music", "club"], hoursText: "الإثنين 13:00–01:00 · الثلاثاء–الخميس 13:00–03:00 · الجمعة 13:00–04:00 · السبت 17:00–04:00 · الأحد 17:00–01:00", sourceUrl: "https://prague.eu/en/objevujte/rock-cafe/", checked: "2026-12-05" }),
  venue({ id: "palac-akropolis", image: "/images-prague/guide/night-palac-akropolis.jpg", ...commons("Palác Akropolis.jpg", "cs:ŠJů", "CC BY-SA 3.0", CC_BY_SA_3), name: "Palác Akropolis", categoryId: "live-music", area: "Žižkov", address: "Kubelíkova 27, 130 00 Praha 3", description: "مكان حفلات ومسرح بحي Žižkov، فيه قاعة كبيرة ومسرح صغير وبار جاز؛ حفلات بمعظم الأيام حسب برنامجهم.", officialUrl: "https://www.palacakropolis.cz", tags: ["live-music", "jazz"], sourceUrl: "https://www.palacakropolis.cz/", checked: "2026-12-05" }),
  // 2026-12-06 (owner): the Hotel U Prince entrance on Old Town Square, 11 Apr 2021, not the rooftop terrace; the red sign is the hotel's
  // Black Angel's Bar, a different bar.
  venue({ id: "terasa-u-prince", image: "/images-prague/guide/night-terasa-u-prince-terrace.jpg", imageSource: "terasauprince.com", imageAuthor: "Terasa U Prince", imageSourceUrl: "https://www.terasauprince.com/", imageLicense: OWNER_SITE_RIGHTS, name: "Terasa U Prince", categoryId: "views", area: "Staré Město", address: "Staroměstské náměstí 460/29, 110 00 Praha 1", description: "تراس على سطح فندق U Prince (الطابق الخامس) بإطلالة على الساعة الفلكية وكنيسة Týn؛ مسقوف جزئيًا ومدفّى. اللي جاي بس للإطلالة أو صورة ممكن يدفع دخولية مع مشروب.", officialUrl: "https://www.terasauprince.com/en", tags: ["views", "rooftop"], hoursText: "يوميًا 9:00–23:30", sourceUrl: "https://www.terasauprince.com/", hoursSource: "terasauprince.com (official)", checked: "2026-12-05" }),
  // ── Added 2026-12-12 from the owner's Wanderlog lists (names only); licensed photos of each place; hours from the venue's own site
  // unless the source says Google Maps.
  venue({ id: "karlovy-lazne", image: "/images-prague/guide/night-karlovy-lazne.jpg", ...commons("Karlovy lázně, čp. 198.jpg", "ŠJů (cs:ŠJů)", "CC BY-SA 3.0", CC_BY_SA_3), name: "Karlovy Lázně", categoryId: "clubs", area: "Staré Město (جنب جسر تشارلز)", address: "Smetanovo nábřeží 198/1, 110 00 Praha 1", description: "نادي كبير من 5 طوابق على النهر جنب جسر تشارلز، كل طابق بنوع موسيقى.", ageRequirement: "16+", tags: ["club"], officialUrl: "https://www.karlovylazne.cz/", hoursText: "الأحد–الخميس 22:00–04:00 · الجمعة–السبت 22:00–05:00", sourceUrl: "https://www.karlovylazne.cz/contacts", hoursSource: "karlovylazne.cz (official)", checked: CHECKED_12 }),
  venue({ id: "agharta-jazz-club", image: "/images-prague/guide/night-agharta.jpg", ...commons("Praha Stare Mesto Zelezna 16 Agharta a.jpg", "JiriMatejicek", "CC BY-SA 4.0", CC_BY_SA_4), name: "AghaRTA Jazz Club", categoryId: "jazz", area: "Staré Město (Železná)", address: "Železná 16, 110 00 Praha 1", description: "نادي جاز بقبو قديم بالبلدة القديمة، دقيقتين من ساحة البلدة القديمة. الحفلات بتبلّش الساعة 21:00.", tags: ["jazz", "live-music"], officialUrl: "https://www.agharta.cz/", hoursText: "يوميًا 19:00–24:00 · الحفلات 21:00", sourceUrl: "https://maps.google.com/maps?cid=1931806550499217246", hoursSource: "Google Maps (الساعات) + agharta.cz (موعد الحفلات)", checked: CHECKED_12 }),
  venue({ id: "black-angels-bar", image: "/images-prague/guide/night-black-angels.jpg", ...commons("Praha Stare Mesto Staromestske namesti 29 Hotel U Prince.jpg", "JiriMatejicek", "CC BY-SA 3.0", CC_BY_SA_3), name: "Black Angel's Bar", categoryId: "cocktails", area: "Staré Město (ساحة البلدة القديمة)", address: "Staroměstské náměstí 460/29, 110 00 Praha 1", description: "بار كوكتيل بقبو تحت فندق U Prince على ساحة البلدة القديمة، مع بيانو حي كل يوم 20:30–01:30.", ageRequirement: "18+", tags: ["cocktails"], officialUrl: "https://www.blackangelsbar.com/", hoursText: "يوميًا 17:00–03:00", sourceUrl: "https://www.blackangelsbar.com/", hoursSource: "blackangelsbar.com (official)", checked: CHECKED_12 }),
  venue({ id: "meetfactory", image: "/images-prague/guide/night-meetfactory.jpg", ...commons("MeetFactory, zavěšená auta.jpg", "cs:ŠJů", "CC BY-SA 3.0", CC_BY_SA_3), name: "MeetFactory", categoryId: "live-music", area: "Smíchov", address: "Ke Sklárně 3213/15, 150 00 Praha 5", description: "مركز فني بمصنع قديم أسسه الفنان David Černý، بتعرفه من السيارتين الحمر المعلّقين على واجهته: معارض بالنهار وحفلات بالمسا (أغلبها 19:00 أو 20:00).", tags: ["live-music", "design"], officialUrl: "https://www.meetfactory.cz/", hoursText: "يوميًا 13:00–20:00 · بالمسا حسب برنامج الحفلات", sourceUrl: "https://www.meetfactory.cz/cs/", hoursSource: "meetfactory.cz (official)", checked: CHECKED_12 }),
];

/** The planner's own evening venue (Reduta), read from the planner data. */
const plannerNightlife: NightlifeVenue[] = PRAGUE_PLACES.nightlifeVenues.map((v) => ({ ...v, categoryId: "jazz" }));

// ── Guide-only: shopping, experiences, hotels, casino ────────────────────────────────────────────────────────────
const FASHION_ARENA: ShoppingArea = {
  id: "fashion-arena-prague-outlet",
  name: "Fashion Arena Prague Outlet",
  image: "/images-prague/guide/shop-fashion-arena.jpg",
  ...commons("Štěrboholy, Fashion Arena, přes parkoviště.jpg", "ŠJů (cs:ŠJů)", "CC BY-SA 3.0", CC_BY_SA_3),
  bestFor: "ماركات بأسعار مخفّضة",
  description: "أكبر مركز أوتلت بالتشيك (prague.eu)، برا وسط المدينة بحي Štěrboholy.",
  address: "Zamenhofova 440, 102 00 Praha – Štěrboholy",
  hours: statedHours("يوميًا 10:00–20:00 · مسكّر 24 و25 ديسمبر و1 يناير", "https://prague.eu/en/objevujte/fashion-arena-prague-outlet/"),
  officialUrl: "https://prague.eu/en/objevujte/fashion-arena-prague-outlet/",
  ...maps("Fashion Arena Prague Outlet"),
};

const PARIZSKA: ShoppingArea = {
  id: "parizska-street",
  name: "Pařížská",
  image: "/images-prague/guide/shop-parizska.jpg",
  ...commons("Pařížská Street in Prague.JPG", "V-ball", "CC BY-SA 3.0", CC_BY_SA_3),
  bestFor: "ماركات عالمية فاخرة",
  description: "أفخم شارع تسوّق بالتشيك حسب VisitCzechia: حوالي 50 بوتيك لماركات عالمية، أغلبها فرنسية وإيطالية، بين ساحة البلدة القديمة والنهر. كل محل إله ساعاته.",
  address: "Pařížská, 110 00 Praha 1 – Josefov",
  locationLabel: "نقطة مقترحة",
  officialUrl: "https://www.visitczechia.com/en-us/things-to-do/places/experiences/shopping-and-design/c-prague-parizska-street",
  ...maps("Pařížská street"),
};

// Added 2026-12-12 from the owner's Wanderlog lists (names only); licensed photos; hours from each official site.
const MANUFAKTURA: ShoppingArea = {
  id: "manufaktura-melantrichova",
  name: "Manufaktura (Melantrichova)",
  image: "/images-prague/guide/shop-manufaktura.jpg",
  ...commons("Melantrichova 17 (Prague).jpg", "Ricardalovesmonuments", "CC BY-SA 4.0", CC_BY_SA_4),
  bestFor: "مستحضرات طبيعية وهدايا تشيكية",
  description: "فرع لسلسلة Manufaktura التشيكية بشارع Melantrichova جنب ساحة البلدة القديمة: صابون ومستحضرات طبيعية، وألعاب خشب وهدايا تشيكية.",
  address: "Melantrichova 970/17, 110 00 Praha 1",
  hours: statedHours("الإثنين–الخميس 10:00–20:00 · الجمعة 10:00–21:00 · السبت–الأحد 10:00–20:00 (لحد 23 ديسمبر)", "https://www.manufaktura.cz/prodejny/11", "manufaktura.cz (official)", CHECKED_12),
  officialUrl: "https://www.manufaktura.cz/prodejny/11",
  ...maps("Manufaktura Melantrichova 17"),
};

const CERNA_RUZE: ShoppingArea = {
  id: "cerna-ruze",
  name: "Černá růže",
  image: "/images-prague/guide/shop-cerna-ruze.jpg",
  ...commons("Praha Dům U černé růže vstup.jpg", "VitVit", "CC BY-SA 4.0", CC_BY_SA_4),
  bestFor: "مركز تسوّق صغير بمبنى تاريخي",
  description: "مركز تسوّق صغير بمبنى تاريخي على شارع Na Příkopě، بين ساحة Venceslas وساحة Republiky.",
  address: "Na Příkopě 853/12, 110 00 Praha 1",
  hours: statedHours("الإثنين–الجمعة 10:00–20:00 · السبت 10:00–19:00 · الأحد 11:00–19:00", "https://www.cernaruze.cz/", "cernaruze.cz (official)", CHECKED_12),
  officialUrl: "https://www.cernaruze.cz/",
  ...maps("Cerna ruze Na Prikope 12"),
};

/** Guide-only restaurants (2026-12-05): shown in the guide's food section, never in PRAGUE_PLACES, so the planner never picks them. */
export const PRAGUE_GUIDE_FOOD_PLACES: FoodPlace[] = [
  {
    id: "damascus-house",
    name: "Damascus House",
    // Owner's decision 2026-12-06: a table corner (painted panel, lanterns), from damascushouse.cz; portrait, anchored on the table.
    image: "/images-prague/guide/food-damascus-house.jpg",
    imagePosition: "center 58%",
    imageSource: "damascushouse.cz", imageAuthor: "Damascus House", imageSourceUrl: "https://damascushouse.cz/", imageLicense: OWNER_SITE_RIGHTS,
    categoryId: "middle-eastern",
    area: "Nové Město (Hybernská)",
    address: "Hybernská 1011/28, 110 00 Praha 1",
    why: "مطعم سوري وعربي قريب من ساحة Republiky، بيعلن على موقعه إن أكله حلال 100%: مشاوي ومازات وفطور سوري.",
    officialUrl: "https://damascushouse.cz/",
    dietaryTags: ["meat"],
    hours: statedHours("الأحد–الخميس 9:00–23:30 · الجمعة والسبت 9:00–00:30 · المطبخ بيسكّر 23:00", "https://damascushouse.cz/", "damascushouse.cz (official)"),
    lastVerified: "2026-12-05",
    ...maps("Damascus House Hybernska 28"),
    rating: 4.8,
    reviewCount: 3434,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=12562150925512688068",
    ratingLastVerified: "2026-12-05",
  },
  // ── Added 2026-12-12 from the owner's Wanderlog lists (names only). Each photo is licensed (Commons or Flickr) and shows the place;
  // hours from the venue's own site unless the source says Google Maps; ratings from Google Maps (read 2026-12-12). Sources: docs/prague/SOURCES.md.
  {
    id: "field",
    name: "Field",
    image: "/images-prague/guide/food-field.jpg",
    ...commons("Praha Stare Mesto Kozi 21 Field b.jpg", "JiriMatejicek", "CC BY-SA 4.0", CC_BY_SA_4),
    categoryId: "restaurants",
    area: "Staré Město (جنب دير القديسة Agnes)",
    address: "U Milosrdných 12, 110 00 Praha 1",
    priceLevel: "$$$",
    why: "مطعم بنجمة Michelin: مطبخ تشيكي حديث بقائمة تذوّق، للغدا والعشا. احجز من موقعهم قبل بأيام.",
    officialUrl: "https://fieldrestaurant.cz/",
    dietaryTags: ["meat", "pork-maybe"],
    hours: statedHours("الإثنين–الجمعة 11:00–14:30 و18:00–22:30 · السبت 12:00–15:00 و18:00–22:30 · الأحد 12:00–15:00 و18:00–22:00", "https://fieldrestaurant.cz/", "fieldrestaurant.cz (official)", CHECKED_12),
    lastVerified: CHECKED_12,
    ...maps("Field restaurant U Milosrdnych 12"),
    rating: 4.6, reviewCount: 2249, ratingSource: "Google", ratingUrl: "https://maps.google.com/maps?cid=17265092997640151146", ratingLastVerified: CHECKED_12,
  },
  {
    id: "la-degustation",
    name: "La Degustation Bohême Bourgeoise",
    image: "/images-prague/guide/food-la-degustation.jpg",
    imageSource: COMMONS, imageAuthor: "Cloudz679", imageSourceUrl: "https://commons.wikimedia.org/wiki/File:La_Degustation.jpg", imageLicense: "CC0", imageLicenseUrl: CC0,
    categoryId: "restaurants",
    area: "Staré Město (Haštalská)",
    address: "Haštalská 18, 110 00 Praha 1",
    priceLevel: "$$$",
    why: "قائمة تذوّق طويلة مبنية على وصفات تشيكية قديمة، بشارع هادي بالبلدة القديمة. مذكور بدليل Michelin. الحجز من موقعهم.",
    officialUrl: "https://ladegustation.ambi.cz/",
    dietaryTags: ["meat", "pork-maybe"],
    hours: statedHours("يوميًا 11:30–15:00 و18:00–24:00", "https://ladegustation.ambi.cz/", "ladegustation.ambi.cz (official)", CHECKED_12),
    lastVerified: CHECKED_12,
    ...maps("La Degustation Boheme Bourgeoise Hastalska 18"),
    rating: 4.6, reviewCount: 1757, ratingSource: "Google", ratingUrl: "https://maps.google.com/maps?cid=16381791785230891479", ratingLastVerified: CHECKED_12,
  },
  {
    id: "lehka-hlava",
    name: "Lehká hlava",
    image: "/images-prague/guide/food-lehka-hlava.jpg",
    ...commons("Měšťanský dům, Boršov 2, Staré Město (Praha), Hlavní město Praha 03.jpg", "Horakvlado", "CC BY-SA 4.0", CC_BY_SA_4),
    categoryId: "restaurants",
    area: "Staré Město (جنب جسر تشارلز)",
    address: "Boršov 280/2, 110 00 Praha 1",
    priceLevel: "$$",
    why: "مطعم نباتي بديكور مميّز، بزقاق هادي دقايق من جسر تشارلز. المكان صغير، فالحجز أضمن. المطبخ الساخن بيسكّر قبل الإغلاق بساعة.",
    officialUrl: "https://www.lehkahlava.cz/",
    dietaryTags: ["vegetarian"],
    hours: statedHours("الإثنين–الجمعة 11:30–23:00 · السبت–الأحد 12:00–23:00 · مفتوح 24–26 ديسمبر 12:00–23:00", "https://www.lehkahlava.cz/", "lehkahlava.cz (official)", CHECKED_12),
    lastVerified: CHECKED_12,
    ...maps("Lehka hlava Borsov 2"),
    rating: 4.7, reviewCount: 5032, ratingSource: "Google", ratingUrl: "https://maps.google.com/maps?cid=11959851202610903963", ratingLastVerified: CHECKED_12,
  },
  {
    id: "manifesto-market-andel",
    name: "Manifesto Market Anděl",
    image: "/images-prague/guide/food-manifesto.jpg",
    ...commons("Praha Smichov Ostrovskeho Manifesto.jpg", "JiriMatejicek", "CC BY-SA 4.0", CC_BY_SA_4),
    categoryId: "restaurants",
    area: "Smíchov (جنب مترو Anděl)",
    address: "Ostrovského 34, 150 00 Praha 5",
    priceLevel: "$$",
    why: "سوق أكل شارع فيه أكشاك من مطابخ مختلفة وساحة جلوس، جنب مترو Anděl. خيار سهل لما كل واحد بالمجموعة بدّه أكل مختلف.",
    officialUrl: "https://manifestomarket.com/",
    dietaryTags: ["meat", "vegetarian", "pork-maybe"],
    hours: statedHours("الأحد–الأربعاء 12:00–21:00 · الخميس–السبت 12:00–22:00 · مسكّر 24 و25 ديسمبر", "https://maps.google.com/maps?cid=16997943365703292822", "Google Maps", CHECKED_12),
    lastVerified: CHECKED_12,
    ...maps("Manifesto Market Andel Ostrovskeho 34"),
    rating: 4.4, reviewCount: 6437, ratingSource: "Google", ratingUrl: "https://maps.google.com/maps?cid=16997943365703292822", ratingLastVerified: CHECKED_12,
  },
  {
    id: "muj-salek-kavy",
    name: "Můj šálek kávy",
    image: "/images-prague/guide/food-muj-salek-kavy.jpg",
    ...flickr("https://www.flickr.com/photos/7831824@N04/34267919016", "Bex.Walton", "CC BY 2.0", CC_BY_2),
    categoryId: "cafes",
    area: "Karlín",
    address: "Křižíkova 386/105, 186 00 Praha 8",
    priceLevel: "$",
    why: "قهوة مختصة مع فطور وبرانش بحي Karlín، بالمترو محطتين من وسط المدينة (Křižíkova).",
    officialUrl: "https://www.mujsalekkavy.cz/",
    dietaryTags: ["coffee"],
    hours: statedHours("الإثنين–الجمعة 9:00–21:00 · السبت 9:00–20:00 · الأحد 10:00–18:00", "https://www.mujsalekkavy.cz/", "mujsalekkavy.cz (official)", CHECKED_12),
    lastVerified: CHECKED_12,
    ...maps("Muj salek kavy Krizikova 105"),
    rating: 4.7, reviewCount: 4647, ratingSource: "Google", ratingUrl: "https://maps.google.com/maps?cid=16234012877555898106", ratingLastVerified: CHECKED_12,
  },
  {
    id: "cafe-letka",
    name: "Café Letka",
    image: "/images-prague/guide/food-cafe-letka.jpg",
    ...commons("Praha Letna Letohradska 44 vstup.jpg", "JiriMatejicek", "CC BY-SA 3.0", CC_BY_SA_3),
    categoryId: "cafes",
    area: "Letná (جنب حديقة Letná)",
    address: "Letohradská 44, 170 00 Praha 7",
    priceLevel: "$",
    why: "مقهى واسع بحي Letná، قريب من حديقة Letná: قهوة وفطور بالنهار، ومشروب بالمسا.",
    officialUrl: "https://www.cafeletka.cz/",
    dietaryTags: ["coffee"],
    hours: statedHours("الإثنين–الجمعة 8:00–23:00 · السبت 9:00–23:00 · الأحد 9:00–22:00", "https://maps.google.com/maps?cid=3807406689453040975", "Google Maps", CHECKED_12),
    lastVerified: CHECKED_12,
    ...maps("Cafe Letka Letohradska 44"),
    rating: 4.5, reviewCount: 3113, ratingSource: "Google", ratingUrl: "https://maps.google.com/maps?cid=3807406689453040975", ratingLastVerified: CHECKED_12,
  },
  {
    id: "onesip-coffee",
    name: "onesip coffee",
    image: "/images-prague/guide/food-onesip.jpg",
    ...flickr("https://www.flickr.com/photos/7831824@N04/34325286835", "Bex.Walton", "CC BY 2.0", CC_BY_2),
    categoryId: "cafes",
    area: "Staré Město (Haštalská)",
    address: "Haštalská 755/15, 110 00 Praha 1",
    priceLevel: "$",
    why: "بار إسبريسو صغير كتير بالبلدة القديمة، فيه كم كرسي بس: لقهوة سريعة مع شي حلو.",
    officialUrl: "https://www.onesip.coffee/",
    dietaryTags: ["coffee", "dessert"],
    hours: statedHours("الإثنين–الجمعة 7:30–18:00 · السبت–الأحد 8:30–17:00", "https://www.onesip.coffee/", "onesip.coffee (official)", CHECKED_12),
    lastVerified: CHECKED_12,
    ...maps("onesip coffee Hastalska 15"),
    rating: 4.8, reviewCount: 1359, ratingSource: "Google", ratingUrl: "https://maps.google.com/maps?cid=6618313439030966911", ratingLastVerified: CHECKED_12,
  },
  {
    id: "mamacoffee-vodickova",
    name: "mamacoffee (Vodičkova)",
    image: "/images-prague/guide/food-mamacoffee.jpg",
    ...commons("Navratilva674celek.JPG", "Jklamo", "CC BY-SA 3.0", CC_BY_SA_3),
    categoryId: "cafes",
    area: "Nové Město (جنب ساحة Venceslas)",
    address: "Vodičkova 674/6, 110 00 Praha 1",
    priceLevel: "$",
    why: "مقهى لمحمصة قهوة تشيكية، بشارع Vodičkova دقايق من ساحة Venceslas.",
    officialUrl: "https://www.mamacoffee.cz/vodickova/",
    dietaryTags: ["coffee"],
    hours: statedHours("الإثنين–الجمعة 8:00–21:00 · السبت–الأحد 9:00–20:00", "https://www.mamacoffee.cz/vodickova/", "mamacoffee.cz (official)", CHECKED_12),
    lastVerified: CHECKED_12,
    ...maps("mamacoffee Vodickova 6"),
    rating: 4.5, reviewCount: 2712, ratingSource: "Google", ratingUrl: "https://maps.google.com/maps?cid=9219447538009845752", ratingLastVerified: CHECKED_12,
  },
];

export const PRAGUE_GUIDE_EXPERIENCES: Experience[] = [
  {
    id: "image-theatre",
    name: "Image Theatre (المسرح الأسود)",
    // 2026-12-06 (owner): the show (performers in UV light), from Civitatis' listing for Image Theatre; screenshot only.
    image: "/images-prague/guide/exp-image-theatre.jpg",
    imageSource: "civitatis.com",
    imageAuthor: "Civitatis",
    imageSourceUrl: "https://www.civitatis.com/",
    imageLicense: OWNER_SITE_RIGHTS,
    categoryId: "shows",
    tags: ["black-light", "family"],
    description: "مسرح أسود (black light) بيدمج الرقص والتمثيل الصامت، والعروض المسائية بدون كلام، فما في مشكلة لغة.",
    area: "Nové Město",
    address: "Národní 25, Praha 1",
    duration: "75–90 دقيقة حسب العرض، بدون استراحة",
    priceText: "590 كرونة للكبار · 450 كرونة للأطفال 3–14 (من 1 يناير 2027: 660 / 500 كرونة)",
    priceVaries: false,
    bookingRequired: true,
    hours: statedHours("العروض المسائية الساعة 20:00 · شباك التذاكر من 16:00", "https://www.imagetheatre.cz/program-a-vstupenky/", "imagetheatre.cz (official)"),
    officialUrl: "https://www.imagetheatre.cz",
    lastVerified: CHECKED,
    ...maps("Image Theatre Národní 25"),
  },
  {
    id: "national-theatre",
    image: "/images-prague/guide/exp-national-theatre.jpg",
    ...commons("Národní divadlo 1.jpg", "Karelj", "Public domain", ""),
    name: "National Theatre (Národní divadlo)",
    categoryId: "shows",
    tags: ["opera", "ballet"],
    description: "أوبرا وباليه ومسرح بمسارح المسرح الوطني: المبنى التاريخي على النهر، والـState Opera، وEstates Theatre.",
    area: "Nové Město",
    address: "Ostrovní 225/1, 110 00 Praha 1",
    priceText: "السعر حسب العرض — شوف الموقع الرسمي",
    priceVaries: true,
    bookingRequired: true,
    hours: statedHours("شباك التذاكر: الإثنين–الجمعة 9:00–18:00 · السبت–الأحد 10:00–18:00", "https://www.narodni-divadlo.cz/en", "narodni-divadlo.cz (official)"),
    officialUrl: "https://www.narodni-divadlo.cz/en",
    lastVerified: CHECKED,
    ...maps("National Theatre Prague"),
  },
  {
    id: "estates-theatre",
    image: "/images-prague/guide/exp-estates-theatre.jpg",
    ...commons("Stavovské divadlo 1b.jpg", "VitVit", "CC BY-SA 4.0", CC_BY_SA_4),
    name: "Estates Theatre (Stavovské divadlo)",
    categoryId: "shows",
    tags: ["opera", "historic"],
    description: "جزء من المسرح الوطني، وفيه مسرح وأوبرا وباليه، بقلب البلدة القديمة.",
    area: "Staré Město",
    address: "Železná, 110 00 Praha 1",
    priceText: "السعر حسب العرض — شوف الموقع الرسمي",
    priceVaries: true,
    bookingRequired: true,
    hours: statedHours("شباك التذاكر (Železná 24): يوميًا 10:00–18:00", "https://prague.eu/en/objevujte/estates-theatre-stavovske-divadlo/"),
    officialUrl: "https://www.narodni-divadlo.cz/en",
    lastVerified: CHECKED,
    ...maps("Estates Theatre Prague"),
  },
  {
    id: "czech-philharmonic-rudolfinum",
    image: "/images-prague/guide/exp-rudolfinum.jpg",
    ...commons("Koncertní dům Rudolfinum (Staré Město), Praha 1.JPG", "Lehotsky", "CC BY-SA 3.0", CC_BY_SA_3),
    name: "Czech Philharmonic (Rudolfinum)",
    categoryId: "concerts",
    tags: ["concerts", "classical"],
    description: "حفلات الأوركسترا الفيلهارمونية التشيكية بمبنى Rudolfinum على النهر. البرنامج والتذاكر على موقعهم.",
    area: "Staré Město (Josefov)",
    address: "Alšovo nábřeží 12, 110 00 Praha 1",
    priceText: "السعر حسب الحفل وفئة المقعد — شوف الموقع الرسمي",
    priceVaries: true,
    bookingRequired: true,
    hours: statedHours("شباك التذاكر: أيام الأسبوع 10:00–18:00 (يوليو–أغسطس 10:00–15:00)، وبأيام الحفلات لحد ما يبلّش الحفل", "https://ceskafilharmonie.cz/prakticke-informace/", "ceskafilharmonie.cz (official)"),
    officialUrl: "https://ceskafilharmonie.cz/en/",
    lastVerified: "2026-12-05",
    ...maps("Rudolfinum Alsovo nabrezi 12"),
  },
  {
    id: "prague-boats-sightseeing-cruise",
    name: "Sightseeing cruise (Prague Boats)",
    // 2026-12-06: a Prague Boats electric boat on a sightseeing cruise by Charles Bridge, 2019 (the company's site says its boats are electric).
    image: "/images-prague/guide/exp-prague-boats.jpg",
    ...commons("Loď Bella Bohemia.jpg", "DVMilan", "CC BY-SA 4.0", CC_BY_SA_4),
    categoryId: "river",
    tags: ["river", "views"],
    description: "رحلة نهرية 50 دقيقة من شركة Prague Boats، بتنطلق من جسر Čech. القارب مدفّى من جوّا حتى بالشتا، وفوق في سطح مفتوح. حسب موقعهم بتطلع كل يوم طول السنة، ومواعيد الانطلاق على موقعهم. هاي رحلة غير رحلة Prague Steamboat Company الموسمية اللي ممكن تطلع بخطتك، وإلها رصيف ومواعيد تانية.",
    area: "Staré Město (جسر Čech)",
    address: "Dvořákovo nábřeží, رصيف 3B عند جسر Čech, 110 00 Praha 1",
    duration: "50 دقيقة",
    priceText: "18 يورو للكبار، و16.20 يورو أونلاين · الأطفال 3–11: ‏10.80 يورو أونلاين (موقع الشركة، 5 ديسمبر 2026)",
    priceVaries: true,
    bookingRequired: false,
    hours: statedHours("كل يوم طول السنة حسب موقع الشركة · مكتب التذاكر (رصيف 3B) يوميًا 9:00–21:00 · مواعيد الانطلاق على موقع الشركة", "https://www.prague-boats.cz/one-hour-river-cruise/", "prague-boats.cz (official)", "2026-12-05"),
    officialUrl: "https://www.prague-boats.cz/one-hour-river-cruise/",
    lastVerified: "2026-12-05",
    ...maps("Prague Boats Cechuv most pier"),
  },
];

export const PRAGUE_GUIDE_HOTELS: Hotel[] = [
  {
    id: "four-seasons-prague",
    name: "Four Seasons Hotel Prague",
    image: "/images-prague/guide/hotel-four-seasons.jpg",
    ...commons("Praha Four Seasons 1.jpg", "VitVit", "CC BY-SA 4.0", CC_BY_SA_4),
    address: "Veleslavínova 1098/2a, 110 00 Praha 1 – Josefov",
    area: "Josefov",
    coordinates: { lat: 50.0878196, lng: 14.4142502 },
    bestFor: "فخامة على النهر، جنب جسر تشارلز، مع سبا",
    priceText: "فاخر — السعر بيتغيّر حسب التاريخ ونوع الغرفة؛ شوف السعر الحالي بالموقع الرسمي وقت الحجز",
    ...maps("Four Seasons Hotel Prague"),
    officialUrl: "https://www.fourseasons.com/prague/",
    rating: 4.7,
    reviewCount: 2292,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=8770241662577810453",
    ratingLastVerified: CHECKED,
  },
  {
    id: "mandarin-oriental-prague",
    name: "Mandarin Oriental, Prague",
    image: "/images-prague/guide/hotel-mandarin.jpg",
    ...commons("Malá Strana Mandarin vstup.jpg", "VitVit", "CC BY-SA 4.0", CC_BY_SA_4),
    address: "Nebovidská 459/1, 118 00 Praha 1 – Malá Strana",
    area: "Malá Strana",
    coordinates: { lat: 50.0844924, lng: 14.4055693 },
    bestFor: "فندق فخم بدير قديم من القرن الـ14 بحي Malá Strana الهادي",
    priceText: "فاخر — السعر بيتغيّر حسب التاريخ ونوع الغرفة؛ شوف السعر الحالي بالموقع الرسمي وقت الحجز",
    ...maps("Mandarin Oriental Prague"),
    officialUrl: "https://www.mandarinoriental.com/en/prague",
    rating: 4.8,
    reviewCount: 967,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=11618173459973357602",
    ratingLastVerified: CHECKED,
  },
  {
    id: "augustine-prague",
    name: "Augustine Hotel, Prague",
    image: "/images-prague/guide/hotel-augustine.jpg",
    ...commons("Letenská, Augustine Hotel.jpg", "ŠJů (cs:ŠJů)", "CC BY-SA 3.0", CC_BY_SA_3),
    address: "Letenská 12/33, 118 00 Praha 1 – Malá Strana",
    area: "Malá Strana",
    coordinates: { lat: 50.08879, lng: 14.4063774 },
    bestFor: "مسكّر مؤقتًا من 3 يناير 2027: الفندق والمطعم والبار، وراجع باسم Kempinski The Augustine بربيع 2027 بدون تاريخ محدد (موقع الفندق). قبل هيك: دير تاريخي بقلب Malá Strana، قريب من القلعة",
    priceText: "فاخر — السعر بيتغيّر حسب التاريخ ونوع الغرفة؛ شوف السعر الحالي بالموقع الرسمي وقت الحجز",
    ...maps("Augustine Hotel Prague"),
    officialUrl: "https://www.augustinehotelprague.com/en",
    rating: 4.7,
    reviewCount: 897,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=2730105104747239209",
    ratingLastVerified: CHECKED,
  },
  {
    id: "hotel-paris-prague",
    name: "Hotel Paris Prague",
    image: "/images-prague/guide/hotel-paris.jpg",
    ...commons("Praha, Staré Město, U Obecního domu, Hotel Paříž 02.jpg", "Daniel Baránek", "CC BY-SA 3.0", CC_BY_SA_3),
    address: "U Obecního domu 1, 110 00 Praha 1 – Staré Město",
    area: "Staré Město",
    coordinates: { lat: 50.08815, lng: 14.4274941 },
    bestFor: "فندق خمس نجوم جنب Municipal House، ومشي لساحة البلدة القديمة",
    priceText: "فاخر — السعر بيتغيّر حسب التاريخ ونوع الغرفة؛ شوف السعر الحالي بالموقع الرسمي وقت الحجز",
    ...maps("Hotel Paris Prague U Obecniho domu"),
    officialUrl: "https://www.hotel-paris.cz",
    rating: 4.6,
    reviewCount: 1526,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=172992131939330404",
    ratingLastVerified: CHECKED,
  },
  {
    id: "hotel-josef-prague",
    name: "Hotel Josef",
    image: "/images-prague/guide/hotel-josef.jpg",
    ...commons("Praha Stare Mesto Hotel Josef 1.jpg", "JiriMatejicek", "CC BY-SA 3.0", CC_BY_SA_3),
    address: "Rybná 20, 110 00 Praha 1 – Staré Město",
    area: "Staré Město",
    coordinates: { lat: 50.0899973, lng: 14.4261058 },
    bestFor: "فندق تصميم حديث بقلب البلدة القديمة، قريب من ساحة البلدة القديمة",
    priceText: "متوسط — السعر بيتغيّر حسب التاريخ ونوع الغرفة؛ شوف السعر الحالي بالموقع الرسمي وقت الحجز",
    ...maps("Hotel Josef Rybna 20"),
    officialUrl: "https://www.hoteljosef.com",
    rating: 4.7,
    reviewCount: 1282,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=4465657233028732027",
    ratingLastVerified: "2026-12-05",
  },
  {
    id: "mosaic-house-prague",
    name: "Mosaic House",
    image: "/images-prague/guide/hotel-mosaic-house.jpg",
    ...commons("Praha Nove Mesto Odboru 4 Mosaic House a.jpg", "JiriMatejicek", "CC BY-SA 4.0", CC_BY_SA_4),
    address: "Odborů 278/4, 120 00 Praha 2 – Nové Město",
    area: "Nové Město",
    coordinates: { lat: 50.0775048, lng: 14.4180141 },
    bestFor: "فندق تصميم بحي Nové Město، مشي لساحة Karlovo náměstí والنهر",
    priceText: "متوسط — السعر بيتغيّر حسب التاريخ ونوع الغرفة؛ شوف السعر الحالي بالموقع الرسمي وقت الحجز",
    ...maps("Mosaic House Odboru 4"),
    officialUrl: "https://www.mosaichouse.com",
    rating: 4.7,
    reviewCount: 4732,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=11944560819795032612",
    ratingLastVerified: "2026-12-05",
  },
  {
    id: "mama-shelter-prague",
    name: "Mama Shelter Prague",
    image: "/images-prague/guide/hotel-mama-shelter.jpg",
    ...commons("2023 Prague Mama Shelter.jpg", "Qasinka", "CC0", CC0),
    address: "Veletržní 1502/20, 170 00 Praha 7 – Holešovice",
    area: "Holešovice",
    coordinates: { lat: 50.1025218, lng: 14.4316834 },
    bestFor: "فندق عصري بحي Holešovice برا المركز التاريخي، فيه مطعم وبار، والترام قريب",
    priceText: "متوسط — السعر بيتغيّر حسب التاريخ ونوع الغرفة؛ شوف السعر الحالي بالموقع الرسمي وقت الحجز",
    ...maps("Mama Shelter Praha Veletrzni 20"),
    officialUrl: "https://mamashelter.com/prague/",
    rating: 4.5,
    reviewCount: 4077,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=6567449819590961549",
    ratingLastVerified: "2026-12-05",
  },
  {
    id: "czech-inn-prague",
    name: "Czech Inn",
    image: "/images-prague/guide/hotel-czech-inn.jpg",
    ...commons("Praha Vinohrady Francouzska 76 Czech Inn.jpg", "JiriMatejicek", "CC BY-SA 3.0", CC_BY_SA_3),
    address: "Francouzská 240/76, 101 00 Praha 10 – Vršovice",
    area: "Vršovice",
    coordinates: { lat: 50.0718358, lng: 14.4464348 },
    bestFor: "هوستل، مش فندق: أسرّة بغرف مشتركة (حمّام مشترك أو داخل الغرفة حسب الغرفة)، وكبسولات بحمّامات مشتركة، وغرف خاصة وشقق بحمّام داخلي. بحي Vršovice جنب Vinohrady",
    priceText: "اقتصادي — سعر السرير بغرفة مشتركة غير سعر الغرفة الخاصة، والاتنين بيتغيّروا حسب التاريخ؛ شوف السعر الحالي بالموقع الرسمي وقت الحجز",
    ...maps("Czech Inn Francouzska 76"),
    officialUrl: "https://czechinn.com/rooms/",
    rating: 4.4,
    reviewCount: 2416,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=6366342570382923564",
    ratingLastVerified: "2026-12-05",
  },
  {
    id: "sir-tobys-hostel-prague",
    name: "Sir Toby's Hostel",
    image: "/images-prague/guide/hotel-sir-tobys.jpg",
    ...commons("Praha Holesovice Delnicka 24 Sir Toby s.jpg", "JiriMatejicek", "CC BY-SA 3.0", CC_BY_SA_3),
    address: "Dělnická 24, 170 00 Praha 7 – Holešovice",
    area: "Holešovice",
    coordinates: { lat: 50.1030689, lng: 14.4481152 },
    bestFor: "هوستل، مش فندق: أسرّة بغرف مشتركة (للأعمار 18–39 بس)، وكبسولات بحمّامات مشتركة، وغرف خاصة؛ نوع الحمّام بالغرفة الخاصة مش مكتوب على موقعهم، فاسأل وقت الحجز. مطبخ مشترك. الفرع الأصلي بـHolešovice (مش Sir Toby's Midtown)",
    priceText: "اقتصادي — سعر السرير بغرفة مشتركة غير سعر الغرفة الخاصة، والاتنين بيتغيّروا حسب التاريخ؛ شوف السعر الحالي بالموقع الرسمي وقت الحجز",
    ...maps("Sir Tobys Hostel Delnicka 24"),
    officialUrl: "https://sirtobys.com/st-hostel/",
    rating: 4.5,
    reviewCount: 1427,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=5541132384653127324",
    ratingLastVerified: "2026-12-05",
  },
];

export const PRAGUE_GUIDE_CASINOS: Casino[] = [
  {
    id: "casino-ambassador",
    name: "Casino Ambassador",
    image: "/images-prague/guide/casino-ambassador.jpg",
    ...commons("Hotel Ambassador Praha.jpg", "Eliška Jindříšková", "CC BY-SA 4.0", CC_BY_SA_4),
    address: "Václavské náměstí 840/5, 110 00 Praha 1",
    coordinates: { lat: 50.0838012, lng: 14.4247817 },
    // 2026-12-09: "وماكينات" removed: the Ministry of Finance list (state 21.9.2026) has no slot machines anywhere in Prague, only live tables.
    description: "كازينو بمبنى فندق Ambassador على ساحة Wenceslas؛ مرخّص (موجود بقائمة وزارة المالية التشيكية للألعاب المرخّصة، تحديث 27 يوليو 2026). روليت وبلاك جاك وبوكر.",
    hours: statedHours("مفتوح 24 ساعة", "https://maps.google.com/maps?cid=9551145196841824967", "Google Maps"),
    ...maps("Casino Ambassador Vaclavske namesti"),
    rating: 3.7,
    reviewCount: 1032,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=9551145196841824967",
    ratingLastVerified: CHECKED,
  },
  // 2026-12-09 (owner: up to 3 casinos per guide). Licence: Ministry of Finance list "Informativní přehled povolených hazardních her
  // dle ZHH – stav k 21.9.2026" (mf.gov.cz), Praha 8 – Karlín, Pobřežní 311/1, King's Entertainment a.s., permit to 2027-08-01.
  // The official site states no hours: Google Maps' are shown. Not added: Banco (its licensed address is now held by another operator,
  // brand unconfirmed) and Casino Royalty (licensed, but no official site, hours or photo of the venue could be checked).
  {
    id: "kings-casino-prague",
    name: "King's Casino Prague",
    image: "/images-prague/guide/casino-kings.jpg",
    ...commons("King's Casino Prague.jpg", "Jürgen P. 73", "CC BY-SA 4.0", CC_BY_SA_4),
    address: "Pobřežní 311/1, 186 00 Praha 8 – Karlín (جوّا فندق Hilton Prague)",
    coordinates: { lat: 50.0932022, lng: 14.4395035 },
    description: "كازينو كبير جوّا فندق Hilton Prague، مشهور بصالة البوكر وبطولاتها، ومعها روليت وبلاك جاك؛ مرخّص (موجود بقائمة وزارة المالية التشيكية للألعاب المرخّصة، تحديث 21 سبتمبر 2026). سن الدخول 18+، والدخول بهوية أو جواز سفر.",
    hours: statedHours("مفتوح 24 ساعة", "https://maps.google.com/maps?cid=6418748038304673299", "Google Maps", "2026-12-09"),
    officialUrl: "https://www.kings-resort.com/prague",
    ...maps("King's Casino Prague Pobřežní 1"),
    rating: 3.7,
    reviewCount: 253,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=6418748038304673299",
    ratingLastVerified: "2026-12-09",
  },
  // 2026-12-09 (owner: one more for Prague). Licence: same MF list, Praha 1, Na poříčí 1052/42, GELP s.r.o., 10 live games, permit to
  // 2029-02-02 (the venue's own site writes 1050/42; same hotel). Hours, entry rules and the first-visit fee from gamerscasino.cz. The
  // Commons photo (2019) shows the hotel with its ground-floor "CASINO" front, from before the current name.
  {
    id: "gamers-casino",
    name: "Gamers Casino",
    image: "/images-prague/guide/casino-gamers.jpg",
    imagePosition: "50% 82%",
    ...commons("Praha Nove Mesto Na Porici 42 Hotel Grandior.jpg", "JiriMatejicek", "CC BY-SA 3.0", CC_BY_SA_3),
    address: "Na Poříčí 1050/42, 110 00 Praha 1 (بفندق Grandior، جنب مترو Florenc)",
    coordinates: { lat: 50.0901572, lng: 14.4360019 },
    description: "كازينو صغير بالطابق الأرضي لفندق Grandior: روليت وبلاك جاك وبوكر؛ مرخّص (موجود بقائمة وزارة المالية التشيكية للألعاب المرخّصة، تحديث 21 سبتمبر 2026). سن الدخول 18+ بهوية أو جواز سفر، واللبس Smart Casual. أول زيارة إلها رسم مرة وحدة 500 كرونة بيشمل المشروبات بالبار.",
    hours: statedHours("يوميًا 19:00–05:00 · مسكّر 24 و25 ديسمبر", "https://www.gamerscasino.cz/", "gamerscasino.cz (official)", "2026-12-09"),
    officialUrl: "https://www.gamerscasino.cz/",
    ...maps("Gamers Casino Na Poříčí 42"),
    rating: 4.6,
    reviewCount: 41,
    ratingSource: "Google",
    ratingUrl: "https://maps.google.com/maps?cid=10555580195100313108",
    ratingLastVerified: "2026-12-09",
  },
];

// ── Guide-only: practical sections ──────────────────────────────────────────────────────────────────────────────
const DISHES: MustTryDish[] = [
  { name: "Svíčková na smetaně", image: "/images-prague/guide/dish-svickova.jpg", ...commons("Restaurace Pod kaštanem, Hory, Czech Republic June 2022 - Svíčková na smetaně.jpg", "Sharon Hahn Darlin", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0"), description: "لحمة بقر مشوية مع صلصة كريمة بالخضار، وبتنقدّم مع كنيدلي (خبز مسلوق) وتوت بري — بيعتبروها الطبق الوطني.", dietary: "depends-ask" },
  { name: "Guláš", image: "/images-prague/guide/dish-gulas.jpg", ...commons("Karlovarské knedlíky.JPG", "01x07x2022000", "CC0", CC0), description: "يخنة لحمة مع بصل، غالبًا لحمة بقر، وبتنقدّم مع كنيدلي أو خبز.", dietary: "depends-ask" },
  { name: "Smažený sýr", image: "/images-prague/guide/dish-smazeny-syr.jpg", ...commons("Smažený sýr s tatarskou omáčkou a brambory.jpg", "Oldsoft", "CC0", CC0), description: "شريحة جبنة مقلية بالبقسماط مع بطاطا وصلصة تارتار — غالبًا الطبق الوحيد بدون لحمة بالمنيو.", dietary: "depends-ask" },
  { name: "Koláče", image: "/images-prague/guide/dish-kolace.jpg", ...commons("Traditional Czech koláče in Sušice.jpg", "VictoriaRomarniuc", "CC BY-SA 4.0", CC_BY_SA_4), description: "معجنات حلوة تقليدية بحشوات متل الخشخاش والجبنة الطرية والفواكه.", dietary: "depends-ask" },
  { name: "Trdelník", image: "/images-prague/guide/dish-trdelnik.jpg", ...commons("Trdelník in Prague, Czech Republic - 20140712.jpg", "Jacklee.", "CC BY-SA 4.0", CC_BY_SA_4), description: "الحلو اللي بتشوفه بكل زاوية بالمركز — بس انتبه: مش حلو تشيكي تقليدي، وأصله غالبًا من ترانسيلفانيا (VisitCzechia).", dietary: "depends-ask" },
];

const STAY_AREAS: StayArea[] = [
  { id: "stare-mesto", name: "Staré Město (البلدة القديمة)", image: "/images-prague/guide/stay-stare-mesto.jpg", ...commons("Prague 07-2016 View from Old Town Hall Tower img3.jpg", "A.Savin", "FAL", "http://artlibre.org/licence/lal/en"), bestFor: ["أول زيارة", "المشي لكل شي"], pros: ["ساحة البلدة القديمة وجسر تشارلز ع المشي", "مطاعم ومقاهي كثير"], cons: ["زحمة سياح", "أغلى من الأحياء التانية"], priceLevel: "$$$", ...maps("Staré Město") },
  { id: "mala-strana", name: "Malá Strana", image: "/images-prague/guide/stay-mala-strana.jpg", ...commons("20190817 View of Malá Strana from Petřín 1354 5556.jpg", "Jakub Hałun", "CC BY-SA 4.0", CC_BY_SA_4), bestFor: ["رومانسي وهادي", "قريب من القلعة"], pros: ["حواري تاريخية تحت القلعة", "جسر تشارلز للطرف التاني"], cons: ["طلعات للقلعة وPetřín", "خيارات أكل أقل بالليل"], priceLevel: "$$$", ...maps("Malá Strana") },
  { id: "nove-mesto", name: "Nové Město (المدينة الجديدة)", image: "/images-prague/guide/stay-nove-mesto.jpg", ...commons("Praha - Václavské náměstí - View South.jpg", "Txllxt TxllxT", "CC BY-SA 4.0", CC_BY_SA_4), bestFor: ["مواصلات سهلة", "تسوق"], pros: ["ساحة Wenceslas وNa Příkopě", "مترو وترام بكل مكان"], cons: ["شوارع رئيسية أزحم وأعلى صوت"], priceLevel: "$$–$$$", ...maps("Nové Město") },
  { id: "vinohrady", name: "Vinohrady", image: "/images-prague/guide/stay-vinohrady.jpg", ...commons("Praha - kostel sv. Ludmily, náměstí Míru.jpg", "Alena Tučímová", "CC BY-SA 4.0", CC_BY_SA_4), bestFor: ["أجواء محلية", "عائلات"], pros: ["مباني Art Nouveau جميلة (prague.eu)", "حدائق Riegrovy sady وHavlíček قريبة", "مترو وترام بساحة Míru"], cons: ["مش ع المشي للقلعة"], priceLevel: "$$", ...maps("Vinohrady") },
  { id: "karlin", name: "Karlín", image: "/images-prague/guide/stay-karlin.jpg", ...commons("Karlín, Křižíkova 35.jpg", "ŠJů", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0"), bestFor: ["حي عصري", "مقاهي ومطاعم حديثة"], pros: ["حي ترندي بعد تجديده (prague.eu)", "على خط مترو B"], cons: ["بعيد شوي عن المعالم التاريخية"], priceLevel: "$$", ...maps("Karlín") },
];

/** Photo spots built on planner attractions (their verified photos), with the guide's own tips. */
function spot(id: string, name: string, bestTime: string, whySpecial: string, tip: string): PhotoSpot {
  return { id: `${id}-photo`, name, ...attractionPhoto(id), bestTime, whySpecial, tip, ...maps(name) };
}
const PHOTO_SPOTS: PhotoSpot[] = [
  spot("charles-bridge", "Charles Bridge", "☀️ الصباح الباكر", "الجسر الحجري مع التماثيل والقلعة وراه.", "قبل ما تبلّش الزحمة، الصبح بدري."),
  spot("old-town-square", "Old Town Square", "🌇 آخر النهار", "كنيسة Týn والساعة الفلكية بنفس الكادر.", "اطلع على برج دار البلدية لإطلالة من فوق (بتذكرة)."),
  spot("petrin-tower", "Petřín Lookout Tower", "🌅 قبل الغروب", "بانوراما على المدينة والقلعة من فوق التلة.", "الـFunicular لـPetřín داخل بتذاكر 24 و72 ساعة."),
  spot("letna-park", "Letná Park", "🌅 الغروب", "منظر الجسور على النهر واحد ورا التاني.", "الإطلالة من حافة الحديقة المطلة على النهر."),
  spot("vysehrad", "Vyšehrad", "🌇 آخر النهار", "إطلالة على النهر والمدينة من القلعة القديمة، وأهدى من المركز.", "امشِ على الأسوار حوالين الموقع."),
  spot("prague-castle", "Prague Castle", "☀️ الصبح", "مجمّع القلعة وكاتدرائية St. Vitus.", "ساحة Hradčany قدّام البوابة بتعطيك منظر على المدينة."),
];

export const pragueGuide: DestinationGuideContent = {
  slug: "prague",
  // Not sold separately: included with a Prague plan purchase (the hero never shows a price: showPurchaseCta is false).
  priceILS: 0,
  subtitle: "كل اللي بتحتاجه لرحلتك لبراغ — بدون قراءة طويلة. افتح القسم اللي بيهمك وخلص.",

  quickFacts: [
    { icon: "💰", label: "العملة", value: "الكرونة التشيكية (CZK)" },
    { icon: "🗣", label: "اللغة", value: "التشيكية" },
    { icon: "✈️", label: "المطار الرئيسي", value: "Václav Havel Airport Prague (PRG)" },
    { icon: "📅", label: "أفضل مدة للزيارة", value: "3–5 أيام" },
    { icon: "☀️", label: "أفضل وقت للزيارة", value: "أبريل–يونيو وسبتمبر–أكتوبر · ديسمبر للأسواق" },
    { icon: "🚋", label: "التنقل", value: "مترو + ترام + مشي" },
    { icon: "🚶", label: "مناسبة للمشي؟", value: "نعم، المركز متقارب — القلعة وPetřín فيهم طلعات" },
    { icon: "💵", label: "متوسط مستوى الأسعار", value: "متوسط" },
  ],

  categories: [
    { id: "attractions", icon: "⭐", label: "أهم الأماكن", subtitle: "المعالم اللي ما لازم تفوّتها" },
    { id: "areas", icon: "🗺️", label: "حسب المنطقة", subtitle: "شو قريب من شو" },
    { id: "food", icon: "🍽️", label: "وين ناكل؟", subtitle: "مطبخ تشيكي، فطور، مقاهي وأكثر" },
    { id: "stay", icon: "🏨", label: "وين تسكن؟", subtitle: "كل حي وشو بيناسبه" },
    { id: "hotels", icon: "🛏️", label: "أفضل الفنادق", subtitle: "خيارات مختارة بكل الميزانيات، من الهوستل للفخم" },
    { id: "transport", icon: "🚋", label: "كيف تتنقل؟", subtitle: "مترو، ترام، أو تاكسي؟" },
    { id: "shopping", icon: "🛍️", label: "التسوق", subtitle: "من شارع الماركات الفاخرة للمولات والأوتلت" },
    { id: "photo-spots", icon: "📸", label: "أماكن التصوير", subtitle: "أحلى الإطلالات وأماكن الغروب" },
    { id: "nightlife", icon: "🌙", label: "براغ بالليل", subtitle: "جاز، إطلالات، وبيوت بيرة عريقة" },
    { id: "casino", icon: "🎰", label: "كازينوهات", subtitle: "أماكن قمار مرخّصة وحقيقية" },
    { id: "experiences", icon: "🔥", label: "فعاليات وتجارب", subtitle: "أشياء تعملها، مش بس تشوفها" },
    { id: "free", icon: "🆓", label: "براغ ببلاش", subtitle: "تجارب حلوة بدون ما تدفع" },
    { id: "save-money", icon: "💸", label: "وفّر مصاري", subtitle: "نصائح عملية وسريعة" },
    { id: "mistakes", icon: "⚠️", label: "أخطاء تجنّبها", subtitle: "قبل ما تكررها" },
    { id: "checklist", icon: "✅", label: "قبل السفر", subtitle: "تشيك ليست جاهزة" },
    { id: "favorites", icon: "❤️", label: "المحفوظات", subtitle: "كل اللي حفظته بمكان واحد" },
  ],

  // Planner places (read from the planner's data).
  attractions: PRAGUE_PLACES.attractions,
  areas: PRAGUE_PLACES.areas.map((a) => (AREA_PHOTOS[a.id] ? { ...a, image: AREA_PHOTOS[a.id] } : a)),
  foodCategories: PRAGUE_PLACES.foodCategories,
  foodPlaces: [...PRAGUE_PLACES.foodPlaces, ...PRAGUE_GUIDE_FOOD_PLACES],
  shoppingAreas: [...PRAGUE_PLACES.shoppingAreas, PARIZSKA, FASHION_ARENA, MANUFAKTURA, CERNA_RUZE],
  beaches: [],

  mustTryDishes: DISHES,
  stayAreas: STAY_AREAS,
  transportDecisions: [
    { situation: "مسافة قصيرة", choice: "امشِ 🚶" },
    { situation: "داخل المدينة", choice: "ترام أو مترو 🚋" },
    { situation: "شنط كثيرة أو بالليل", choice: "تاكسي بتطبيق 🚕" },
    { situation: "من/إلى المطار", choice: "باص 59 أو AE ✈️" },
  ],
  transportModes: [
    { id: "pid", icon: "🚋", name: "مترو + ترام + باص (PID)", whenToUse: "أسهل طريقة بكل المدينة. التذكرة: 30 دقيقة 39 كرونة (36 بالتطبيق)، 90 دقيقة 50 كرونة (46)، 24 ساعة 150 كرونة (140)، 72 ساعة 350 كرونة (340). اختم التذكرة الورق بالماكينة الصفرا أول مرة بس، أو ادفع بالبطاقة contactless بالمركبة. المترو تقريبًا 5:00–24:00، وبالليل ترامات 91–99.", officialUrl: "https://pid.cz/en/tickets/" },
    { id: "airport", icon: "✈️", name: "من المطار للمركز", whenToUse: "باص 59 لمحطة Veleslavín، وبعدها مترو A لوسط المدينة: الرحلة كلها حوالي 35 دقيقة، بتذكرة عادية وحدة 50 كرونة (46 بالتطبيق)؛ أو Airport Express (AE) لمحطة القطار الرئيسية بحوالي 40–45 دقيقة بـ200 كرونة — وتذاكر النقل العادية وتذاكر 24/72 ساعة مش صالحة عليه.", officialUrl: "https://pid.cz/en/travel-information/airport-and-stations/" },
    { id: "taxi", icon: "🚕", name: "تاكسي أو تطبيق", whenToUse: "احجز بتطبيق (Liftago, Bolt, Uber) أو بالتلفون بدل ما توقف تاكسي بالشارع — الشارع غالبًا أغلى بكثير. الحد الأقصى للعداد: 60 كرونة فتحة، 36 كرونة للكيلو، 7 كرونة للدقيقة انتظار. اطلب إيصال.", officialUrl: "https://prague.eu/en/getting-around/" },
    { id: "walk", icon: "🚶", name: "مشي", whenToUse: "المركز التاريخي متقارب ومناسب للمشي. للقلعة وPetřín في طلعات: الترام أو الـFunicular (داخل بتذاكر 24 و72 ساعة) بيوفّر عليك." },
    { id: "bikes-scooters", icon: "🛴", name: "دراجات وسكوترات مشتركة", whenToUse: "موجودة (Rekola, Nextbike, Bolt, Lime) — بس اركنها بالأماكن المخصصة بس، وما تسوق على الرصيف.", officialUrl: "https://prague.eu/en/enjoy-respect/" },
  ],

  nightlifeCategories: [
    { id: "jazz", icon: "🎷", title: "جاز", description: "نوادي جاز صغيرة بالبلدة القديمة وMalá Strana، وعلى النهر." },
    { id: "live-music", icon: "🎸", title: "موسيقى حية", description: "نوادي موسيقى عريقة بوسط المدينة وHolešovice." },
    { id: "views", icon: "🌇", title: "إطلالات", description: "بارات على الأسطح بإطلالة على النهر والقلعة." },
    { id: "beer-halls", icon: "🍺", title: "بيوت بيرة", description: "بيوت بيرة تشيكية تقليدية، جزء من ثقافة المدينة." },
    { id: "clubs", icon: "🪩", title: "نوادي ليلية", description: "نوادي رقص كبيرة بوسط المدينة، لآخر الليل." },
    { id: "cocktails", icon: "🍸", title: "بارات كوكتيل", description: "بارات كوكتيل بالبلدة القديمة." },
  ],
  nightlifeVenues: [...plannerNightlife, ...PRAGUE_GUIDE_NIGHTLIFE_VENUES],

  photoSpots: PHOTO_SPOTS,
  freeExperiences: [
    { id: "charles-bridge-free", name: "جسر تشارلز", description: "المشي على الجسر مع التماثيل مجاني بالكامل، وأحلى وقت الصبح بدري." },
    { id: "old-town-square-free", name: "ساحة البلدة القديمة", description: "الساحة وكنيسة Týn والساعة الفلكية من برا — بدون تذكرة." },
    { id: "guard-change-free", name: "تبديل الحرس بالقلعة", description: "يوميًا الساعة 12:00 بالساحة الأولى للقلعة، وتبديل كل ساعة من 9:00 لـ18:00 على البوابات (prague.eu)." },
    { id: "vysehrad-free", name: "Vyšehrad", description: "التجول بالموقع والإطلالة على النهر مجاني؛ بعض الأماكن جواه بتذكرة." },
    { id: "letna-free", name: "Letná Park", description: "حديقة واسعة بإطلالة على الجسور والمدينة، مجانية بالكامل." },
  ],

  experienceCategories: [
    { id: "shows", icon: "🎭", label: "عروض" },
    { id: "river", icon: "🛶", label: "نهر" },
    { id: "concerts", icon: "🎻", label: "حفلات موسيقية" },
  ],
  // The planner's year-round experience (the river cruise; seasonal markets are not listed here), then the guide-only shows.
  experiences: [...PRAGUE_PLACES.experiences.filter((e) => e.categoryId !== "seasonal-market"), ...PRAGUE_GUIDE_EXPERIENCES],

  saveMoneyTips: [
    { id: "app-tickets", icon: "📱", title: "اشترِ تذاكر المواصلات بالتطبيق", tip: "تطبيق PID Lítačka أرخص من الورق: 30 دقيقة 36 بدل 39 كرونة، و24 ساعة 140 بدل 150 كرونة. فعّل التذكرة قبل الركوب بـ60 ثانية على الأقل.", sourceUrl: "https://pid.cz/en/new-pid-tariff-from-1-january-2026-dont-pay-more-than-you-have-to/" },
    { id: "day-tickets", icon: "🎫", title: "تذكرة 24 أو 72 ساعة إذا بتتنقل كثير", tip: "تذكرة 24 ساعة (150 كرونة ورق) بتغطي كل المترو والترام والباص، ومعها Funicular لـPetřín — أوفر من كذا تذكرة 30 دقيقة باليوم.", sourceUrl: "https://pid.cz/en/tickets/" },
    { id: "airport-bus", icon: "✈️", title: "من المطار بالباص 59 مش بالتاكسي", tip: "باص 59 + مترو A بتذكرة عادية 50 كرونة (46 بالتطبيق)، بدل Airport Express بـ200 كرونة أو تاكسي.", sourceUrl: "https://pid.cz/en/travel-information/airport-and-stations/" },
    { id: "kids-seniors-free", icon: "👨‍👩‍👧", title: "الأطفال والكبار ممكن يركبوا ببلاش", tip: "تحت 6 سنين ببلاش، ومن 6 لـ10 ببلاش بدون وثيقة، ومن 10 لـ15 بس مع بطاقة صالحة؛ ومن 65 سنة ببلاش مع هوية فيها تاريخ الميلاد.", sourceUrl: "https://pid.cz/en/travel-information/airport-and-stations/" },
    { id: "book-taxi", icon: "🚕", title: "احجز التاكسي بتطبيق", tip: "التاكسي من الشارع غالبًا أغلى بكثير. الحد الأقصى: 60 كرونة فتحة و36 كرونة للكيلو.", sourceUrl: "https://prague.eu/en/getting-around/" },
    { id: "exchange-no-commission", icon: "💱", title: "الصرافة: ما في عمولة، واقرأ السعر", tip: "ممنوع الصراف ياخد عمولة على التصريف (إلا للعملات المعدنية والشيكات). اقرأ قائمة الأسعار منيح، واطلب إيصال.", sourceUrl: "https://www.cnb.cz/en/supervision-financial-market/consumer-protection-and-financial-literacy/consumer-protection/ten_golden_rules_currency_exchange/" },
    { id: "exchange-cancel", icon: "↩️", title: "حقك تلغي التصريف خلال 3 ساعات", tip: "إذا ندمت على تصريف لحد ما يعادل €1,000، بتقدر تلغيه ببلاش وبدون سبب خلال 3 ساعات، ولازم يعطوك إيصال الإلغاء.", warning: "فوق €1,000 بتقدر تلغي بس جزء الـ€1,000.", sourceUrl: "https://www.cnb.cz/en/supervision-financial-market/consumer-protection-and-financial-literacy/consumer-protection/ten_golden_rules_currency_exchange/" },
    { id: "jazz-presale", icon: "🎷", title: "احجز الجاز أونلاين", tip: "بنادي Ungelt التذكرة 300 كرونة على الباب و250 كرونة بالحجز المسبق أونلاين.", sourceUrl: "https://prague.eu/en/objevujte/jazz-blues-club-ungelt/" },
  ],

  touristMistakes: [
    { id: "no-ticket", title: "تركب بدون تذكرة صالحة", explanation: "الغرامة 1,200 كرونة إذا دفعتها فورًا، 1,500 كرونة خلال 15 يوم، و2,000 كرونة غير هيك." },
    { id: "double-validate", title: "تختم التذكرة مرتين", explanation: "التذكرة الورق بتنختم مرة وحدة أول ركوب؛ الختم التاني بيبطلها." },
    { id: "late-app-ticket", title: "تفعّل تذكرة التطبيق وانت راكب", explanation: "تذكرة التطبيق لازم تتفعّل قبل الرحلة بـ60 ثانية على الأقل." },
    { id: "ae-ticket", title: "تفكر تذكرتك العادية صالحة على Airport Express", explanation: "AE إله تعرفة خاصة (200 كرونة)، وتذاكر النقل العادية وتذاكر 24/72 ساعة مش صالحة عليه." },
    { id: "street-taxi", title: "توقف تاكسي من الشارع", explanation: "غالبًا أغلى بكثير. احجز بتطبيق، وانتبه للعداد واطلب إيصال." },
    { id: "street-tours", title: "تشتري جولة من بياع بالشارع", explanation: "بيع الجولات بالشارع بوسط المدينة ممنوع قانونيًا." },
    { id: "public-drinking", title: "تشرب كحول بالشارع بالمركز", explanation: "ممنوع شرب الكحول بالأماكن العامة بوسط المدينة." },
    { id: "night-noise", title: "الإزعاج بعد 22:00", explanation: "بعد 10 بالليل بتبلّش ساعات الهدوء، وغرامة الإزعاج €400." },
    { id: "sidewalk-scooter", title: "تسوق سكوتر أو دراجة على الرصيف", explanation: "ممنوع، والركن بس بالأماكن المخصصة." },
    { id: "trdelnik-myth", title: "تفكر الـTrdelník هو الحلو التشيكي التقليدي", explanation: "VisitCzechia نفسها بتقول أصله من مكان تاني. جرّب Koláče بداله." },
  ],

  checklist: [
    { id: "passport", label: "جواز سفر ساري" },
    { id: "visa", label: "تأشيرة شنغن إذا جنسيتك بتحتاجها (شيك عند سفارة التشيك)" },
    { id: "ees", label: "نظام EES: بصمات وصورة على حدود شنغن الخارجية أول دخول" },
    { id: "etias", label: "ETIAS (لجنسيات معفية من التأشيرة): الاتحاد الأوروبي حدّد بدايته آخر 2026 بدون تاريخ مؤكد — شيك travel-europe.europa.eu قبل السفر" },
    { id: "insurance", label: "تأمين سفر صحي" },
    { id: "pid-app", label: "نزّل تطبيق PID Lítačka للتذاكر" },
    { id: "currency", label: "كرونة تشيكية (CZK) أو بطاقة — ما تصرف بالشارع" },
    { id: "emergency", label: "رقم الطوارئ الأوروبي: 112" },
    { id: "warm-clothes", label: "لبس دافي بالشتاء، وحذاء مريح للحجارة والطلعات" },
    { id: "book-shows", label: "احجز العروض (الجاز، المسرح الأسود، الأوبرا) مسبقًا" },
  ],

  hotels: PRAGUE_GUIDE_HOTELS,
  casinos: PRAGUE_GUIDE_CASINOS,
};
