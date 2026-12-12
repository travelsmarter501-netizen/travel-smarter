# Budapest "add" button: ranking by the trip's interests (2026-12-02), proposal

**State:** review and measurement only. This was done on branch `fix/budapest-add-ranking`, which starts from `fix/budapest-experience` 85ae8d3. Nothing in the app is changed, nothing is pushed and nothing is published. Implementation waits for the owner's choice (section 5).

## 1. How the list works today (`app/lib/planner/planCustomizations.ts` → `addCandidates`)

Candidates, in this order:
1. the day's own optional suggestions;
2. unused places in the day's own area;
3. unused places in a "strong" or "medium" neighbouring area.

Inside each group, places are sorted by general priority. At most 4 are offered (`MAX_ADD_OPTIONS`).

Budapest does not set `addAtBestPosition`, so:
- **Interests play no part.** The request's interests are ignored, and Prague's weak-match floor (relevance under 3 is never offered) does not apply.
- **The end-of-day trial.** A place is offered only if it can go at the **end** of the day without a timing warning on that place. Other stops are not checked: the trial does not ask whether the whole day still has no schedule problem.

Prague (`addAtBestPosition: true`) works differently:
- matches (relevance ≥ 5) come first, and places under 3 are dropped;
- every position in the day is tried, with these rules:
  - the rebuilt day may have no schedule problem;
  - fixed sessions (tours, timetabled departures) keep their time;
  - the add may cost at most +30 min of travel;
- the cheapest position wins, and after-sunset minutes for daylight places count double.

## 2. What the 2026-12-02 symptoms really come from

- **The Buda Arboretum on nature-7 (7–13 Dec), day 1:** by area it is the **first** candidate. It fails the end-of-day trial because it closes at 16:00 in winter, and the day ends with the 15:40 cruise. Earlier in the day it fits with no problem (`measure/arboretum-positions.txt`). **The 4-item cap is not the cause.**
- **nature-5 day 2, all-7 day 3:** each mid-day slot that fits the Arboretum would push the timetabled evening cruise to a later departure. Even Prague's rule refuses that, so the Arboretum is not offered there under any option.
- **culture-7:** the Arboretum's relevance for culture is 2. With interest ranking it is correctly not offered.
- **Gozsdu Udvar on a nature trip:** its relevance for nature is 0. The current list offers it only because it is close by.
- **Wider effect (300 plans):** on nature trips, **431 of 527** offers (82%) are places with relevance under 3, mostly museums. On culture trips it is 154 of 299 (`measure/per-set.txt`).
- **A defect in today's Budapest list:**
  - **42** offers in the 300 plans break the day once they are added (0 in 1–4 days, 10 in 5–7, 32 in 8–10). The usual cause is that the lunch at Fakanál gets pushed outside its hours (`meal:fakanal`; `measure/current-add-breaks-lunch.txt`).
  - The cause is the end-of-day trial (section 1): it looks only at the added place's own warning. The action then saves the add.

## 3. The options measured

Measured with `bud-add-offers.mts`, which calls the real `addCandidates`. Every offered place is then added through `decidePlanChange` and the day is rebuilt with `applyPlanCustomizations`, as the save action does.

| key | what changes |
|---|---|
| `cur` | nothing (today) |
| **A** `rank` | interest ranking + the weak-match floor; still tried at the end of the day (daylight positioning kept) |
| A′ `rankNoFloor` | A, but weak matches still offered, last |
| **B** `best` | `addAtBestPosition: true` for Budapest = exactly Prague's path |
| B′ `bestNoFloor` | B, but weak matches still offered, last |

## 4. Results: 300 plans

The 300 plans are 10 interest sets × 1–10 days × 3 date cases, from `bud-long.mts` on 85ae8d3. Full tables are in `measure/summary-300.txt`.

### 1–4 days (the lengths live in production)

| | days with an offer | offers under relevance 3 | Arboretum offered (days) | add breaks the day | offers placed mid-day | travel added (avg) | day end cost (avg) |
|---|---|---|---|---|---|---|---|
| cur | 92% | 7% (38 days) | 14 | 0 | 0 | 18.8 min | 40.6 min |
| A | 91% | 0 | 9 | 2 | 0 | 19.4 | 41.2 |
| **B** | **91%** | **0** | **24** | **0** | 508 of 1024 | **15.8** | **31.8** |

### 5–7 days (the branch's new lengths)

| | days with an offer | offers under relevance 3 | Arboretum offered (days) | add breaks the day | offers placed mid-day | travel added (avg) | day end cost (avg) |
|---|---|---|---|---|---|---|---|
| cur | 55% | 38% (97 days) | 30 | 10 | 0 | 19.9 | 39.3 |
| A | 44% | 0 | 17 | 4 | 0 | 19.8 | 34.0 |
| **B** | **49%** | **0** | **34** | **0** | 226 of 464 | **18.7** | **26.2** |
| B′ | 59% | 36% | 90 | 0 | 392 of 721 | 18.1 | 28.5 |

### All lengths

| | days with an offer | offers under relevance 3 | add breaks the day |
|---|---|---|---|
| cur | 50% | 30% | 42 |
| A | 41% | 0 | 21 |
| B | 45% | 0 | 0 |
| B′ | 54% | 28% | 0 |

