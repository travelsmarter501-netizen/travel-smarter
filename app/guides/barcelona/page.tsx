import type { Metadata } from "next";
import DestinationGuidePage from "../../components/guide/DestinationGuidePage";
import { destinations } from "../../lib/content";
import { barcelonaGuidePageContent } from "../../lib/barcelona-guide";
import { PRODUCT_SLUGS } from "../../lib/commerce/catalog";

const destination = destinations.find((item) => item.slug === "barcelona")!;
const guide = barcelonaGuidePageContent;

export const metadata: Metadata = {
  title: "دليل برشلونة الذكي | Travel Smarter",
  description: guide.subtitle,
};

export default async function BarcelonaGuidePage(props: PageProps<"/guides/barcelona">) {
  return (
    <DestinationGuidePage
      config={{
        guide,
        destination,
        productSlug: PRODUCT_SLUGS.guide,
        purchasableSlug: PRODUCT_SLUGS.guide,
        basePath: "/guides/barcelona",
        title: "دليل برشلونة الذكي",
        productName: "دليل برشلونة الكامل",
        mailSubject: "استفسار عن دليل برشلونة",
        cityName: "برشلونة",
      }}
      searchParams={await props.searchParams}
    />
  );
}
