/* eslint-disable -- review script (not shipped). */
// 2026-11-21: generation time of one request under Budapest module variants (stages switched off one at a time), to see where time goes.
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-stage-times.mts '<request json>' [runs]
import { pathToFileURL } from "url";
const imp = async (p: string) => { const x: any = await import(pathToFileURL(process.env.ROOT + p).href); return x.default ?? x; };
const P = await imp("/app/lib/planner/v2CityPipeline.ts");
const M = await imp("/app/lib/planner/budapest/budapestCityModule.ts");
const input = JSON.parse(process.argv[2]);
const runs = Number(process.argv[3] ?? 2);
const D = M.BUDAPEST_QUALITY_DEFAULTS;
const variants: Record<string, any> = {
  default: D,
  noLunch: { ...D, lunchRestaurants: false },
  noCrossDay: { ...D, crossDay: false },
  noClockOrder: { ...D, clockOrder: false },
  ruleA: { ...D, travelRule: "A" },
  none: { ...D, clockOrder: false, crossDay: false, lunchRestaurants: false },
};
for (const [name, opts] of Object.entries(variants)) {
  const city = M.budapestModuleWith(opts);
  const times: number[] = [];
  let r: any;
  for (let i = 0; i < runs; i++) { const t = Date.now(); r = await P.generateCityPlanV2(city, input); times.push(Date.now() - t); }
  const days = r.ok ? r.data.days : [];
  const breaks = days.filter((d: any) => d.timeline?.meals?.some((m: any) => m.mealType === "lunch" && m.placeId === "lunch-break")).length;
  console.log(`${name.padEnd(13)} ms ${times.join("/")}  places ${days.reduce((s: number, d: any) => s + d.stops.length, 0)}  lunch breaks ${breaks}/${days.length}`);
}
