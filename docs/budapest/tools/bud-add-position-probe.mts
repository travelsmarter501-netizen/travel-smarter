/* eslint-disable -- review script (not shipped): loose JSON typing on generated plan files is intended. */
// Add-ranking ticket (2026-12-02): the Buda Arboretum tried at EVERY position of three 7-13 Dec 2026 «Deák Ferenc tér» days (nature-5 day 2,
// all-7 day 3, nature-7 day 1), each as the whole day rebuilt by the saved-plan edit path (applyPlanCustomizations): its window, the
// schedule problems and timing warning, and the day order with start times (shows when a timetabled cruise would move). Test data only.
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-add-position-probe.mts
import { pathToFileURL } from "url";
const imp = async (p: string) => { const x: any = await import(pathToFileURL(process.env.ROOT + p).href); return x.default ?? x; };
const C = await imp("/app/lib/planner/planCustomizations.ts");
const SC = await imp("/app/lib/planner/savedPlanCity.ts");
const G = await imp("/app/lib/planner/plannerTimingGuard.ts");
const { generateBarcelonaPlanV2 } = await imp("/app/smart-planner/barcelona-v2/actions.ts");
const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const N = ["natureViews", "beachRelax"], ALL = ["popular", "cultureHistory", "natureViews", "beachRelax", "food", "shopping", "footballExperiences", "nightlife"];
const P = "buda-arboretum";
for (const [id, interests, last, dn] of [["nature-5", N, "2026-12-11", 2], ["all-7", ALL, "2026-12-13", 3], ["nature-7", N, "2026-12-13", 1]] as any[]) {
  const r: any = await generateBarcelonaPlanV2({ destinationId: "budapest", dateMode: "specific", arrivalDate: "2026-12-07", departureDate: last, interests, surpriseMe: false, accommodation: { booked: true, text: "Deák Ferenc tér" } });
  const plan = r.data, city = SC.cityForSavedPlan(plan);
  const day = plan.days.find((d: any) => d.dayNumber === dn);
  const order = day.stops.map((s: any) => s.id);
  console.log(`== ${id} day ${dn} ${day.actualDate}: ${day.timeline.stops.map((s: any) => `${s.placeId} ${fmt(s.startMinutes)}-${fmt(s.endMinutes)}`).join(" > ")} | meals ${day.timeline.meals.map((m: any) => `${m.placeId} ${fmt(m.startMinutes)}`).join(", ")}`);
  for (let i = order.length; i >= 0; i--) {
    const trial = [...order.slice(0, i), P, ...order.slice(i)];
    const ed = C.applyPlanCustomizations(city, plan, { [String(dn)]: { order: trial } }).days.find((d: any) => d.dayNumber === dn);
    const k = ed.stops.findIndex((s: any) => s.id === P);
    const w = ed.timeline.stops[k];
    const warn = ed.stops[k]?.warnings.map((x: any) => x.textAr === G.TIMING_WARNING_AR ? "TIMING" : "").filter(Boolean);
    console.log(`   pos ${i}: arboretum ${w ? fmt(w.startMinutes) + "-" + fmt(w.endMinutes) : "?"} problems [${[...G.scheduleProblems(ed)].join(", ")}] ${warn?.join(",")} | ${ed.timeline.stops.map((s: any) => `${s.placeId.slice(0, 12)} ${fmt(s.startMinutes)}`).join(" > ")}`);
  }
}
