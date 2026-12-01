# Budapest: the Barcelona experience (fix/budapest-experience, 2026-11-21)

Branch `fix/budapest-experience`, on top of the docs commit `bf5b92e` (code = `main` a48592b, live since 2026-11-16).
Not committed, not pushed, not deployed. Nothing changed in payments, prices, permissions, the database or existing purchases.
**Status: under the owner's review (not approved).** Round 2 of the review is section 6; round 3 is section 7; **round 4 (closing this round) is section 8 and supersedes earlier sections where they differ.**

## 1. What was different from Barcelona, and why

| | Barcelona | Budapest (production) | Kind |
|---|---|---|---|
| Trip length | 1–10 days, any interest | at most 4 days; culture only / popular only 3; nature only 1 | deliberate launch limit |
| Where the visitor is stopped | nowhere | chooses 4 days, then told at the interests step to shorten | display |
| Places for plans | many; no interest filter (unselected sights fill the days **silently**) | 22 places, 1,340 visit minutes (Prague: 44 / 2,610) | data shortage (main cause) |
| Interest filter | none | places must match the interests (threshold 5 → 3) | engine, shared with Prague |
| Whole-trip caps | museums / shopping groups | "1 big museum" and "1 shopping place" per trip, whatever the length | engine |
| Lunch | named restaurant | lunch break where no restaurant fits; the day cost has no lunch term, so a break (no walk) looks cheaper | engine + data |
| Holiday note | none | a long list of dates in the questionnaire AND on the plan | display |
| Tickets summary | none | one long line | display |

Barcelona is not flawless: about 6 hours of visits a day, "surprise me" days wait 116–130 minutes a day, and it adds places outside the
chosen interests without saying so. Prague (same engine as Budapest) has the same long-trip weakness on narrow interests (nature only,
10 days: 2.3 places a day; `data/long-trips/prague.csv`).

## 2. What changed on the branch

**Data**: 9 places and one lunch restaurant (official sites read 2026-11-21; source on each entry; OSM points; OSRM walking routes).
House of Terror, Holocaust Memorial Center, Castle Museum, Buda Castle Palace terraces, Castle Garden Bazaar, Liberty Square, Danube
Promenade, Liberty Bridge, ELTE Botanical Garden; Fakanál (Great Market Hall gallery). Year-end holiday hours not published there are
planning exclusions, as before. No photos for them yet.

**Engine** (Budapest opt-ins; Barcelona and Prague generation byte-identical, 162/162 plans each):
- whole-trip caps grow with the trip (+1 per 3 days; with the interest, the whole group);
- a day whose lunch is a break tries orders of the same places that put lunch next to a restaurant (kept only when the final schedule has
  a restaurant lunch, no new problem, the travel rule holds, cost +25 at most, no other day weaker);
- ~~a later start before a museum opening~~ **removed in round 3** (it moved the idle time to the morning; section 6.3);
- legs built once per pair (speed).
- ~~core sights outside the chosen interests fill the trip~~ **not approved; removed from the code in round 3.**

**Questionnaire and plan**: Budapest 1–7 days for every interest (one destination limit of 7; 8–10 disabled with one line in the duration
step); no holiday note in the questionnaire; one short line on an undated plan; tickets on separate lines **for Budapest only** (Prague keeps
its one-line summary; checked on a rendered Prague plan).

## 3. Measurement sets (why the counts differ)

