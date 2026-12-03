/* eslint-disable -- review helper (not shipped): loose typing on generated plans is intended. */
// Shared by the holiday review tools (2026-12-03). An "outside only" stop (visitMode "outside": 👀 من برا بس, e.g. the National Gallery's
// building on Castle Hill, 15 min, no ticket, no opening hours) is a look at the building from the street, not an entry: it is outdoor
// and has no hours to keep. Before this helper the tools judged it by the museum's own roof and hours, so a 1 Jan 11:00 look at the
// gallery's building read as an entry before its 12:00 opening (scope sweep 2026-12-03, research test "gallery").

/** The place ids of a plan day's "outside only" stops. */
export function outsideIdsOf(day: any): Set<string> {
  return new Set((day?.stops ?? []).filter((s: any) => s.visitMode === "outside").map((s: any) => s.id ?? s.placeId));
}

/**
 * The National Gallery's year-end table (en.mng.hu, planner data): closed 24-25 Dec, 31 Dec to 16:00 (last visit ends by 15:30),
 * 1 Jan from 12:00. True when an ENTRY (not an outside look) breaks it.
 */
export function galleryEntryBreaksHolidayHours(date: string, stop: { placeId: string; startMinutes: number; endMinutes: number }, outside: ReadonlySet<string>): boolean {
  if (stop.placeId !== "hungarian-national-gallery" || outside.has(stop.placeId)) return false;
  return ["2026-12-24", "2026-12-25"].includes(date) || (date === "2026-12-31" && stop.endMinutes > 930) || (date === "2027-01-01" && stop.startMinutes < 720);
}
