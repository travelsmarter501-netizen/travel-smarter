import type { Metadata } from "next";
import DestinationGuidePage from "../../components/guide/DestinationGuidePage";
import { destinations } from "../../lib/content";
import { barcelonaGuidePageContent } from "../../lib/barcelona-guide";
import { PRODUCT_SLUGS } from "../../lib/commerce/catalog";

const destination = destinations.find((item) => item.slug === "barcelona")!;
const guide = barcelonaGuidePageContent;

/**
 * The Barcelona guide (owner, 2026-12-14): like Prague and Budapest, included with a Barcelona plan and no longer offered on its own here
 * (no purchase button). Everyone who bought it keeps it: access still comes from their purchase (productSlug).
 */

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
        basePath: "/guides/barcelona",
        title: "دليل برشلونة الذكي",
        productName: "دليل برشلونة الكامل (مشمول مع خطة لبرشلونة)",
        mailSubject: "استفسار عن دليل برشلونة",
        cityName: "برشلونة",
      }}
      searchParams={await props.searchParams}
    />
  );
}
