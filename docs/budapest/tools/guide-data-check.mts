/* eslint-disable -- review script (not shipped) */
// Budapest guide data check (2026-11-29, rewritten 2026-11-30 after the owner review). EXIT CODE 1 when any problem is found, 0 otherwise.
//
//   PLANNER = the very same objects as the planner's data (BUDAPEST_PLACES), same ids: the planner's lists come first, whole and in order;
//   GUIDE   = guide-only content, which must NOT exist in the planner (no planner id, no planner metadata).
//
// Checks:
//   - every visitable place (attractions, food, shopping, nightlife, experiences, hotels, casinos; planner and guide-only alike) has a unique
//     id and a unique normalised name -> a duplicate is a PROBLEM (exit 1). Section entries that point at a place (photo spots, free
//     items, stay areas, dishes) are not places and are not compared;
//   - a shared ADDRESS is only a REVIEW signal (two businesses can share a building): listed, never a failure;
//   - areas: the guide's areas are planner areas (the same object, or a copy whose only change is ADDED guide-only attraction ids) or
//     guide-only areas; every attraction's area exists and lists it; every guide-only place is on its area page (nearbyOverrides); no
//     planner area object was changed;
//   - photos: file present and full credit; photo spots stand on planner attractions; no beaches; baths are never planner data.
//
// Self-test (proves the exit code): INJECT=attraction-name | planner-name | shopping | id  adds a deliberate duplicate first.
// Usage: ROOT=<checkout> NODE_OPTIONS=--conditions=react-server npx tsx guide-data-check.mts ; echo $?
import { existsSync } from "fs";
import { pathToFileURL } from "url";
const R = process.env.ROOT!;
const imp = async (p: string) => (await import(pathToFileURL(R + p).href)) as any;
const G = await imp("/app/lib/budapest-guide.ts");
const g = G.budapestGuide;
const { BUDAPEST_PLACES } = await imp("/app/lib/planner/budapest/budapestPlaces.ts");
const { getBudapestPlannerMetadataById } = await imp("/app/lib/planner/budapest/budapestMetadata.ts");
const problems: string[] = [];
const review: string[] = [];
const rows: string[] = [];

// Deliberate duplicates for the self-test (on copies of the lists, never on the module data).
const lists0: Record<string, any[]> = {
  attractions: [...g.attractions], foodPlaces: [...g.foodPlaces], shoppingAreas: [...g.shoppingAreas], nightlifeVenues: [...g.nightlifeVenues],
  experiences: [...g.experiences], hotels: [...g.hotels], casinos: [...g.casinos],
};
const inject = process.env.INJECT;
const guideOnlyExtra: any[] = [];
if (inject) {
  const go = (x: any) => (guideOnlyExtra.push(x), x);
  if (inject === "attraction-name") lists0.attractions.push(go({ ...G.BUDAPEST_GUIDE_ATTRACTIONS[0], id: "inject-dupe-name" }));
  if (inject === "planner-name") lists0.foodPlaces.push(go({ ...G.BUDAPEST_GUIDE_FOOD_PLACES[0], id: "inject-planner-name", name: "Menza" }));
  if (inject === "shopping") { const ec = g.shoppingAreas.find((s: any) => s.id === "ecseri-flea-market"); lists0.shoppingAreas.push(go({ ...ec, id: "inject-ecseri-2" })); }
  if (inject === "id") lists0.nightlifeVenues.push(go({ ...g.nightlifeVenues[0], name: "Some Other Bar", address: "Elsewhere 1" }));
  console.log(`INJECT=${inject}: deliberate duplicate added`);
}

const allPlannerObjects = new Set<any>(Object.values(BUDAPEST_PLACES).flatMap((v: any) => (Array.isArray(v) ? v : [])));
const allPlannerIds = new Set<string>([...allPlannerObjects].map((x: any) => x.id).filter(Boolean));
const SAME_KIND: Record<string, any[]> = { attractions: BUDAPEST_PLACES.attractions, foodPlaces: BUDAPEST_PLACES.foodPlaces, shoppingAreas: BUDAPEST_PLACES.shoppingAreas, nightlifeVenues: BUDAPEST_PLACES.nightlifeVenues, experiences: BUDAPEST_PLACES.experiences };

