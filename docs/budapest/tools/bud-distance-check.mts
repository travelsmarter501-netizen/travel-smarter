/* eslint-disable -- review script (not shipped): loose JSON typing on generated plan files is intended. */
// Day distance checks (2026-11-22, independent review item 4) for dayDistanceKm (app/lib/planner/planDistance.ts):
//  A. Synthetic days with known legs: the direct leg around a scheduled meal is REPLACED by the walk to it and from it; a meal after the
//     last place adds the walk to it, one before the first place adds the walk from it; optional suggestions and a lunch break without a
//     place are not on the route; ANY route leg without a distance -> no total (never a partial sum); an estimated leg -> "≈".
//  B. Generated plans (bud-long.mts output, any city): days with a route total, days without one and which leg is missing, and days where
//     the earlier direct-only total existed but the route total does not (they lose the number instead of showing a partial sum).
// Usage (repo root, Git Bash): ROOT=$(pwd -W) npx tsx docs/budapest/tools/bud-distance-check.mts [plans.json ...]
import { readFileSync } from "fs";
import { pathToFileURL } from "url";
const imp = async (p: string) => { const x: any = await import(pathToFileURL(process.env.ROOT + p).href); return x.default ?? x; };
const D = await imp("/app/lib/planner/planDistance.ts");
const leg = (km: number | undefined, status = "verified") => ({ recommendedMode: "walking", sourceStatus: status, options: [{ mode: "walking", durationMinutesMin: 5, durationMinutesMax: 5, ...(km === undefined ? {} : { distanceKm: km }) }] });
const stops = [{ id: "A" }, { id: "B" }, { id: "C" }];
const base = { stops, legs: [leg(1), leg(2)] };
const cases: [string, any, { km: number; estimated: boolean } | null][] = [
  ["no meals: direct legs", base, { km: 3, estimated: false }],
  ["lunch between A and B replaces A->B", { ...base, mealStops: [{ id: "L", afterStopIndex: 0 }], mealLegs: { "A::L": leg(0.4), "L::B": leg(0.9) } }, { km: 0.4 + 0.9 + 2, estimated: false }],
  ["lunch after the last place adds the walk to it", { ...base, mealStops: [{ id: "L", afterStopIndex: 2 }], mealLegs: { "C::L": leg(0.5) } }, { km: 3.5, estimated: false }],
  ["meal before the first place adds the walk from it", { ...base, mealStops: [{ id: "K", afterStopIndex: -1 }], mealLegs: { "K::A": leg(0.3) } }, { km: 3.3, estimated: false }],
  ["optional dinner is not on the route", { ...base, mealStops: [{ id: "N", afterStopIndex: 2, optional: true }], mealLegs: { "C::N": leg(4) } }, { km: 3, estimated: false }],
  ["lunch break (flexible, no place) is not on the route", { ...base, mealStops: [{ id: "lunch-break", afterStopIndex: 0, flexible: true }] }, { km: 3, estimated: false }],
  ["optional lunch break after the program is not on the route", { ...base, mealStops: [{ id: "lunch-break", afterStopIndex: 2, flexible: true, optional: true }] }, { km: 3, estimated: false }],
  ["meal leg without distance -> no total", { ...base, mealStops: [{ id: "L", afterStopIndex: 0 }], mealLegs: { "A::L": leg(0.4), "L::B": leg(undefined) } }, null],
  ["meal leg missing entirely -> no total", { ...base, mealStops: [{ id: "L", afterStopIndex: 0 }], mealLegs: { "A::L": leg(0.4) } }, null],
  ["direct leg without distance -> no total", { stops, legs: [leg(1), leg(undefined)] }, null],
  ["the bypassed direct leg may lack a distance (it is not on the route)", { stops, legs: [leg(undefined), leg(2)], mealStops: [{ id: "L", afterStopIndex: 0 }], mealLegs: { "A::L": leg(0.4), "L::B": leg(0.9) } }, { km: 3.3, estimated: false }],
  ["an estimated leg marks the total as estimated", { ...base, mealStops: [{ id: "L", afterStopIndex: 0 }], mealLegs: { "A::L": leg(0.4, "estimated"), "L::B": leg(0.9) } }, { km: 3.3, estimated: true }],
  ["one place only -> no total", { stops: [{ id: "A" }], legs: [] }, null],
];
let pass = 0;
const fails: string[] = [];
for (const [name, day, want] of cases) {
  const got = D.dayDistanceKm(day);
  const ok = want === null ? got === null : !!got && Math.abs(got.km - want.km) < 1e-9 && got.estimated === want.estimated;
  if (ok) pass++; else fails.push(`${name}: want ${JSON.stringify(want)} got ${JSON.stringify(got)}`);
}
console.log(JSON.stringify({ synthetic: { cases: cases.length, pass, fails } }, null, 1));

for (const file of process.argv.slice(2)) {
  const plans = JSON.parse(readFileSync(file, "utf8"));
  const byCity: Record<string, any> = {};
  for (const { plan } of plans) {
    const c = (byCity[plan.destination] ??= { days: 0, routeTotal: 0, noTotal: 0, missingStopLeg: 0, missingMealLeg: 0, directOnlyHadTotal: 0, changedFromDirect: 0 });
    for (const day of plan.days) {
      if (day.stops.length + (day.mealStops ?? []).length < 2) continue;
      c.days++;
      const route = D.dayDistanceKm(day);
      const direct = D.dayDistanceKmDirect(day);
      if (route) { c.routeTotal++; if (direct && Math.abs(direct.km - route.km) > 1e-9) c.changedFromDirect++; continue; }
      c.noTotal++;
      if (direct) c.directOnlyHadTotal++;
      if (day.legs.some((l: any, i: number) => i < day.stops.length - 1 && D.legDistanceKm(l) === null)) c.missingStopLeg++;
      else c.missingMealLeg++;
    }
  }
  console.log(JSON.stringify({ file, byCity }, null, 1));
}
