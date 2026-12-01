/* eslint-disable -- review script (not shipped): loose JSON typing on generated plan files is intended. */
// Optional-card invariance (2026-11-22, independent review item 1): an OPTIONAL meal card (the optional lunch after the program, the
// optional dinner) is a suggestion, so removing it, moving it, or adding one must not change how the program is judged: the plan cost
// used to choose between whole plans (fallbackVariant.cost), whether that comparison runs at all (fallbackVariant.when), and each day's
// program figures (finalDayQuality, program measure). The legacy figures and the optionalLunchBreak flag are display / comparison
// information and are left out on purpose. A move that would overlap another card is skipped and counted (a validity rule, not a measure).
// Usage (repo root, Git Bash): ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-optional-invariance.mts <plans.json> [...more]
//   plans.json: an array of { id, plan } (bud-long.mts output, or a single reference plan saved the same way).
import { readFileSync } from "fs";
import { pathToFileURL } from "url";
process.env.NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS ??= "budapest";
const imp = async (p: string) => { const x: any = await import(pathToFileURL(process.env.ROOT + p).href); return x.default ?? x; };
const M = await imp("/app/lib/planner/budapest/budapestCityModule.ts");
const Q = await imp("/app/lib/planner/budapest/budapestDayQuality.ts");
const G = await imp("/app/lib/planner/plannerTimingGuard.ts");
const fallback = M.BUDAPEST_CITY_MODULE.fallbackVariant;
const PROGRAM_FIELDS = ["morningGap", "waits", "idle", "visits", "travel", "stopTravel", "mealTravel", "foodAccessUnknown", "longestWait", "lunch", "lunchStart", "lunchEnd", "lateLunchMinutes", "visitsEnd", "afterDarkEstimate", "stops", "order", "cost"];
const judge = (plan: any) => ({
  cost: fallback.cost(plan),
  when: fallback.when(plan),
  days: plan.days.map((d: any) => { const q = Q.finalDayQuality(d); return Object.fromEntries(PROGRAM_FIELDS.map((k) => [k, q[k]])); }),
});
const clone = (x: any) => JSON.parse(JSON.stringify(x));
const withMeals = (plan: any, dayIndex: number, edit: (meals: any[]) => any[]) => {
  const p = clone(plan);
  const t = p.days[dayIndex].timeline;
  t.meals = edit(t.meals);
  return p;
};
let checked = 0, differ = 0, invalidMoves = 0;
const failures: string[] = [];
const kinds: Record<string, number> = {};
for (const file of process.argv.slice(2)) {
  for (const { id, plan } of JSON.parse(readFileSync(file, "utf8"))) {
    if (plan.destination !== "budapest") continue;
    const base = JSON.stringify(judge(plan));
    plan.days.forEach((day: any, i: number) => {
      const meals: any[] = day.timeline?.meals ?? [];
      const variants: [string, any][] = [];
      meals.forEach((m, k) => {
        if (!m.optional) return;
        const tag = `${m.mealType}${m.placeId === "lunch-break" ? "-break" : ""}`;
        variants.push([`remove optional ${tag}`, withMeals(plan, i, (ms) => ms.filter((_, j) => j !== k))]);
        variants.push([`move optional ${tag} +45`, withMeals(plan, i, (ms) => ms.map((x, j) => (j === k ? { ...x, startMinutes: x.startMinutes + 45, endMinutes: x.endMinutes + 45 } : x)))]);
        variants.push([`move optional ${tag} -30`, withMeals(plan, i, (ms) => ms.map((x, j) => (j === k ? { ...x, startMinutes: x.startMinutes - 30, endMinutes: x.endMinutes - 30 } : x)))]);
      });
      if (!meals.some((m) => m.mealType === "lunch")) {
        const end = Math.max(0, ...(day.timeline?.stops ?? []).map((s: any) => s.endMinutes));
        if (end > 0) variants.push(["add optional lunch-break after program", withMeals(plan, i, (ms) => [...ms, { placeId: "lunch-break", mealType: "lunch", afterStopIndex: day.stops.length - 1, startMinutes: end + 15, endMinutes: end + 90, approximate: true, optional: true }])]);
      }
      const problemsBefore = G.scheduleProblems(day).size;
      for (const [label, variant] of variants) {
        // A move that makes the card overlap a visit (or leave its hours) is not a valid schedule: the timing check is a validity
        // rule for every card, optional or not, and is NOT part of this invariance. Such moves are counted and skipped.
        if (G.scheduleProblems(variant.days[i]).size > problemsBefore) { invalidMoves++; continue; }
        checked++;
        kinds[label.replace(/ [+-]\d+$/, "")] = (kinds[label.replace(/ [+-]\d+$/, "")] ?? 0) + 1;
        const after = JSON.stringify(judge(variant));
        if (after !== base) { differ++; const a = JSON.parse(base), b = JSON.parse(after); const fields = PROGRAM_FIELDS.filter((k) => a.days[i][k] !== b.days[i][k]); if (failures.length < 20) failures.push(`${id} day ${day.dayNumber}: ${label}: plan cost ${a.cost} -> ${b.cost}; day fields changed: ${fields.join(", ") || "none"}`); }
      }
    });
  }
}
console.log(JSON.stringify({ variantsChecked: checked, invalidMovesSkipped: invalidMoves, byKind: kinds, changedProgramJudgement: differ, failures }, null, 1));