// ── 1. planner lists first, same objects ──
for (const k of ["attractions", "foodPlaces", "shoppingAreas"]) { const p = SAME_KIND[k]; if (!p.every((x: any, i: number) => g[k][i] === x)) problems.push(`${k}: does not start with the planner's own list`); }
for (const e of BUDAPEST_PLACES.experiences) if (!g.experiences.includes(e)) problems.push(`experiences: planner ${e.id} missing`);
if (g.foodCategories !== BUDAPEST_PLACES.foodCategories) problems.push("foodCategories: not the planner's own list");

// ── 2. visitable places: ids, names (problems), addresses (review) ──
const norm = (s: string) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\(.*?\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const places: { list: string; x: any; planner: boolean }[] = [];
for (const [list, items] of Object.entries(lists0)) for (const x of items) places.push({ list, x, planner: allPlannerObjects.has(x) });
const byId = new Map<string, string>(), byName = new Map<string, string>(), byAddr = new Map<string, string>();
for (const { list, x, planner } of places) {
  const tag = `${list}:${x.id}`;
  if (!x.id) problems.push(`${list}: place without id (${x.name})`);
  if (byId.has(x.id)) problems.push(`duplicate id: ${tag} and ${byId.get(x.id)}`); else byId.set(x.id, tag);
  const n = norm(x.name);
  if (byName.has(n)) problems.push(`duplicate place name "${x.name}": ${tag} and ${byName.get(n)}`); else byName.set(n, tag);
  if (x.address) { const a = norm(x.address); if (byAddr.has(a)) review.push(`same address "${x.address}": ${tag} and ${byAddr.get(a)}`); else byAddr.set(a, tag); }
  if (!planner) {
    if (allPlannerIds.has(x.id) || getBudapestPlannerMetadataById(x.id)) problems.push(`guide-only ${tag} overlaps a planner id`);
    if (x.id && (SAME_KIND[list] ?? []).some((p: any) => p.id === x.id)) problems.push(`${tag} is a COPY of a planner place (must be the same object)`);
  }
  const img = x.image;
  if (img && img.startsWith("/")) {
    if (!existsSync(R + "/public" + img)) problems.push(`${tag}: missing image file ${img}`);
    if (!x.imageLicense || !x.imageAuthor || !x.imageSourceUrl) problems.push(`${tag}: image without full credit`);
  }
}
for (const [list, items] of Object.entries(lists0)) {
  const planner = items.filter((x) => allPlannerObjects.has(x)).length;
  rows.push(`${list.padEnd(15)} total ${String(items.length).padStart(3)} | planner (same object, same id) ${String(planner).padStart(3)} | guide-only ${String(items.length - planner).padStart(3)}`);
}

// ── 3. areas ──
const plannerAreaById = new Map<string, any>(BUDAPEST_PLACES.areas.map((a: any) => [a.id, a]));
const guideOnlyAttractionIds = new Set<string>(G.BUDAPEST_GUIDE_ATTRACTIONS.map((a: any) => a.id));
for (const a of g.areas) {
  const p = plannerAreaById.get(a.id);
  if (p && a !== p) {
    const keys = new Set([...Object.keys(a), ...Object.keys(p)]);
    const diff = [...keys].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(p[k]));
    const PHOTO_KEYS = ["image", "imageSource", "imageAuthor", "imageSourceUrl", "imageLicense", "imageLicenseUrl"];
    if (diff.some((k) => k !== "attractionIds" && k !== "nearbyOverrides" && !PHOTO_KEYS.includes(k))) problems.push(`area ${a.id}: copy differs from the planner area beyond attractionIds / nearbyOverrides / photo (${diff.join(",")})`);
    if (!p.attractionIds.every((id: string, i: number) => a.attractionIds[i] === id)) problems.push(`area ${a.id}: planner attraction ids not kept first and in order`);
    if (a.attractionIds.slice(p.attractionIds.length).some((id: string) => !guideOnlyAttractionIds.has(id))) problems.push(`area ${a.id}: adds an id that is not a guide-only attraction`);
  }
  if (!p && allPlannerIds.has(a.id)) problems.push(`guide-only area ${a.id} overlaps a planner id`);
  if (a.attractionIds.length === 0) problems.push(`area ${a.id} is empty`);
  if (a.image && (!existsSync(R + "/public" + a.image) || !a.imageLicense || !a.imageAuthor || !a.imageSourceUrl)) problems.push(`area ${a.id}: photo file or credit missing`);
  if (!a.image) problems.push(`area ${a.id}: no photo`);
  for (const id of a.nearbyOverrides ?? []) if (!g.attractions.some((x: any) => x.id === id)) problems.push(`area ${a.id}: nearby override ${id} is not an attraction`);
  // Every guide-only place of the area is shown on its page (first in the nearby list).
  for (const id of a.attractionIds) if (guideOnlyAttractionIds.has(id) && !(a.nearbyOverrides ?? []).includes(id)) problems.push(`area ${a.id}: guide-only ${id} not shown on the area page`);
}
for (const p of BUDAPEST_PLACES.areas) if (p.attractionIds.some((id: string) => guideOnlyAttractionIds.has(id))) problems.push(`planner area ${p.id} was changed (lists a guide-only attraction)`);
for (const at of g.attractions) {
  const area = g.areas.find((a: any) => a.id === at.areaId);
  const plannerArea = plannerAreaById.get(at.areaId);
  if (!area && !(plannerArea && plannerArea.attractionIds.length === 0 && allPlannerObjects.has(at))) problems.push(`attraction ${at.id}: area ${at.areaId} not shown`);
  if (area && !area.attractionIds.includes(at.id) && guideOnlyAttractionIds.has(at.id)) problems.push(`attraction ${at.id}: not listed in its area ${at.areaId}`);
}
const shownAreas = g.areas.map((a: any) => `${a.id}(${a.attractionIds.length})`).join(" ");
const leftOut = BUDAPEST_PLACES.areas.filter((p: any) => !g.areas.some((a: any) => a.id === p.id)).map((p: any) => p.id).join(", ") || "none";

