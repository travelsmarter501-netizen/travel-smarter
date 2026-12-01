import { intervalCoversNow, type HoursInfo, type TimeRange, type Weekday } from "./hours";
import { addDaysToIsoDate, weekdayOfIsoDate } from "./planner/dateOnly";

/**
 * Guide display only: a place's REAL hours on a calendar date, and its live open / closed status, from the place's own data (weekly hours,
 * dated exceptions, monthly closures). Unlike the planner (`resolveHoursForTrip`), nothing is narrowed for planning: a dated exception's
 * published hours are the hours of that date (e.g. a late opening that ends after the weekly closing time).
 */

type FixedHours = Extract<HoursInfo, { type: "fixed" }>;

export type DayHours = {
  /** The place's opening intervals on that date (an interval may run past midnight). */
  intervals: TimeRange[];
  /** True when a dated exception or a monthly closure applies to that date. */
  exceptional: boolean;
  /** True when that date's hours are not confirmed by a source (a planning exclusion, which is never a closure). */
  unconfirmed: boolean;
};

/** A planning exclusion: the planner keeps the place off the clock on that date; it is NOT a closure. */
const isPlanningExclusion = (note: string | undefined) => /^PLANNING EXCLUSION/.test(note ?? "");

/** True for a place whose hours change on some dates (only then does the guide need a date, not just a weekday). */
export function hasDatedHours(hours: FixedHours): boolean {
  return (hours.dateExceptions?.length ?? 0) > 0 || (hours.recurringClosures?.length ?? 0) > 0;
}

/** The place's hours on `date` ("YYYY-MM-DD"). */
export function placeHoursOnDate(hours: FixedHours, date: string): DayHours {
  const weekday = weekdayOfIsoDate(date);
  const weekly = weekday ? hours.schedule[weekday] ?? [] : [];
  const covering = (hours.dateExceptions ?? []).filter((e) => e.from <= date && date <= e.to);
  if (covering.some((e) => isPlanningExclusion(e.note))) return { intervals: weekly, exceptional: true, unconfirmed: true };
  const day = Number(date.slice(8, 10));
  const monthlyClosed = (hours.recurringClosures ?? []).some((r) => r.weekday === weekday && Math.ceil(day / 7) === r.nth);
  if (monthlyClosed || covering.some((e) => e.closed)) return { intervals: [], exceptional: true, unconfirmed: false };
  // Published special hours of the date. Should two exceptions overlap, the one for the shorter period (the more specific) wins.
  const special = covering.filter((e) => e.hours).sort((a, b) => span(a) - span(b))[0];
  if (special?.hours) return { intervals: special.hours, exceptional: true, unconfirmed: false };
  return { intervals: weekly, exceptional: false, unconfirmed: false };
}

const span = (e: { from: string; to: string }) => Date.parse(e.to) - Date.parse(e.from);

/** The local calendar date, weekday and minutes since midnight in `timeZone`. */
export function localNow(timeZone: string, at: Date = new Date()): { date: string; weekday: Weekday; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(at);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  let hour = Number(part("hour"));
  if (hour === 24) hour = 0; // some environments render midnight as "24"
  const date = `${part("year")}-${part("month")}-${part("day")}`;
  return { date, weekday: weekdayOfIsoDate(date) ?? "monday", minutes: hour * 60 + Number(part("minute")) };
}

/**
 * Today's hours and the live status. `openNow` is null when the status is not known (a day with unconfirmed hours). An interval that
 * runs past midnight belongs to the date it opens on, so the night after a closed date is closed too, and a changed closing time on
 * the previous date is used after midnight.
 */
export function guideHoursNow(hours: FixedHours, timeZone: string, at: Date = new Date()): { weekday: Weekday; today: DayHours; openNow: boolean | null } {
  const now = localNow(timeZone, at);
  const today = placeHoursOnDate(hours, now.date);
  const yesterday = placeHoursOnDate(hours, addDaysToIsoDate(now.date, -1) ?? now.date);
  const fromYesterday = yesterday.intervals.some((iv) => intervalCoversNow(iv, now.minutes, false));
  if (fromYesterday && !yesterday.unconfirmed) return { weekday: now.weekday, today, openNow: true };
  if (today.unconfirmed || fromYesterday) return { weekday: now.weekday, today, openNow: null };
  return { weekday: now.weekday, today, openNow: today.intervals.some((iv) => intervalCoversNow(iv, now.minutes, true)) };
}
