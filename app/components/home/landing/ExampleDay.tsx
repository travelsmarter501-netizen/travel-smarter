"use client";

import SmartPlannerV2Day from "../../smart-planner-v2/SmartPlannerV2Day";
import { PlanDisplayProvider } from "../../smart-planner/planDisplay";
import type { V2Day } from "../../../lib/planner/barcelonaV2Resolve";
import type { ResolvedPlace } from "../../../lib/readyPlan";
import type { PlanLanguage } from "../../../lib/i18n/planText";

export type ExampleSnapshot = {
  destination: string;
  daysRequested: number;
  day: V2Day;
  placeDetails: Record<string, ResolvedPlace>;
  lockedDays: { dayNumber: number; title: string }[];
};

/**
 * Day 1 of a frozen example plan, drawn with the customer's own day view (the same component as a paid plan, read-only: no editing, no
 * saving, no request). Loaded on demand from HomeExample so the homepage's first load does not carry the plan view.
 */
export default function ExampleDay({ snapshot, lang }: { snapshot: ExampleSnapshot; lang: PlanLanguage }) {
  return (
    <PlanDisplayProvider destination={snapshot.destination}>
      <SmartPlannerV2Day day={snapshot.day} guideSlug={snapshot.destination} placeDetails={snapshot.placeDetails} lang={lang} />
    </PlanDisplayProvider>
  );
}
