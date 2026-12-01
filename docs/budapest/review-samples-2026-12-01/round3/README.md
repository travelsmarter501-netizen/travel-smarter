# Round 3 (2026-12-01): day distribution after the owner's reading of the round-2 plans

**State:** branch `fix/budapest-experience`, working copy on top of `8e3f490`. Not pushed, not published. Production still serves 1–4 days.

The owner's direction for this round: improve how the days are distributed, not add places to reach a count. Work locally, no publishing. No 8–10 days, no new places, no Dohány, no nature limit, no longer visit durations.

Same requests as rounds 1 and 2: 7–13 Dec 2026, «Deák Ferenc tér», day start 09:00.
- **Before:** `../round2/plans-7-days-7-13-dec-after.txt`.
- **After:** `plans-7-days-7-13-dec-round3.txt`.

## 1. What changed, by cause

| # | Owner's point | Cause found | Change (Budapest only unless stated; Prague and Barcelona unchanged, see section 4) |
|---|---|---|---|
| 1 | Automatic 20–30 min between neighbours | Every leg into a stop added the shared 15-min buffer and the start was rounded to the quarter hour, also for a square, a bridge or a street with no entrance. | Free outdoor places with no entrance (15, listed in `budapestMetadata.ts`) get their own approach margin: 5 min, starts on a 5-min grid (opt-in `approachMarginMinutes`, shared timeline). **Trips of 5+ days only** (`forTripDays`): on 1–4 days it moved places between days (section 4). |
| 2 | National Gallery at 10:00: a justified wait; Heroes' Square day: try a later start | A day that opens with free places before a museum that opens at 10:00 waited at the door. | Opt-in morning alignment (shared timeline): when the first wait is for a morning opening (by 11:00) and only free places come before it, the day starts later, by up to 60 min, never past a timetabled departure or a show. Heroes' Square now 09:20, Fine Arts at 10:00. |
| 3 | Market day: lunch inside the market before Liberty Bridge | Lunch was placed after the last stop near it, so it came after leaving the hall. | Opt-in `lunchInside` (Great Market Hall): lunch right after the hall when it costs at most 15 min more. Fakanál 12:30, then Liberty Bridge. |
| 4 | One Parliament day; cave + Margaret Island; Normafa then Castle Museum; Várkert to the Castle Museum day | The review stage `reviewCohesion` only moved isolated places and filled early days. | `reviewCohesion` (5+ days) also: (a) brings an area together (fewer days per area; a crossing such as the Chain Bridge goes with its bank's places, to the other bank's day when there is no room); (b) lets a thin far day (Normafa + one place) take one more place of its own area from a full day, kept after the museum when that order holds (Várkert after the Castle Museum). Every move is still judged on the final schedule: no new schedule problem, no restaurant lunch lost, no new wait of 60+ min, no new after-dark time, travel +15 at most. |
| 5 | Don't ban two museums per day; judge by load | — | Not banned. An area move is refused when the day that takes it goes above 300 visit minutes (unless a far one-place day can take one of its museums next). |
| 6 | Nature: the Gallery is a rain alternative; culture: the Botanical Garden is optional | Both entered as core visits through the 4-visit minimum. | 5+ days: a big museum on a trip without culture, or a garden on a trip without nature, that matches the request weakly (relevance under 5) is not planned; it is offered once as an optional suggestion on the nearest day: «بديل اختياري ليوم ممطر…» / «اختياري: حديقة قريبة من مسارك…» (ar/en/he in `budapestCatalog.ts`). |
| 7 | Don't force 4 visits on a day with two big museums and a full program | The 4-visit rule counted places only. | 5+ days: a day with 210+ visit minutes counts as full for the minimum; the minimum no longer moves places between days there. |
| 8 | «زيارة خارجية» on the Parliament and Matthias | The chip said «👀 من برا بس» (shared text). | Places whose id ends in `-exterior` (only these two) show «👀 زيارة خارجية» (en «Outside visit», he «ביקור מבחוץ»). Other cities' outside chips keep their text. Checked on the local site, desktop and mobile width (screenshots not stored). |

## 2. The three plans, before → after

**Schedule validity, kept apart from quality.** Every plan passes the planner's schedule check and the independent check: 0 problems (21 days, 93 visits and meals, 53 opening-hours checks, 3 timetabled departures, 72 transfers; `checks/indep-samples.txt`). That says the times are possible, nothing more.

| | all | nature | culture |
|---|---|---|---|
| Visits (visit min / day) | 27 → 27 (212 → 212) | 19 → 18 (146 → 129) | 26 → 25 (198 → 189) |
| Gaps of 45+ min beyond travel | 0 → 0 | 3 → 5 | 1 → 3 |
| Lunches: restaurant / break | 7 / 0 → 6 / 1 | 3 / 4 → 4 / 3 | 7 / 0 → 7 / 0 |
| Travel (known, whole trip) | ≈377 → ≈305 min | ≈187 → ≈179 | ≈341 → ≈278 |
| Places outside the interests | 0 | 0 | 0 |

