/* eslint-disable -- review script (not shipped): loose JSON typing on generated plan files is intended. Read-only. */
// 2026-11-21: what the whole-trip "no repeated restaurant" rule does in Budapest plans.
// The rule (barcelonaV2Resolve.ts / barcelonaV2MealStops.ts, since the first Barcelona planner): one set of used place ids for the whole
// plan, filled day by day (lunch, then the optional dinner); a restaurant used on an earlier day is skipped, and only when NO other
// fitting restaurant is left may it be used again (Budapest and Prague: reuseWhenNoneLeft), with the reason «نفس مطعم يوم سابق».
// Per group (1-4 / 5-7 / 8-10 days): lunches at a restaurant / lunch breaks / reused lunches and dinners; for every lunch break, whether a
// lunch restaurant exists at all in the areas around the lunch (no restaurant in the area vs. restaurant there but not fitting:
// closed at that time / that weekday, or too far for the allowed detour); and the lunches that are "reused" ONLY because the restaurant
// was the optional dinner suggestion of an earlier day (a dinner suggestion blocking another day's lunch).
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-restaurants.mts <plans.json>
import { readFileSync } from "fs";
import { pathToFileURL } from "url";
const imp = async (p: string) => { const x: any = await import(pathToFileURL(process.env.ROOT + p).href); return x.default ?? x; };
const META = await imp("/app/lib/planner/budapest/budapestMetadata.ts");
const PL = await imp("/app/lib/planner/budapest/budapestPlaces.ts");
const plans: any[] = JSON.parse(readFileSync(process.argv[2], "utf8"));
const REUSED = "نفس مطعم يوم سابق";
const AREA_OF_FOOD: Record<string, string> = { "hungarikum-bisztro": "lipotvaros", menza: "terezvaros", "frici-papa": "erzsebetvaros", "21-restaurant": "castle-hill", pierrot: "castle-hill", "new-york-cafe": "erzsebetvaros", gundel: "city-park", "varosliget-cafe": "city-park", fakanal: "belvaros" };
const lunchRestaurants = PL.BUDAPEST_PLACES.foodPlaces.filter((f: any) => f.categoryId === "local" || f.categoryId === "restaurants").map((f: any) => f.id).filter((id: string) => AREA_OF_FOOD[id]);
const areaOf = (id: string) => META.getBudapestPlannerMetadataById(id)?.cluster ?? null;
const g: Record<string, any> = {};
for (const p of plans) {
  const len = Number(p.id.split("-")[1]);
  const k = len <= 4 ? "1-4" : len <= 7 ? "5-7" : "8-10";
  const r = (g[k] ??= { days: 0, restaurantLunch: 0, breaks: 0, breakNoRestaurantInArea: 0, breakRestaurantInArea: 0, reusedLunch: 0, reusedDinner: 0, dinners: 0, lunchReusedBecauseOfEarlierDinnerOnly: 0, examples: [] as string[] });
  const lunchBy: Map<string, number> = new Map();
  const dinnerBy: Map<string, number> = new Map();
  for (const d of p.plan.days) {
    r.days++;
    for (const m of d.mealStops ?? []) {
      if (m.mealType === "lunch") {
        if (m.id === "lunch-break") {
          r.breaks++;
          const i = m.afterStopIndex;
          const areas = new Set([areaOf(d.stops[i]?.id), areaOf(d.stops[i + 1]?.id)].filter(Boolean));
          const inArea = lunchRestaurants.filter((id: string) => areas.has(AREA_OF_FOOD[id]));
          if (inArea.length === 0) r.breakNoRestaurantInArea++;
          else { r.breakRestaurantInArea++; if (r.examples.length < 4) r.examples.push(`${p.id} day ${d.dayNumber}: break although ${inArea.join(", ")} is in the area (closed then / too far for the detour)`); }
        } else {
          r.restaurantLunch++;
          if (String(m.reason ?? "").includes(REUSED)) {
            r.reusedLunch++;
            if (!lunchBy.has(m.id) && dinnerBy.has(m.id)) r.lunchReusedBecauseOfEarlierDinnerOnly++;
          }
          lunchBy.set(m.id, d.dayNumber);
        }
      } else if (m.mealType === "dinner") {
        r.dinners++;
        if (String(m.reason ?? "").includes(REUSED)) r.reusedDinner++;
        dinnerBy.set(m.id, d.dayNumber);
      }
    }
  }
}
console.log("group | days | lunch at a restaurant | lunch breaks (no restaurant in the area / restaurant in the area) | reused lunches | of them blocked only by an earlier day's optional dinner | dinners | reused dinners");
for (const [k, r] of Object.entries(g) as any) console.log(`${k} | ${r.days} | ${r.restaurantLunch} | ${r.breaks} (${r.breakNoRestaurantInArea} / ${r.breakRestaurantInArea}) | ${r.reusedLunch} | ${r.lunchReusedBecauseOfEarlierDinnerOnly} | ${r.dinners} | ${r.reusedDinner}`);
for (const [k, r] of Object.entries(g) as any) if (r.examples.length) console.log(`examples ${k}:\n  ${r.examples.join("\n  ")}`);
