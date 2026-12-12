/**
 * Budapest daylight policy (2026-11-15). An EXPLICIT classification of the outdoor places, written by hand with its evidence; nothing
 * is read out of descriptive texts at run time. The information (why a place is in a class) is kept apart from the planning decision
 * (what the planner does with the class):
 *
 * - "needs": the visit only makes sense in daylight. Enforced through the place's OWN planning hours (official hours or a planning
 *   window in the data), the same hours every path uses (create, edit, add, start change). Today the only such place is the Zoo; its
 *   official closing time is compared with the monthly estimate in docs/budapest/tools/bud-daylight.mts (a report, not a proof of dusk).
 * - "prefers": better in daylight, still possible after dark (open, safe, seen from outside). NEVER a closure or a ban. Creation avoids
 *   it through the day-quality cost (minutes after the estimated sunset); adding such a place picks the position of the day that keeps
 *   it before the estimate when one exists; any path that leaves it after the estimate shows a note naming the estimate.
 * - "evening": nothing in the visit depends on daylight; no rule.
 *
 * The sunset is a MONTHLY ESTIMATE (one rounded time per month, local time; SUNSET_ESTIMATE_BY_MONTH), never the exact sunset of the
 * date. Its error for a given date is not measured here, so it is never used to claim a precise sunset, and it is named as an estimate
 * wherever it is shown.
 */
/** Estimated Budapest sunset by month (local time, one rounded time per month; an estimate, not the sunset of a date). Index 1 = January. */
export const SUNSET_ESTIMATE_BY_MONTH = [0, 16 * 60 + 20, 17 * 60 + 5, 17 * 60 + 45, 19 * 60 + 50, 20 * 60 + 25, 20 * 60 + 45, 20 * 60 + 40, 20 * 60, 19 * 60, 18 * 60, 16 * 60 + 15, 15 * 60 + 55];

export type DaylightClass = "needs" | "prefers" | "evening";

