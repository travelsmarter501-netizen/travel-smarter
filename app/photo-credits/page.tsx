import type { Metadata } from "next";
import { getCityPlannerModule } from "../lib/planner/cityPlannerRegistry";
import type { DestinationGuideContent, ImageCredit } from "../lib/guideTypes";
import { isServedPlannerDestinationId } from "../lib/planner/plannerDestinations";
import { pragueGuide } from "../lib/prague-guide";
import { budapestGuide } from "../lib/budapest-guide";
import { barcelonaGuidePageContent } from "../lib/barcelona-guide";

/**
 * Photo credits for the place photos shown in the plans (Wikimedia Commons, free licences). CC BY, CC BY-SA and the Free Art
 * License require the author, a link to the file and a link to the licence; they are listed here, one page linked from the
 * footer, instead of inside the plan. Built from the cities' own place data, so a new credited photo appears here by itself.
 */
export const metadata: Metadata = {
  title: "حقوق الصور · Photo credits | Travel Smarter",
  robots: { index: false },
};

type Credited = ImageCredit & { id: string; name: string; image: string };

/** `onlyWhenSelectable`: listed only while the city can be chosen (public, or the local / Preview switch), so an unreleased city is not shown. */
const CITIES: { id: string; titleAr: string; titleEn: string; onlyWhenSelectable?: boolean; noteAr?: string; noteEn?: string }[] = [
  { id: "prague", titleAr: "براغ", titleEn: "Prague" },
  { id: "barcelona", titleAr: "برشلونة", titleEn: "Barcelona" },
  {
    id: "budapest",
    titleAr: "بودابست",
    titleEn: "Budapest",
    onlyWhenSelectable: true,
    noteAr: "كل صورة نسخة مصغّرة (لحد 960 بكسل عرض) من الملف الأصلي على Wikimedia Commons أو Flickr، بدون أي تعديل تاني.",
    noteEn: "Each photo is a resized copy (up to 960 px wide) of the original file on Wikimedia Commons or Flickr, with no other change.",
  },
];

/**
 * Photos shown only in a city's guide (not in its plans): the guide hotels, casino, neighbourhoods, dishes, evening venues and the outlet
 * of the Prague (2026-11-29) and Budapest (2026-11-29) guides, and the Barcelona guide's stay areas, shopping areas and dishes
 * (credited 2026-12-04). Planner places are listed from the planner data above.
 */
const GUIDES_WITH_OWN_PHOTOS: Record<string, DestinationGuideContent> = { prague: pragueGuide, budapest: budapestGuide, barcelona: barcelonaGuidePageContent };
function guideOnlyCredited(cityId: string): Credited[] {
  const g = GUIDES_WITH_OWN_PHOTOS[cityId];
  if (!g) return [];
  return [...g.attractions, ...g.foodPlaces, ...g.experiences, ...g.hotels, ...g.beaches, ...g.casinos, ...g.stayAreas, ...g.shoppingAreas, ...g.nightlifeVenues, ...g.mustTryDishes.map((d) => ({ ...d, id: `dish-${d.name}` })), ...illustrativeCredits(g)] as unknown as Credited[];
}

/** Illustrative experience photos (2026-12-05): another operator's photo of the same kind of activity, credited under the card's anchor. */
function illustrativeCredits(g: DestinationGuideContent): Credited[] {
  return g.experiences.flatMap((e) =>
    e.illustrativeImage
      ? [{ id: e.id, name: `${e.name} (صورة توضيحية)`, image: e.illustrativeImage.src, imageAuthor: e.illustrativeImage.author, imageSourceUrl: e.illustrativeImage.sourceUrl, imageLicense: e.illustrativeImage.license, imageLicenseUrl: e.illustrativeImage.licenseUrl, imageSource: e.illustrativeImage.source ?? "Wikimedia Commons" }]
      : []
  );
}

/**
 * City cover photos shown on the guide page (content.ts `image`, a Commons thumbnail). Prague: licence and author read from the Commons
 * API on 2026-12-05; Budapest on 2026-12-06. The Barcelona cover is not listed yet (Barcelona photo work deferred by the owner, 2026-12-05).
 */
