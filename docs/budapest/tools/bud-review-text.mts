/* eslint-disable -- review script (not shipped): loose JSON typing on generated plans is intended. */
// Review samples as full text (2026-12-01): every day of every plan in a samples file (bud-review-samples.mts), in time order:
// each visit with start / end and length, its match with the CHOSEN interests (the planner's own 0-10 relevance and the trip's
// threshold: "your interest" >= 5, "weak match" >= threshold, "OUTSIDE your interests" below it), the transfer to the next item (mode,
// minutes, km, source) and the gap / wait, lunch (named restaurant or lunch break), optional dinner, the morning gap, long waits
// (>= 45 min flagged), the program end, the optional suggestions, and the planner's own schedule check (plannerTimingGuard).
// Nothing is changed or re-planned: this only reads the plans.
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-review-text.mts <samples.json> > out.txt
import { readFileSync } from "fs";
import { pathToFileURL } from "url";
const imp = async (p: string) => { const x: any = await import(pathToFileURL(process.env.ROOT + p).href); return x.default ?? x; };
const META = await imp("/app/lib/planner/budapest/budapestMetadata.ts");
const M = await imp("/app/lib/planner/budapest/budapestCityModule.ts");
const G = await imp("/app/lib/planner/plannerTimingGuard.ts");
const plans = JSON.parse(readFileSync(process.argv[2], "utf8"));
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.round(m % 60)).padStart(2, "0")}`;
const WD: Record<string, string> = { monday: "Mon", tuesday: "Tue", wednesday: "Wed", thursday: "Thu", friday: "Fri", saturday: "Sat", sunday: "Sun" };
const MODE: Record<string, string> = { walking: "walk", transit: "public transport", taxi: "taxi", driving: "car" };
const LONG_WAIT = 45;
const out: string[] = [];
for (const p of plans) {
  const interests: string[] = p.c.surpriseMe ? [] : p.c.interests;
  const rel = META.budapestPlaceRelevance(interests, !!p.c.surpriseMe);
  const days = p.plan.days.length;
  const threshold = M.BUDAPEST_CITY_MODULE.relevanceThresholdFor({ days, relevance: rel });
  const kind = (r: number) => (r >= 5 ? "your interest" : r >= threshold ? "weak match" : "OUTSIDE your interests");
  const names = new Map<string, string>();
  for (const d of p.plan.days) { for (const s of d.stops) names.set(s.id, s.name); for (const m of d.mealStops ?? []) names.set(m.id, m.name); }
  const nm = (id: string) => (id === "lunch-break" ? "lunch break" : names.get(id) ?? id);
  out.push("=".repeat(110));
  out.push(`PLAN ${p.id}: ${p.c.arrivalDate} .. ${p.c.departureDate} (${days} days)`);
  out.push(`Interests sent: ${interests.join(", ")}; accommodation typed: «${p.c.accommodation.text}» (placed by the city's keyword list, no geocoding call); day start = the planner's default`);
  out.push(`Planner's relevance threshold for this trip: ${threshold}/10. Plan notes: ${[p.plan.capacityWarning, p.plan.densityWarning].filter(Boolean).join(" | ") || "none"}`);
  const tot = { visits: 0, visitMin: 0, outside: 0, outsideMin: 0, weak: 0, lunchRest: 0, lunchBreak: 0, longWaits: 0, problems: 0, travel: 0 };
  const placesSeen = new Set<string>();
  for (const d of p.plan.days) {
    const t = d.timeline;
    const legs = [...(d.legs ?? []), ...Object.values(d.mealLegs ?? {})] as any[];
    const legOf = (a: string, b: string) => legs.find((l) => l.fromPlaceId === a && l.toPlaceId === b);
    const items = [
      ...t.stops.map((s: any, i: number) => ({ kind: "visit", s: s.startMinutes, e: s.endMinutes, id: s.placeId, stop: d.stops[i] })),
      ...(t.meals ?? []).map((m: any) => ({ kind: m.mealType, s: m.startMinutes, e: m.endMinutes, id: m.placeId, optional: !!m.optional })),
    ].sort((a: any, b: any) => a.s - b.s);
    out.push("");
    out.push(`--- Day ${d.dayNumber} · ${WD[d.weekday] ?? ""} ${d.actualDate ?? ""} · «${d.title}»`);
    const morning = items.length ? items[0].s - t.dayStartMinutes : 0;
    if (morning > 0) out.push(`    (day starts ${hm(t.dayStartMinutes)}; first item ${hm(items[0].s)}: ${morning} min before it${morning >= LONG_WAIT ? "  ⚠ LONG MORNING GAP" : ""})`);
    let dayVisits = 0, dayMin = 0, dayTravel = 0, dayWait = 0, longest = 0;
    items.forEach((it: any, i: number) => {
      if (it.kind === "visit") {
        const r = rel(it.id);
        const k = kind(r);
        dayVisits++; dayMin += it.e - it.s; placesSeen.add(it.id);
        tot.visits++; tot.visitMin += it.e - it.s;
        if (k === "OUTSIDE your interests") { tot.outside++; tot.outsideMin += it.e - it.s; } else if (k === "weak match") tot.weak++;
        out.push(`  ${hm(it.s)}–${hm(it.e)}  ${it.stop.name}  · ${it.e - it.s} min  · relevance ${r}/10 → ${k}${k.startsWith("OUTSIDE") ? "  ◄" : ""}`);
      } else {
        const label = it.id === "lunch-break" ? "LUNCH BREAK (no named restaurant; eat nearby)" : `${it.kind}${it.optional ? " (optional suggestion)" : ""}: ${nm(it.id)}`;
        if (it.kind === "lunch") it.id === "lunch-break" ? tot.lunchBreak++ : tot.lunchRest++;
        out.push(`  ${hm(it.s)}–${hm(it.e)}  [${label}]  · ${it.e - it.s} min`);
      }
      const next = items[i + 1];
      if (!next) return;
      // An optional dinner after the last visit is a suggestion after the program, not a gap inside it.
      // A meal after the last visit: the program is over; say how long after it the meal comes (a lunch long after an early end is shown).
      if (next.kind !== "visit" && !items.slice(i + 1).some((x: any) => x.kind === "visit")) {
        const after = next.s - it.e;
        const isLunch = next.kind === "lunch"; const what = isLunch ? (next.id === "lunch-break" ? `lunch break${next.optional ? " (optional, shown after the program)" : ""}` : "lunch") : next.optional ? "optional dinner suggestion" : `${next.kind}`;
        out.push(`        (program over at ${hm(it.e)}; ${what} ${after} min later${isLunch && after >= LONG_WAIT ? `  ⚠ EARLY END: nothing planned for ${after} min before lunch, nothing after it` : ""})`);
        if (isLunch && after >= LONG_WAIT) tot.longWaits++;
        return;
      }
      const gap = next.s - it.e;
      // Travel to the next item: the stored leg (visit -> visit, or to / from a named restaurant). A lunch break has no place, so the
      // travel around it is the leg between the two visits it sits between.
      let from = it.id, to = next.id;
      if (from === "lunch-break") from = items.slice(0, i).reverse().find((x: any) => x.kind === "visit")?.id ?? from;
      const leg = to === "lunch-break" ? null : legOf(from, to);
      let travelText = "no travel listed";
      let travelMax = 0;
      if (leg) {
        const opt = (leg.options ?? []).find((o: any) => o.mode === leg.recommendedMode) ?? leg.options?.[0];
        travelMax = opt?.durationMinutesMax ?? 0;
        const src = leg.sourceStatus === "checked" ? "checked" : /OpenStreetMap/.test(opt?.note ?? "") ? "OSM route" : leg.sourceStatus ?? "?";
        travelText = `${MODE[opt?.mode] ?? opt?.mode} ${opt?.durationMinutesMin}–${opt?.durationMinutesMax} min${opt?.distanceKm != null ? `, ${opt.distanceKm} km` : ""} (${src})`;
      } else if (to === "lunch-break") travelText = "to a lunch spot near the last visit (no place, no travel counted)";
      const wait = Math.max(0, gap - travelMax);
      dayTravel += travelMax; dayWait += wait; longest = Math.max(longest, wait);
      const flag = wait >= LONG_WAIT ? `  ⚠ LONG GAP: ~${wait} min with nothing planned` : "";
      if (wait >= LONG_WAIT) tot.longWaits++;
      out.push(`        ↓ ${travelText} · gap ${gap} min${travelMax ? ` (≈${wait} min beyond the travel: arrival margin + quarter-hour rounding + any wait)` : ""}${flag}`);
    });
    tot.travel += dayTravel;
    const problems = [...G.scheduleProblems(d)];
    tot.problems += problems.length;
    out.push(`    program ends ${hm(t.activityEndMinutes ?? t.dayEndMinutes)} · ${dayVisits} visits, ${dayMin} visit min · travel ≈${dayTravel} min · time beyond travel between items ≈${dayWait} min (longest ${longest}) · schedule check: ${problems.length ? problems.join("; ") : "0 problems"}`);
    const opt = [...(d.optionalNearby ?? []).map((o: any) => `${o.name}`), ...(d.foodSuggestions ?? []).map((o: any) => `${o.name}`), ...(d.nightlifeSuggestions ?? []).map((o: any) => `${o.name}`), ...(d.shoppingSuggestions ?? []).map((o: any) => `${o.name}`)];
    if (opt.length) out.push(`    optional suggestions (not in the program): ${opt.join(" · ")}`);
  }
  out.push("");
  out.push(`SUMMARY ${p.id}: ${tot.visits} visits (${tot.visitMin} min, ≈${Math.round(tot.visitMin / days)} a day), ${placesSeen.size} distinct places; outside the chosen interests: ${tot.outside} visits (${tot.outsideMin} min), weak matches ${tot.weak}; lunches: ${tot.lunchRest} restaurant, ${tot.lunchBreak} breaks; gaps of ${LONG_WAIT}+ min beyond travel: ${tot.longWaits}; known travel ≈${tot.travel} min; schedule problems: ${tot.problems}`);
}
console.log(out.join("\n"));