| Set | Plans | Days | Where |
|---|---|---|---|
| Launch table (2026-11-16) | 108 = 9 interest sets × 1–4 days × 3 date cases | 270 | `data/quality-r5/launch/` |
| Round 1 (this file's first version) | 162 = 9 sets × lengths 1, 3, 4, 5, 7, 10 × 3 date cases, plus 45 = 5 sets × 6, 8, 9 days × 3 | 810 + 345 | `budapest-before.csv`, `budapest-after.csv`, `budapest-after-6-8-9.csv` (**the round-1 summary said "216 plans": wrong, it was 162 + 45**) |
| **Round 2 (this review)** | **270 = 9 sets × every length 1–10 × 3 date cases**, before and after | 1,485 | `groups.md`, `restaurants.txt` |

Date cases: no dates; Thu 11 Feb 2027; Sat 17 Jul 2027. Generated straight through the planner (the questionnaire's length rule not
applied), so 8–10 days could be measured. "Before" = production code `bf5b92e` exported read-only (it reproduces the round-1 before-file
exactly, 162/162). "After" = the branch defaults (fill OFF).

## 4. Results by group (round 2; full tables with worst cases: `data/long-trips/groups.md`)

Visit minutes / known travel / morning gap / waits per day, lunch breaks, first visit, last visit end (averages):

| Group | interests | before | after |
|---|---|---|---|
| 1–4 (served) | mixed | 216 / 48 / 4 / 41, 8/30 breaks, 09:04–16:11 | 206 / 48 / 0 / 56, 3/30, 09:00–16:37 |
| 1–4 | culture | 205 / 47 / 16 / 52, 2/30, 09:16–16:22 | 223 / 46 / 8 / 49, 2/30, 09:08–16:49 |
| 1–4 | nature | 156 / 34 / 42 / 18, 9/30, 09:42–14:10 | 163 / 49 / 18 / 31, 9/30, 09:18–15:09 |
| 1–4 | surprise | 221 / 59 / 0 / 52, 6/30, 09:00–16:21 | 226 / 64 / 4 / 49, 9/30, 09:04–17:02 |
| 5–7 (proposed) | mixed | 187 / 28 / 14 / 40, 10/54, 09:14–14:43 | 231 / 35 / 6 / 34, 12/54, 09:06–16:12 |
| 5–7 | culture | 146 / 23 / 8 / 65, 9/54, 09:08–13:42 | 207 / 32 / 10 / 40, 14/54, 09:10–15:44 |
| 5–7 | nature | 102 / 13 / 67 / 36, 18/54, 10:07–12:40 | **131 / 22 / 33 / 36, 22/54, 09:33–13:18** |
| 5–7 | surprise | 192 / 41 / 17 / 43, 14/54, 09:17–14:55 | 218 / 54 / 3 / 34, 18/54, 09:03–15:57 |
| 8–10 (trial) | mixed | 129 / 17 / 40 / 46, 18/81, 09:40–13:10 | 179 / 25 / 18 / 29, 27/81, 09:18–14:18 |
| 8–10 | nature | 68 / 10 / 66 / 74, 18/81, 10:06–11:23 | 87 / 16 / 52 / 53, 29/81, 09:52–11:56 |

Single waits of 60 min or more: 1–4 days 15 → 5 of 270 days; 5–7 days 39 → 12 of 486; 8–10 days 141 → 43 of 729.
**New bad case (1–4 days): mixed 3 days, no dates, day 1** — Liberty Square 09:00–09:20, then nothing until lunch at 12:30 (171 min), the
Basilica and the Opera tour in the afternoon. Not caused by the lunch stage or the order review (same with both off): the day's places
(chosen when the new places changed the day split) are a light day built around the Opera tour times. Not fixed in this round.
Independent schedule check on the 270 plans: section 6.6.

**Reading:** 5–7 days are at or above the 1–4-day level for every interest set **except nature only** (131 visit minutes a day, last
visit about 13:20, 22 of 54 lunches are breaks). Nature only 5–7 days is not ready with the fill OFF. Ending before 15:00 is a signal to
look at a day, not a verdict on its own (a day can end early by design, e.g. with a long museum).

## 5. Holidays (unchanged)

The blocked dates (24–26 Dec 2026, 31 Dec 2026, 1 Jan 2027) stay; closed vs unconfirmed vs not served kept apart as before.

## 6. Round 2 review (2026-11-21, owner's 8 points)

### 6.1 Local review copy on a fake database
The dev server reads `.env.development.local` (gitignored, local only): Supabase URL = the in-memory fake database
(`scratchpad/fix/mock-review.mjs`, port 54330), payments `disabled`. Production settings untouched. Signing in with any test email
works; creating, editing (start time, places) and deleting plans was tried end to end (fake database calls:
`begin_owner_plan_generation`, insert, `replace_owned_plan_content`). Data is in memory: a restart of the fake database clears it.

### 6.2 Core sights fill (proposal; `data/long-trips/nature-culture-7-relevance.md`)
Nature 7 days (11–17 Feb 2027), every visit with its relevance to the chosen interests:
- fill OFF (default): 12 visits "your interest" (610 min) + 4 weak matches (175 min) over 7 days, about 112 visit minutes a day; days like
  Margaret Island alone from 12:00, the National Gallery alone, the Botanical Garden alone.
- fill ON (proposal): the same 16 visits + **9 places added only to fill the trip (660 min)**, with the note.
Culture 7 days: fill OFF 19 + 6 visits (1,325 min); fill ON adds 1 place (150 min).

### 6.3 Heroes' Square before / after (`data/long-trips/heroes-square-before-after.txt`)
Same plan, same day (culture 3 days, day 3): before 09:00–09:20 Heroes' Square, 10:00 museum; after 09:15–09:35, 10:00 museum. Same
order, same places; idle (morning gap + waits) 51 → 51 min: **15 minutes of waiting moved to the morning, the day is not better.**
Over the 11 days shared by both runs: idle 527 → 557, morning gap 0 → 165. A real improvement would be an order change (e.g. Vajdahunyad
first); not built. The chosen start is always kept (`bud-start-respect.mts`: 09:00 and 09:30 kept exactly).

### 6.4 Restaurant policy (read only; `data/long-trips/restaurants.txt`)
- **The rule:** one set of used places for the whole plan (`barcelonaV2Resolve.ts`), filled day by day, lunch then the optional dinner. It
  comes from the first Barcelona planner (initial commit, 2026-09-27: "no place ID is ever suggested twice anywhere"); it is not a written
  product decision in PRODUCT_SPEC. Since 2026-11-10 (Prague, `reuseWhenNoneLeft`) a used restaurant may be used again when no other one
  fits, labelled «نفس مطعم يوم سابق»; so it does not by itself cause lunch breaks.
- **Lunch breaks come from the area and hours:** before 1–4 days 44 breaks (32 with no lunch restaurant in the area at all, 12 with one
  there that did not fit: closed then, or too far for the detour); after 46 (5 / 41): the new places put more lunches at the south end of
  Castle Hill (21 Restaurant and Pierrot are at the north end) and at the Market Hall on Sundays / Saturday afternoons (Fakanál closed).
- **A dinner suggestion does take a later day's lunch restaurant:** the optional dinner of an earlier day marks the restaurant used, so a
  later lunch there is labelled «نفس مطعم يوم سابق» although the customer may never have gone to the dinner. Lunches reused only because
  of an earlier optional dinner: before 1 / 15 / 54 (groups 1–4 / 5–7 / 8–10), after 1 / 9 / 29. Not changed (owner: no change now).

### 6.5 The 47 deleted files (read only)
47 tracked files (41 Barcelona photos, 3 videos, 3 site images) are missing from the working folder of the OLD worktree `tp-bud`
(`feature/budapest`, in the system Temp folder): not a git deletion (nothing staged or committed), caused by a Temp cleanup that also
removed packages from that worktree's `node_modules`. All 47 are present in the main project folder (branch `fix/budapest-experience`,
no changes under `public/`); the build ran there. No effect on the branch or the build. Nothing restored or deleted.

