import type { Metadata } from "next";
import DestinationGuidePage from "../../components/guide/DestinationGuidePage";
import { destinations } from "../../lib/content";
import { budapestGuide } from "../../lib/budapest-guide";
import { PRODUCT_SLUGS } from "../../lib/commerce/catalog";

const destination = destinations.find((item) => item.slug === "budapest")!;
const guide = budapestGuide;

/** The Budapest guide (owner, 2026-11-29): included with a Budapest plan purchase, never sold on its own (no purchase button here). */

export const metadata: Metadata = {
  title: "دليل بودابست الذكي | Travel Smarter",
  description: guide.subtitle,
};

export default async function BudapestGuidePage(props: PageProps<"/guides/budapest">) {
  return (
    <DestinationGuidePage
      config={{
        guide,
        destination,
        productSlug: PRODUCT_SLUGS.budapestGuide,
        basePath: "/guides/budapest",
        title: "دليل بودابست الذكي",
        productName: "دليل بودابست الكامل (مشمول مع خطة لبودابست)",
        mailSubject: "استفسار عن دليل بودابست",
        cityName: "بودابست",
      }}
      searchParams={await props.searchParams}
    />
  );
}
