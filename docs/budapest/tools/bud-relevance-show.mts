/* eslint-disable -- review script (not shipped): loose JSON typing on generated plan files is intended. */
// 2026-11-21: a whole plan, every visit with how well it matches the CHOSEN interests (the planner's own 0-10 relevance) and why it is
// there: "your interest" (relevance >= 5), "weak match" (3-4, the threshold the planner lowers to on longer trips), or "added only to fill
// the trip" (below the request's threshold: possible only with the NOT-approved core-sights proposal). Meals and free time listed too.
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-relevance-show.mts <plans.json> <id> [title]
import { readFileSync } from "fs";
import { pathToFileURL } from "url";
const imp = async (p: string) => { const x: any = await import(pathToFileURL(process.env.ROOT + p).href); return x.default ?? x; };
const META = await imp("/app/lib/planner/budapest/budapestMetadata.ts");
const M = await imp("/app/lib/planner/budapest/budapestCityModule.ts");
const [file, id, title] = process.argv.slice(2);
const p = JSON.parse(readFileSync(file, "utf8")).find((x: any) => x.id === id);
const interests = p.c.surpriseMe ? [] : p.c.interests;
const rel = META.budapestPlaceRelevance(interests, !!p.c.surpriseMe);
const days = p.plan.days.length;
const threshold = M.BUDAPEST_CITY_MODULE.relevanceThresholdFor({ days, relevance: rel });
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const why = (r: number) => (r >= 5 ? "your interest" : r >= threshold ? "weak match" : "ADDED ONLY TO FILL THE TRIP");
const lines: string[] = [];
lines.push(`### ${title ?? id}`);
lines.push(`Request: ${p.c.dateMode === "flexible" ? `${p.c.durationDays} days, no dates` : `${p.c.arrivalDate} .. ${p.c.departureDate}`}; interests: ${interests.join(", ") || "surprise me"}; the planner's threshold for this trip: ${threshold}${p.plan.interestFillNote ? `; plan note shown: «${p.plan.interestFillNote}»` : ""}`);
let counts = { strong: 0, weak: 0, fill: 0, min: { strong: 0, weak: 0, fill: 0 } };
for (const d of p.plan.days) {
  const t = d.timeline;
  const items = [
    ...t.stops.map((s: any, i: number) => ({ s: s.startMinutes, e: s.endMinutes, stop: d.stops[i] })),
    ...(t.meals ?? []).map((m: any) => ({ s: m.startMinutes, e: m.endMinutes, meal: m })),
  ].sort((a: any, b: any) => a.s - b.s);
  lines.push(`\n**Day ${d.dayNumber}${d.actualDate ? ` (${d.actualDate})` : ""}: ${d.title}**`);
  for (const it of items as any[]) {
    if (it.meal) { lines.push(`- ${hm(it.s)}–${hm(it.e)} ${it.meal.mealType}${it.meal.optional ? " (optional)" : ""}: ${it.meal.placeId === "lunch-break" ? "lunch break (no named restaurant)" : it.meal.placeId}`); continue; }
    const r = rel(it.stop.id);
    const k = r >= 5 ? "strong" : r >= threshold ? "weak" : "fill";
    (counts as any)[k]++; (counts.min as any)[k] += it.e - it.s;
    lines.push(`- ${hm(it.s)}–${hm(it.e)} ${it.stop.name} — relevance ${r}/10 → ${why(r)}`);
  }
  const free = t.activityEndMinutes ?? t.dayEndMinutes;
  lines.push(`- program ends ${hm(free)}`);
}
lines.push(`\nVisits: ${counts.strong} your interest (${counts.min.strong} min), ${counts.weak} weak match (${counts.min.weak} min), ${counts.fill} added only to fill (${counts.min.fill} min).`);
console.log(lines.join("\n"));
