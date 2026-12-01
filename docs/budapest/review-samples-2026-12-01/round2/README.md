# Round 2 (2026-12-01): fixes after the owner's review of the samples

**State:** branch `fix/budapest-experience`, working copy on top of `4055c3d`. Not pushed, not published. Production still serves 1–4 days.

The three plans keep the same request as round 1: 7–13 Dec 2026, «Deák Ferenc tér», day start 09:00.
- **Before:** `../plans-7-days-7-13-dec.txt` (`1dbcd26`).
- **After:** `plans-7-days-7-13-dec-after.txt`.

## 1. What changed (smallest change per cause; Prague and Barcelona unchanged)

| # | Problem | Cause found | Change |
|---|---|---|---|
| 1 | 1–4 days: the National Gallery pulled into a Pest day (4 plans) | The long-wait stage filled a 130–190 min wait before the OperaTour from a "medium"-linked area across the river. | The long-wait stage takes places only from the same area or a "strong" link (`budapestCityModule.ts`, `reviewLongWaits`). |
| 2 | fse 4 days, July, day 4: morning gap + waits 29 → 94 | The first lunch pick (Hungarikum) closed before the lunch would end. The final timing guard re-ordered the whole day (Gallery first at 10:00) instead of only choosing another restaurant. Since dinner suggestions no longer reserve restaurants, that day had no alternative dinner path to hide it. | Opt-in `timingGuardKeepOrderForMealProblems` (Budapest only): a day whose only problems are meals keeps its order and gets another restaurant. It is used only when it keeps at least as many visits on every day as the usual repair; both are built (`plannerTimingGuard.ts`). |
| 3 | Nature only: museums with no link to the interest (Holocaust Center 0/10, Castle Museum 2/10); a second area added only for the count | The 4-visit rule fills a short day "relevant first, then well-known (priority 6+)", up to 45 min away on a thin day. | Opt-in `minVisits.onlyRelevant` + `linkedOnly`, Budapest trips of 5+ days only. The fill takes only places matching the request, in an area of the day or a linked one (`cityDayBalance.ts`). 1–4 days keep the published rule: with it there, days emptied (Citadella alone on a nature day). |
| 4 | A Normafa-only day ending 11:00; one area split over days; a cross-city day; two big museums on one day | No stage looked at a day's shape after the balance: the review stages only compared travel and waiting. | New review stage `reviewCohesion`, trips of 5+ days. **Isolated:** a place 30+ min from every other place of its day moves to a day where it is near. **Early day:** the earliest day ending by 12:30 with under 180 visit min takes one place of a linked area (isolated, from a heavy or two-museum day, or of its own area). A move is accepted on the final schedule only when the trip gains: fewer isolated places, else fewer early days, then fewer two-museum days, then less travel. Never: a new schedule problem, a lost restaurant lunch, a new 60+ min wait, a day above 90 min of travel. Nothing added, removed or lengthened. |
| 5 | Places without photos | — | 11 Commons photos (each looked at; licences in `../../photo-rights.md`). The 4 new areas show their landmark's photo. Guide data check: exit 0. |

## 2. The three plans, before → after

**Schedule validity, kept apart from quality.** Every plan, before and after, passes the planner's schedule check and the independent check: 0 problems.
- **After:** 21 days, 94 visits and meals, 54 opening-hours checks, 3 timetabled departures, 73 transfers (`measure/indep-samples-after.txt`).
- Passing it says the times are possible. It says nothing about whether the days are good, which is what the table below is for.

| | all | nature | culture |
|---|---|---|---|
| Visits (visit min / day) | 28 → 27 (215 → 212) | 23 → 19 (174 → 146) | 29 → 26 (221 → 198) |
| **Fullness:** early days (end by 12:30, <180 min) | 1 → **0** (Normafa day: 09:00–11:00, then nothing) | 1 → **2** | 1 → **0** |
| **Interests:** visits outside the chosen interests | 0 → 0 | **4 → 0** | **3 → 0** |
| **Travel:** isolated visits (30+ min from the rest of their day) | 1 → 2 (both on the Normafa day, by design: Normafa is 36–60 min from every place) | 0 → 0 | 0 → 0 |
| Travel (known, whole trip) | ≈349 → ≈377 min | ≈323 → ≈187 | ≈337 → ≈341 |
| Lunches: restaurant / break | 5 / 2 → **7 / 0** | 5 / 2 → 3 / 4 | 7 / 0 → 7 / 0 |
| Two-museum days | 1 → **0** | 1 → **0** | 2 → 1 (day 4: Holocaust Center + National Museum, the two Ferencváros–Palace Quarter museums of a culture trip) |

**"All", day by day (after):**
1. Parliament, Várkert Bazár, Chain Bridge, Basilica, lunch at Menza. **Weak point:** it crosses the river and back on foot.
2. Gozsdu, Andrássy, House of Terror, lunch at Frici Papa, OperaTour 15:00.
3. Promenade, Váci utca, Market Hall, Liberty Bridge, lunch at Fakanál, Citadella, cruise 17:00.
4. Margaret Island, Shoes, Liberty Square, lunch at Hungarikum, the cave 15:00. (Before: Vajdahunyad, the cave, Margaret Island and Liberty Square across the city, 52 min gap.)
5. Normafa 09:00–11:00, lunch at 21 Restaurant, Castle Museum 14:30. (Before: Normafa alone, ending 11:00.)
6. Palace terraces, National Gallery, lunch at Pierrot, Bastion, Matthias: one museum. (Before: two museums.)
7. Heroes' Square, Fine Arts, lunch at Városliget Café, House of Music.

