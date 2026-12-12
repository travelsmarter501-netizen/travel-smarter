/* eslint-disable -- review script (not shipped): loose JSON typing on generated plan files is intended. */
// Add-ranking ticket (2026-12-02): one add through the saved-plan decision as the city is today (decidePlanChange + applyPlanCustomizations),
// printed before / after with the schedule problems of the edited day. Input: a bud-long.mts file and plan:day:place specs. Test data only.
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-add-day-probe.mts out/l.json nature-6-flex:4:great-market-hall
import { readFileSync } from "fs";
import { pathToFileURL } from "url";
const imp = async (p: string) => { const x: any = await import(pathToFileURL(process.env.ROOT + p).href); return x.default ?? x; };
const C = await imp("/app/lib/planner/planCustomizations.ts");
const SC = await imp("/app/lib/planner/savedPlanCity.ts");
const G = await imp("/app/lib/planner/plannerTimingGuard.ts");
const plans = JSON.parse(readFileSync(process.argv[2], "utf8"));
const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const show = (d: any) => { const t = d.timeline; const items = [...t.stops.map((s: any) => ({ ...s, k: "" })), ...t.meals.map((m: any) => ({ ...m, k: `[${m.mealType ?? "meal"}${m.optional ? " opt" : ""}] ` }))].sort((a: any, b: any) => a.startMinutes - b.startMinutes); for (const x of items) console.log(`   ${fmt(x.startMinutes)}-${fmt(x.endMinutes)} ${x.k}${x.placeId}`); };
for (const spec of process.argv.slice(3)) {
  const [pid, dn, place] = spec.split(":");
  const e = plans.find((p: any) => p.id === pid); const plan = e.plan; const city = SC.cityForSavedPlan(plan);
  const req = C.addRequestFromPreferences({ interests: e.c.interests, surpriseMe: e.c.surpriseMe });
  const day = plan.days.find((d: any) => d.dayNumber === Number(dn));
  console.log(`== ${spec} ${day.actualDate ?? "flex"} weekday ${day.weekday}`); show(day);
  const dec = C.decidePlanChange(city, plan, {}, { kind: "add", dayNumber: Number(dn), placeId: place }, req);
  if (!dec.ok) { console.log("  refused", dec.code); continue; }
  const ed = C.applyPlanCustomizations(city, plan, dec.next).days.find((d: any) => d.dayNumber === Number(dn));
  console.log("  after (cur):", [...G.scheduleProblems(ed)].join(", ")); show(ed);
}
