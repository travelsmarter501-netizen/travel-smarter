import type { ReactNode } from "react";
import Container from "../Container";
import BackLink from "../detail/BackLink";
import BackToGuide from "./BackToGuide";
import CategoryGrid from "./CategoryGrid";
import { GuideTimeZone } from "./GuideTimeZone";
import GuideHero from "./GuideHero";
import QuickFacts from "./QuickFacts";
import MobileBottomNav from "./MobileBottomNav";
import AttractionsExplorer from "./AttractionsExplorer";
import AreaExplorer from "./AreaExplorer";
import AreaDetail from "./AreaDetail";
import FoodHome from "./FoodHome";
import FoodCategoryView from "./FoodCategoryView";
import DishesGrid from "./DishesGrid";
import StayGrid from "./StayGrid";
import TransportDecision from "./TransportDecision";
import ShoppingGrid from "./ShoppingGrid";
import BeachesGrid from "./BeachesGrid";
import HotelsGrid from "./HotelsGrid";
import CasinoGrid from "./CasinoGrid";
import NightlifeHome from "./NightlifeHome";
import NightlifeCategoryView from "./NightlifeCategoryView";
import ExperiencesSection from "./ExperiencesSection";
import PhotoSpotsSection from "./PhotoSpotsSection";
import FreeSection from "./FreeSection";
import SaveMoneySection from "./SaveMoneySection";
import MistakesSection from "./MistakesSection";
import ChecklistSection from "./ChecklistSection";
import MyBarcelona from "./MyBarcelona";
import ProductAccessDenied from "./ProductAccessDenied";
import type { DestinationGuideContent } from "../../lib/guideTypes";
import type { Destination } from "../../lib/content";
import { hasCityGuideAccess } from "../../lib/planCityGuides";
import { createClient } from "../../../utils/supabase/server";

/**
 * One destination guide page (Barcelona since the start; Prague since 2026-11-29). The same layout, sections and interaction for every
 * city; only the content and a few city words differ. Extracted unchanged from app/guides/barcelona/page.tsx, so Barcelona renders as
 * before (checked: the rendered markup of every section before / after, and screenshots).
 */
export type DestinationGuidePageConfig = {
  guide: DestinationGuideContent;
  destination: Destination;
  /** The entitlement that opens this guide (server-side check). */
  productSlug: string;
  /** The product a visitor without access can buy here (the access screen's purchase button). Omitted: no purchase button (a guide
   * that only comes with a plan, e.g. Prague's). */
  purchasableSlug?: string;
  basePath: string;
  /** "دليل برشلونة الذكي" */
  title: string;
  /** Access-denied screen: product name and mail subject. */
  productName: string;
  mailSubject: string;
  /** The city's name inside texts ("شو بتدور عليه في برشلونة؟", "برشلونة بالليل", "برشلونة ببلاش"). */
  cityName: string;
};

function sectionTitles(cityName: string): Record<string, string> {
  return {
    attractions: "أهم الأماكن",
    areas: "حسب المنطقة",
    food: "وين ناكل؟",
    stay: "وين تسكن؟",
    transport: "كيف تتنقل؟",
    shopping: "التسوق",
    beaches: "الشواطئ",
    nightlife: `${cityName} بالليل`,
    experiences: "فعاليات وتجارب",
    "photo-spots": "أماكن التصوير",
    free: `${cityName} ببلاش`,
    "save-money": "وفر مصاري",
    mistakes: "أخطاء تجنبها",
    checklist: "قبل السفر",
    hotels: "أفضل الفنادق",
    casino: "الكازينو",
    favorites: "المحفوظات",
  };
}