### 6.6 Checks (round 2)
Independent schedule check on the 270 "after" plans: 1,485 days, 0 problems. `bud-i18n` 5,910 plans (generated + edited), 0 untranslated.
`bud-boundary`, `bud-closeout` (242), `bud-cruise-suggest`, `bud-mixed-dates` (322), `bud-action-save` (15), `bud-new-requests-gate` (23),
`bud-start-respect` (4): all pass. `tsc` and `eslint` clean. Output: `data/long-trips/checks-r2.txt`. Not checked: a real phone, Safari,
a real purchase, a production build of round 2 (round 1's build passed).

Note: the round-1 files `budapest-after.csv` / `budapest-after-6-8-9.csv` and the `example-*-after.txt` files were made with the core-sights
fill ON (round 1 default); round 2's `groups.md` is with it OFF.

## 7. Round 3 (2026-11-21, the owner's decisions)

**Fixes.**
1. **No core-sights fill; nature content instead.** The fill code is removed. Two nature places inside the city, official sources:
   the Normafa forest loop (normafapark.hu route «Körút a Normafánál»: 6.6 km, 2.0 h, +234 m; open forest, planned in daylight only, up to
   the monthly sunset estimate; the Elizabeth Lookout tower itself is reported closed and is not scheduled) and the Szemlő-hegyi Cave
   (dunaipoly.hu: every day except Tuesday, tours on the hour 10:00–16:00, about 1 h, closed 24–26 and 31 Dec and 1 Jan). Not added:
   Pál-völgyi Cave (no entry under 5: an age condition the questionnaire cannot know), Buda Arboretum (hours not readable), Kopaszi-gát
   (site unreachable), anything outside the city.
2. **Later start removed** (timeline, metadata flag and the four call sites restored to `bf5b92e`). A start the customer chose is untouched.
3. **The mixed 3-day regression and the 1–4-day drift.** Cause: the places added for longer trips also entered 1–4-day plans and reshuffled
   them (Liberty Square in the morning instead of Margaret Island, etc.). Fix: the added places (and the growing caps) plan **only trips of
   5+ days** (`placesNotForTrip`; still addable by hand); 1–4-day thresholds are counted over the published set. Plus a bounded
   long-wait stage: a day with one wait of 90+ min takes a place from (or swaps with) another day of a linked area, judged like the other
   moves (both days on the final schedule, no other day weaker, a clear gain for the trip).
4. **Optional dinner = a suggestion.** Budapest only (`flexibleMeals.optionalDinnersApart`): a dinner suggestion no longer marks its
   restaurant as used for later lunches; dinner suggestions still avoid each other and the lunches; a changed dinner suggestion does not
   count as a weaker day in the review. Also: Fakanál is not the lunch of a day that visits the Great Market Hall after lunch
   (`onlyAfterStop`; it had pushed the hall past its Saturday 15:00 closing). Prague and Barcelona: 162/162 plans identical each.

**Results** (same 270 requests, production code vs branch; `data/long-trips/focus-r3.txt`; the round-4 files replace the other round-3 tables):
- **1–4 days (published):** visits per day unchanged for every interest set; lunch breaks 44 → 11 of 270 days; 6 days worse by the fixed
  test (visits -30, waits +30, travel +15, restaurant lunch lost, or a new 60-min wait): 5 are the long-wait stage fixing production days with
  130–190 min of waiting (shopping 3/4 days, surprise 2 days: day 1 waits 192 → 29, paid with travel +28 on that day and -45 visit minutes
  on another), **1 is a real regression left open**: food+shopping+experiences 4 days, day 1 (waits 121 → 192) — the better order is
  refused because another day's lunch would lose 65 minutes.
- **Mixed 3 days (no dates):** identical to production again (the 171-min gap is gone).
- **Nature 5 / 7 days:** visits 122 → 179 / 87 → 138 min a day, waits + morning gap 93 → 35 / 109 → 53, travel 15 → 43 / 12 → 24,
  lunch breaks 6 → 7 / 6 → 9. Nature 7 still has one-place days (the Botanical Garden alone with a 135-min wait; Normafa alone).
- **Culture 7 days:** visits 125 → 189, waits + gap 70 → 40, travel 19 → 29, lunch breaks 3 → 6.
- **5–7 days, all sets:** visits up 17–61 min a day, travel up 5–18, lunch breaks up for most sets (e.g. mixed 10 → 19 of 54).
- The per-day "worse" test is not a fair test for 5–7+ days (the days are rebuilt with other places); averages and worst cases are in
  `groups-r4.md`.

**What still blocks the requested lengths.**
- **Nature only, 5–7 days:** too few nature places inside the city (157 visit min a day for 5–7 days, last visit about 13:50); more
  in-city nature needs official data (e.g. the Children's Railway and the Zugliget chairlift: timetables; Római-part; the Arboretum).
- **Lunch restaurants for longer trips:** lunch breaks rise with the length (areas without a verified restaurant: the south end of Castle
  Hill, Ferencváros, the Buda Hills, Szemlőhegy). Needs verified restaurants, not a rule change.
- **8–10 days:** 147–199 visit min a day (nature 107), last visit about 13:20–15:00, a third of lunches are breaks.
- Open: the food+shopping+experiences 4-day regression above.

## 8. Round 4 (2026-11-21, closing the round; no new places, no new search)

1. **The food+shopping+experiences 4-day regression (day 1 waits 121 → 192): fixed by plan quality, not by case.** When a plan still has a
   wait of 90+ min, the same request is also planned with the previous valid meal policy (an optional dinner counted as used, as before this
   round) and the plan with the lower cost is kept (cost = the review's day costs + 30 per lunch break + 1,000 per schedule problem; the
   alternative must win by 30). Generic hook `fallbackVariant` (Budapest only). That case: day 1 waits back to 121, lunch at Menza, as in
   production.
2. **Scope today.** Production (`main` a48592b): Budapest at most 4 days, culture only / popular only 3, nature only 1 (questionnaire and
   server). **This branch: 1–7 days for every interest set, nature only 7 days included** (questionnaire and server use the same rule,
   `tripLengthLimits.ts`), although nature only 5–7 days is not ready (below). Nothing of this branch is published.
3. **The 5+-day restriction of the added places is a TEMPORARY protection** of the published 1–4-day plans, not the final place-selection
   rule (code comment in `budapestCityModule.ts`).
4. **Normafa, corrected.** Sources read 2026-11-21:
   - route: normafapark.hu/turautvonalak/korut-normafanal (official park site of District XII): from Normafa Síház along the ridge to the
     Elizabeth Lookout, then on from the gravel area below the lookout; 6.6 km, 2.0 h, +234 m;
   - tower: closed since February 2026 per local, NOT official, sources: welovebudapest.com (2026-03-19), hungaryunlocked.com (updated
     2026-11-18); both say the summit area and paths are open; the tower's site (janoshegyikilato.hu) did not answer.
   - **Open:** the forest paths and the summit area (the loop). **Closed:** the tower. The planned visit is the walk; it does not need the
     tower. (Round 3's summary said "not scheduled" about the tower only; it read as if the loop were not scheduled. The loop is scheduled.)
5. **Kinds of days** (`bud-day-kinds.mts`): "wait" = a single wait of 60+ min; "incomplete" = under 120 visit min and no single visit of
   90+; "quiet" = otherwise light (under 180 visit min or at most 2 places), a valid choice (e.g. Normafa's 2-hour loop, the Zoo, a big
   museum); "full" = the rest. No visit length was changed.

**Results (production code vs branch, same 270 requests; `data/long-trips/groups-r4.md`, `worse-days-r4.txt`, `day-kinds-r4.txt`, `nature-culture-r4.md`, `checks-r4.txt`).**
- 1–4 days: visits per day unchanged for every set; lunch breaks 44 → 11; 5 of 270 days "worse" by the fixed test, all the long-wait stage
  fixing production days with a 130-min wait (shopping 3 and 4 days, surprise 2 days: day 1 gets a museum instead of waiting; another day
  loses 45 visit minutes, travel +28 on day 1). No real regression left in 1–4 days.
- 5–7 days, kinds of days (before → after), e.g. culture: full 9 → 31, incomplete 7 → 0, wait 12 → 1; mixed: full 24 → 43, wait 3 → 4;
  **nature: full 6 → 20, quiet 21 → 19, incomplete 21 → 7, wait 6 → 8 — not ready.**
- Generation time per plan (this machine, other work running): 1–4 days median up to 0.7 s, slowest 2.9 s (production code: 0.6 s / 1.3 s);
  5–7 days median up to 1.9 s, slowest 3.0 s.
- Prague and Barcelona: 162 / 162 plans identical each.
