/**
 * Barcelona, places that need daylight (owner, 2026-12-04): gardens, parks, viewpoints and beaches lose their point after dark, while
 * streets, squares and promenades (La Rambla, the Gothic Quarter, Plaça Reial, El Born, Passeig de Gràcia, Rambla del Poblenou, Arc de
 * Triomf) are fine in the evening and are NOT listed. Used only by the timing guard to prefer an order that keeps these visits before
 * the estimate (CityPlannerModule.guardDayRepair). Never a closure, a ban or a note: a visit can still end after dark when the day has
 * no better order.
 *
 * The sunset is a MONTHLY ESTIMATE: the sunset of the 15th of each month at Barcelona's centre (41.3874 N, 2.1686 E), computed with the
 * standard NOAA algorithm (zenith 90.833°) in local time (CET; CEST April-October), rounded to 5 minutes, the same method as
 * pragueDaylight.ts (that method reproduces Prague's table exactly). December 17:25, January 17:45, February 18:25.
 */
export const BARCELONA_SUNSET_ESTIMATE_BY_MONTH = [0, 17 * 60 + 45, 18 * 60 + 25, 19 * 60, 20 * 60 + 30, 21 * 60 + 5, 21 * 60 + 25, 21 * 60 + 25, 20 * 60 + 50, 20 * 60, 19 * 60 + 10, 17 * 60 + 30, 17 * 60 + 25];

/** Minutes after the estimate a visit may still end: a viewpoint visited FOR the sunset ends a little after it. */
const BARCELONA_DAYLIGHT_GRACE: Record<string, number> = {
  "bunkers-carmel": 30, // viewpoint, best «قبل الغروب بساعة» (guide); the planner's "sunset" slot ends just after it
  tibidabo: 30, // hilltop views, best «بعد الظهر لحد الغروب» (guide)
  montjuic: 15, // hill, gardens and views, best «بعد الظهر لحد الغروب» (guide)
  "park-guell": 0, // gardens; winter last entry 17:30 (parkguell.barcelona)
  ciutadella: 0, // park
  "jardins-palau-pedralbes": 0, // gardens
  "barceloneta-beach": 0,
  bogatell: 0,
  "nova-icaria": 0,
};

/** Minutes a daylight visit ending at `endMinutes` runs past the estimate (plus its grace); 0 for other places or without a date. */
export function barcelonaDaylightLateMinutes(placeId: string, endMinutes: number, month: number | null): number {
  const grace = BARCELONA_DAYLIGHT_GRACE[placeId];
  if (grace === undefined || !month) return 0;
  return Math.max(0, endMinutes - (BARCELONA_SUNSET_ESTIMATE_BY_MONTH[month] + grace));
}

/**
 * Owner, 2026-12-04 («لا تعتمد اقتراح حدائق Pedralbes الساعة 18:00 بالعتمة»): a daylight-only place (no sunset grace: gardens, parks,
 * beaches) whose visit would start after the sunset estimate is not kept on that day by the timing guard. Viewpoints visited for the
 * sunset (Bunkers, Tibidabo, Montjuïc) may end after it (their grace) but, since 2026-12-13, not start after it.
 */
export function barcelonaStartsAfterDark(placeId: string, startMinutes: number, month: number | null): boolean {
  if (startMinutes >= BARCELONA_LATEST_VISIT_START) return true;
  // 2026-12-13 (pre-payment audit): a viewpoint visited FOR the sunset (grace > 0) that would only start after the sunset misses it
  // (Bunkers at 18:15 on 24 Dec, sunset 17:25): it leaves the day the same way. Its grace still lets a visit started before it end later.
  return BARCELONA_DAYLIGHT_GRACE[placeId] !== undefined && !!month && startMinutes >= BARCELONA_SUNSET_ESTIMATE_BY_MONTH[month];
}

/**
 * 2026-12-05: no visit of any kind starts at 21:30 or later. Since the tapas tour runs in its real evening sessions (18:00 / 19:00, until
 * 21:15 / 22:15) the re-order could put a street or square AFTER it (Passeig de Gràcia 22:00-22:30, Plaça de Catalunya 21:45); such a
 * visit leaves the day the same way as a garden after dark (another day where it fits, or an optional suggestion). Before the sessions
 * no Barcelona visit started that late (sample of 63 plans, main 067a290), so other plans are not concerned.
 */
const BARCELONA_LATEST_VISIT_START = 21 * 60 + 30;
