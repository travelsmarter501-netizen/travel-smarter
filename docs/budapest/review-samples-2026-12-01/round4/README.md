# Round 4 (2026-12-01): culture distribution, House of Music, the cruise day, the 12 worse days

**State:** branch `fix/budapest-experience`, working copy on top of round 3 `1508093` (saved as the local tag `budapest-round3-1508093`). Not pushed, not published. Day limits not changed (the branch still allows every interest up to 7 days; see section 4).

Same requests: 7–13 Dec 2026, «Deák Ferenc tér», default start. Before: `../round3/plans-7-days-7-13-dec-round3.txt`. After: `plans-7-days-7-13-dec-round4.txt` ("all" unchanged; culture and nature changed).

## 1. Culture distribution

**Owner's test** (Castle Museum after lunch on the Parliament day, then Várkert and the Chain Bridge to the lighter castle day), first by hand on the same plan (`scratchpad whatif`):

| variant | Andrássy day | Parliament day | castle day |
|---|---|---|---|
| round 3 | Chain Bridge, Várkert, Terror, Opera, Andrássy: 240 min, gap 38 | 4 places, 125 min, ends 11:45 (half day) | 2 big museums, 305 min |
| A: museum only | unchanged | 215 min, ends 16:00 | 215 min, a 50-min gap |
| B (owner): + Várkert and bridge to the castle day | Terror 10:00, Andrássy, Opera: 195 min, longest gap 24 | 215 min | 6 places, 260 min, ends 17:05 |
| C: bridge as the crossing on the Parliament day | same as B | 230 min, longest gap 10 | 5 places, 245 min, ends 16:20 |

The engine now reaches a shape close to C by general rules, with no day number or place name in the code:
- **relieve** (new): a day with two big museums gives one to a half day (under 180 visit min, ending by 12:30, no big museum). Both days are judged: the giving day must keep 180+ visit minutes, the taking day stays at 300 at most, with no new after-dark time and travel +30 at most. The museum goes after the half day's lunch.
- **crossing companion:** a bridge that served only the moving place's bank goes first to a day that visits both of its banks. That rule decides only the DAY. The order inside the day is the clock's (see the correction below).
- **the giving day's order:** a move is tried with the giving day in up to 3 orders. Of those that pass, the one with the shortest wait is kept. This is what puts the House of Terror at its 10:00 opening before Andrássy, instead of a 68-min gap before the 15:00 OperaTour.
- **no shortage moved** (applies to every move): the giving day may not become a short day (under 180 min) when it was not one, nor start after 11:00 when it did not.
- Fixes found on the way:
  - A refused candidate no longer ends the review stage.
  - The same place can be judged under two rules.
  - The choice between moves no longer counts the Normafa day's built-in distance as isolation.

**Result (culture):**
- Andrássy day: Terror 10:00, Andrássy, Menza, Opera 15:00 (195 min, 38-min gap).
- Parliament day: Basilica, Chain Bridge, Liberty Square, Shoes, Parliament, Hungarikum, **National Gallery 14:45** (260 min, ends 16:45).

  **Correction (2026-12-02, owner):** on this day the Chain Bridge is a morning visit, 10:30–10:45, between the Basilica and Liberty Square. It is not the crossing to the Gallery: the Gallery comes after lunch, and the plan gives no bridge stop on the way. Variant C in the table above (bridge right before the Gallery) is the hand test, not what the engine produced. The engine was not changed to match the earlier wording.
- Castle day: terraces, Várkert, Castle Museum, 21 Restaurant, Bastion, Matthias (215 min, one museum).

The engine took the Gallery rather than the Castle Museum: both passed, and the Gallery cost 2 min less travel. Both are in the palace.

| culture | round 3 | round 4 |
|---|---|---|
| days under 180 visit min ending by 12:30 | 1 (day 3) | 0 |
| two-museum days | 2 (days 4, 5) | 1 (day 4: Holocaust Center + National Museum, 165 min; moving one would leave 75–90) |
| known travel | ≈278 | ≈284 |
| gaps of 45+ min (text measure) | 3 | 2 (day 1 before the cruise 51, day 4 before lunch 52) |

## 2. House of Music: the 167 minutes

- **Official rule:** entry every 30 min from 10:15 (:15/:45), last entry 16:15 (Fri 17:45), closed Monday and the first Tuesday (zenehaza.hu). The planner keeps it.
- **The 167 min is not on the Fine Arts day.** It is on the day the House of Music would leave. Before the review, that day was Vajdahunyad 09:00 + House of Music 10:15. Moving the House of Music leaves Vajdahunyad alone, 09:00–09:20, then nothing until the planner's lunch at 12:30: 167 min. That is the planner's own lunch window (12:30 earliest), not an official time.
- **In "all" the same Sunday holds Heroes', Fine Arts, lunch and the House of Music at 14:15,** because the other days are full and no day is left with one 20-min place.
- **Not forced:** on the culture trip, merging City Park leaves a day with nothing worth a day. The rejection is right; only its reason text was misleading.
- A real bug was found on the way: a giving-day check made the House of Music day "start 75 min later" (its 10:15 opening). Fixed: a giving day may start by 11:00.

## 3. Nature cruise day: a later start

