/* eslint-disable */
import { pathToFileURL } from "url";
const R = process.env.ROOT + "/app/";
const { BUDAPEST_PLACES } = await import(pathToFileURL(R + "lib/planner/budapest/budapestPlaces.ts").href);
const { getBudapestPlannerMetadataById } = await import(pathToFileURL(R + "lib/planner/budapest/budapestMetadata.ts").href).catch(()=>({}));
const dates: string[] = []; for (let d = new Date(Date.UTC(2026,11,20)); d <= new Date(Date.UTC(2027,0,3)); d = new Date(+d+86400000)) dates.push(d.toISOString().slice(0,10));
const keyDates = ["2026-12-24","2026-12-25","2026-12-26","2026-12-31","2027-01-01"];
const rows: any[] = [];
for (const [list, arr] of Object.entries(BUDAPEST_PLACES)) {
  if (!Array.isArray(arr)) continue;
  for (const p of arr as any[]) {
    const h = p.hours; const meta = getBudapestPlannerMetadataById?.(p.id);
    const status = (iso: string) => {
      if (!h) return "noHours";
      const ex = (h.dateExceptions ?? []).filter((e: any) => e.from <= iso && iso <= e.to);
      if (ex.some((e: any) => e.note?.startsWith("PLANNING EXCLUSION"))) return "EXCL";
      if (ex.some((e: any) => e.closed)) return "closed";
      if (ex.some((e: any) => e.hours)) return "special:" + ex.find((e: any)=>e.hours).hours.map((r:any)=>r.open+"-"+r.close).join(",");
      if (h.type === "always" || h.type === "open") return "always";
      return "weekly(assumed)";
    };
    rows.push({ list, id: p.id, planner: !!meta, type: h?.type ?? "-", ...Object.fromEntries(keyDates.map(d => [d.slice(5), status(d)])) });
  }
}
const planner = process.env.FOOD ? rows.filter(r => r.list === "foodPlaces" || r.list==="experiences") : rows.filter(r => r.planner);
console.log("places in data:", rows.length, " in planner metadata:", planner.length);
const tally: Record<string, Record<string, number>> = {};
for (const r of planner) for (const d of keyDates.map(d=>d.slice(5))) { const s = String(r[d]).startsWith("special") ? "special" : r[d]; (tally[d] ??= {})[s] = ((tally[d] ??= {})[s] ?? 0) + 1; }
console.log(JSON.stringify(tally, null, 1));
for (const r of planner) console.log([r.list.padEnd(14), r.id.padEnd(34), r.type.padEnd(9), ...keyDates.map(d=>String(r[d.slice(5)]).padEnd(16))].join(" "));