Nature lost the Gallery (now a rain alternative) and culture lost the Botanical Garden (now an optional green break), as asked.

**"All", day by day (after), against the owner's points:**
1. Basilica, Liberty Square, Shoes, Parliament (outside), Chain Bridge, lunch at Hungarikum. One Pest day; the bridge stays as the last stop.
2. Gozsdu, House of Terror, Andrássy, lunch at Menza, OperaTour 15:00.
3. Promenade, Váci utca, Market Hall, **lunch at Fakanál inside the hall**, Liberty Bridge, Citadella, cruise 16:20.
4. **Cave 10:00 (tour time), Margaret Island**, lunch break after.
5. **Normafa 09:00–11:00, lunch at 21 Restaurant, Castle Museum 14:30, Várkert 16:10–16:40.** Várkert after the museum passes the three conditions: open 06:00–24:00, 4–5 min walk, a lit place (daylight class "evening").
6. Terraces 09:00, **Gallery at its 10:00 opening**, lunch at Pierrot, Bastion, Matthias (outside), ending 15:35, before the December sunset (before: 16:20).
7. **Heroes' Square 09:20 (later start)**, Fine Arts 10:00, lunch at Városliget Café, House of Music.

Gaps: 0 of 45+ min. Bastion → Matthias: 10 min (1 min walk + 5 margin + grid). A 25–39 min gap remains on day 5 (the ride from Normafa, estimated transit).

**Nature (after):**
- Day 1, the promenade after lunch and before the cruise, computed (same legs; Fakanál is in the hall):
  - **as now:** promenade 09:00, Liberty Bridge, Citadella until 11:20, lunch 12:30, cruise 15:40. Gaps beyond travel: 45 + 96 min.
  - **promenade after lunch, 09:00 start:** Liberty Bridge 09:00, Citadella 09:40–10:25, then about 100 min before lunch, lunch 12:30–13:45, promenade 14:05–14:35, about 50 min before the cruise. The gap only moves to the morning; no gain.
  - **promenade after lunch with a 10:30 start:** Liberty Bridge 10:30, Citadella 11:10–11:55, lunch 12:30, promenade 14:05–14:35, cruise 15:40. About 10 + 50 min of gaps instead of 141, at the price of starting 90 min later. The planner does not do this today (a later start only for a morning opening); not built, for the owner to decide.
- **Days that can really be filled:**
  - The nature inventory without the Gallery is 18 visits, 905 visit min.
  - Full days: day 1 (with the cruise), day 6 (Zoo, City Park, 190 min).
  - Half days: day 2 (Basilica, Chain Bridge, Parliament; 110 min, ends 11:20), day 3 (Castle Hill outside, 125 min, ends 12:05), day 5 (cave + Margaret Island, 150 min, ends 13:15).
  - **Content gaps:** day 4 (Botanical Garden alone, ends 10:00) and day 7 (Normafa alone, ends 11:00). Nothing within reach that matches nature is left to add.
  - **About 4 days of content for 7.** The nature limit was not changed.

**Culture (after):**
- Day 2 (House of Terror + Andrássy + Opera): together. **Várkert to the castle day was tested and refused:** that day already holds the Castle Museum and the Gallery. With Várkert it would be 6 visits / 335 visit min, and the Bastion and Matthias would end after dark (17:50). So Várkert and the Chain Bridge stay as the morning of day 2 (09:00–10:05), the weak point of that day.
- Day 5 (castle day): two big museums (Castle Museum 10:00, Gallery 15:30) with lunch between, 305 visit min. Kept: the load is spread over the day.
- Day 6: the House of Music alone (10:15–12:15). Moving it to day 7 makes a 167-min wait (its time slots); moving Fine Arts to day 6 a 121-min wait. Both refused.
- Day 3 ends 11:45 before lunch (4 places): a half day.
- Day 4: Holocaust Center 10:00, then 52 min before lunch, National Museum 14:15.
- Day 1: weak matches (Market Hall, Liberty Bridge, Promenade, cruise) fill the Pest–Gellért day. The relevance threshold for culture-only is 3/10.

## 3. What remains weak