Built as an opt-in in the shared timeline:
- **What:** a day that waits 45+ min for a timetabled departure (the Legenda cruise) starts later, up to 90 min in 15-min steps. It takes the latest start that keeps the departure, every place inside its hours and lunch by 13:30.
- **Where:** only the final schedule. The engine and review still choose orders on a 09:00 clock: in the clock check, a later start read as a morning gap and changed the culture cruise day's order, losing its restaurant lunch. It is decided only on a day with its lunch.
- **When not:** never when the customer chose a start (an edit's `startMinutes` = the timeline override) or with a breakfast.
- **Trip lengths:** 5+ days only (`forTripDays`).

**Nature day 1 (Mon 7 Dec):**

| | round 3 | round 4 |
|---|---|---|
| program | promenade 09:00, Liberty Bridge, Citadella until 11:20, Fakanál 12:30, cruise 15:40 | **promenade 10:30**, Liberty Bridge 11:25, Citadella 12:05–12:50, Fakanál 13:30, cruise 15:40 |
| gaps beyond travel | 45 + 96 min | **15 + 36 min** |

**The owner's order (promenade after lunch) was computed too:** Liberty Bridge 10:30, Citadella, promenade 12:20, then a lunch break (no restaurant) and 50 min before the cruise. Lunch still falls after the promenade, so that order is worse; the engine's order is kept.

The later start does not add content: nature days 4 and 7 stay content gaps.

## 4. Long nature trips

Nothing changed: no unsuitable museums, no longer visits, baths stay out of the program. The Széchenyi Bath appears only as the existing conditional suggestion; it is not new.

**For the owner:** the branch's limit (`tripLengthLimits.ts`) allows every interest up to 7 days, nature only included. Not changed, as instructed. If nature-only 5–7 days must stay closed in the release, that is a one-line rule awaiting a decision.

## 5. The 12 days worse than production (1–4 days; `measure/worse-1-4-explained.txt`)

Round 4 does not touch 1–4 days: plan for plan identical to round 3. No trip loses visit minutes.

| days | what happened | lunch | real regression? |
|---|---|---|---|
| popular 1 Feb, popular 1 Jul, food 1 Feb, food 1 Jul (day 1) | lunch break → Hungarikum | **improved** | travel +18 (53 → 71); waits −33 (52 → 19) |
| popular 2 Jul, popular 3 Jul (day 1) | lunch break → Fakanál; 55 visit min moved to day 2 | **improved** | waits +17 on day 1; trip visits equal |
| shopping 2 Jul (day 2) | lunch break → New York Café | **improved** | travel +18, waits +12, morning gap 60 → 0 |
| popular 4 Feb (day 2) | same restaurant; 75 visit min moved to another day (that trip's last lunch break became a restaurant) | indirect | waits −13; trip visits equal |
| surprise 3 Jul, surprise 4 Jul (day 1) | same restaurant; day 1 takes more (220 → 280 min) | — | **yes: travel +17** |
| surprise 3 Jul, surprise 4 Jul (day 2) | same restaurant; day 2 lighter (270 → 210) | — | waits 73 → 21 (better) |

- **Lunch-driven:** 8 of 12 (7 days a lunch break became a restaurant + 1 shift caused by one).
- **Real trade-off:** 4 days in 2 trips (surprise 3 and 4 days, July). One day carries more, with travel +17, and the next loses a 73-min wait.

## 6. Measurement (300 plans per city; `measure/`)

- **Prague and Barcelona:** 300/300 identical to `main`.
- **Budapest 1–4 days:** identical to round 3; 12/300 worse than production, explained above.
- **Budapest 5–7 days, the 21 plans that changed since round 3** (`r3-vs-r4-5-7.txt`):

| total over the 21 plans | round 3 | round 4 |
|---|---|---|
| short days (under 180 min, ending by 12:30) | 23 | 13 |
| days with a wait of 30+ min | 34 | 20 |
| travel | 5,983 | 5,871 |
| waits | 3,793 | 3,725 |
| morning gaps | 1,140 | 660 |
| two-museum days | 4 | 3 |
| lunch breaks | 13 | 11 |

- **Worse plans among them:**
  - surprise 7 flex: waits +56, travel +21, one more day with a 30+ min wait (two-museum day removed);
  - all 6 flex: travel +22, waits +32, one lunch break more;
  - all 7 flex: waits +62 because day 4 now takes a restaurant lunch (Hungarikum) and its cave moves to 15:00;
  - food 7 Feb: waits +104 but morning gaps −360;
  - shopping 7 Jul: one more short day, one lunch break fewer.
- **All 5–7 days:** early days 59 → 49 of 540; nature 23 unchanged (content).
- 8–10 days also changed (not offered; limit 7); not reviewed.
- **Independent check, 300 Budapest plans:** 0 problems.

## 7. Checks (`checks/`)

- Budapest checks: `bud-boundary`, `bud-closeout` (242), `bud-cruise-suggest`, `bud-mixed-dates` (319), `bud-action-save` (15), `bud-new-requests-gate` (23), `bud-preview-gates`. All pass.
- `bud-i18n` (92 plans): 0 untranslated. Guide data check: 0 problems. Guide hours: 27/27.
- `tsc`: exit 0. eslint on the changed files: no output. `next build --webpack` on a clean copy: exit 0.

**Changed files:**
- `barcelonaV2Timeline.ts`: later start, opt-in.
- `barcelonaV2Resolve.ts`, `planCustomizations.ts`, `plannerTimingGuard.ts`, `plannerTypes.ts`: pass the field through.
- `budapestMetadata.ts`: the cruise.
- `budapestCityModule.ts`: review rules, trip scoping.
