/* eslint-disable -- review script (not shipped). */
// 2026-12-03 (interest fill): compares two bud-long plan files of the same requests (before / after) with their bud-accept --json verdicts:
// identical plans, acceptance, minutes outside the chosen interests, indoor share, never-fill places, repeats, visits longer than metadata.
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-fill-compare.mts before.json after.json vbefore.json vafter.json [out.md]
import { readFileSync, writeFileSync } from "fs";
import { pathToFileURL } from "url";
const M: any = await import(pathToFileURL(process.env.ROOT + "/app/lib/planner/budapest/budapestMetadata.ts").href);
const L: any = await import(pathToFileURL(process.env.ROOT + "/app/lib/planner/tripLengthLimits.ts").href);
const [bf, ff, vbf, vff, outF] = process.argv.slice(2);
const base: any[] = JSON.parse(readFileSync(bf, "utf8")), fill: any[] = JSON.parse(readFileSync(ff, "utf8"));
const vb = new Map((JSON.parse(readFileSync(vbf, "utf8")) as any[]).map((v) => [v.id, v]));
const vf = new Map((JSON.parse(readFileSync(vff, "utf8")) as any[]).map((v) => [v.id, v]));
const OUTDOOR = new Set(["parliament-exterior","matthias-church-exterior","shoes-on-the-danube","liberty-square","chain-bridge","liberty-bridge","heroes-square","vajdahunyad-castle","danube-promenade","buda-castle-terraces","varkert-bazar","andrassy-avenue","vaci-utca","citadella","fishermans-bastion","margaret-island","normafa-loop","fuveszkert","buda-arboretum","budapest-zoo","szemlo-hegyi-cave"]);
const NEVER = new Set(["gozsdu-udvar","danube-legend-cruise"]);
const byId = new Map(base.map((p) => [p.id, p]));
type Cell = { n: number; same: number; okB: number; okF: number; min: number; fillMin: number; indoorMin: number; indoorMinB: number; minB: number; never: number; repeat: number; longer: number; longerB: number; fillPlaces: Record<string, number>; reasonsF: Record<string, number> };
const cells = new Map<string, Cell>();
const stopsOf = (plan: any) => plan.days.flatMap((d: any) => (d.timeline?.stops ?? []).map((s: any) => ({ ...s, min: s.endMinutes - s.startMinutes })));
for (const f of fill) {
  const b = byId.get(f.id); if (!b) continue;
  const [set, len] = f.id.split("-");
  const key = `${set}|${len}`;
  const c = cells.get(key) ?? { n: 0, same: 0, okB: 0, okF: 0, min: 0, fillMin: 0, indoorMin: 0, indoorMinB: 0, minB: 0, never: 0, repeat: 0, longer: 0, longerB: 0, fillPlaces: {}, reasonsF: {} };
  c.n++;
  if (JSON.stringify(b.plan.days) === JSON.stringify(f.plan.days)) c.same++;
  if (vb.get(f.id)?.ok) c.okB++;
  const v = vf.get(f.id); if (v?.ok) c.okF++;
  for (const d of v?.days ?? []) if (!d.pass) for (const r of d.failures) c.reasonsF[r] = (c.reasonsF[r] ?? 0) + 1;
  const interests = f.c.interests ?? [], surprise = !!f.c.surpriseMe;
  const own = M.budapestPlaceRelevance(interests, surprise); // chosen interests only
  const chosenNightlife = surprise ? false : interests.includes("nightlife");
  const seen = new Set<string>();
  for (const s of stopsOf(f.plan)) {
    c.min += s.min;
    if (own(s.placeId) < 3) { c.fillMin += s.min; c.fillPlaces[s.placeId] = (c.fillPlaces[s.placeId] ?? 0) + 1; }
    if (!OUTDOOR.has(s.placeId)) c.indoorMin += s.min;
    if (NEVER.has(s.placeId) && !chosenNightlife) c.never++;
    if (seen.has(s.placeId)) c.repeat++; seen.add(s.placeId);
    const meta = M.getBudapestPlannerMetadataById(s.placeId);
    if (meta && s.min > meta.visitDurationMinutes) c.longer++;
  }
  for (const s of stopsOf(b.plan)) {
    c.minB += s.min; if (!OUTDOOR.has(s.placeId)) c.indoorMinB += s.min;
    const meta = M.getBudapestPlannerMetadataById(s.placeId);
    if (meta && s.min > meta.visitDurationMinutes) c.longerB++;
  }
  cells.set(key, c);
}
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "–");
const out: string[] = ["| set | days | identical | accepted before→after | outside-choice minutes | indoor (before→after) | never-fill | repeats | longer than meta (b→a) | failure reasons after | outside-choice places |", "|---|---|---|---|---|---|---|---|---|---|---|"];
const sets = [...new Set(fill.map((p) => p.id.split("-")[0]))];
for (const s of sets) for (let n = 1; n <= 10; n++) {
  const c = cells.get(`${s}|${n}`); if (!c) continue;
  const top = Object.entries(c.fillPlaces).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k}×${v}`).join(", ");
  out.push(`| ${s} | ${n} | ${c.same}/${c.n} | ${c.okB}/${c.n} → ${c.okF}/${c.n} | ${pct(c.fillMin, c.min)} | ${pct(c.indoorMinB, c.minB)} → ${pct(c.indoorMin, c.min)} | ${c.never} | ${c.repeat} | ${c.longerB}→${c.longer} | ${Object.entries(c.reasonsF).map(([k, v]) => `${k} ${v}`).join(", ")} | ${top} |`);
}
console.log(out.join("\n"));
if (outF) writeFileSync(outF, out.join("\n") + "\n");
