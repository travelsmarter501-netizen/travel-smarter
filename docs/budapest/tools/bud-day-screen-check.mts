/* eslint-disable -- review script (not shipped): loose JSON typing on generated plan files is intended. */
// Day screen checks (2026-11-22), on generated plans (bud-long.mts output, any city), with the same functions the screen uses:
//  - programWindow: its end = the end of the last visit or SCHEDULED meal (a scheduled lunch break included); no optional suggestion
//    counts, and its start = the first scheduled item.
//  - buildUnifiedTimelineEntries: optional meals carry no number; the scheduled items are numbered 1..n without a gap; every stop and
//    every meal of the day appears exactly once, compared id by id (the screen splits them into the program and the optional section, nothing is dropped).
// Usage (repo root, Git Bash): ROOT=$(pwd -W) npx tsx docs/budapest/tools/bud-day-screen-check.mts <plans.json> [...more]
import { readFileSync } from "fs";
import { pathToFileURL } from "url";
const T: any = await import(pathToFileURL(process.env.ROOT + "/app/lib/planner/v2TimelineItems.ts").href);
const { programWindow, buildUnifiedTimelineEntries } = T.default ?? T;
for (const file of process.argv.slice(2)) {
  const plans = JSON.parse(readFileSync(file, "utf8"));
  const c = { days: 0, withOptional: 0, endAfterOptionalStart: 0, endChecks: 0, fails: [] as string[] };
  const fail = (s: string) => { if (c.fails.length < 15) c.fails.push(s); };
  for (const { id, plan } of plans) for (const day of plan.days) {
    if (!day.timeline) continue;
    c.days++;
    const w = programWindow(day);
    const scheduled = [...day.timeline.stops, ...day.timeline.meals.filter((m: any) => !m.optional)];
    const wantEnd = Math.max(...scheduled.map((x: any) => x.endMinutes));
    const wantStart = Math.min(...scheduled.map((x: any) => x.startMinutes));
    c.endChecks++;
    if (!w || w.endMinutes !== wantEnd || w.startMinutes !== wantStart) fail(`${id} d${day.dayNumber}: window ${JSON.stringify(w)} want ${wantStart}-${wantEnd}`);
    const optional = day.timeline.meals.filter((m: any) => m.optional);
    if (optional.length) c.withOptional++;
    if (optional.some((m: any) => m.startMinutes < (w?.endMinutes ?? 0))) c.endAfterOptionalStart++;
    const entries = buildUnifiedTimelineEntries(day);
    const numbered = entries.filter((e: any) => e.kind !== "freeTime" && e.number > 0).map((e: any) => e.number);
    if (numbered.some((n: number, i: number) => n !== i + 1)) fail(`${id} d${day.dayNumber}: numbers ${numbered.join(",")}`);
    if (entries.some((e: any) => e.kind === "meal" && e.meal.optional && e.number !== 0)) fail(`${id} d${day.dayNumber}: an optional meal is numbered`);
    if (entries.some((e: any) => e.kind === "meal" && !e.meal.optional && e.number === 0)) fail(`${id} d${day.dayNumber}: a scheduled meal has no number`);
    // Every stop and every meal exactly once, by id (2026-11-22 review: compare per-id multiplicity, not only counts).
    const key = (list: string[]) => [...list].sort().join("|");
    const shownPlaces = entries.filter((e: any) => e.kind === "place").map((e: any) => `${e.stopIndex}:${e.place.id}`);
    const dayPlaces = day.stops.map((s: any, i: number) => `${i}:${s.id}`);
    const shownMeals = entries.filter((e: any) => e.kind === "meal").map((e: any) => `${e.meal.mealType}:${e.meal.id}@${e.meal.afterStopIndex}`);
    const dayMeals = (day.mealStops ?? []).map((m: any) => `${m.mealType}:${m.id}@${m.afterStopIndex}`);
    if (key(shownPlaces) !== key(dayPlaces) || key(shownMeals) !== key(dayMeals)) fail(`${id} d${day.dayNumber}: places or meals shown differ from the day (by id)`);
  }
  console.log(JSON.stringify({ file: file.split(/[\\/]/).pop(), ...c }));
}
