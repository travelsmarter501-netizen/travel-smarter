/* eslint-disable -- review script (not shipped): loose JSON typing on generated plan files is intended. Read-only. */
// 2026-12-03 (up to 10 days + check before payment): the product's own day judge (app/lib/planner/budapest/budapestPlanAcceptance.ts)
// over plan files written by bud-long.mts ({ id: "<set>-<len>-<date case>", c: input, plan }). Per set and length: plans accepted,
// days failing, and the failure reasons; --list prints every failing day with its visits, activity minutes and transfers.
// Usage: ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-accept.mts <plans.json> [--list] [--json out.json]
import { readFileSync, writeFileSync } from "fs";
import { pathToFileURL } from "url";
const A: any = await import(pathToFileURL(process.env.ROOT + "/app/lib/planner/budapest/budapestPlanAcceptance.ts").href);
const args = process.argv.slice(2);
const plans: any[] = JSON.parse(readFileSync(args[0], "utf8"));
const list = args.includes("--list");
const jsonAt = args.indexOf("--json");
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
type Cell = { plans: number; ok: number; days: number; failDays: number; reasons: Record<string, number> };
const cells = new Map<string, Cell>();
const lines: string[] = [];
const verdicts: any[] = [];
for (const p of plans) {
  const parts = p.id.split("-");
  const key = `${parts[0]}|${parts[1]}`;
  const c = cells.get(key) ?? { plans: 0, ok: 0, days: 0, failDays: 0, reasons: {} };
  const v = A.judgeBudapestPlan(p.plan, { interests: p.c.interests ?? [], surpriseMe: !!p.c.surpriseMe });
  verdicts.push({ id: p.id, ok: v.ok, notices: v.notices, days: v.days.map((d: any) => ({ n: d.dayNumber, date: d.date, pass: d.pass, failures: d.failures, detail: d.detail })) });
  c.plans++; if (v.ok) c.ok++;
  for (const d of v.days) {
    c.days++;
    if (!d.pass) { c.failDays++; for (const f of d.failures) c.reasons[f] = (c.reasons[f] ?? 0) + 1; }
    if (list && !d.pass) {
      const day = p.plan.days.find((x: any) => x.dayNumber === d.dayNumber);
      const visits = (day.timeline?.stops ?? []).map((s: any) => `${hm(s.startMinutes)}-${hm(s.endMinutes)} ${s.placeId}`).join(" · ");
      const lunch = (day.timeline?.meals ?? []).filter((m: any) => !m.optional).map((m: any) => `${m.mealType} ${m.placeId} ${hm(m.startMinutes)}`).join(", ");
      lines.push(`${p.id} day ${d.dayNumber}${d.date ? ` ${d.date}` : ""}: ${d.detail.join(" | ")}\n    ${visits || "no visit"}; ${lunch || "no meal"}; activity ${d.activityMinutes} min, transfers ${d.travelMinutes} min`);
    }
  }
  cells.set(key, c);
}
const sets = [...new Set(plans.map((p) => p.id.split("-")[0]))];
const lengths = [...new Set(plans.map((p) => Number(p.id.split("-")[1])))].sort((a, b) => a - b);
const out = ["Plans accepted / plans (failing days / days) by interest set and length.", "", `| set | ${lengths.join(" | ")} |`, `|---|${lengths.map(() => "---").join("|")}|`];
for (const s of sets) out.push(`| ${s} | ${lengths.map((n) => { const c = cells.get(`${s}|${n}`); return c ? `${c.ok}/${c.plans} (${c.failDays}/${c.days})` : "–"; }).join(" | ")} |`);
const reasons: Record<string, number> = {};
for (const c of cells.values()) for (const [k, n] of Object.entries(c.reasons)) reasons[k] = (reasons[k] ?? 0) + n;
out.push("", `Failure reasons (days): ${Object.entries(reasons).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", ") || "none"}`);
console.log(out.join("\n"));
if (list) console.log("\n" + lines.join("\n"));
if (jsonAt >= 0) writeFileSync(args[jsonAt + 1], JSON.stringify(verdicts));
