import type { Metadata } from "next";
import DestinationGuidePage from "../../components/guide/DestinationGuidePage";
import { destinations } from "../../lib/content";
import { pragueGuide } from "../../lib/prague-guide";
import { PRODUCT_SLUGS } from "../../lib/commerce/catalog";

const destination = destinations.find((item) => item.slug === "prague")!;
const guide = pragueGuide;

/** The Prague guide (owner, 2026-11-29): included with a Prague plan purchase, never sold on its own (no purchase button here). */

export const metadata: Metadata = {
  title: "دليل براغ الذكي | Travel Smarter",
  description: guide.subtitle,
};

export default async function PragueGuidePage(props: PageProps<"/guides/prague">) {
  return (
    <DestinationGuidePage
      config={{
        guide,
        destination,
        productSlug: PRODUCT_SLUGS.pragueGuide,
        basePath: "/guides/prague",
        title: "دليل براغ الذكي",
        productName: "دليل براغ الكامل (مشمول مع خطة لبراغ)",
        mailSubject: "استفسار عن دليل براغ",
        cityName: "براغ",
      }}
      searchParams={await props.searchParams}
    />
  );
}
