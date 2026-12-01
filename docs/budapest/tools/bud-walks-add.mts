/* eslint-disable -- review script (not shipped). */
// 2026-11-21: walking-route distances for NEW Budapest points only. One FOSSGIS OSRM foot table request between every stored point
// (routing.openstreetmap.de, the same router as bud-osrm.mts); only the pairs with a new end are added to budapestRoutedWalks.ts, the
// other pairs keep their stored values. Climb = the same rule as bud-gen-walks.mjs (one end on Castle Hill / Gellért Hill at the top, the
// other not), with the Castle Garden Bazaar counted at RIVER level (its garden is at the foot of the hill: flat to Pest, a climb to the top).
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-walks-add.mts <id,id,...> [raw-out.json]
import { readFileSync, writeFileSync } from "fs";
import { pathToFileURL } from "url";
const P: any = await import(pathToFileURL(process.env.ROOT + "/app/lib/planner/budapest/budapestPlaces.ts").href);
const coords: Record<string, { lat: number; lng: number }> = (P.default ?? P).BUDAPEST_PLACE_COORDINATES;
const newIds = new Set(process.argv[2].split(","));
for (const id of newIds) if (!coords[id]) throw new Error("no coordinates: " + id);
const ids = Object.keys(coords).sort();
const url = "https://routing.openstreetmap.de/routed-foot/table/v1/foot/" + ids.map((id) => `${coords[id].lng},${coords[id].lat}`).join(";") + "?annotations=distance";
const j: any = await (await fetch(url, { headers: { "User-Agent": "travel-planner-review/1.0" } })).json();
if (j.code !== "Ok") throw new Error(JSON.stringify(j).slice(0, 300));
const snap = j.sources.map((s: any, i: number) => ({ id: ids[i], snapM: Math.round(s.distance) }));
if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify({ date: "2026-11-21", ids, snap, distances: j.distances }));
const TOP = new Map<string, string>([
  ["fishermans-bastion", "castle"], ["matthias-church-exterior", "castle"], ["hungarian-national-gallery", "castle"], ["21-restaurant", "castle"], ["pierrot", "castle"],
  ["hospital-in-the-rock", "castle"], ["castle-museum", "castle"], ["buda-castle-terraces", "castle"], ["citadella", "gellert"],
]);
const climb = (a: string, b: string) => ((TOP.has(a) || TOP.has(b)) && TOP.get(a) !== TOP.get(b) ? 1 : 0);
const fmt = (m: number) => (m / 1000).toFixed(2).replace(/0$/, "").replace(/\.0?$/, "");
const file = process.env.ROOT + "/app/lib/planner/budapest/budapestRoutedWalks.ts";
let ts = readFileSync(file, "utf8");
const added: string[] = [];
ids.forEach((a, i) => ids.forEach((b, k) => {
  if (i === k || (!newIds.has(a) && !newIds.has(b)) || j.distances[i][k] == null) return;
  const key = `${a}>${b}`;
  if (ts.includes(`"${key}":`)) return;
  added.push(`  "${key}": [${fmt(j.distances[i][k])}, ${climb(a, b)}],`);
}));
const eol = ts.includes("\r\n") ? "\r\n" : "\n";
const end = ts.lastIndexOf("};");
const existing = ts.slice(0, end).split(/\r?\n/).filter((l) => /^\s+"[^"]+>[^"]+":/.test(l));
const header = ts.slice(0, ts.indexOf(existing[0]));
const keyOf = (line: string) => line.trim().slice(1, line.trim().indexOf('":'));
const all = [...existing, ...added].sort((x, y) => (keyOf(x) < keyOf(y) ? -1 : keyOf(x) > keyOf(y) ? 1 : 0));
ts = header + all.join(eol) + eol + ts.slice(end);
writeFileSync(file, ts);
console.log(JSON.stringify({ points: ids.length, added: added.length, snapOver40m: snap.filter((s: any) => s.snapM > 40) }));
