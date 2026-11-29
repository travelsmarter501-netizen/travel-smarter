import type { Metadata } from "next";
import DestinationGuidePage from "../../components/guide/DestinationGuidePage";
import { destinations } from "../../lib/content";
import { barcelonaGuide } from "../../lib/barcelona-guide";
import { PRODUCT_SLUGS } from "../../lib/commerce/catalog";

const destination = destinations.find((item) => item.slug === "barcelona")!;
const guide = barcelonaGuide;

export const metadata: Metadata = {
  title: "دليل Barcelona الذكي | Travel Smarter",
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
        title: "دليل Barcelona الذكي",
        productName: "دليل Barcelona الكامل",
        mailSubject: "استفسار عن دليل Barcelona",
        cityName: "Barcelona",
      }}
      searchParams={await props.searchParams}
    />
  );
}
