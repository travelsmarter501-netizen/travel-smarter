# Budapest 1–7 days: review samples after merging main (2026-12-01)

**State:** branch `fix/budapest-experience`, local commits only:
- `80f71f3`: the branch's work.
- `1dbcd26`: merge of `main` `ea52e1e`.

Not pushed, not published. Production still serves 1–4 days.

## 1. The three plans (`plans-7-days-7-13-dec.txt`, full text; `.json` = the raw plans)

**Generation settings (the same for all three):**
- **Entry point:** `generateBarcelonaPlanV2`, the production entry point, through the Budapest city module, as a paid request would run. Tool: `docs/budapest/tools/bud-review-samples.mts`.
- **Dates:** Mon 7 – Sun 13 Dec 2026, `dateMode: specific` (outside the blocked year-end dates).
- **Accommodation:** booked, typed «Deák Ferenc tér». It is placed by the city's keyword list in the Belváros cluster. `GEOAPIFY_API_KEY` is not set here, so no external geocoding call is made; on the site the same text goes to Geoapify first, and the cluster could differ.
- **Engine defaults:**
  - The day starts at 09:00 (the customer can change it later).
  - Lunch is a named restaurant where one fits, otherwise a lunch break.
  - The optional dinner is a suggestion after the program.
  - Experiments gate off, as on Production.
- **Interests, as the questionnaire sends them:**
  - **all** = the six groups (8 keys);
  - **nature** = the nature group `natureViews` + `beachRelax` (shown for Budapest as «طبيعة وإطلالات»);
  - **culture** = `cultureHistory`.