export const BUDAPEST_DAYLIGHT: Record<string, { class: DaylightClass; evidence: string }> = {
  citadella: {
    class: "prefers",
    evidence:
      "A panoramic viewpoint; the place data gives its best time as «قبل الغروب» (before sunset). Official park hours (citadella.hu): November-March 8:00-22:00, April-October 6:00-24:00, so it is open after dark: a preference, not a closure.",
  },
  "vajdahunyad-castle": {
    class: "prefers",
    evidence:
      "Visited from outside (the castle's architecture by the City Park lake). No official source on its night lighting was found and the place data says «أي وقت» (any time): classed as a soft preference only, never a ban.",
  },
  "margaret-island": {
    class: "prefers",
    evidence: "A park walk (place data: best time «بعد الظهر», afternoon); the island is open at all hours, so a preference, not a closure.",
  },
  "budapest-zoo": {
    class: "needs",
    evidence:
      "Enforced by its official hours (zoobudapest.com): it closes between 16:00 and 19:00 by season. Against the monthly estimate it closes at or before it in 11 months; in December it closes 16:00, after the 15:55 estimate. No rule beyond the hours.",
  },
  "chain-bridge": { class: "evening", evidence: "A bridge walk; place data «أي وقت» (any time)." },
  "parliament-exterior": { class: "evening", evidence: "Seen from Kossuth tér; place data «أي وقت» (any time)." },
  "shoes-on-the-danube": { class: "evening", evidence: "A memorial on the embankment; place data «أي وقت» (any time)." },
  "heroes-square": { class: "evening", evidence: "An open square; place data «أي وقت» (any time)." },
  "matthias-church-exterior": { class: "evening", evidence: "Seen from Szentháromság tér; place data «أي وقت» (any time)." },
  "fishermans-bastion": {
    class: "evening",
    evidence: "The place data's «الصبح بدري» (early morning) is about crowds, not light; the terraces are a viewpoint at any hour. Ticketed parts follow their own hours.",
  },
  "andrassy-avenue": { class: "evening", evidence: "A street walk; no daylight-only content." },
  "vaci-utca": { class: "evening", evidence: "A shopping street; shops follow their own hours." },
  "gozsdu-udvar": { class: "evening", evidence: "A passage of bars and restaurants, busiest in the evening." },
  // Added 2026-11-21.
  "buda-castle-terraces": {
    class: "prefers",
    evidence: "A panoramic terrace (place data: best time «قبل الغروب», before sunset); public palace grounds, open after dark: a preference, not a closure.",
  },
  "varkert-bazar": { class: "evening", evidence: "A lit garden and stairs, open every day 6:00-24:00 (varkertbazar.hu); place data «أي وقت» (any time)." },
  "liberty-square": { class: "evening", evidence: "An open square with memorials; place data «أي وقت» (any time)." },
  "danube-promenade": { class: "evening", evidence: "A riverside walk facing the lit Castle Hill; place data «أي وقت» (any time)." },
  "liberty-bridge": { class: "evening", evidence: "A bridge walk; place data «أي وقت» (any time)." },
  "normafa-loop": { class: "needs", evidence: "A forest walk of about 2 hours with no opening hours: its planning window ends at the monthly sunset ESTIMATE (budapestPlaces.ts PLANNING_HOURS), so it is planned in daylight only." },
  "szemlo-hegyi-cave": { class: "evening", evidence: "Underground, guided tour; nothing depends on daylight (its official tour times apply)." },
  "buda-arboretum": { class: "needs", evidence: "An open-air garden with official hours (budaiarboretum.uni-mate.hu): the lower garden closes at 16:00 in winter and 18:00 in summer, so the hours keep it in daylight." },
  // 2026-12-03 (up to 10 days).
  "dohany-street-synagogue": { class: "evening", evidence: "Indoors; its official hours apply." },
  "ludwig-museum": { class: "evening", evidence: "Indoors; its official hours apply." },
  "pinball-museum": { class: "evening", evidence: "Indoors (a basement arcade), open into the evening; its official hours apply." },
  aquincum: { class: "needs", evidence: "An open-air archaeological park with official hours (aquincum.hu): winter 10:00-16:00, last entry 15:30; the park only when dry." },
  // 2026-12-12 (judged trips only).
  "budapest-eye": { class: "evening", evidence: "Closed heated cabins, open to 23:00-24:00 (oriaskerek.com); the lit city is the evening view." },
  "city-park-ice-rink": { class: "evening", evidence: "A floodlit rink with evening sessions to 20:00-21:00 (mujegpalya.hu); its session hours apply." },
  "natural-history-museum": { class: "evening", evidence: "Indoors; its official hours apply." },
  "fiumei-road-cemetery": { class: "needs", evidence: "An open-air historic cemetery among trees, with official monthly hours (fiumeiutisirkert.nori.gov.hu); a walk after dark is not planned." },
  "pal-volgyi-cave": { class: "evening", evidence: "Underground, guided tour; its official tour times apply." },
  "szechenyi-bath": { class: "evening", evidence: "Thermal pools, open into the evening (to 20:00-22:00, szechenyibath.hu); its pool hours apply." },
  "rudas-baths": { class: "evening", evidence: "Indoor Turkish bath and pools, open into the evening (rudasfurdo.hu); its pool hours apply." },
  "lukacs-baths": { class: "evening", evidence: "Thermal pools, open into the evening (lukacsfurdo.hu); its pool hours apply." },
  "memento-park": { class: "needs", evidence: "An open-air statue park with official hours (mementopark.hu): 10:00-16:00 from November to April." },
  fuveszkert: { class: "needs", evidence: "A garden with official hours (fuveszkert.org): it closes at 16:00 in winter and 17:00 in summer, so the hours keep it in daylight. No rule beyond the hours." },
};

/** The monthly sunset estimate (minutes after midnight) or null without a date. */
export function budapestSunsetEstimate(month: number | null): number | null {
  return month ? SUNSET_ESTIMATE_BY_MONTH[month] : null;
}

/** Minutes a "prefers daylight" visit ending at `endMinutes` runs after the monthly sunset estimate (0 otherwise, or without a date). */
export function budapestDaylightLateMinutes(placeId: string, endMinutes: number, month: number | null): number {
  if (BUDAPEST_DAYLIGHT[placeId]?.class !== "prefers") return 0;
  const sunset = budapestSunsetEstimate(month);
  return sunset === null ? 0 : Math.max(0, endMinutes - sunset);
}

const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
/**
 * The note on a "prefers daylight" stop that ends after the estimate. Text approved by the owner (2026-11-15). It names the time as the
 * month's estimate, never as the exact sunset of the date.
 */
export function budapestDaylightNoteAr(month: number): string {
  return `الأفضل تزوره بضوّ النهار (الغروب بهالشهر حوالي ${hhmm(SUNSET_ESTIMATE_BY_MONTH[month])}).`;
}