// ── 4. other rules ──
for (const s of g.photoSpots) {
  const a = BUDAPEST_PLACES.attractions.find((x: any) => x.id === String(s.id).replace(/-photo$/, ""));
  if (!a) problems.push(`photoSpots: ${s.id} not on a planner attraction`); else if (a.image !== s.image) problems.push(`photoSpots: ${s.id} photo differs from the planner's`);
}
for (const d of [...g.stayAreas, ...g.mustTryDishes]) if (d.image && (!existsSync(R + "/public" + d.image) || !d.imageLicense || !d.imageAuthor)) problems.push(`${d.id ?? d.name}: photo file or credit missing`);
if (g.categories.some((c: any) => c.id === "beaches") || g.beaches.length) problems.push("beaches present");
if (allPlannerIds.has("rudas-baths")) problems.push("rudas-baths is planner data (baths stay guide-only)");

console.log(rows.join("\n"));
console.log(`areas shown: ${shownAreas}`);
console.log(`planner areas left out (no attraction at all): ${leftOut}`);
console.log(`hotels without a licensed photo (plain tile): ${g.hotels.filter((h: any) => !h.image).map((h: any) => h.id).join(", ") || "none"}`);
console.log(`REVIEW (not failures; shared address can be the same building): ${review.length}`); review.forEach((r) => console.log("  " + r));
console.log(`PROBLEMS: ${problems.length}`); problems.forEach((p) => console.log("  " + p));
process.exit(problems.length ? 1 : 0);