- **The text** (`bud-review-text.mts`) only reads the plans:
  - every item with its time and length;
  - its match with the chosen interests (the planner's 0–10 relevance; "OUTSIDE your interests" = below the trip's threshold);
  - every transfer (mode, minutes, km, source);
  - the gap after travel (it includes the planner's arrival margin and the quarter-hour rounding);
  - lunch, long gaps (≥ 45 min) and early ends;
  - the program end, the optional suggestions, and the planner's own schedule check.

**Summary:**

| Plan | Visits | Visit min / day | Outside the chosen interests | Lunches | Long gaps / early ends | Schedule problems |
|---|---|---|---|---|---|---|
| all, 7 days | 28 | ≈215 | 0 | 5 restaurant, 2 breaks | 2 | 0 |
| nature, 7 days | 23 | ≈174 | 4 visits (195 min) | 5 restaurant, 2 breaks | 3 | 0 |
| culture, 7 days | 29 | ≈221 | 3 visits (165 min) | 7 restaurant | 0 | 0 |

The independent schedule check (`indep-check2`) on the 3 plans covers 21 days, 104 visits and meals, 58 opening-hours checks, 3 timetabled departures and 83 transfers: **0 problems**.

## 2. Observations (for the review; nothing changed because of them)

Against the owner's grouping ideas (ideas, not fixed tables):

| Idea | all | nature | culture |
|---|---|---|---|
| Parliament + Shoes + Liberty Square | Day 1 has Parliament + Shoes (+ Basilica, Chain Bridge); **Liberty Square is on day 4 at 16:45** | n/a | Day 3: Basilica, Liberty Square, Parliament, Shoes ✓ |
| Castle + one museum + Matthias + Bastion | Day 6 ✓, but **two museums** (National Gallery 120 + Castle Museum 90) | **Castle Hill split over days 2 and 3** | Day 5 ✓, **two museums** |
| Heroes' Square + museum / House of Music + Vajdahunyad + City Park | Day 7 has Heroes' + Fine Arts + House of Music; **Vajdahunyad alone on day 4 at 09:00** | Day 7 ✓ (Zoo, Heroes', Vajdahunyad) | **City Park split over days 6 and 7** |
| Dohány + Jewish quarter; Opera only if the tour fits | **No Dohány in any plan:** it is guide-only data, not a planner place. Opera tour 15:00 with Andrássy and House of Terror ✓ | n/a | Same: no Dohány; Opera ✓ |
| Great Market Hall + Liberty Bridge | Day 3 ✓ | n/a | Day 1 ✓ |
| Nature grouped by proximity; Normafa, Margaret Island, caves not merged to fill a day | Day 4 merges **the cave + Margaret Island** (+ Vajdahunyad, Liberty Square) | Day 5 merges **Margaret Island + the cave** | n/a |

**Defects seen in the samples (to be treated after the review, one by one):**
1. **A Normafa-only day ending at 11:00:** all day 5, nature day 6. The rest of the day is empty, and the lunch break is offered only after the program.
2. **A cross-city day:** all day 4 goes City Park 09:00 → Szemlő-hegyi Cave → lunch break → Margaret Island → Liberty Square. About 132 min on public transport, and a 52-min gap in the morning.
3. **Places of one area split across days:** Vajdahunyad and Liberty Square (all), Castle Hill (nature), City Park (culture).
4. **Places outside the chosen interests:** nature has the Holocaust Memorial Center (0/10), the Castle Museum (2/10), Shoes (2/10) and Liberty Square (2/10). Culture has Váci utca, Gozsdu Udvar and Margaret Island. They come from `main`'s "at least 4 visits a day" rule (relevant first, then well-known).
5. **Waits:**
   - nature day 1: 81 min before the evening cruise (a fixed departure at 15:40);
   - nature day 5: 51 min between Liberty Square and lunch;
   - all day 4: 52 min.
6. **Two large museums on the Castle Hill day** (all day 6, culture day 5).
7. **Fakanál used for lunch on two days** (culture days 1 and 4, nature days 1 and 4), shown «نفس مطعم يوم سابق».

## 3. Technical checks after the merge (`checks/`, `measure/`)

**Same plans as `main` (300 plans per city: 10 interest sets × 1–10 days × 3 date cases):**
- Prague: 300/300 byte-identical to `main`.
- Barcelona: 300/300 byte-identical to `main`.

**Budapest 1–4 days against `main` (production code), `worse-1-4.txt`:**
- Visit minutes per day are identical for every set.
- Lunch breaks drop from 45 to 8 days of 300.
- 14 of 300 days are worse by the fixed test. They are listed in `worse-1-4-list.txt`:
  - 5 days with +18 min travel from reordering the day: 4 one-day plans (popular and food, Feb and Jul) and shopping 2 days (Jul) day 2;
  - 4 plans (shopping 3 and 4 days, surprise 2 days, all 2 days, all without dates) where the long-wait stage moves the **National Gallery (Buda) into the Pest day 1** (Parliament / Opera / Andrássy): travel +17–28 min that day, and the next day loses 45 visit minutes (8 of the 14 days). Seen in round 4 too, now in 4 plans;
  - fse 4 days (July), day 4: morning gap and waits rise from 29 to 94 min.

**Budapest 5–7 days, kinds of days (`kinds-*-5-7.txt`), `main` → branch:**

| Interest set | full | incomplete | waits of 60+ min |
|---|---|---|---|
| culture | 24 → 42 | 3 → 0 | 7 → 1 |
| mixed | 28 → 48 | — | 1 → 2 |
| nature | 28 → 34 | 11 → 0 | 0 → 0 |
| other sets | 41 → 51 full of 54 | — | — |

Places per day, 5–7 days (`depth-br.md`):
- every set except nature: 3.9–5.0, with 0–1 short days;
- nature: 4.0 / 3.7 / 3.5, with 0 / 1 / 3 short days.

**Other checks:**
- Independent schedule check of the 300 branch plans (1,650 days, 3,098 opening-hours checks, 6,728 transfers): **0 problems**.
- Branch tests:
  - `bud-boundary`, `bud-cruise-suggest`, `bud-new-requests-gate` (23), `bud-preview-gates`: pass.
  - `bud-mixed-dates`: 324/324. `bud-action-save`: 15/15.
  - `bud-closeout`: 242/242, after updating one outdated expectation. Prague has its own date note since `main` a467122.
- Translations (`bud-i18n`): 6,463 plans (generated + edited), 0 untranslated texts, 0 failures.
- Guide checks:
  - `guide-hours-test`: 27/27.
  - **The guide's data check exits 1: 4 areas without a photo** (Belváros, Buda Hills, Szemlőhegy, Ferencváros). The branch's 11 places appear in the guide without photos too. Release decision: photos (A) or no photos (B).
- `tsc`: 0 errors in the repository's code. The only error is in an untracked local Prague tool (`docs/prague/christmas-season-2026-11-25/tools`).
- `eslint` on the planner, i18n and UI folders: 0.
- `next build --webpack` on a clean copy of `1dbcd26`: exit 0, no errors (`checks/build-clean-1dbcd26.txt`). In this working folder the build stops on the same untracked Prague tool as tsc; it is not part of the branch.

## 4. Not done / open

- **Published:** nothing, and nothing pushed.
- **The length limit:** the branch has 1–7 days for every interest. Nature-only beyond 5 days is your decision.
- **Fixes:** none applied for the defects above (review first).
- **No new places**, and Dohány is not moved into the planner.
- **Real devices:** no real phone, no Safari.
