import type { DayGeographyRepairContext } from "./cityPlannerModule";
import type { ClusterCompatibilityMap, GeneratedPlannerPlan, OptionalPlaceReason, PlannerDay } from "./plannerDayBuilder";
import type { PlannerPlaceMetadata } from "./plannerTypes";
import type { PlannerRouteLeg } from "./plannerTransportTypes";

/**
 * Day balance (cities that opt in; PROPOSAL, owner review). Every day is judged by its load = visit minutes + travel minutes
 * (a long visit weighs as much as several short stops). Then:
 *  1. a crowded day (load above `heavyMinutes`) first turns its lowest-priority, non-flagship place that has a free outside
 *     (`outsideMinutes`) into an outside-only stop (short visit, outside access hours);
 *  2. a day that is still crowded gives its lowest-priority, non-flagship stop to the lightest day that lies in the same or a
 *     closely linked area, is open for it that day (dated plans) and stays under the limit after the move;
 *  3. when no day can take it, its lowest-priority, non-flagship stop becomes an optional suggestion of that day;
 *  4. a light day (load below `lightMinutes`) gets one unused place of its own or a closely linked area (highest planner
 *     priority, never one gated behind an interest), when one is open that day.
 * Stops are inserted where they add the least travel; route legs are rebuilt. Nothing else changes.
 *
 * Cities that give `tryInDay` (Prague since 2026-11-13): "crowded" and "has room" are decided on the day's REAL schedule (the
 * same clock the customer sees: walks, lunch, margins, rounding, opening hours, last entry) instead of `heavyMinutes`. A stop
 * that leaves a day because a place cannot fit its hours is the place that does not fit, and its reason is kept
 * (`optionalReasons`: "closing"); a stop that leaves because the day runs too long keeps the reason "full".
 */
/** The owner's minimum (2026-11-22): 4 visits a day, 3 when the day holds a visit of 2 hours or more; added places within 25 minutes of the day's stops. */
export const OWNER_MIN_VISITS = { count: 4, longCount: 3, longVisitMinutes: 120, maxAddMinutes: 25, thinDayMaxAddMinutes: 45, maxStops: 6 } as const;

export type DayFit = { ok: true } | { ok: false; reason: "closing" | "late"; placeId?: string };
export type DayBalanceOptions = {
  compatibility: ClusterCompatibilityMap;
  connectors?: Record<string, readonly string[]>;
  metadataById: (placeId: string) => PlannerPlaceMetadata | undefined;
  travelMinutes: (fromPlaceId: string, toPlaceId: string) => number | null;
  protectedPlaceIds: ReadonlySet<string>;
  gatedPlaceIds: ReadonlySet<string>;
  /**
   * Optional (Prague, 2026-11-24): groups of places that are one kind of visit (two gardens of the same hillside). A place of a group is
   * never ADDED by this balance (light days, minimum visits) while another member is already in the trip, as a stop or an optional
   * place. The day builder already keeps one per trip (its similarity groups); without this, the balance could add the second one.
   */
  exclusiveGroups?: readonly (readonly string[])[];
  /** Minutes of the outside-only visit of a place, or undefined when the place has no useful free outside. */
  outsideMinutes?: (placeId: string) => number | undefined;
  heavyMinutes: number;
  /**
   * Optional: whether the day's real schedule holds these stops (in this order, `outside` = outside-only visits). When given,
   * it replaces `heavyMinutes` everywhere a day is judged crowded or a stop is checked to fit.
   */
  tryInDay?: (ids: readonly string[], dayNumber: number, outside: ReadonlySet<string>) => DayFit;
  lightMinutes: number;
  minPriorityToAdd: number;
  /** Optional: a place this strongly matching the request's interests (placeRelevance >= this) is never cut to an outside stop. */
  keepInsideRelevance?: number;
  /**
   * Optional (Prague, 2026-11-25): in step 6b, an outside-only stop matching the request at least this much (placeRelevance) that can
   * neither become a full visit on its day nor move as one, becomes a full visit by making room: ONE weaker stop of its day (lower
   * relevance, not protected) moves to another open, linked day that has room for it, when the day then holds the full visit on its
   * real schedule and keeps the owner's minimum visits. It runs after the light days were filled (steps 4-5), so it never takes a
   * light day's slot from a place it would otherwise get. (10-day diagnosis: the culture trip's National Museum stayed 15 minutes
   * outside while Wenceslas Square could go to a linked day with room.)
   */
  makeRoomRelevance?: number;
  /**
   * Optional: regroup the trip after balancing (see step 6 for the cost and the limits).
   */
  regroup?: { splitPenalty: number; lightWeight: number; emptyPenalty: number; comfortStops: number; crowdPenalty: number; maxStops: number; hopPenalty: number; restoreBonus: number };
  /**
   * Optional: a light day may also take ONE short, free place of an area it already visits (a walk-by: a park, a wall, an
   * island) that matches the request at least `minRelevance`, even below the normal threshold for added places.
   */
  walkByStop?: { isFreeShort: (placeId: string) => boolean; minRelevance: number };
  /**
   * Optional: a request goal (DayBuilderConfig.secondaryCoverageGoals, e.g. shopping) that is still short after balancing gets its
   * nearest candidate as a SUGGESTION of the day it is closest to, when it is within `maxMinutes` of one of that day's stops (see step 8).
   */
  unmetGoalSuggestions?: { maxMinutes: number };
  /**
   * Optional (owner, 2026-11-22): every day has at least `count` visits, `longCount` when it holds a visit of `longVisitMinutes` or
   * more; added places lie within `maxAddMinutes` of a stop of the day; a day never goes above `maxStops` (see step 6f).
   */
  minVisits?: { count: number; longCount: number; longVisitMinutes: number; maxAddMinutes: number; /** A day of 1-2 visits may reach this far (a second area one ride away) and take a lesser-known place (priority 4+). */ thinDayMaxAddMinutes?: number; maxStops: number; /** Without tryInDay: the day's visits + travel (+ meals) may not exceed this. */ maxDayMinutes?: number; /** Opt-in (Budapest 2026-12-01): add only places matching the request (isPlaceRelevant), never a well-known place outside it. */ onlyRelevant?: boolean; /** Opt-in (Budapest 2026-12-01): an added / moved place lies in an area of the day or a linked one (strong / medium; a thin day also weak). */ linkedOnly?: boolean; /** Opt-in (Budapest 2026-12-01): a day with this many visit minutes is not short. */ enoughMinutes?: number; /** Opt-in (Budapest 2026-12-01): never take a stop from another day to reach the minimum. */ noMoves?: boolean };
  /** Optional: ideas for a light day's free time (see step 7), with the lowest interest match they need. */
  freeTimeIdeas?: { minRelevance: number; /** Also a free, short place (walkByStop.isFreeShort) matching at least `nearFree.minRelevance` within `nearFree.maxMinutes` of a stop of the day, whatever its area. */ nearFree?: { minRelevance: number; maxMinutes: number } };
};

