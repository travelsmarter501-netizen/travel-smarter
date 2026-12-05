"use client";

import { useState } from "react";
import { IconChevronDown } from "../icons";
import { getNowInTimeZone, isOpenNow, ORDERED_WEEKDAYS } from "../../lib/hours";
import { PLACE_CARD_TEXT, weekdayLabel, type PlanLanguage } from "../../lib/i18n/planText";
import type { TimeRange } from "../../lib/hours";
import type { HoursInfo, Weekday } from "../../lib/hours";
import { TimesText } from "../smart-planner/planDisplay";
import { guideHoursNow, hasDatedHours, localNow, placeHoursOnDate } from "../../lib/guideOpeningToday";
import { useGuideTimeZone } from "./GuideTimeZone";

/**
 * Reusable opening-hours block for any real physical place, in any destination guide:
 * today's hours shown first (auto-detected, never hardcoded), an expandable weekly
 * schedule, and — only when the data is a real weekly schedule — a live "open/closed
 * now" badge. Reused across attractions, food, nightlife, and shopping cards.
 *
 * Planned-Date Hours Context Fix -- `plannedWeekday` (optional) is the itinerary day this card
 * is being viewed for (see PlaceDetailsSheet.tsx's own doc comment for the full call chain from
 * SmartPlannerV2Day.tsx). When set, this component shows that day's hours instead of today's,
 * and swaps the live "مفتوح الآن/مغلق الآن" badge (which has no honest meaning for a date that
 * isn't actually today) for a date-contextual "مفتوح/مغلق هذا اليوم" -- never a fabricated live
 * status. Omitted (Guide browsing outside a plan, V1's planner, a flexible/dateless plan, or an
 * old saved plan with no `weekday` field): behavior is 100% identical to before this prop
 * existed -- real "right now" hours/status, exactly as a Guide visitor browsing today expects.
 */
/*
 * `plannedDate` (optional, plan view of a dated trip): when that date's hours are not confirmed (a planning exclusion: the place is kept
 * off the clock, which is NOT a closure), the trip-day view says "hours not confirmed" with no open / closed status, instead of reading
 * the empty planning schedule as "closed this day" (2026-12-03, year-end holiday rule). Omitted: exactly as before.
 */