**Nature, after:**
- No place outside the interest is forced in.
- **Two days stay short:**
  - day 4: the Botanical Garden alone, 09:00–10:00;
  - day 6: Normafa alone, 09:00–11:00.
- These are the only nature places that are left, and nothing within reach matches the interest. This is the real limit of the nature inventory for 7 days. It is the owner's decision what to do with it (no limit is set, as instructed).

**Culture, after:**
- City Park on one day: Heroes', Fine Arts, Vajdahunyad.
- The Castle Museum moved to the Parliament day, across the Chain Bridge: the early day is filled, and the Castle day holds one museum.

**Fakanál twice:**
- Culture uses it on the Market Hall day and the Ferencváros day; nature no longer repeats it.
- Ferencváros has no other verified lunch restaurant within reach, so the repeat is shown «نفس مطعم يوم سابق».
- A real alternative needs a new verified restaurant there, which was not added (no new places this round).

## 3. Wide measurement (300 plans per city: 10 interest sets × 1–10 days × 3 date cases)

**Prague and Barcelona:** 300 / 300 byte-identical to `main` each (`measure/prague-barcelona-identical.txt`).

**Budapest 1–4 days against production** (`measure/worse-1-4.txt`, list in `worse-1-4-list.txt`):
- Visit minutes per day are identical for every set.
- Lunch breaks 45 → 8; morning gaps lower (mixed 10 → 2).
- **12 of 300 days are worse by the fixed test** (1dbcd26: 14). The Gallery move and the 94-min morning are gone. What remains:
  - **5 days, +17–18 min travel:** popular / food 1 day, shopping 2 days day 2, surprise 3–4 days day 1. The order is changed to reach a restaurant lunch (the round-4 lunch stage).
  - **6 days with fewer visit minutes, in 4 plans** (popular 2 and 3 days July day 1; popular 4 days Feb day 2; surprise 3 and 4 days July day 2). The Basilica (75 min) swaps day with a shorter place (Parliament 20, Chain Bridge 15). The trip keeps the same places and the same total.
- Not changed this round, listed for review.

**Budapest 5–7 days** (`measure/early-days-5-7-*.txt`, the measure the owner asked about):

| set | early days: production → 1dbcd26 → after | outside the interests | isolated visits |
|---|---|---|---|
| mixed | 3 → 2 → 1 | 11 → 1 → **0** | 2 → 12 → 10 |
| culture | 9 → 2 → 3 | 36 → 23 → **0** | 9 → 0 → 0 |
| popular | 5 → 0 → 0 | 15 → 11 → **0** | 2 → 13 → 10 |
| **nature** | 11 → 6 → **15** | 61 → 38 → **0** | 6 → 11 → 9 |
| food | 5 → 1 → 0 | 12 → 6 → **0** | 4 → 12 → 10 |
| shopping | 5 → 0 → 0 | 0 → 5 → 0 | 0 → 4 → 5 |
| experiences | 7 → 0 → 3 | 13 → 0 → 0 | 2 → 12 → 9 |
| fse | 6 → 1 → 0 | 0 → 3 → 0 | 8 → 3 → 4 |
| surprise | 5 → 1 → 1 | 0 → 0 → 0 | 7 → 16 → 9 |
| all | 6 → 1 → 0 | 0 → 0 → 0 | 9 → 10 → 10 |

**Reading:**
- No 5–7-day plan adds a place outside the chosen interests any more.
- **Nature only pays for it:** 15 early days of 54. Without unrelated places there is not enough nature content for 5–7 days. That needs an owner decision, not a rule change: more in-city nature places, lighter nature days presented as such, or a length for nature only.
- Experiences (3) and culture (3) also get a few early days for the same reason.
- Isolated visits stay at 9–10 for broad sets: Normafa days (always far) and cross-bridge pairs.

**Other checks** (`checks/`):
- Independent schedule check of the 300 branch plans: 1,650 days, 2,964 opening-hours checks, 6,409 transfers, **0 problems**.
- `bud-boundary`, `bud-closeout` (242), `bud-cruise-suggest`, `bud-mixed-dates` (319), `bud-action-save` (15), `bud-new-requests-gate` (23), `bud-preview-gates`: all pass.
- `bud-i18n`: 6,959 plans, 0 untranslated.
- Guide: data check exit 0; hours test 27/27.
- `tsc`: 0 errors in the repository code. eslint on the changed files: 0.
- `next build --webpack` on a clean copy of `fa9232c`: exit 0, no errors (`checks/build-clean-fa9232c.txt`).

**Limits:**
- The 7-day dates are winter; the measurement covers no dates, Feb and Jul.
- No real phone.
- Travel times to Normafa and the cave are estimates (public transport, no checked timetable).
