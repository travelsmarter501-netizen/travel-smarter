# Narrowed improvement (2026-12-02): result, and the version kept

**Decision rule (owner):** keep the plan the earlier path makes as the base, and try a change only to bring in a suitable left-out group or to treat a really short day. Compare the two final plans as whole plans. If big trade-offs remain, stop the experiment and keep the best version, without new exceptions.

## 1. What was built and tried (`4c5c338`, tag `budapest-short-days-experiment`; diff `experiment-2-short-days-vs-97a6411.diff`)

- **Shared files:** the shared builder, pipeline and module type went back to `97a6411`. Experiment 1 is kept under the tag `budapest-area-experiment-2515b3f` (diff `experiment-1-builder-vs-97a6411.diff`).
- **The Budapest stage:** a last review stage that acts only on a really short day (under 180 visit min, ending by 12:30), and only with matching places the plan left out:
  - **(a) Add:** such places of the day's own or a linked area are added to it, while the day holds on the clock and stays at 240 min at most.
  - **(b) Rebuild:** the day is rebuilt around a left-out group of one area (90+ min). The day's former places move only to days with room (linked area, on the clock) or leave the program. No other day is reorganised.
- **The comparison (`compareFinalPlans`):** a trial replaces the base only when, as a whole final plan, it treats the shortfall (fewer short days, or 60+ min of the left-out group now in), and only if none of these gets worse:
  - **days and waits:** no more short days; no more days with a wait over 45 min beyond travel;
  - **lunch:** no restaurant lunch lost;
  - **travel:** within +15 min, plus 15 min per added hour of visits;
  - **load:** no more days over 300 visit minutes; no more two-museum days;
  - **daylight and validity:** no more daylight-place time after sunset; no new schedule problem.
- **Indoor places after 17:30** are not counted as a fault; daylight places are.
- **Validity:** the base plan keeps every check it had.

**Why the builder-level candidate was dropped first:** a builder-level version (a second plan made with the area swap, then compared) was tried before the stage.
- For culture-7 it was identical to the base. Without the clock check on every day, the builder still places the Ethnography Museum; a later stage drops it, so the swap never sees it as left out.
- A builder-level candidate also regenerates the whole trip, which goes against "do not redistribute the rest".

## 2. The three cases

| case | trial | decision | why |
|---|---|---|---|
| culture-7 | day 3 rebuilt around City Park (the Ethnography Museum) | rejected | days with a 45+ min wait 2 → 3 |
| culture-7 | day 5 rebuilt around City Park | rejected | days with a 45+ min wait 2 → 3; a day over 300 min; a second two-museum day |
| nature-5 | day 4 (Arboretum + Citadella, 105 min) rebuilt around City Park (Zoo, Heroes', Vajdahunyad) | rejected | travel +75 (allowed 63 for +190 visit min); daylight places after sunset 0 → 155 min (the Arboretum and Citadella would move to late afternoon) |
| all-7 | — | no trial | no really short day, so nothing qualified for a trial; groups the plan left out alone do not trigger one |

**Culture-7 has no House of Music day to complete in the base.** With the two places, the engine's first split already puts City Park on one full day (Heroes', Fine Arts, House of Music, Vajdahunyad). The only way in for the Ethnography Museum was to rebuild another short day, and that added waits and load.

**Verdict:**
- The narrowed change keeps the plan's quality, but brings in nothing in the three cases.
- The base it keeps (the places in the plans) is itself worse than round 4 in culture-6, culture-7 and nature-5 (places batch notes).
- Big trade-offs remain, so the experiment stops.

## 3. The version kept (`best-version-vs-97a6411.diff`)

The best version measured is **round 4's planning**.
- **Plans:** the two places are held out of new plans of every length (`HELD_OUT_PLACE_IDS`), and the museum / garden lists are back to round 4.
- **Kept:**
  - The data: hours, prices, OSM points, walks, translations, photos.
  - The guide shows them: the Ethnography Museum stays in the guide through the planner entry.
  - The "add" button still offers them, like the other places a plan of that length does not schedule.
- The short-day stage is removed.

**Measured on the kept version:**

| | result |
|---|---|
| Budapest 1–10 days (300 plans) | **300 / 300 identical to round 4 (`75477f8`)** |
| Prague, Barcelona | 300 / 300 identical to `main` each |
| Independent schedule check (300 Budapest plans) | 0 problems |
| Budapest checks (boundary, closeout 242, cruise-suggest, mixed-dates 319, action-save 15, new-requests-gate 23, preview-gates) | all pass |
| Photos (Menza record corrected) / guide data / guide hours | 0 failures / 0 problems / 27 of 27 |
| tsc / eslint (changed file) / next build --webpack (clean copy) | exit 0 / no output / exit 0 |

## 4. "Outside the interests" (culture): threshold vs. visits, kept apart

The planner's relevance threshold is computed from how many matching minutes a trip length has. Culture, with the two places in the data (`threshold.mts` in the session scratchpad):

| days | threshold without → with the places |
|---|---|
| 5 | 5 → 5 |
| 6 | **3 → 4** |
| 7 | 3 → 3 |

- **6 days: a classification change only.** The same stops (Liberty Bridge, Danube Promenade; culture relevance 3) are now under the threshold. That alone does not make them less suitable.
- **5 days: a visit change.** The threshold was already 5, so these stops counted as outside before too; they appear now because the plans with the places schedule them as walk-by stops.
- **The kept version:** both places are out of planning, so the thresholds and the plans are round 4's.
