/* eslint-disable -- review script (not shipped): loose JSON typing on generated plan files is intended. */
// Meal repeats across a trip (2026-11-22, independent review item 2), counted on generated plans (bud-long.mts output). Occurrences,
// not plans: one optional dinner suggestion that is ALSO
//   - an earlier day's optional dinner (repeatedDinner), - an earlier day's scheduled lunch (priorLunch),
//   - a later day's scheduled lunch (futureLunch), - the same day's scheduled lunch (sameDayLunch);
// and scheduled lunches repeated on two days (repeatedLunch). A lunch break has no restaurant and is never counted.
// Optional: a second file of the same requests -> how many scheduled lunches differ by request/day (lunchChanged), to show whether the
// dinner reconciliation moved any lunch (compare two runs that differ ONLY by the reconciliation).
// Usage (repo root, Git Bash): ROOT=$(pwd -W) npx tsx docs/budapest/tools/bud-meal-repeats.mts <plans.json> [other.json]
import { readFileSync } from "fs";
const [file, other] = process.argv.slice(2);
const load = (f: string) => JSON.parse(readFileSync(f, "utf8")).filter((x: any) => x.plan?.destination === "budapest");
const plans = load(file);
const counts = { plans: plans.length, days: 0, optionalDinners: 0, lunchesAtRestaurant: 0, repeatedDinner: 0, priorLunch: 0, futureLunch: 0, sameDayLunch: 0, repeatedLunch: 0 };
const examples: string[] = [];
const lunchesOf = (day: any) => (day.mealStops ?? []).filter((m: any) => m.mealType === "lunch" && !m.flexible && !m.optional).map((m: any) => m.id);
for (const { id, plan } of plans) {
  const days = plan.days;
  counts.days += days.length;
  const lunchByDay = days.map(lunchesOf);
  const dinnerByDay = days.map((d: any) => (d.mealStops ?? []).filter((m: any) => m.mealType === "dinner" && m.optional).map((m: any) => m.id));
  days.forEach((_: any, i: number) => {
    counts.lunchesAtRestaurant += lunchByDay[i].length;
    for (const l of lunchByDay[i]) if (lunchByDay.slice(0, i).flat().includes(l)) counts.repeatedLunch++;
    for (const dn of dinnerByDay[i]) {
      counts.optionalDinners++;
      const hit = (k: keyof typeof counts, cond: boolean) => { if (cond) { (counts[k] as number)++; if (examples.length < 15) examples.push(`${id} day ${i + 1}: ${dn} (${k})`); } };
      hit("repeatedDinner", dinnerByDay.slice(0, i).flat().includes(dn));
      hit("priorLunch", lunchByDay.slice(0, i).flat().includes(dn));
      hit("futureLunch", lunchByDay.slice(i + 1).flat().includes(dn));
      hit("sameDayLunch", lunchByDay[i].includes(dn));
    }
  });
}
const out: any = { ...counts, examples };
if (other) {
  const byId = new Map(load(other).map((x: any) => [x.id, x.plan]));
  let compared = 0, changed = 0;
  for (const { id, plan } of plans) {
    const o: any = byId.get(id);
    if (!o) continue;
    plan.days.forEach((d: any, i: number) => { if (!o.days[i]) return; compared++; if (lunchesOf(d).join() !== lunchesOf(o.days[i]).join()) changed++; });
  }
  out.lunchComparison = { against: other, daysCompared: compared, lunchChanged: changed };
}
console.log(JSON.stringify(out, null, 1));
