# Budapest: interest fill + content round (2026-12-03) — NOT published, parked

Branch `feat/budapest-interest-fill` (from main db294c8). **Do not merge or publish as is**: it lowers acceptance of requests that
production sells today (section 4). Owner decision (2026-12-03): stop the "10 days for every interest" goal for now, keep the production
limits as they are (clear, not phrased as advice), keep this work on its branch with its results and sources, start no planner project now.
Useful pieces may later move to the guide in a separate change.

## 1. Limits actually available in production (unchanged by this branch)

`app/lib/planner/tripLengthLimits.ts` on main (live since a164c36 / 0e81195):
- Budapest 1–9 days; 10 days only when every interest is chosen.
- Culture only: up to 7 days. Popular only: up to 8. Food only: up to 8. Nature (nature / beaches) only: 1 day.
- 8+-day requests and dated trips over 24–26 Dec / 31 Dec / 1 Jan are built and judged on the server before the order
  (`budapestPlanAcceptance.ts`); a failing request is refused before payment.

## 2. What the branch contains

### 2a. Code changes (policy and engine, mixed into the same branch as the content)
- `tripLengthLimits.ts`: `TRIP_LENGTH_RULES` emptied (all caps removed, no limit text); the old Budapest caps kept as
  `CHOSEN_CONTENT_RULES` (= how many days the chosen interests fill alone, `chosenInterestContentDays`); `interestFillNote`
  («بنركّز على اهتماماتك وبنكمّلها بتجارب متنوعة.» + en / he).
