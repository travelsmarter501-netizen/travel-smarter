# Area-to-day allocation (2026-12-02): local experiment, option 2

**State:**
- Base `97a6411`: round 4 + places batch 1 (`20559b4`) + photo records.
- The engine change is its own commit on `fix/budapest-experience`.
- Not merged, not pushed, not published. Day limits unchanged; 8–10 days not opened.
- Scope: Budapest trips of 5+ days only. Shared files carry opt-in fields that no other city sets.

## 1. What was wrong in the allocation (found by reading the builder's raw output)

The shared day builder (`plannerDayBuilder.ts`) builds day after day, greedily:
- each day is anchored on the highest-priority place left;
- it is then filled with compatible places until the minutes cap (420) or the value bar stops it.

Two failures followed:
- **Places joined days they could not fit.** The builder checks minutes only, never the clock (hours, timed entries, lunch, end before dinner). A place could join or anchor a day where it can't really be scheduled, and a later stage dropped it. By then its area had already taken the day.
  - In culture 6/7, the Museum of Ethnography made City Park one day of five places. The museum was then dropped, so the trip lost a day of content: Liberty Bridge and the cruise in culture-6; Castle Hill split in culture-7.
- **Groups were left out.** Single high-priority places anchored the days, so a group of places that would fill a day well could be left out once the days ran out. Nature-5: the Arboretum + Citadella day (105 min) was built, and the City Park group (Zoo 150 min, Heroes' Square, Vajdahunyad) was not placed at all.

## 2. The change (`plannerDayBuilder.ts`, `v2CityPipeline.ts`, `cityPlannerModule.ts`, `budapestCityModule.ts`)

- **Clock check in the builder** (`dayFitsClock`): a place joins a day only when the day still fits that date's clock with it (Budapest's own day check, `budapestTryInDay`, with the trip's real dates and hours). An unschedulable place no longer anchors or fills a day.
- **Area swap** (`areaSwap`), after the days are built:
  - **Rebuild:** for each relevant place left out (top 8), each day is rebuilt around it with the same fill rules and the clock.
  - **Re-attach:** the day's former places join other days where they fit.
  - **Keep or reject:** a swap is kept only when the trip's placed content grows: Σ selection priority × visit minutes, which includes the must-see boosts.
  - **Cap:** a day is credited up to 240 visit minutes (`AREA_SWAP_DAY_MINUTES`). Content beyond that is not a gain, so the swap fills light days and does not pack full ones.
  - It runs at most 6 rounds.
- **Pipeline:** builds the trip's date and hours helpers once and gives them to the builder hook and to the repair stages (same values as before).
- **Tested and not kept:**
  - *attach before a new day* (a place first tries to join an earlier day with room before it anchors a new one). Measured on all 5–7-day plans: **no effect at all**, because the earlier days are already filled until nothing passes the builder's value bar.
  - *a short-day term* in the swap measure: no effect on nature; it made culture and experiences slightly worse.
- **The cap was chosen by measurement** (`measure/variants-5-7.txt`). Without it, the swap packed days:
  - two-museum days: surprise 4 → 20, mixed 6 → 14;
  - days ending after 17:30: surprise 4 → 17.

## 3. The two cases asked for

| case | round 4 (75477f8) | places, no change | places + change |
|---|---|---|---|
| **culture-7** | 25 visits, 1325 min; the House of Music alone (120 min) | 25, 1325; the Ethnography Museum not scheduled; Castle Hill over two days; the Parliament day a half day | **26, 1415**; the House of Music 10:15 + lunch + the Ethnography Museum 14:30 (210 min); the Parliament day not emptied (Parliament, Shoes, Chain Bridge, Várkert, Castle Museum); short days 2 → 0 |
| **nature-5** | 18 visits, 905 min, the City Park day | **16, 775**; the City Park day lost to an Arboretum + Citadella day | **19, 965**; the City Park day kept (Zoo, Heroes', Vajdahunyad), and the Arboretum + Citadella (105 min) also placed |

Trade-offs in these two plans:
- **culture-7:**
  - Castle Hill is still on two days (as in round 4).
  - Day 5 is long: Liberty Square, the Basilica, Andrássy, the Opera 15:00, the House of Terror until 18:00.
  - One lunch break (round 4: 0).
- **nature-5:**
  - The Arboretum day is short (105 min).
  - Day 3 is overloaded: Margaret Island, then the cave at 12:00 with a 61-min wait for the tour, lunch, Basilica, Chain Bridge, Parliament until 18:05.
  - Gaps of 45+ min: 0 → 3.

## 4. Did the allocation improve? 5–7 days, all sets (`measure/cmp-5-7.txt`)

Totals over 54 days per set (5, 6, 7 days × 3 date cases × 3 trips):

| set | visit min / day (r4 → change) | short days | days with a 30+ min wait | travel | lunch breaks | 2-museum days | ends after 17:30 |
|---|---|---|---|---|---|---|---|
| mixed | 227 → 255 | 3 → 0 | 5 → 6 | 2105 → 2731 | 4 → 15 | 5 → 10 | 5 → 7 |
| culture | 200 → 207 | 5 → 2 | 19 → 15 | 1774 → 1865 | 7 → 4 | 11 → 12 | 0 → 5 |
| popular | 223 → 224 | 3 → 1 | 4 → 2 | 2416 → 2463 | 3 → 5 | 1 → 0 | 9 → 7 |
| nature | 141 → 151 | **23 → 27** | 9 → 8 | 1726 → 2014 | 3 → 0 | 0 → 0 | 0 → 2 |
| food | 223 → 226 | 5 → 4 | 13 → 10 | 2369 → 2398 | 4 → 4 | 1 → 0 | 5 → 4 |
| shopping | 233 → 238 | 3 → 1 | 7 → 8 | 2505 → 2682 | 4 → 4 | 2 → 0 | 5 → 5 |
| experiences | 231 → 240 | 3 → 1 | 6 → 7 | 2370 → 2567 | 7 → 6 | 5 → 1 | 0 → 6 |
| fse | 238 → 242 | 2 → 4 | 11 → 5 | 2643 → 2599 | 8 → 7 | 0 → 1 | 5 → 9 |
| surprise | 225 → 255 | 1 → 0 | 7 → 3 | 2223 → 2736 | 4 → 14 | 3 → 9 | 4 → 7 |
| all | 232 → 263 | 1 → 1 | 5 → 11 | 2434 → 2778 | 2 → 13 | 8 → 7 | 4 → 11 |

**What improved:**
- More of the available content is placed (visit minutes per day up in every set).
- Fewer short days in 7 of 10 sets.
- Fewer days with a long wait in culture, popular, food, fse and surprise.
- The two places now complete days instead of moving the split.

**What it costs:**
- **More travel in most sets** (all +14 %, mixed +30 %, surprise +23 %).
- **Days end later** (culture 0 → 5 after 17:30, all 4 → 11).
- **More two-museum days in mixed/surprise.**
- **Lunch breaks** in mixed/surprise/all: mostly from the places themselves (places only: 14 / 12 / 11), not the change.
- **Nature short days 23 → 27.**
  - The clock check alone gave 32: in December daylight, many nature combinations fail the check, so the builder starts lighter than the later stages (which use outside visits and reordering) could fill.
  - The swap brings it back to 27, not to 23.
- **fse short days 2 → 4.**

**"all", 7 days (the standard sample):**
- 27 → 31 visits.
- But the round-4 shape the owner approved is not kept:
  - the castle day has two museums again (305 min, until 17:30);
  - the Andrássy day ends 18:00;
  - 2 gaps of 45+ min (round 4: 0).

**Culture "outside the interests":**
- 0 → 4 visits (Liberty Bridge, Danube Promenade, short free walk-by stops).
- Not from the change: the places alone give 5.
- The Ethnography Museum adds enough culture minutes that the adaptive relevance threshold rises from 3 to 4–5 on 5–6 days. The walk-by stage still adds those relevance-3 stops.

## 5. Isolation, measured (not only by design)

- **Budapest 1–4 days:** 120 / 120 plans identical to round 4, so the 12/300 days worse than production are the same 12.
- **Prague, Barcelona:** 300 / 300 identical to `main` each.
- **Independent check, 300 Budapest plans (1–10 days):** 0 problems.

## 6. Checks (`checks/`)

- **Budapest checks:** `bud-boundary`, `bud-closeout` (242), `bud-cruise-suggest`, `bud-mixed-dates` (319), `bud-action-save` (15), `bud-new-requests-gate` (23), `bud-preview-gates` — all pass.
- **Other checks:**
  - `bud-photos`: 0 failures (the Menza record is corrected).
  - `bud-i18n`: 361 plans, 0 untranslated.
  - Guide: data check 0 problems; hours test 27/27.
- **Code:** `tsc` exit 0; eslint on the changed files: no output; `next build --webpack` on a clean copy: exit 0.

## 7. Verdict and what is open

- **The allocation itself improved:** an unschedulable place no longer takes a day, and a group left out can take a day back. The two target cases now behave as asked.
- **Not ready to adopt as is:**
  - more travel and later days in the broad sets;
  - the approved "all" 7-day shape changes;
  - nature gets more short days.
- **Next steps the owner may choose:**
  1. A travel / day-end term in the swap measure, so it trades content against travel and end time.
  2. The clock check with outside visits allowed, as the later stages do, so nature days are not started lighter.
  3. Use the change only for the area swap's left-out groups, with the clock check, and keep round 4's builder otherwise. That is a narrower change: the two cases would need re-checking.
- Lunch breaks in the broad sets come with the new places (restaurants per area); that is a separate data question.
