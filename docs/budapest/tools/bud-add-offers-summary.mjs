// Summary of a bud-add-offers.mts output (2026-12-02, add-ranking ticket): per variant and trip-length group, how many days get an offer,
// how well the offered places match the trip's interests, the held-out places, and what the day looks like after the add.
// Usage: node docs/budapest/tools/bud-add-offers-summary.mjs <offers.json> [--sets]   (--sets: also days with an offer per interest set)
import { readFileSync } from "fs";
const [file, ...flags] = process.argv.slice(2);
const plans = JSON.parse(readFileSync(file, "utf8"));
const variants = Object.keys(plans[0].days[0].v);
const groups = [["1-4", 1, 4], ["5-7", 5, 7], ["8-10", 8, 10], ["all", 1, 99]];
const SHOPPING = new Set(["vaci-utca", "andrassy-avenue", "arena-mall", "gozsdu-udvar"]);
const HELD = ["buda-arboretum", "museum-of-ethnography"];
const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(0)}%` : "-");
const avg = (xs) => (xs.length ? (xs.reduce((s, x) => s + x, 0) / xs.length).toFixed(1) : "-");
const setOf = (id) => id.replace(/-\d+-\w+$/, "");

for (const [label, lo, hi] of groups) {
  const sel = plans.filter((p) => p.days.length >= lo && p.days.length <= hi);
  const nDays = sel.reduce((s, p) => s + p.days.length, 0);
  console.log(`\n=== ${label} days: ${sel.length} plans, ${nDays} days`);
  console.log(["variant", "days w/ offer", "offers/day", "offers", "match>=thr", "weak 3-4", "off <3", "days w/ off", "shop no-shop", "Arboretum d/p", "Ethnogr. d/p", "refused", "after: problem", "warned", "mid pos", "travel+", "end cost", "dark+", "list != cur", "emptied"].join(" | "));
  for (const v of variants) {
    let withOffer = 0, offers = 0, match = 0, weak = 0, off = 0, daysOff = 0, shopNoShop = 0, refused = 0, prob = 0, warned = 0, mid = 0, dark = 0, differ = 0, emptied = 0;
    const travel = [], endCost = [], held = Object.fromEntries(HELD.map((h) => [h, { d: 0, p: new Set() }]));
    for (const p of sel) for (const d of p.days) {
      const list = d.v[v];
      if (list.length) withOffer++;
      const curIds = d.v.cur.map((o) => o.id).join(",");
      if (list.map((o) => o.id).join(",") !== curIds) differ++;
      if (!list.length && d.v.cur.length) emptied++;
      let anyOff = false;
      for (const o of list) {
        offers++;
        if (o.rel >= p.threshold) match++; else if (o.rel >= 3) weak++; else { off++; anyOff = true; }
        if (SHOPPING.has(o.id) && !p.interests.includes("shopping") && o.rel < 3) shopNoShop++;
        if (held[o.id]) { held[o.id].d++; held[o.id].p.add(p.id); }
        if (!o.accepted) { refused++; continue; }
        if (o.problems) prob++;
        if (o.warned) warned++;
        if (!o.atEnd) mid++;
        if (o.lateDelta > 0) dark++;
        travel.push(o.travelDelta);
        endCost.push(o.endCost);
      }
      if (anyOff) daysOff++;
    }
    console.log([v, `${withOffer} (${pct(withOffer, nDays)})`, (offers / nDays).toFixed(2), offers, pct(match, offers), pct(weak, offers), pct(off, offers), daysOff, shopNoShop,
      `${held["buda-arboretum"].d}/${held["buda-arboretum"].p.size}`, `${held["museum-of-ethnography"].d}/${held["museum-of-ethnography"].p.size}`,
      refused, prob, warned, mid, avg(travel), avg(endCost), dark, v === "cur" ? "-" : differ, v === "cur" ? "-" : emptied].join(" | "));
  }
}

if (flags.includes("--sets")) {
  const sets = [...new Set(plans.map((p) => setOf(p.id)))];
  console.log(`\n=== days with at least one offer, per interest set (all lengths)`);
  console.log(["set", "days", ...variants].join(" | "));
  for (const s of sets) {
    const sel = plans.filter((p) => setOf(p.id) === s);
    const n = sel.reduce((a, p) => a + p.days.length, 0);
    console.log([s, n, ...variants.map((v) => { const k = sel.reduce((a, p) => a + p.days.filter((d) => d.v[v].length).length, 0); return `${k} (${pct(k, n)})`; })].join(" | "));
  }
}