function CategoryContent({
  guide,
  basePath,
  cityName,
  section,
  areaId,
  foodCategoryId,
  nightlifeCategoryId,
}: {
  guide: DestinationGuideContent;
  basePath: string;
  cityName: string;
  section: string;
  areaId?: string;
  foodCategoryId?: string;
  nightlifeCategoryId?: string;
}): ReactNode {
  switch (section) {
    case "attractions":
      return <AttractionsExplorer guideSlug={guide.slug} attractions={guide.attractions} areas={guide.areas} cityName={cityName} />;
    case "areas": {
      if (areaId) {
        const area = guide.areas.find((item) => item.id === areaId);
        if (!area) return <AreaExplorer areas={guide.areas} basePath={basePath} />;
        return <AreaDetail area={area} attractions={guide.attractions} basePath={basePath} />;
      }
      return <AreaExplorer areas={guide.areas} basePath={basePath} />;
    }
    case "food": {
      if (foodCategoryId === "dishes") {
        return <DishesGrid dishes={guide.mustTryDishes} basePath={basePath} />;
      }
      if (foodCategoryId) {
        const category = guide.foodCategories.find((item) => item.id === foodCategoryId);
        if (!category) return <FoodHome categories={guide.foodCategories} places={guide.foodPlaces} basePath={basePath} />;
        const places = guide.foodPlaces.filter((place) => place.categoryId === foodCategoryId);
        return <FoodCategoryView guideSlug={guide.slug} category={category} places={places} basePath={basePath} />;
      }
      return <FoodHome categories={guide.foodCategories} places={guide.foodPlaces} basePath={basePath} />;
    }
    case "stay":
      return <StayGrid areas={guide.stayAreas} />;
    case "transport":
      return <TransportDecision modes={guide.transportModes} choices={guide.transportDecisions} />;
    case "shopping":
      return <ShoppingGrid guideSlug={guide.slug} areas={guide.shoppingAreas} />;
    case "beaches":
      return guide.beaches.length > 0 ? <BeachesGrid guideSlug={guide.slug} beaches={guide.beaches} /> : null;
    case "hotels":
      return <HotelsGrid guideSlug={guide.slug} hotels={guide.hotels} />;
    case "casino":
      return <CasinoGrid guideSlug={guide.slug} casinos={guide.casinos} />;
    case "nightlife": {
      if (nightlifeCategoryId) {
        const category = guide.nightlifeCategories.find((item) => item.id === nightlifeCategoryId);
        if (!category) return <NightlifeHome categories={guide.nightlifeCategories} venues={guide.nightlifeVenues} basePath={basePath} />;
        const venues = guide.nightlifeVenues.filter((venue) => venue.categoryId === nightlifeCategoryId);
        return <NightlifeCategoryView key={category.id} guideSlug={guide.slug} category={category} venues={venues} basePath={basePath} />;
      }
      return <NightlifeHome categories={guide.nightlifeCategories} venues={guide.nightlifeVenues} basePath={basePath} />;
    }
    case "experiences":
      return <ExperiencesSection guideSlug={guide.slug} categories={guide.experienceCategories} experiences={guide.experiences} />;
    case "photo-spots":
      return <PhotoSpotsSection guideSlug={guide.slug} spots={guide.photoSpots} />;
    case "free":
      return <FreeSection experiences={guide.freeExperiences} />;
    case "save-money":
      return <SaveMoneySection tips={guide.saveMoneyTips} />;
    case "mistakes":
      return <MistakesSection mistakes={guide.touristMistakes} />;
    case "checklist":
      return <ChecklistSection guideSlug={guide.slug} items={guide.checklist} />;
    case "favorites":
      return (
        <MyBarcelona
          guideSlug={guide.slug}
          attractions={guide.attractions}
          foodPlaces={guide.foodPlaces}
          beaches={guide.beaches}
          photoSpots={guide.photoSpots}
          shoppingAreas={guide.shoppingAreas}
          nightlifeVenues={guide.nightlifeVenues}
          experiences={guide.experiences}
          hotels={guide.hotels}
          casinos={guide.casinos}
        />
      );
    default:
      return null;
  }
}

export default async function DestinationGuidePage({ config, searchParams }: { config: DestinationGuidePageConfig; searchParams: Record<string, string | string[] | undefined> }) {
  const { guide, destination, productSlug, purchasableSlug, basePath, title, productName, mailSubject, cityName } = config;
  // Server-side entitlement gate — runs before any guide content (including every
  // ?s=... internal state) is read or rendered, so no query param can bypass it.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // The guide owned as a product, or included because the customer owns the Personalized Plan and has a plan for this city.
  const hasAccess = user ? await hasCityGuideAccess(productSlug, user.id) : false;
  if (!hasAccess) {
    return <ProductAccessDenied productName={productName} mailSubject={mailSubject} productSlug={purchasableSlug} signedOut={!user} signInNext={basePath} />;
  }

  const section = typeof searchParams.s === "string" ? searchParams.s : undefined;
  const areaId = typeof searchParams.area === "string" ? searchParams.area : undefined;
  const foodCategoryId = typeof searchParams.fc === "string" ? searchParams.fc : undefined;
  const nightlifeCategoryId = typeof searchParams.nc === "string" ? searchParams.nc : undefined;

  if (!section) {
    return (
      <>
        <main className="theme-brand pb-6">
          <Container className="pt-4">
            <BackLink href="/#guides" label="الدلائل السياحية" />
          </Container>

          <GuideHero
            image={destination.image}
            name={cityName}
            countryCode={destination.countryCode}
            country={destination.country}
            title={title}
            subtitle={guide.subtitle}
            priceILS={guide.priceILS}
            showPurchaseCta={false}
          />

          <QuickFacts name={cityName} facts={guide.quickFacts} />

          <Container>
            <h2 className="text-lg font-bold text-slate-900">وين تحب تبدأ؟</h2>
            <div className="mt-4">
              <CategoryGrid categories={guide.categories} basePath={basePath} />
            </div>
          </Container>
        </main>
        <MobileBottomNav basePath={basePath} />
      </>
    );
  }

  return (
    <>
      <main className="theme-brand pb-10">
        <Container className="space-y-5 pt-4">
          <BackToGuide basePath={basePath} />
          <h1 className="text-xl font-bold text-slate-900">{section === "casino" && guide.casinos.length > 1 ? "الكازينوهات" : sectionTitles(cityName)[section] ?? "الدليل"}</h1>
          <GuideTimeZone guideSlug={guide.slug}>
            <CategoryContent guide={guide} basePath={basePath} cityName={cityName} section={section} areaId={areaId} foodCategoryId={foodCategoryId} nightlifeCategoryId={nightlifeCategoryId} />
          </GuideTimeZone>
        </Container>
      </main>
      <MobileBottomNav basePath={basePath} />
    </>
  );
}