const COVER_CREDITS: Record<string, Credited> = {
  prague: {
    id: "cover-prague",
    name: "براغ — صورة الغلاف",
    image: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a7/Prague_%286365119737%29.jpg/1280px-Prague_%286365119737%29.jpg",
    imageAuthor: "Moyan Brenn from Italy",
    imageSourceUrl: "https://commons.wikimedia.org/wiki/File:Prague_(6365119737).jpg",
    imageLicense: "CC BY 2.0",
    imageLicenseUrl: "https://creativecommons.org/licenses/by/2.0",
    imageSource: "Wikimedia Commons",
  },
  budapest: {
    id: "cover-budapest",
    name: "بودابست — صورة الغلاف",
    image: "https://upload.wikimedia.org/wikipedia/commons/thumb/5/53/View_from_Gell%C3%A9rt_Hill_to_the_Danube%2C_Hungary_-_Budapest_%2828493220635%29.jpg/1280px-View_from_Gell%C3%A9rt_Hill_to_the_Danube%2C_Hungary_-_Budapest_%2828493220635%29.jpg",
    imageAuthor: "Visions of Domino",
    imageSourceUrl: "https://commons.wikimedia.org/wiki/File:View_from_Gell%C3%A9rt_Hill_to_the_Danube,_Hungary_-_Budapest_(28493220635).jpg",
    imageLicense: "CC BY 2.0",
    imageLicenseUrl: "https://creativecommons.org/licenses/by/2.0",
    imageSource: "Wikimedia Commons",
  },
};

function creditedPlaces(cityId: string): Credited[] {
  const city = getCityPlannerModule(cityId);
  if (!city) return [];
  const p = city.places;
  const all = [...p.attractions, ...p.experiences, ...p.foodPlaces, ...p.nightlifeVenues, ...p.shoppingAreas, ...(p.beaches ?? []), ...guideOnlyCredited(cityId), ...(COVER_CREDITS[cityId] ? [COVER_CREDITS[cityId]] : [])] as unknown as Credited[];
  const seen = new Set<string>();
  return all
    .filter((x) => x.image && x.imageAuthor && !seen.has(x.image) && seen.add(x.image))
    .sort((a, b) => a.name.localeCompare(b.name));
}

const LINK = "underline decoration-dotted underline-offset-2 hover:text-slate-900";

export default function PhotoCreditsPage() {
  return (
    <main className="theme-brand mx-auto w-full max-w-3xl px-5 pb-16 pt-8 sm:px-8">
      <h1 className="text-2xl font-bold text-slate-900">حقوق الصور</h1>
      <p dir="ltr" className="mt-1 text-sm text-slate-500">Photo credits</p>
      <p className="mt-3 text-sm leading-6 text-slate-600">صور الأماكن بالخطط من Wikimedia Commons وFlickr، كل صورة برخصتها واسم مصوّرها.</p>
      {CITIES.map((c) => {
        // Shown while the city is served (its photos still appear in existing plans), even when closed to new requests.
        if (c.onlyWhenSelectable && !isServedPlannerDestinationId(c.id)) return null;
        const places = creditedPlaces(c.id);
        if (places.length === 0) return null;
        return (
          <section key={c.id} className="mt-8">
            <h2 className="text-lg font-bold text-slate-900">
              {c.titleAr} <span dir="ltr" className="text-sm font-normal text-slate-500">· {c.titleEn}</span>
            </h2>
            {c.noteAr && <p className="mt-1 text-xs leading-5 text-slate-500">{c.noteAr}</p>}
            {c.noteEn && <p dir="ltr" className="text-start text-xs leading-5 text-slate-500">{c.noteEn}</p>}
            <ul className="mt-3 space-y-2 text-[13px] leading-5 text-slate-600">
              {places.map((x) => (
                <li key={x.image} id={`photo-${x.id}`} className="scroll-mt-24">
                  <span dir="auto" className="font-semibold text-slate-800">{x.name}</span>
                  <span dir="ltr" className="block text-start">
                    {x.imageSourceUrl ? <a href={x.imageSourceUrl} target="_blank" rel="noopener noreferrer" className={LINK}>{x.imageAuthor}</a> : x.imageAuthor}
                    {x.imageLicense && (
                      <>
                        {" · "}
                        {x.imageLicenseUrl ? <a href={x.imageLicenseUrl} target="_blank" rel="noopener noreferrer" className={LINK}>{x.imageLicense}</a> : x.imageLicense}
                      </>
                    )}
                    {x.imageSource && ` · ${x.imageSource}`}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