type WorkDay = { dayNumber: number; ids: string[]; scores: Map<string, number>; outside: Set<string>; optional: string[]; reasons?: Record<string, OptionalPlaceReason> };

export function balanceCityDays(context: DayGeographyRepairContext, options: DayBalanceOptions): { plan: GeneratedPlannerPlan; legsByDay: PlannerRouteLeg[][] } {
  const { plan, legsByDay, config, isPlaceEligibleForDay } = context;
  if (!config.buildPlanRouteLegs || plan.days.length === 0) return { plan, legsByDay };
  const meta = options.metadataById;
  const clusterOf = (id: string) => meta(id)?.cluster ?? "";
  const areasOf = (id: string): readonly string[] => options.connectors?.[id] ?? [clusterOf(id)];
  const close = (x: string, y: string) => x === y || options.compatibility[x]?.[y] === "strong" || options.compatibility[x]?.[y] === "medium";
  const linked = (a: string, b: string) => areasOf(a).some((x) => areasOf(b).some((y) => close(x, y)));
  const travel = (ids: readonly string[]) => ids.slice(0, -1).reduce((sum, id, i) => sum + (options.travelMinutes(id, ids[i + 1]) ?? 30), 0);
  const visit = (id: string, outside: ReadonlySet<string>) => (outside.has(id) ? options.outsideMinutes?.(id) : undefined) ?? meta(id)?.visitDurationMinutes ?? 0;
  const load = (ids: readonly string[], outside: ReadonlySet<string>) => ids.reduce((sum, id) => sum + visit(id, outside), 0) + travel(ids);
  const dayLoad = (d: WorkDay) => load(d.ids, d.outside);
  // A crowded day is judged with the scheduled lunch inside it (food plans); a light day by its sightseeing only.
  const mealMinutes = config.dayBuilderConfig.mealMinutesPerDay ?? 0;
  const heavyLoad = (ids: readonly string[], outside: ReadonlySet<string>) => load(ids, outside) + (ids.length > 1 ? mealMinutes : 0);
  const dayHeavyLoad = (d: WorkDay) => heavyLoad(d.ids, d.outside);
  // The real schedule when the city gives one (memoised: the same day is tried many times), else the minutes limit.
  const fitCache = new Map<string, DayFit>();
  const fitOf = (ids: readonly string[], outside: ReadonlySet<string>, dayNumber: number): DayFit => {
    if (!options.tryInDay) return heavyLoad(ids, outside) <= options.heavyMinutes ? { ok: true } : { ok: false, reason: "late" };
    if (ids.length === 0) return { ok: true };
    const key = `${dayNumber}|${ids.join(",")}|${[...outside].sort().join(",")}`;
    let fit = fitCache.get(key);
    if (!fit) { fit = options.tryInDay(ids, dayNumber, outside); fitCache.set(key, fit); }
    return fit;
  };
  const fits = (ids: readonly string[], outside: ReadonlySet<string>, dayNumber: number) => fitOf(ids, outside, dayNumber).ok;
  const dayFits = (d: WorkDay) => fits(d.ids, d.outside, d.dayNumber);
  const eligible = (id: string, dayNumber: number) => isPlaceEligibleForDay?.(id, dayNumber) ?? true;
  const priority = (id: string) => meta(id)?.priority ?? 0;
  const relevance = config.dayBuilderConfig.placeRelevance;
  const relevant = config.dayBuilderConfig.isPlaceRelevant;
  const wantedInside = (id: string) => !!relevance && options.keepInsideRelevance !== undefined && relevance(id) >= options.keepInsideRelevance;
  const insertCheapest = (ids: readonly string[], id: string): string[] => {
    let best: string[] = [...ids, id];
    let bestTravel = travel(best);
    for (let i = 0; i < ids.length; i++) {
      const trial = [...ids.slice(0, i), id, ...ids.slice(i)];
      const t = travel(trial);
      if (t < bestTravel) { best = trial; bestTravel = t; }
    }
    return best;
  };

  const days: WorkDay[] = plan.days.map((d) => ({
    dayNumber: d.dayNumber,
    ids: d.stops.map((s) => s.placeId),
    scores: new Map(d.stops.map((s) => [s.placeId, s.score])),
    outside: new Set(d.stops.filter((s) => s.visitMode === "outside").map((s) => s.placeId)),
    optional: [...(d.optionalPlaceIds ?? [])],
    ...(d.optionalReasons ? { reasons: { ...d.optionalReasons } } : {}),
  }));
  let changed = false;

  // With the real schedule (tryInDay) a day that cannot be improved (every stop protected, nothing movable) is set aside and the other
  // days still get balanced; before, the first such day ended the whole step and left every later unfit day as it was (2026-11-13: four
  // days of one sample ended at 20:15 for that reason). Each round changes something or sets a day aside, so the budget is the number of
  // possible changes. Without tryInDay the step is unchanged.
  const setAside = new Set<number>();
  const maxRounds = options.tryInDay ? plan.days.length * 3 + plan.days.reduce((n, d) => n + d.stops.length, 0) : plan.days.length * 3;
  for (let round = 0; round < maxRounds; round++) {
    const heavy = [...days].filter((d) => d.ids.length > 1 && !setAside.has(d.dayNumber) && !dayFits(d)).sort((a, b) => dayHeavyLoad(b) - dayHeavyLoad(a))[0];
    if (!heavy) break;
    // 1. An outside-only stop first: the place stays in the plan, only shorter.
    const heavyFit = fitOf(heavy.ids, heavy.outside, heavy.dayNumber);
    const closingId = !heavyFit.ok && heavyFit.reason === "closing" ? heavyFit.placeId : undefined;
    const toOutside = closingId ? undefined : heavy.ids
      .filter((id) => !options.protectedPlaceIds.has(id) && !wantedInside(id) && !heavy.outside.has(id) && (options.outsideMinutes?.(id) ?? 0) > 0 && (options.outsideMinutes?.(id) ?? 0) < (meta(id)?.visitDurationMinutes ?? 0))
      .sort((a, b) => priority(a) - priority(b) || (meta(b)?.visitDurationMinutes ?? 0) - (meta(a)?.visitDurationMinutes ?? 0))[0];
    if (toOutside) {
      heavy.outside.add(toOutside);
      changed = true;
      continue;
    }
    // 2. Move a stop to a lighter, close day.
    const movable = heavy.ids
      .filter((id) => !options.protectedPlaceIds.has(id) && !heavy.outside.has(id))
      .sort((a, b) => priority(a) - priority(b) || (meta(b)?.visitDurationMinutes ?? 0) - (meta(a)?.visitDurationMinutes ?? 0))
      // The place that does not fit its own hours goes first (it is the real cause), when it may move at all.
      .sort((a, b) => Number(b === closingId) - Number(a === closingId));
    let moved = false;
    for (const id of movable) {
      const targets = days.filter((d) => d !== heavy && d.ids.length > 0 && eligible(id, d.dayNumber) && d.ids.some((x) => linked(x, id))).sort((a, b) => dayLoad(a) - dayLoad(b));
      for (const target of targets) {
        const next = insertCheapest(target.ids, id);
        const nextLoad = heavyLoad(next, target.outside);
        if (!fits(next, target.outside, target.dayNumber) || nextLoad >= dayHeavyLoad(heavy)) continue;
        target.ids = next;
        target.scores.set(id, heavy.scores.get(id) ?? 0);
        heavy.ids = heavy.ids.filter((x) => x !== id);
        moved = changed = true;
        break;
      }
      if (moved) break;
    }
    if (moved) continue;
    // 3. Nowhere to move it: the lowest-priority stop becomes an optional suggestion of the same day.
    // With the real schedule, a day of 2-3 stops may also give one up (a closing place, or a day that really runs too long).
    const toOptional = heavy.ids.length > (options.tryInDay ? 1 : 3) ? movable[0] : undefined;
    if (!toOptional) {
      if (!options.tryInDay) break;
      setAside.add(heavy.dayNumber);
      continue;
    }
    heavy.ids = heavy.ids.filter((x) => x !== toOptional);
    heavy.optional.push(toOptional);
    if (options.tryInDay) heavy.reasons = { ...heavy.reasons, [toOptional]: toOptional === closingId ? "closing" : "full" };
    changed = true;
  }

  // 4. Light days (only when there is more than one day) get one more nearby place: a place that matches the request, or
  //    (cities with walkByStop) one short free place of an area the day already visits.
  const addNearbyToLightDays = () => {
    const used = new Set(days.flatMap((d) => [...d.ids, ...d.optional]));
    const siblingInTrip = (id: string) => !!options.exclusiveGroups?.some((group) => group.includes(id) && group.some((other) => other !== id && used.has(other)));
    for (const day of plan.days.length > 1 ? days : []) {
      if (day.ids.length === 0 || dayLoad(day) >= options.lightMinutes) continue;
      const dayAreas = new Set(day.ids.flatMap((x) => [...areasOf(x)]));
      const nextDoor = (cluster: string) => dayAreas.has(cluster) || [...dayAreas].some((a) => options.compatibility[a]?.[cluster] === "strong");
      const walkBy = (id: string) => !!options.walkByStop && options.walkByStop.isFreeShort(id) && nextDoor(clusterOf(id)) && (relevance?.(id) ?? 0) >= options.walkByStop.minRelevance;
      const strongMatch = (id: string) => (relevance?.(id) ?? 0) >= 7;
      const candidates = config.plannerMetadata
        .filter((m) => !used.has(m.placeId) && !options.gatedPlaceIds.has(m.placeId) && !siblingInTrip(m.placeId) && eligible(m.placeId, day.dayNumber) && day.ids.some((x) => linked(x, m.placeId)))
        .filter((m) => ((m.priority >= options.minPriorityToAdd || strongMatch(m.placeId)) && (!relevant || relevant(m.placeId))) || walkBy(m.placeId))
        .sort((a, b) => Number(!!relevant?.(b.placeId)) - Number(!!relevant?.(a.placeId)) || b.priority - a.priority || a.placeId.localeCompare(b.placeId));
      for (const c of candidates) {
        const next = insertCheapest(day.ids, c.placeId);
        if (!fits(next, day.outside, day.dayNumber)) continue;
        day.ids = next;
        day.scores.set(c.placeId, 0);
        used.add(c.placeId);
        changed = true;
        break;
      }
    }
  };
  addNearbyToLightDays();

  // 5. A light day that is still light takes, from another day, an optional suggestion or a movable stop (that day keeping
  //    more than 3 stops and not becoming light itself) of a closely linked area, choosing the move that evens the two days
  //    most. Places only move between days; nothing new is added.
  for (const day of plan.days.length > 1 ? days : []) {
    if (day.ids.length === 0 || dayLoad(day) >= options.lightMinutes) continue;
    type Move = { from: WorkDay; id: string; asOptional: boolean; score: number };
    let best: Move | null = null;
    for (const from of days) {
      if (from === day) continue;
      const pool: { id: string; asOptional: boolean }[] = [
        ...from.optional.map((id) => ({ id, asOptional: true })),
        ...(from.ids.length > 3 ? from.ids.filter((id) => !options.protectedPlaceIds.has(id)).map((id) => ({ id, asOptional: false })) : []),
      ];
      for (const { id, asOptional } of pool) {
        // A one-stop day may also reach a weakly linked area (one short ride), so it does not stay a single 90-minute visit.
        const reachable = (x: string) => linked(x, id) || (day.ids.length === 1 && areasOf(x).some((a) => areasOf(id).some((b) => options.compatibility[a]?.[b] === "weak")));
        if (!eligible(id, day.dayNumber) || !day.ids.some(reachable) || (relevant && !relevant(id))) continue;
        const next = insertCheapest(day.ids, id);
        if (!fits(next, day.outside, day.dayNumber)) continue;
        const rest = from.ids.filter((x) => x !== id);
        if (!asOptional && load(rest, from.outside) < options.lightMinutes) continue;
        const score = Math.abs(load(next, day.outside) - (asOptional ? dayLoad(from) : load(rest, from.outside)));
        if (!best || score < best.score) best = { from, id, asOptional, score };
      }
    }
    if (!best) continue;
    day.ids = insertCheapest(day.ids, best.id);
    day.scores.set(best.id, best.from.scores.get(best.id) ?? 0);
    if (best.asOptional) { best.from.optional = best.from.optional.filter((x) => x !== best!.id); if (best.from.reasons) delete best.from.reasons[best.id]; }
    else best.from.ids = best.from.ids.filter((x) => x !== best!.id);
    if (best.from.outside.delete(best.id)) day.outside.add(best.id);
    changed = true;
  }

  // 6. Regroup (cities that opt in). Local search over: one stop moved to another day, two stops swapped, a whole area moved,
  //    an optional place brought back. A move is taken when it lowers the trip cost:
  //        travel inside each day
  //      + lightWeight x (minutes a day is short of lightMinutes, in half hours) squared   -> light days are filled first
  //      + emptyPenalty per day without stops, crowdPenalty per stop above comfortStops
  //      + hopPenalty per walk between two areas that are not neighbours
  //      + splitPenalty for every extra day an area is spread over          -> an area stays on one day unless a day needs it
  //      - restoreBonus per stop in the plan.
  //    A normal day is never taken apart only because another day is a little shorter. Limits: a move never takes a day above
  //    heavyMinutes (meals counted), maxStops stops or 3 areas, never empties a day, a place only moves to a day it is open on,
  //    and every stop that arrives must be next to (same or neighbouring area) a stop that stays on that day. A day without
  //    stops may receive any open place.
  const rg = options.regroup;
  const touched = new Set<number>();
  const areaCount = (ids: readonly string[]) => new Set(ids.map(clusterOf)).size;
  const canJoin = (w: WorkDay, id: string) => w.ids.length === 0 || w.ids.some((x) => linked(x, id));
  if (rg && days.length > 1) {
    const tripCost = (ws: WorkDay[]): number => {
      let cost = 0;
      const daysOfArea = new Map<string, Set<number>>();
      ws.forEach((w, i) => {
        const short = Math.max(0, options.lightMinutes - load(w.ids, w.outside));
        cost += travel(w.ids) + rg.lightWeight * (short / 30) ** 2;
        cost += rg.hopPenalty * w.ids.slice(0, -1).filter((id, k) => !linked(id, w.ids[k + 1])).length;
        if (w.ids.length === 0) cost += rg.emptyPenalty;
        if (w.ids.length > rg.comfortStops) cost += rg.crowdPenalty * (w.ids.length - rg.comfortStops);
        for (const id of w.ids) for (const area of areasOf(id)) (daysOfArea.get(area) ?? daysOfArea.set(area, new Set()).get(area)!).add(i);
      });
      for (const set of daysOfArea.values()) cost += rg.splitPenalty * Math.max(0, set.size - 1);
      return cost - rg.restoreBonus * ws.reduce((n, w) => n + w.ids.length, 0);
    };
    // The cheap counts first, the day-fit (a search of the day's orders with tryInDay) last: same result, far fewer searches.
    const fitsMove = (was: WorkDay, now: WorkDay) =>
      now.ids.length <= Math.max(rg.maxStops, was.ids.length) &&
      areaCount(now.ids) <= Math.max(3, areaCount(was.ids)) &&
      (options.tryInDay ? fits(now.ids, now.outside, now.dayNumber) || (!dayFits(was) && heavyLoad(now.ids, now.outside) <= dayHeavyLoad(was)) : heavyLoad(now.ids, now.outside) <= Math.max(options.heavyMinutes, dayHeavyLoad(was)));
    const without = (w: WorkDay, gone: readonly string[]): WorkDay => ({ ...w, ids: w.ids.filter((x) => !gone.includes(x)), outside: new Set([...w.outside].filter((x) => !gone.includes(x))) });
    const withStops = (w: WorkDay, added: readonly string[], from: WorkDay): WorkDay => {
      let ids = [...w.ids];
      for (const id of added) ids = insertCheapest(ids, id);
      return { ...w, ids, outside: new Set([...w.outside, ...added.filter((x) => from.outside.has(x))]), scores: new Map([...w.scores, ...added.map((x) => [x, from.scores.get(x) ?? 0] as [string, number])]) };
    };
    for (let iteration = 0; iteration < 80; iteration++) {
      const base = tripCost(days);
      let best: { cost: number; next: [number, WorkDay][] } | null = null;
      const consider = (next: [number, WorkDay][]) => {
        const trial = days.map((w, k) => next.find(([i]) => i === k)?.[1] ?? w);
        const c = tripCost(trial);
        if (c < base - 1 && (!best || c < best.cost)) best = { cost: c, next };
      };
      for (let ai = 0; ai < days.length; ai++) {
        const a = days[ai];
        for (let bi = 0; bi < days.length; bi++) {
          if (ai === bi) continue;
          const b = days[bi];
          // One stop a -> b.
          if (a.ids.length > 1) {
            for (const id of a.ids) {
              if (!eligible(id, b.dayNumber) || !canJoin(b, id)) continue;
              const tb = withStops(b, [id], a);
              if (fitsMove(b, tb)) consider([[ai, without(a, [id])], [bi, tb]]);
            }
          }
          // Two stops swapped.
          if (bi > ai) {
            for (const x of a.ids) for (const y of b.ids) {
              if (!eligible(x, b.dayNumber) || !eligible(y, a.dayNumber)) continue;
              if (!canJoin(without(a, [x]), y) || !canJoin(without(b, [y]), x)) continue;
              const ta = withStops(without(a, [x]), [y], b);
              const tb = withStops(without(b, [y]), [x], a);
              if (fitsMove(a, ta) && fitsMove(b, tb)) consider([[ai, ta], [bi, tb]]);
            }
          }
          // A whole area a -> b.
          for (const area of new Set(a.ids.map(clusterOf))) {
            const group = a.ids.filter((x) => clusterOf(x) === area);
            if (group.length < 2 || group.length >= a.ids.length || !group.every((x) => eligible(x, b.dayNumber))) continue;
            if (b.ids.length > 0 && !b.ids.some((x) => group.some((g) => linked(x, g)))) continue;
            const tb = withStops(b, group, a);
            if (fitsMove(b, tb)) consider([[ai, without(a, group)], [bi, tb]]);
          }
        }
        // The stops of one area of a spread over several other days, each to the lightest day next to it that has room
        // (when no single day can take the whole area).
        for (const area of new Set(a.ids.map(clusterOf))) {
          const group = a.ids.filter((x) => clusterOf(x) === area);
          if (group.length < 2 || group.length >= a.ids.length) continue;
          const moved = new Map<number, WorkDay>();
          let placedAll = true;
          for (const id of group) {
            let target: { i: number; w: WorkDay; minutes: number } | null = null;
            for (let bi = 0; bi < days.length; bi++) {
              if (bi === ai) continue;
              const b = moved.get(bi) ?? days[bi];
              if (b.ids.length === 0 || !eligible(id, b.dayNumber) || !canJoin(b, id)) continue;
              const tb = withStops(b, [id], a);
              if (!fitsMove(days[bi], tb)) continue;
              const minutes = load(tb.ids, tb.outside);
              if (!target || minutes < target.minutes) target = { i: bi, w: tb, minutes };
            }
            if (!target) {
              placedAll = false;
              break;
            }
            moved.set(target.i, target.w);
          }
          if (placedAll && moved.size > 1) consider([[ai, without(a, group)], ...moved.entries()]);
        }
        // An optional place of any day brought back into a (linked, open, matching, and the day has room).
        for (let fi = 0; fi < days.length; fi++) {
          for (const id of days[fi].optional) {
            if (!eligible(id, a.dayNumber) || !canJoin(a, id) || (relevant && !relevant(id))) continue;
            const ta: WorkDay = { ...a, ids: insertCheapest(a.ids, id), scores: new Map([...a.scores, [id, 0] as [string, number]]) };
            if (!fits(ta.ids, ta.outside, ta.dayNumber) || ta.ids.length > rg.maxStops || areaCount(ta.ids) > Math.max(3, areaCount(a.ids))) continue;
            const dropReason = (w: WorkDay) => (w.reasons && id in w.reasons ? { reasons: Object.fromEntries(Object.entries(w.reasons).filter(([k]) => k !== id)) } : {});
            if (fi === ai) consider([[ai, { ...ta, optional: a.optional.filter((v) => v !== id), ...dropReason(a) }]]);
            else consider([[ai, ta], [fi, { ...days[fi], optional: days[fi].optional.filter((v) => v !== id), ...dropReason(days[fi]) }]]);
          }
        }
      }
      if (!best) break;
      for (const [i, w] of (best as { next: [number, WorkDay][] }).next) {
        days[i] = w;
        touched.add(w.dayNumber);
      }
      changed = true;
    }

    // 6b+ (makeRoomRelevance): one weaker stop of the day moves to another open, linked day with room, so that `id` becomes a full visit.
    const makeRoom = (di: number, id: string, inside: Set<string>) => {
      const day = days[di];
      const own = relevance?.(id) ?? 0;
      const minimum = (ids: readonly string[], outside: ReadonlySet<string>) => {
        const mv = options.minVisits;
        if (!mv) return 0;
        return ids.some((x) => !outside.has(x) && visit(x, outside) >= mv.longVisitMinutes) ? mv.longCount : mv.count;
      };
      let best: { x: string; ti: number; ids: string[]; rel: number; added: number } | null = null;
      for (const x of day.ids) {
        if (x === id || options.protectedPlaceIds.has(x) || day.outside.has(x) || (relevance?.(x) ?? 0) >= own) continue;
        const rest = day.ids.filter((y) => y !== x);
        if (rest.length < minimum(rest, inside) || !fits(rest, inside, day.dayNumber)) continue;
        for (let ti = 0; ti < days.length; ti++) {
          const d = days[ti];
          if (ti === di || d.ids.length === 0 || !eligible(x, d.dayNumber) || !canJoin(d, x)) continue;
          const ids = insertCheapest(d.ids, x);
          if (ids.length > rg.maxStops || areaCount(ids) > Math.max(3, areaCount(d.ids)) || !fits(ids, d.outside, d.dayNumber)) continue;
          const rel = relevance?.(x) ?? 0, added = travel(ids) - travel(d.ids);
          if (!best || rel < best.rel || (rel === best.rel && added < best.added)) best = { x, ti, ids, rel, added };
        }
      }
      if (!best) return false;
      const b = best;
      const target = days[b.ti];
      days[b.ti] = { ...target, ids: b.ids, scores: new Map([...target.scores, [b.x, day.scores.get(b.x) ?? 0] as [string, number]]) };
      days[di] = { ...day, ids: day.ids.filter((y) => y !== b.x), outside: inside };
      touched.add(day.dayNumber);
      touched.add(target.dayNumber);
      changed = true;
      return true;
    };
    // 6b. An outside-only stop becomes a full visit again when its day has room for it (meals counted); a strong match
    //     (relevance 7+) may instead move, as a full visit, to another open, linked day that has room.
    for (let di = 0; di < days.length; di++) {
      for (const id of [...days[di].outside].sort((x, y) => (relevance?.(y) ?? 0) - (relevance?.(x) ?? 0))) {
        const day = days[di];
        const inside = new Set([...day.outside].filter((x) => x !== id));
        if (fits(day.ids, inside, day.dayNumber)) {
          days[di] = { ...day, outside: inside };
          touched.add(day.dayNumber);
          changed = true;
          continue;
        }
        if (day.ids.length < 2 || (relevance?.(id) ?? 0) < 7) continue;
        const target = days
          .map((d, i) => ({ d, i, ids: insertCheapest(d.ids, id) }))
          .filter(({ d, i, ids }) => i !== di && eligible(id, d.dayNumber) && canJoin(d, id) && ids.length <= rg.maxStops && fits(ids, d.outside, d.dayNumber) && areaCount(ids) <= Math.max(3, areaCount(d.ids)))
          .sort((x, y) => dayLoad(x.d) - dayLoad(y.d))[0];
        if (!target) {
          if (options.makeRoomRelevance !== undefined && (relevance?.(id) ?? 0) >= options.makeRoomRelevance) makeRoom(di, id, inside);
          continue;
        }
        days[target.i] = { ...target.d, ids: target.ids, scores: new Map([...target.d.scores, [id, day.scores.get(id) ?? 0] as [string, number]]) };
        days[di] = { ...day, ids: day.ids.filter((x) => x !== id), outside: inside };
        touched.add(day.dayNumber);
        touched.add(target.d.dayNumber);
        changed = true;
      }
    }

    // 6c. Light days once more (a walk-by or a matching place), now that the days are regrouped.
    const countsBefore = days.map((d) => d.ids.length);
    addNearbyToLightDays();
    days.forEach((d, i) => {
      if (d.ids.length !== countsBefore[i]) touched.add(d.dayNumber);
    });

    // 6d. A day that changed is walked in the order with the least travel, when that saves at least 5 minutes over the order
    //     it has; of two orders with the same travel, the one closer to the order it had.
    const agreement = (order: readonly string[], reference: readonly string[]) => {
      let n = 0;
      for (let i = 0; i < order.length; i++) for (let j = i + 1; j < order.length; j++) if (reference.indexOf(order[i]) < reference.indexOf(order[j])) n++;
      return n;
    };
    for (let di = 0; di < days.length; di++) {
      const day = days[di];
      if (!touched.has(day.dayNumber) || day.ids.length < 3 || day.ids.length > 7) continue;
      let bestOrder: string[] | null = null;
      let bestTravel = travel(day.ids) - 4;
      const walk = (prefix: string[], rest: string[]) => {
        if (rest.length === 0) {
          const t = travel(prefix);
          if (t < bestTravel || (bestOrder !== null && t === bestTravel && agreement(prefix, day.ids) > agreement(bestOrder, day.ids))) {
            bestTravel = t;
            bestOrder = [...prefix];
          }
          return;
        }
        for (let i = 0; i < rest.length; i++) walk([...prefix, rest[i]], [...rest.slice(0, i), ...rest.slice(i + 1)]);
      };
      walk([], day.ids);
      if (bestOrder) days[di] = { ...day, ids: bestOrder };
    }

    // 6e. A day still without stops: the last day that has stops and is open for all of them on this date moves here, so
    //     days without a program can only be the last ones; those are left out of the plan (the plan then says it covers
    //     fewer days than asked, with the city's own notice).
    for (let k = 0; k < days.length; k++) {
      if (days[k].ids.length > 0) continue;
      for (let j = days.length - 1; j > k; j--) {
        const donor = days[j];
        if (donor.ids.length === 0 || !donor.ids.every((x) => eligible(x, days[k].dayNumber))) continue;
        days[k] = { ...donor, dayNumber: days[k].dayNumber };
        days[j] = { dayNumber: donor.dayNumber, ids: [], scores: new Map(), outside: new Set(), optional: [] };
        changed = true;
        break;
      }
    }
  }

  // 6f. Minimum visits per day (owner, 2026-11-22; cities that give `minVisits`): a day has at least `count` visits, or `longCount`
  //     when it holds a long visit (a full visit of `longVisitMinutes` or more, e.g. the zoo, a museum of two hours, a guided cave).
  //     A day that is short first takes unused places near its stops (within `maxAddMinutes` of one of them, so the day keeps its
  //     area), open that day and fitting the day's real schedule (tryInDay), best match first: a place matching the request, then
  //     one matching it a little (relevance 2+), then a well-known place (priority 6+); none gated behind an interest. When nothing
  //     can be added, it takes a stop from another day that stays at or above its own minimum, when that stop is as near and fits.
  //     The day is never taken above `maxStops`. What cannot be reached is left as it is (never an unrelated far place, never a
  //     day that does not fit its hours).
  const mv = options.minVisits;
  if (mv) {
    const isLong = (d: WorkDay) => d.ids.some((id) => !d.outside.has(id) && visit(id, d.outside) >= mv.longVisitMinutes);
    // Opt-in (mv.enoughMinutes): a day that already holds this many visit minutes is not short, whatever its count (two big museums).
    const target = (d: WorkDay) => (mv.enoughMinutes !== undefined && d.ids.reduce((sum, id) => sum + visit(id, d.outside), 0) >= mv.enoughMinutes ? Math.min(d.ids.length, mv.count) : isLong(d) ? mv.longCount : mv.count);
    // The real schedule when the city gives one; otherwise the minimum's own day budget (never the heavyMinutes of the other steps).
    const fitsDay = (ids: readonly string[], d: WorkDay) => (options.tryInDay ? fits(ids, d.outside, d.dayNumber) : heavyLoad(ids, d.outside) <= (mv.maxDayMinutes ?? options.heavyMinutes));
    const nearest = (ids: readonly string[], id: string) => Math.min(...ids.map((x) => options.travelMinutes(x, id) ?? 999));
    const added = (ids: readonly string[], id: string) => travel(insertCheapest(ids, id)) - travel(ids);
    const thin = (d: WorkDay) => d.ids.length <= 2;
    const reachOf = (d: WorkDay) => (thin(d) && mv.thinDayMaxAddMinutes ? mv.thinDayMaxAddMinutes : mv.maxAddMinutes);
    const tierOf = (id: string): number | null => {
      if (!relevance || !relevant) return priority(id) >= options.minPriorityToAdd ? 0 : priority(id) >= 6 ? 2 : null;
      if (relevant(id)) return 0;
      // Opt-in (mv.onlyRelevant): the minimum never adds a place outside the request's interests (no well-known museum on a nature trip).
      if (mv.onlyRelevant) return null;
      if (relevance(id) >= 2) return 1;
      return priority(id) >= 6 ? 2 : null;
    };
    // Opt-in (mv.linkedOnly): an added or moved place is in an area of the day or a linked one (strong / medium; a thin day also weak):
    // the day keeps one part of the city instead of reaching a second area only to reach the count.
    const inDayArea = (d: WorkDay, id: string) => !mv.linkedOnly || d.ids.some((x) => linked(x, id) || (thin(d) && areasOf(x).some((a) => areasOf(id).some((b) => options.compatibility[a]?.[b] === "weak"))));
    for (let guard = 0; guard < days.length * mv.count; guard++) {
      const short = [...days].filter((d) => d.ids.length > 0 && d.ids.length < target(d) && d.ids.length < mv.maxStops).sort((a, b) => a.ids.length - b.ids.length || a.dayNumber - b.dayNumber);
      let progressed = false;
      for (const day of short) {
        const used = new Set(days.flatMap((d) => [...d.ids, ...d.optional]));
        // Its own optional places first (they belong to this day), then unused places of the city.
        const pool = [...day.optional, ...config.plannerMetadata.map((m) => m.placeId).filter((id) => !used.has(id))];
        const candidates = pool
          .filter((id) => !options.gatedPlaceIds.has(id) && !(options.exclusiveGroups?.some((group) => group.includes(id) && group.some((other) => other !== id && used.has(other))) ?? false) && eligible(id, day.dayNumber) && nearest(day.ids, id) <= reachOf(day) && inDayArea(day, id))
          .map((id) => ({ id, tier: tierOf(id) ?? (!mv.onlyRelevant && thin(day) && priority(id) >= 4 ? 3 : null) }))
          .filter((c): c is { id: string; tier: number } => c.tier !== null)
          .sort((a, b) => a.tier - b.tier || added(day.ids, a.id) - added(day.ids, b.id) || priority(b.id) - priority(a.id) || a.id.localeCompare(b.id));
        const pick = candidates.find((c) => fitsDay(insertCheapest(day.ids, c.id), day));
        if (pick) {
          day.ids = insertCheapest(day.ids, pick.id);
          day.scores.set(pick.id, day.scores.get(pick.id) ?? 0);
          if (day.optional.includes(pick.id)) {
            day.optional = day.optional.filter((x) => x !== pick.id);
            if (day.reasons) delete day.reasons[pick.id];
          }
          changed = progressed = true;
          break;
        }
        // Nothing new fits: a stop of another day that keeps its own minimum (opt-in mv.noMoves: never; a day is not filled by
        // taking a place out of another day's area).
        let move: { from: WorkDay; id: string; cost: number } | null = null;
        for (const from of mv.noMoves ? [] : days) {
          if (from === day || from.ids.length <= 1) continue;
          for (const id of from.ids) {
            if (options.protectedPlaceIds.has(id) || from.outside.has(id) || !eligible(id, day.dayNumber) || nearest(day.ids, id) > reachOf(day) || !inDayArea(day, id)) continue;
            const rest: WorkDay = { ...from, ids: from.ids.filter((x) => x !== id) };
            if (rest.ids.length < target(rest)) continue;
            const next = insertCheapest(day.ids, id);
            if (!fitsDay(next, day)) continue;
            const cost = added(day.ids, id);
            if (!move || cost < move.cost) move = { from, id, cost };
          }
        }
        if (move) {
          const m = move;
          day.ids = insertCheapest(day.ids, m.id);
          day.scores.set(m.id, m.from.scores.get(m.id) ?? 0);
          m.from.ids = m.from.ids.filter((x) => x !== m.id);
          changed = progressed = true;
          break;
        }
      }
      if (!progressed) break;
    }
  }

  // 7. A day that stays light gets up to two nearby ideas for its free time (unused places of its own or a closely linked
  //    area that are open that day and match the request at least a little), shown apart from the plan. Nothing is scheduled.
  const ideas = new Map<number, string[]>();
  if (options.freeTimeIdeas) {
    const taken = new Set(days.flatMap((d) => [...d.ids, ...d.optional]));
    // The lightest day chooses first, so a shared nearby idea goes to the day that has the most free time.
    for (const day of [...days].sort((x, y) => dayLoad(x) - dayLoad(y))) {
      if (day.ids.length === 0 || dayLoad(day) >= options.lightMinutes) continue;
      const near = options.freeTimeIdeas!.nearFree;
      const closeMinutes = (id: string) => Math.min(...day.ids.map((x) => options.travelMinutes(x, id) ?? 99));
      const matching = config.plannerMetadata
        .filter((m) => !taken.has(m.placeId) && !options.gatedPlaceIds.has(m.placeId) && eligible(m.placeId, day.dayNumber) && day.ids.some((x) => linked(x, m.placeId)) && (!relevance || relevance(m.placeId) >= options.freeTimeIdeas!.minRelevance))
        .sort((x, y) => y.priority - x.priority || x.placeId.localeCompare(y.placeId))
        .map((m) => m.placeId);
      const nearFree = near && options.walkByStop
        ? config.plannerMetadata
            .filter((m) => !taken.has(m.placeId) && !matching.includes(m.placeId) && !options.gatedPlaceIds.has(m.placeId) && eligible(m.placeId, day.dayNumber) && options.walkByStop!.isFreeShort(m.placeId) && (relevance?.(m.placeId) ?? 0) >= near.minRelevance && closeMinutes(m.placeId) <= near.maxMinutes)
            .sort((x, y) => closeMinutes(x.placeId) - closeMinutes(y.placeId) || x.placeId.localeCompare(y.placeId))
            .map((m) => m.placeId)
        : [];
      const list = [...matching, ...nearFree].slice(0, 2);
      list.forEach((id) => taken.add(id));
      if (list.length) { ideas.set(day.dayNumber, list); changed = true; }
    }
  }

  // 8. A request goal that is still short (the day builder leaves it short rather than put a place on a day it does not fit): its nearest
  //    candidate is offered as a suggestion of the day whose stops it is closest to, within `maxMinutes`. Nothing is scheduled.
  const goalSuggestions = new Map<number, string[]>();
  if (options.unmetGoalSuggestions) {
    const inPlan = new Set(days.flatMap((d) => [...d.ids, ...d.optional]));
    for (const goal of config.dayBuilderConfig.secondaryCoverageGoals ?? []) {
      if (goal.candidates.filter((id) => inPlan.has(id)).length >= goal.minCoverage) continue;
      let best: { dayNumber: number; id: string; minutes: number } | null = null;
      for (const id of goal.candidates) {
        if (inPlan.has(id)) continue;
        for (const day of days) {
          if (day.ids.length === 0 || !eligible(id, day.dayNumber)) continue;
          const minutes = Math.min(...day.ids.map((x) => options.travelMinutes(x, id) ?? 999));
          if (minutes <= options.unmetGoalSuggestions.maxMinutes && (!best || minutes < best.minutes)) best = { dayNumber: day.dayNumber, id, minutes };
        }
      }
      if (best) { goalSuggestions.set(best.dayNumber, [...(goalSuggestions.get(best.dayNumber) ?? []), best.id]); inPlan.add(best.id); changed = true; }
    }
  }

  if (!changed) return { plan, legsByDay };
  let kept = days.length;
  if (rg) while (kept > 1 && days[kept - 1].ids.length === 0) kept--;
  const balanced: GeneratedPlannerPlan = {
    ...plan,
    days: plan.days.slice(0, kept).map((d, i): PlannerDay => {
      const w = days[i];
      return {
        ...d,
        stops: w.ids.map((id) => ({ placeId: id, score: w.scores.get(id) ?? 0, ...(w.outside.has(id) ? { visitMode: "outside" as const } : {}) })),
        totalVisitMinutes: w.ids.reduce((s, id) => s + visit(id, w.outside), 0),
        clusters: [...new Set(w.ids.map(clusterOf))],
        ...(w.optional.length > 0 ? { optionalPlaceIds: w.optional } : {}),
        ...(w.reasons && w.optional.some((id) => w.reasons![id]) ? { optionalReasons: Object.fromEntries(w.optional.filter((id) => w.reasons![id]).map((id) => [id, w.reasons![id]])) } : {}),
        ...(ideas.get(w.dayNumber)?.length ? { freeTimePlaceIds: ideas.get(w.dayNumber) } : {}),
        ...(goalSuggestions.get(w.dayNumber)?.length ? { goalSuggestionPlaceIds: goalSuggestions.get(w.dayNumber) } : {}),
      };
    }),
  };
  return { plan: balanced, legsByDay: config.buildPlanRouteLegs(balanced) };
}