export default function OpeningHours({ hours, timeZone: timeZoneProp, plannedWeekday, plannedDate, lang = "ar" }: { hours?: HoursInfo; timeZone?: string; plannedWeekday?: Weekday; plannedDate?: string; lang?: PlanLanguage }) {
  const [expanded, setExpanded] = useState(false);
  // The city's zone inside a guide (GuideTimeZone); Barcelona's zone elsewhere, as before.
  const guideTimeZone = useGuideTimeZone();
  const timeZone = timeZoneProp ?? guideTimeZone ?? "Europe/Madrid";
  const ui = PLACE_CARD_TEXT[lang].hours;
  /** Same format as hours.ts formatIntervals (Arabic output identical). */
  const formatIntervals = (intervals: TimeRange[] | undefined): string =>
    !intervals || intervals.length === 0 ? ui.closed : intervals.map((iv) => `${iv.open}–${iv.close}`).join(" · ");

  if (!hours) return null;

  if (hours.type === "always-open") {
    return (
      <p className="flex items-center gap-1.5 text-sm text-slate-700">
        <span>🕒</span>
        <span>{ui.open24}</span>
      </p>
    );
  }

  if (hours.type === "event") {
    return (
      <p className="flex items-center gap-1.5 text-sm text-slate-700">
        <span>🕒</span>
        <span>{hours.display ?? ui.byEvent}</span>
      </p>
    );
  }

  if (hours.type === "variable") {
    const hasSeasons = hours.seasons && hours.seasons.length > 0;
    if (!hasSeasons) {
      return (
        <p className="flex items-center gap-1.5 text-sm text-slate-700">
          <span>🕒</span>
          <span><TimesText text={hours.display} /></span>
        </p>
      );
    }
    return (
      <div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-label={ui.seasonalAria}
          className="flex w-full items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-start"
        >
          <span className="flex items-center gap-1.5 text-sm text-slate-700">
            <span>🕒</span>
            <span><TimesText text={hours.display} /></span>
          </span>
          <IconChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${expanded ? "rotate-180" : ""}`} />
        </button>
        {expanded && (
          <div className="mt-1 space-y-1 rounded-lg border border-slate-100 p-2 text-xs">
            {hours.seasons!.map((season) => (
              <div key={season.monthRange} className="flex items-center justify-between px-1 py-0.5">
                <span className="text-slate-500">{season.monthRange}</span>
                <span className="font-semibold text-slate-800">{season.display}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }
  if (hours.type === "temporarily-closed") {
    return (
      <div className="flex items-center gap-2 text-sm font-medium text-red-600">
        <span>🔴</span>
        <span>{hours.display ?? ui.tempClosed}</span>
      </div>
    );
  }
  // type === "fixed"
  const isPlanned = plannedWeekday !== undefined;
  const unconfirmedOnPlannedDay = isPlanned && !!plannedDate && hasDatedHours(hours) && placeHoursOnDate(hours, plannedDate).unconfirmed;
  // A place visited only in sessions (a guided tour at set times): the session starts, never the schedule as continuous hours.
  if (hours.sessionStarts && hours.sessionStarts.length > 0) {
    const day = plannedWeekday ?? getNowInTimeZone(timeZone).weekday;
    const openThatDay = (hours.schedule[day]?.length ?? 0) > 0;
    // Live view only: on a date whose hours are unconfirmed (a planning exclusion), the session times are not listed as today's.
    const unconfirmedToday = !isPlanned && hasDatedHours(hours) && placeHoursOnDate(hours, localNow(timeZone).date).unconfirmed;
    return (
      <div className="rounded-lg bg-slate-50 px-2.5 py-2 text-sm">
        {unconfirmedToday ? (
          <p className="font-semibold text-slate-900">{ui.sessionsUnconfirmedToday}</p>
        ) : unconfirmedOnPlannedDay ? (
          <p className="font-semibold text-slate-900">🕒 {ui.unconfirmed}</p>
        ) : (
          <p className="text-slate-700">
            <span className="text-slate-500">{ui.sessionsTitle}</span>
            {isPlanned && !openThatDay ? (
              <span className="font-semibold text-slate-900">{ui.closedThisDay}</span>
            ) : (
              <span className="font-semibold text-slate-900">
                {hours.sessionStarts.map((t, i) => (
                  <span key={t}>
                    {i > 0 && " · "}
                    <bdi dir="ltr">{t}</bdi>
                  </span>
                ))}
              </span>
            )}
          </p>
        )}
        <p className="mt-0.5 text-xs font-semibold text-amber-800">{ui.sessionsBooking}</p>
      </div>
    );
  }
  // Live view of a place whose hours change on some dates: today's REAL hours from its own dated exceptions (the night after a closed
  // or changed date included), never the planner's narrowed planning hours. Unconfirmed hours today: no hours and no live status.
  // A place without dated hours, and the trip-day view: exactly as before.
  const live = !isPlanned && hasDatedHours(hours) ? guideHoursNow(hours, timeZone) : null;
  const displayDay = plannedWeekday ?? live?.weekday ?? getNowInTimeZone(timeZone).weekday;
  const displayText = unconfirmedOnPlannedDay ? ui.unconfirmed : live ? (live.today.unconfirmed ? ui.unconfirmed : formatIntervals(live.today.intervals)) : formatIntervals(hours.schedule[displayDay]);
  // For a planned itinerary day, "open/closed" is a fact about that day's own schedule (does it
  // have any interval at all) -- never a live "right now" status, which has no honest meaning
  // for a date that may not be today. `isOpenNow` (real-time) is only computed/used when there is
  // no planned day at all.
  const openOnPlannedDay = (hours.schedule[displayDay]?.length ?? 0) > 0;
  const openNow = isPlanned ? false : live ? live.openNow : isOpenNow(hours.schedule, timeZone);
  const showStatus = !unconfirmedOnPlannedDay && (isPlanned || openNow !== null);
  const isOpenForDisplay = isPlanned ? openOnPlannedDay : openNow === true;
  const statusLabel = isPlanned ? (openOnPlannedDay ? ui.openThisDay : ui.closedThisDay) : openNow ? ui.openNow : ui.closedNow;

  return (
    <div>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-label={ui.weekAria}
        className="flex w-full items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-start"
      >
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className="text-slate-700">
            <span className="text-slate-500">{isPlanned ? ui.plannedDay(weekdayLabel(lang, displayDay)) : ui.today}</span>
            <span className="font-semibold text-slate-900">{displayText}</span>
          </span>
          {showStatus && (
            <span className={`inline-flex items-center gap-1 text-xs font-semibold ${isOpenForDisplay ? "text-emerald-700" : "text-slate-400"}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${isOpenForDisplay ? "bg-emerald-500" : "bg-slate-400"}`} />
              {statusLabel}
            </span>
          )}
        </span>
        <IconChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${expanded ? "rotate-180" : ""}`} />
      </button>

      {expanded && (
        <div className="mt-1 space-y-0.5 rounded-lg border border-slate-100 p-2 text-xs">
          {ORDERED_WEEKDAYS.map((day) => (
            <div key={day} className={`flex items-center justify-between rounded px-1.5 py-1 ${day === displayDay ? "bg-teal-50" : ""}`}>
              <span className={`flex items-center gap-1.5 ${day === displayDay ? "font-semibold text-teal-800" : "text-slate-600"}`}>
                {weekdayLabel(lang, day)}
                {day === displayDay && (
                  <span className="rounded-full bg-teal-100 px-1.5 py-0.5 text-[10px] text-teal-700">{isPlanned ? ui.yourTripDay : ui.todayBadge}</span>
                )}
              </span>
              <span className={day === displayDay ? "font-semibold text-teal-800" : "text-slate-700"}>{(live || unconfirmedOnPlannedDay) && day === displayDay ? displayText : formatIntervals(hours.schedule[day])}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