**Days with an offer, per interest set** (B vs cur):
- nature 90% → 48%;
- culture 73% → 42%;
- shopping 34% → 41%;
- fse 32% → 38%;
- all 40% → 46%;
- the other sets ±2 points.

The nature and culture days that lose their offer only had places under relevance 3. On long trips, those interests have no unused matching place nearby.

**"Add breaks the day"** means that after the add, the rebuilt day has a schedule problem, such as a meal outside its hours or an overlap. No option ever gave the added place a timing warning, and the action never refused a place the list had offered (0 in every option).

**Day end cost** means how much later the day ends, beyond the added visit itself: the travel and waiting the add costs.

### The four 7–13 Dec target plans (`measure/targets-7-13-dec.txt`)

- **nature-7 day 1:** B offers the Buda Arboretum (relevance 8), at 12:00–13:00 before the cruise, which keeps its 15:40 departure. A does not offer it: the end-of-day trial fails.
- **Gozsdu Udvar:** no longer offered on nature trips under A or B.
- **The Museum of Ethnography on nature-5 / nature-7** (relevance 0): it is in today's list and drops out under A and B. Adding it by hand on a culture trip still works (`bud-add-held-out`, below).
- **culture-7:** under B only day 4 keeps an offer (the Botanical Garden, relevance 3). Today's offers there were Váci utca / Gozsdu / Margaret Island at relevance 2.

### Saved-plan action tests

Run with each option switched on temporarily in the Budapest module; the switch was reverted afterwards.

| test | cur | A | B |
|---|---|---|---|
| `bud-action-save.mts` | 15 / 15 | 15 / 15 | 15 / 15 |
| `bud-add-held-out.mts` | 7 / 7 | 7 / 7 | 7 / 7 |

The PASS lines are identical in all three runs (`checks/`).

Gap in the test: `bud-action-save` picks its "valid add" from `planAddOptions` **without** the saved request, while the page and the action pass it. It passes under A and B only because the place it picks (Duna-korzó) is also in the ranked list. Under the chosen option, the test should pass the request.

### Unchanged (verified)

- **Plan generation:**
  - Budapest: 300 plans generated with the measured code are byte-identical to 300 generated on a clean 85ae8d3 copy, once the per-plan timing field `ms` is removed (section 6).
  - Generation code does not import `planCustomizations.ts` at all.
- **Prague and Barcelona:** the "add" lists of their 300-plan sets are identical to 85ae8d3. Prague already takes the path B describes.
- **Day limits:** not touched.

## 5. Recommendation: B (Budapest takes Prague's path, `addAtBestPosition: true`)

**What B fixes:**
- every offer matches the trip (0 under relevance 3, against 30% today);
- the Arboretum is offered where it fits, nature-7 day 1 included;
- Gozsdu is no longer offered on nature trips;
- no add breaks the day (0, against 42);
- added places cost less travel and waiting.

**What it costs:**
1. **Fewer days have an offer:** 50% → 45% over all lengths, and 1–4 days 92% → 91%. On long culture and nature trips the button is often empty, because nothing nearby matches. This is the rule the owner accepted for Prague: "an empty offer is better than an unrelated one". B′ keeps those offers at the bottom of the list instead, at the price of 28% off-interest offers.
2. **Where an added place goes:** about half the offers go into the middle of the day, not at the end. The visits after it shift; fixed sessions keep their time, the lunch is re-placed, and the extra travel is at most +30 min. This is how Prague works, but in Budapest **it also changes the live 1–4-day plans** once merged to `main`.
3. **Not included:** Prague's `rejectEditsThatBreakHours`, which refuses a move or duration change that breaks hours. That is a separate decision.

**A is not recommended:**
- it keeps the end-of-day trial, so the December Arboretum case is not fixed;
- 21 adds still break the day;
- it empties more days than B.

**The implementation, once B is approved, is small:**
- `addAtBestPosition: true` in `budapestCityModule.ts`;
- the test change above;
- re-run the checks.

The measurement hook `addRankedByInterests` (`add-ranked-hook.diff`) is only needed if A or A′ is chosen.

## 6. How to reproduce

The hook `add-ranked-hook.diff` must be applied for the A variants. Without it, `rank` equals `cur`.

```bash
export ROOT="$(pwd -W)" NODE_OPTIONS="--conditions=react-server"
npx tsx docs/budapest/tools/bud-long.mts out/bud300.json budapest 1,2,3,4,5,6,7,8,9,10
npx tsx docs/budapest/tools/bud-add-offers.mts out/bud300.json out/offers300.json
node docs/budapest/tools/bud-add-offers-summary.mjs out/offers300.json --sets
npx tsx docs/budapest/tools/bud-add-offers.mts targets out/targets.json
npx tsx docs/budapest/tools/bud-add-position-probe.mts
npx tsx docs/budapest/tools/bud-add-day-probe.mts out/bud300.json nature-6-flex:4:great-market-hall
```

## 7. Seen on the way (not changed, not part of this ticket)

- **The later start on cruise days is not kept after an edit.** The round-4 later start (`lateStartForDeparture`) applies only to the generated day. Once the customer edits that day, the rebuilt day starts at 09:00 again. Example: nature-7 day 1 starts at 10:30 as generated, and at 09:00 after any add (`measure/arboretum-positions.txt`).