- `budapestMetadata.ts`: interest fill. A trip longer than `chosenInterestContentDays` also scores places of RELATED interests
  (`FILL_RELATED`) at 0.29 × their weight (always under the chosen interests' places); never gozsdu-udvar / the cruise
  (`NEVER_FILL`), never evening places; a nature request fills from `OUTDOOR` places only; a weak chosen match (< 3) counts only as fill.
  `budapestWorthRelevance`: on a fill trip a strong related place (weight 7+) counts as worth it for the check.
- `budapestCityModule.ts`: `relevanceThresholdFor` steps down through fill levels only on fill trips (other trips: 3 as before).
- `v2CityPipeline.ts` / `cityPlannerModule.ts`: `placeRelevance(..., days)` and the threshold context get the trip length / interests.
- `budapestPlanAcceptance.ts`: the judge uses `budapestWorthRelevance`.
- `PersonalizedPlanWizard.tsx`: the fill note under the interests.
- NOT done: the check before payment is NOT extended to the newly opened lengths (e.g. nature 2–7 days would be sold unchecked).

### 2b. Content (data only; planned on trips of 8+ days, `TEN_DAY_PLACE_IDS` / `TEN_DAY_FOOD_IDS`)
Official pages read 2026-12-03:

| id | Place | Facts used | Source |
|---|---|---|---|
| cave-church | Cave Church (Sziklatemplom), Gellért Hill | Mon–Sat 9:30–19:30, Sun closed; no visits during the 17:00 Mass (planned to end by 17:00); 1,400 HUF with audio guide | sziklatemplom.hu/latnivalok/ |
| memento-park | Memento Park (new area `budateteny`) | daily, Nov–Apr 10–16, May–Oct 10–18; 3,000 HUF; bus 101B/101E/150 from Kelenföld (M4) | mementopark.hu/jegyek/, /en/tickets/, /megkozelites/ |
| zugliget-chairlift | Zugliget Chairlift (Libegő), upper station point | monthly hours (Jan 15:30 … May–Aug 19:00 … Nov–Dec 15:30); maintenance "Mondays on even weeks" (never planned on Monday); closed 24 Dec 2026, 1 Jan 2027 regular; 3,000 / 4,000 HUF; 2027 maintenance weeks unpublished (Apr/Oct 2027 excluded) | bkv.hu/en/content/chairlift_information, /zugliget_chairlift_en |
| childrens-railway | Children's Railway, Normafa station point | calendar Dec 2026–May 2027 only; no Monday trains (Sep–Apr); winter weekday trains ~hourly 9:10–16:00, ~42 min end to end; adult 1,000 HUF, cash on board / ticket offices | gyermekvasut.hu/menetrend/ (+ ctst2, cts pages), /dijszabas/ |
| natural-history-museum | Hungarian Natural History Museum | Tue–Sun 9–17, cashier 16:30, Mon closed; 3,000 HUF; Ludovika tér 2-6 | nhmus.hu/en/contact-us, /en/prices |
| agriculture-museum | Museum of Agriculture (Vajdahunyad Castle) | Tue–Sun 10–17, last admission 16:30, Mon closed; closed 24–26 Dec, 1 Jan (and 1 Nov); 3,600 HUF incl. Gatehouse Tower | mezogazdasagimuzeum.hu/information/opening-hours, /entrance-fees |
| normafa-sihaz (lunch) | Normafa Síház | Tue–Fri 12–22, Sat–Sun 11–22 (Monday not listed); Eötvös út 59; meals planned to end by 21:00 | normafasihaz.hu |

Coordinates: Google Maps places (2026-12-03). Walking pairs: 896 new pairs from the FOSSGIS OSRM foot table (`bud-walks-add.mts`).
Not done: photos (Commons), en/he texts, the guide, photo credits. Not added: the Castle funicular (transport, 15 min), the Elizabeth
Lookout (parkerdo.hu refused automated reading), Vasarely Museum (site HTTP 520), Sas-hegy (hours not on the page), Hospital in the Rock
and Pál-völgyi Cave (age conditions), Parliament / Matthias interiors (owner decision pending).

## 3. Measurements (local, 10 interest sets × 5 date cases: flexible, 7 Dec 2026, 2 Jan 2027, 11 Feb 2027, 17 Jul 2027)

Interest fill alone (500 plans, 1–10 days, vs main db294c8):
- lengths within the old caps: identical plans; 0 requests that main accepts are refused.
- 8–10 days barely moved: culture 0/15 → 0/15, nature 0/15, popular 3/15 → 3/15, food 6/15 → 7/15.
- cause: long trips get thin single-area days (Aquincum, the zoo, Normafa or Szemlő alone), not a missing threshold level; opening every
  related place at once (experiment) changed nothing material.
- Catalog: 39 places / ~41 visit hours; culture-only pool ~29 h (below the 30 h of 10 × 180 min), nature-only ~20 h.

Content round on top (150 plans, 8–10 days): accepted **56 → 42** (main → branch).

| set | main 8/9/10 | branch 8/9/10 |
|---|---|---|
| mixed | 0/3/1 | 4/1/1 |
| culture | 0/0/0 | 0/0/0 |
| popular | 3/0/0 | 2/1/0 |
| nature | 0/0/0 | 0/0/0 |
| food | 4/2/0 | 3/0/2 |
| shopping | 5/3/0 | 4/3/1 |
| experiences | 4/3/1 | 3/2/0 |
| fse | 4/5/0 | 2/1/1 |
| surprise | 3/4/1 | 1/1/1 |
| all | 2/3/5 | 4/3/1 |

Failing days without a documented lunch, by the area before lunch: Buda hills 30, Memento (Budatétény) 30, Ferencváros (weekends:
Púder is weekdays only) 24, Óbuda 15, Lipótváros 14, Szemlőhegy 14, Castle Hill 13. A "light day" allowance (1–2 days of 90+ min with a
meal) would not rescue them (most also fail food or other rules).

## 4. Regressions (accepted on main, refused on the branch) — 34

mixed-9-dec, mixed-9-feb, mixed-10-feb, popular-8-flex, food-8-feb, food-9-flex, food-9-dec, shopping-8-jul, shopping-9-flex,
experiences-8-jan, experiences-8-jul, experiences-9-flex, experiences-9-jul, experiences-10-dec, fse-8-dec, fse-8-jan, fse-8-feb,
fse-9-flex, fse-9-dec, fse-9-jan, fse-9-feb, surprise-8-flex, surprise-8-dec, surprise-8-feb, surprise-9-flex, surprise-9-dec,
surprise-9-feb, surprise-9-jul, all-8-flex, all-9-jan, all-10-flex, all-10-dec, all-10-jan, all-10-feb.
(id = set-length-date case; most fail "food" on a day built around a new outer-area place, some "transfers" / "activities".)
Gains (refused on main, accepted on the branch): 20.

Interpretation: adding places and losing acceptance does not show the places are bad or that 10 days is impossible; it shows the
current planner does not use them well (outer areas become their own thin days without a lunch, and existing good days lose places).

## 5. Reproduce

`docs/budapest/tools/bud-long.mts` (plans), `bud-accept.mts --json` (verdicts, run in the worktree of the code that built the file),
`bud-fill-compare.mts` (before/after table). Commands in each tool's header.
