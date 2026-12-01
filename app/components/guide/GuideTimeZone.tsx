"use client";

import { createContext, useContext, type ReactNode } from "react";

/** The city time zone of each destination guide (the same zones as the city planner modules). */
export const GUIDE_TIME_ZONES: Record<string, string> = {
  barcelona: "Europe/Madrid",
  prague: "Europe/Prague",
  budapest: "Europe/Budapest",
};

const GuideTimeZoneContext = createContext<string | null>(null);

/** Gives every opening-hours block inside a guide its city's time zone ("today" and "open now" are the city's). */
export function GuideTimeZone({ guideSlug, children }: { guideSlug: string; children: ReactNode }) {
  return <GuideTimeZoneContext.Provider value={GUIDE_TIME_ZONES[guideSlug] ?? null}>{children}</GuideTimeZoneContext.Provider>;
}

export function useGuideTimeZone(): string | null {
  return useContext(GuideTimeZoneContext);
}
