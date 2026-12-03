/* eslint-disable -- review script (not shipped): loose typing is intended. */
// Renders OpeningHours for a holiday-ruled restaurant: unconfirmed trip date vs ordinary trip date vs guide view (no date).
import { pathToFileURL } from "url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
const R = process.env.ROOT + "/app/";
const imp = async (p: string) => await import(pathToFileURL(R + p).href);
const OpeningHours = (await imp("components/guide/OpeningHours.tsx")).default;
const { BUDAPEST_PLACES } = await imp("lib/planner/budapest/budapestPlaces.ts");
const H = await imp("lib/planner/budapest/budapestHolidays.ts");
const T = await imp("lib/planner/tripHours.ts");
const text = (el: any) => renderToStaticMarkup(el).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const find = (p: any, id: string) => [...p.attractions, ...p.foodPlaces, ...p.experiences].find((x: any) => x.id === id);
for (const [id, date, wd] of [["hungarikum-bisztro", "2026-12-25", "friday"], ["hungarikum-bisztro", "2026-12-18", "friday"], ["opera-house-tour", "2026-12-31", "thursday"]] as const) {
  const hours = T.resolveHoursForTrip(find(H.budapestPlacesForDates(BUDAPEST_PLACES, [date]), id).hours, [date]);
  for (const lang of ["ar", "en"] as const) {
    console.log(`${id} ${date} ${lang} with date   :`, text(React.createElement(OpeningHours,{hours,plannedWeekday:wd,plannedDate:date,lang})));
  }
  console.log(`${id} ${date} ar without date:`, text(React.createElement(OpeningHours,{hours,plannedWeekday:wd,lang:"ar"})));
}