- **Nature, 7 days:** about 4 days of content. Two content-gap days in the sample (Botanical Garden alone, Normafa alone) and 9 one- or two-place days ending by 12:30 across the 54 nature days measured (round 2: 9). Not solvable without more nature places or a shorter nature trip: an owner decision.
- **Half days:** days of 3+ places that end by 12:30 rose from 8 to 45 of 540 (5–7 days). Visit minutes per day did not drop (section 4); the same places end earlier because the automatic 15-min buffer between neighbours is gone. The most frequent one is the Castle Hill outside day (terraces, Várkert, Bastion, Matthias: 125 min, ends 12:05) on popular and food trips. The owner treated such a day as a half day by design; listed so it can be judged.
- **Castle trio after Normafa:** when the Castle Museum moves to the Normafa day from a four-place castle day, that day keeps terraces, Bastion and Matthias (95 min, ends 11:25), e.g. food 6 days day 2. Before, the far Normafa day was the empty one.
- **Non-nature content gaps (≤ 2 places, end by 12:30):** 5 of 486 days (round 2: 6): City Park pair (Vajdahunyad + House of Music) 3, National Museum alone 2 (popular 7 days, new).
- **Culture sample:** Chain Bridge + Várkert as a morning across the river on the Andrássy day; House of Music alone on day 6; 51- and 52-min gaps (before the cruise, Holocaust Center → lunch).
- **Nature day 1:** 45 + 96 min of gaps around a fixed cruise; only a later start would shrink them (not built).
- **"All" day 5:** the ride from Normafa (estimated transit, 34–51 min) leaves a 39-min gap before lunch.

## 4. Wide measurement (300 plans per city: 10 interest sets × 1–10 days × 3 date cases)

**Prague and Barcelona:** 300 / 300 identical to `main` each, plan by plan (`measure/prague-barcelona-identical.txt`).

**Budapest 1–4 days against production** (`measure/worse-1-4.txt`, list in `worse-1-4-list.txt`):
- **12 of 300 days worse by the fixed test: the same 12 as round 2.** Visit minutes per day identical for every set; lunch breaks 45 → 6; morning gaps lower.
- The approach margin (change 1) first made it **38 of 300**: the shorter timings moved places between days (e.g. experiences 4 days day 4: waits 19 → 105). Hence the margin applies to trips of 5+ days only (`forTripDays` on the city module; new plans and saved-plan edits both use it), and 1–4 days keep round 2's timing.

**Budapest 5–7 days** (`measure/early-days-5-7-round3.txt`, round 2 in `early-days-5-7-round2.txt`, list in `early-days-5-7-round3-list.txt`):

| set | visit min / day r2 → r3 | early days r2 → r3 (of which 1–2 places) | outside the interests |
|---|---|---|---|
| mixed | 220 → 220 | 1 (1) → 3 (1) | 0 |
| culture | 206 → 200 | 3 (2) → 5 (0) | 0 |
| popular | 224 → 223 | 0 → 8 (2) | 0 |
| nature | 162 → 153 | 15 (9) → 23 (9) | 0 |
| food | 219 → 223 | 0 → 10 (0) | 0 |
| shopping | 237 → 237 | 0 → 2 (0) | 0 |
| experiences | 220 → 219 | 3 (3) → 3 (2) | 0 |
| fse | 243 → 243 | 0 → 2 (0) | 0 |
| surprise | 219 → 223 | 1 (0) → 1 (0) | 0 |
| all | 229 → 229 | 0 → 2 (0) | 0 |

"Early" = the tool's fixed test: the last visit ends by 12:30 with less than 180 visit minutes. Culture and nature lose visit minutes on purpose (Botanical Garden, Gallery now optional). Normafa-only days outside nature: gone (round-3 first run: 5).

**Independent schedule check, 300 Budapest plans:** 1,650 days, 2,895 opening-hours checks, 6,306 transfers, **0 problems** (`measure/indep-300.txt`).

## 5. Checks (`checks/`)

- `bud-boundary`, `bud-closeout` (242), `bud-cruise-suggest`, `bud-mixed-dates` (318), `bud-action-save` (15), `bud-new-requests-gate` (23), `bud-preview-gates`: all pass.
- `bud-i18n` on the three samples (94 plans generated + edited): 0 untranslated.
- Guide: data check 0 problems; hours test 27/27.
- `tsc`: exit 0; eslint on the 15 changed files: exit 0; `next build --webpack` on a clean copy with the final files: exit 0 (`checks/build-clean.txt`).
- Label check on the local site (fake Supabase, `next dev`): Parliament and Matthias show «👀 زيارة خارجية», desktop and 375 px. An emulated viewport, not a real phone.

**Limits:** the samples are winter dates; the measurement covers flexible, February and July. Normafa and cave transit are estimates. No real phone.

**Files changed (15):** `barcelonaV2Timeline.ts` (approach margin, morning alignment, lunch inside: opt-in), `barcelonaV2Resolve.ts`, `planCustomizations.ts`, `plannerTimingGuard.ts` (pass the two fields), `plannerTypes.ts`, `cityPlannerModule.ts` + `v2CityPipeline.ts` + `savedPlanCity.ts` (`forTripDays`, `placesNotForTrip` request), `plannerDayBuilder.ts` (two optional reasons), `cityDayBalance.ts` (`enoughMinutes`, `noMoves`), `budapestMetadata.ts`, `budapestCityModule.ts`, `budapestCatalog.ts`, `planText.ts`, `SmartPlannerV2Day.tsx`.
