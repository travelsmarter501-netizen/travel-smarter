# Budapest review tools (reproducible checks)

**Run from the repository root.** In Git Bash:

```bash
export ROOT="$(pwd -W)" NODE_OPTIONS="--conditions=react-server" NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS=budapest
```

Budapest stays `available: false`. The preview variable works only locally (and on Vercel Preview), never on Production.

| Script | What it does | Example |
|---|---|---|
| `bud-long-depth.mts` | 8-10 days (2026-11-29): places per day and days under the 4-visit minimum per interest set x length, distinct places per plan, visit minutes, last visit end, warned plans (+ CSV). Input: a `bud-long.mts` file. | `npx tsx docs/budapest/tools/bud-long-depth.mts out/l.json label --csv out/d.csv` |
| `bud-boundary.mts` | Boundary tests (exit 1 on failure): National Gallery holiday dates and 17:30 hall closing, the House of Music first-Tuesday rule for every month 2026–2075 (computed independently), the 2026 cruise timetable typed literally from the operator table, exact departures on the clock, rejection of a time that is not a departure, the same rule in create / edit / add, and checked transit used in its own direction only. | `npx tsx docs/budapest/tools/bud-boundary.mts` |
| `bud-sample.mts` | The 53-plan check sample (8 interest sets × 5 dated windows + flexible; 1–4 days). | `npx tsx docs/budapest/tools/bud-sample.mts out/s.json` |
| `bud-proto.mts` | The 12 review prototypes. | `npx tsx docs/budapest/tools/bud-proto.mts out/p.json` |
| `indep-check2.mts` | Independent schedule check: full lengths, overlaps, midnight, hours, last entry, timetabled departures started exactly, and the gap ≥ the shown transfer. | `npx tsx docs/budapest/tools/indep-check2.mts out/s.json` |
| `bud-recount.mjs` | Counts with one definition: walking / transit checked in that direction / estimate where only the reverse was checked / estimate / lunch break with no point. Also late first visits, café meals, transit legs carrying a walking link. | `node docs/budapest/tools/bud-recount.mjs out/s.json app/lib/planner/budapest/budapestCheckedTransit.ts` |
| `bud-gaps.mjs` | Waits ≥ 30 min beyond travel + 15 min margin, and lunch-break days. | `node docs/budapest/tools/bud-gaps.mjs out/s.json` |
| `bud-compare.mjs` | Day-by-day difference between two sample files: other places / order / meals / times only / notes only (`--list` prints the days). | `node docs/budapest/tools/bud-compare.mjs out/a.json out/b.json --list` |
| `bud-dayq.mjs` | Day quality side by side: first visit, waits beyond travel + 15-minute margin, walk / transit minutes, lunch, end. `@a.json:b.json` = the days whose order differs. | `node docs/budapest/tools/bud-dayq.mjs "@out/a.json:out/b.json" out/a.json out/b.json` |
| `bud-mixed-dates.mts` | Acceptance test for hours per day on 7 generated mixed trips: independent per-date check, stored hours = details = that date, edits (starts, order, length), the 7 former failures, restore / reopen, timeline = details on 28 Dec, 31 Dec, 1 Jan. Any failure exits 1. | `npx tsx docs/budapest/tools/bud-mixed-dates.mts [out.json]` |
| `bud-mixed-cases.mts` / `bud-mixed-sample.mts` | The 7 mixed trips (shared list) and a generator for before / after files. | `npx tsx docs/budapest/tools/bud-mixed-sample.mts out/mixed.json` |
| `bud-cruise-suggest.mts` | Plans without dates and 2027 trips: identical to the same request without any cruise data; the cruise only as a suggestion (approved text); the add REQUEST is rejected (`add_unavailable`) and the stored edits stay unchanged; an old stored plan is shown with the warning (separate check). | `npx tsx docs/budapest/tools/bud-cruise-suggest.mts [old.json]` |
| `bud-plan-size.mjs` | Where a plan's bytes go (hours objects) and the size of a compact stored copy. Read-only. | `node docs/budapest/tools/bud-plan-size.mjs out/s.json` |
| `bud-action-save.mts` | Integration test of the real saved-plan action with in-memory Supabase test doubles (`fake-supabase/`): refused adds never call the save RPC and leave the row unchanged; a valid add saves once and reads back the same day. | `npx tsx docs/budapest/tools/bud-action-save.mts` |
| `bud-closeout.mts` | Close-out round (exit 1 on failure): the trip-length rule (shared function and the server check, flexible and dated, Prague / Barcelona unchanged), the National Museum's planning hours on the dates of its official 2026 holiday table, generated holiday trips (2026 official hours; from Dec 2027 both national museums never on the clock and offered as a conditional suggestion only when relevant), the English titles of 3+ parts and the House of Music text. | `npx tsx docs/budapest/tools/bud-closeout.mts [holiday-plans.json]` |
| `bud-new-requests-gate.mts` | "Closed to new requests" (exit 1 on failure): the two gates open and closed (closed set in-process only), new requests refused, existing plans served with trip length and dates still enforced, Prague / Barcelona unchanged, Vienna neither offered nor served. End-to-end results: `data/quality-close/new-requests-gate/integration.txt`. | `NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS= npx tsx docs/budapest/tools/bud-new-requests-gate.mts` |
| `bud-quality.mts` | Day-quality variants on the same requests (test-only module copies): old (= ddb1b98, byte for byte), lunchRules, order (+ stage 1: order accepted on the final schedule), all (+ stage 2: moves between days). Morning gap, waits, travel, visits end / lunch end / dinners apart, lunches and lunch breaks per interest, late lunch, daylight after the monthly sunset estimate, generation time. Optional 3rd argument: the variants to run (one per process gives fair timings). | `npx tsx docs/budapest/tools/bud-quality.mts sample out/q2 all` |
| `bud-quality-metrics.mts` | Per-day metrics for the tools: a wrapper of the planner's own `finalDayQuality` (one definition before and after). | (imported) |
| `bud-launch-table.mts` | Sample table, interest x 1-4 days, with fixed thresholds (food counts restaurant meals), lunch breaks, visits end / lunch end / dinners, daylight estimate. "meets all" is a measurement, not a launch or sales decision. | `npx tsx docs/budapest/tools/bud-launch-table.mts out/launch/all.json out/table.csv` |
| `bud-quality-diff.mjs` | Day-by-day difference between two `*-days.json` files: every changed day, and each WORSE day with its reasons (idle, travel, restaurant lunch lost, late lunch, after dark, cost, later end). | `node docs/budapest/tools/bud-quality-diff.mjs out/q2/order-days.json out/q2/all-days.json` |
| `bud-r3-examples.mts` | Round 3: one request under several review variants (A = 8e8a309, Am, B, C, Ba, Ca), every day in full (times, lengths, restaurants, known travel between visits / restaurants, unknown food access, waits, ends) and every review decision with its reasons. `--split`: the same order rebuilt with no lunch restaurant. | `npx tsx docs/budapest/tools/bud-r3-examples.mts '<request json>' A,B,C --split out.json` |
| `bud-r3-compare.mts` | Round 3: variants against A and against the unreviewed plans (fixed baseline): absolute and cumulative changes per day and trip, known travel share with unknown-food days, acceptance failures, and each rejection condition on its own (valid alternatives kept out by one threshold). | `npx tsx docs/budapest/tools/bud-r3-compare.mts out/r3/run1 Am,B,C,Ba,Ca out/compare.json` |
| `bud-r3-swap.mts` | Round 3 limited experiment (script only): areas by date plus one general swap between two days, every order tried, judged against the current plan. | `npx tsx docs/budapest/tools/bud-r3-swap.mts '<request json>' out.json` |
| `bud-r3-times.mjs` | Generation time over repeated runs (median per plan over the runs, then median / p90 / slowest). | `node docs/budapest/tools/bud-r3-times.mjs out/r3 A,B,C` |
| `bud-show.mjs` | Readable days: times, legs with source, gaps, tickets, warnings, suggestions. | `node docs/budapest/tools/bud-show.mjs out/p.json A-thu-sat` |
| `bud-variants.mts` | "With the optional activity" through the product edit path, on a TEST-ONLY copy of the module. | `npx tsx docs/budapest/tools/bud-variants.mts out/p.json B-thu-sat:3:szechenyi-bath` |
| `bud-export.mts` | Exports place data (`data/places.json`) and the legs used in a sample (`transfers/`). | `npx tsx docs/budapest/tools/bud-export.mts docs/budapest/data out/s.json` |
| `bud-osrm.mts` | One OSRM foot table request between all stored points. | `npx tsx docs/budapest/tools/bud-osrm.mts out/osrm.json` |
| `bud-gen-walks.mjs` | Writes `budapestRoutedWalks.ts` from that table. | `node docs/budapest/tools/bud-gen-walks.mjs out/osrm.json app/lib/planner/budapest/budapestRoutedWalks.ts` |
| `bud-osrm-raw.mts` | Raw OSRM route responses (steps) for every leg of a plans file. | `npx tsx docs/budapest/tools/bud-osrm-raw.mts out/p.json out/osrm-raw` |

**Notes:**
- OSRM requests go to the public FOSSGIS server (routing.openstreetmap.de). No key is needed.
- Google Routes checks were made by hand through the Maps MCP tool. Each one is recorded in `app/lib/planner/budapest/budapestCheckedTransit.ts` with its direction, departure, time zone and check date. No key appears anywhere in the repository.
- Prague and Barcelona regression scripts: `prg-focus.mts`, `prg-oneday.mts`, `prg-long.mts`, `bcn-sample.mts` and `bcn-big.mts`. They are in the review package and are not repeated here.
