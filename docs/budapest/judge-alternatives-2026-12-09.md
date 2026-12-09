# Budapest: every suggested length judged (limited fix, prepared 2026-12-09, NOT published)

Branch `fix/budapest-judge-alternatives` (from main 7d44df1). Replaces the wider `4cf421b` (judge every request), which the owner did not
approve for publishing: «لا تنشر 4cf421b كاملًا».

## Defect fixed

On main dcd688e the suggestion after a refusal stopped at the first shorter length outside the check scope, so it could offer an unjudged
plan: culture only 10 days → "7 days", whose plan fails `judgeBudapestPlan` on 4 of 7 days.

## What changes

- **Direct requests: scope unchanged** (as published): judged only for 8+ days, dated trips touching 24-26 Dec / 31 Dec / 1 Jan, and nature
  only from 3 days (`budapestAcceptanceRequired`).
- **Every suggested length is built and judged** by `judgeBudapestPlan`, whatever its length (`preflightPersonalizedPlan` option
  `judgeAsAlternative`, used by `suggestedPlanLength`). None passes → only «عدّل الاهتمامات واحتفظ بكل الأيام», no length offered.
- **Pay time:** when the customer pays for the chosen suggestion, the server builds and judges that length again before creating the order,
  and the judged plan must be stored (`required`), so it is the plan delivered. The server knows the request is a suggestion from either
  of two signals: its own httpOnly cookie `ts_plan_alternative` (the answers hash of the suggestion it made, set on the server) or the
  draft's `shortenedFrom`. Neither can skip the check: each only adds it; with neither, the request is a direct request (published scope).
- Checkout: owner wording for the card, «اعتمد خطة N أيام» as an explicit choice, the interests step with the same length, dates and stay,
  coverage dates in the summary, «عم نجهّز خطتك ونتأكد منها…» while checking and «جاري التحويل للدفع…» only on the real redirect.
- Unchanged: engine, judge bar, delivery after payment, account owners' plans, payments, database.

## Known temporary gap (documented on purpose)

A customer who types a short length directly (for example culture only 7 days) gets the published scope: the plan is NOT judged, while the
same length offered as a suggestion is judged and would be refused. So it is **not** true that every Budapest plan sold passes the judge.
Today, 1-7-day Budapest requests are sold without the judge, **except** nature only from 3 days and dated trips touching the year-end days.

## Impact of judging all direct requests later (from the 400 existing plans, current engine; not done here)

Sample: 10 interest sets × 1-10 days × 4 date cases (no dates, 14 Jan, 11 Feb, 17 Jul 2027), no hotel.

- Already judged in the published scope: 140 plans (all 8-10-day plans + nature only 3-7), 90 refused (they get a judged suggestion).
- Outside the published scope: 260 plans. Judging them would refuse **138 (53%)**. By length: 1 day 0/40, 2: 12/40, 3: 14/36, 4: 20/36,
  5: 24/36, 6: 33/36, 7: 35/36.
- Of the 138: 21 hinge only on the two disputed criteria (lunch break instead of a named restaurant; no 120+-minute visit); 58 only on
  borderline points (150-179 visit minutes, or those two); the other 80 have a clearly thin day, a long wait or a day without a meal.

## Review of 6 refused days (4-7-day trips, outside the published scope; existing plans, no change)

| # | Plan, day | Day as planned | Judge reason | Kind |
|---|---|---|---|---|
| 1 | mixed 6 days, no dates, day 4 | Szemlő cave 10:00-11:00; Margaret Island 11:45-13:15; lunch break 13:30-14:45 ("no suitable restaurant open nearby"); Shoes 15:15; Parliament outside 15:35-15:55 | lunch break, not a restaurant | **Criterion, needs a decision** (full 180 min; only the lunch is unnamed). 57 refused days in 4-7-day trips have only this reason. |
| 2 | mixed 6 days, Sun 17 Jan, day 4 | Normafa 09:00-11:00; transit 36-53 min; Szemlő cave 12:00-13:00; then an optional lunch "after the day's program" | no meal | **Real problem**: the day ends at 13:00 and has no named food stop (no restaurant in the Buda hills in the catalog). |
| 3 | popular 6 days, no dates, day 2 | Normafa 09:00-11:00; transit 38-56 min; Castle terraces 11:55-12:35; lunch 21 Restaurant 13:15 | 160 min < 180 | **Criterion, needs a decision** (20 min short), though the afternoon is empty. |
| 4 | culture 7 days, Mon 18 Jan, day 5 | Basilica 09:00-10:15; Liberty Square, Parliament outside, Shoes, Chain Bridge until 12:15; lunch Hungarikum 12:45 | 140 min, no 120+ visit | **Mainly a criterion** (several useful visits, no long one), but the visits end at 12:15: Monday museum closures and the culture list running out by day 5. |
| 5 | food 6 days, no dates, day 1 | Parliament outside, Shoes, Várkert Bazár, Chain Bridge: 09:00-11:15; lunch 12:30 | 75 min, no worthwhile visit | **Real problem**: photo stops only, then 75 idle minutes before lunch. |
| 6 | popular 6 days, Mon 19 Jul, day 3 | Andrássy út 09:00-09:45; nothing until lunch 12:30 (Frici Papa); Opera tour 15:00-16:00 | 105 min; wait 141 min | **Real problem**: an empty morning (Monday) and a long wait for the tour. |

No closed place was put in these six days. Criteria were not changed.

## Tests (`docs/budapest/tools/bud-judge-all-tests.mts`, local, no order, no database)

- Culture 7 directly: sold unjudged (the gap; the judge refuses that plan). Culture 7 paid as an alternative: refused. Culture 10 → 3 days,
  paid as alternative: judged PASS, stored plan passes.
- Nature 2 directly: sold (outside scope; its plan passes the judge). Nature 10 → 2, judged PASS.
- All interests 10 days (no dates; 14 Jan with a hotel): judged PASS.
- Culture 10 days from 14 Jan with a hotel → 3 days, 14-16 Jan, arrival, interests and hotel kept, PASS. Popular 9 from 11 Feb → 8, 11-18 Feb.
- Popular, food, shopping, experiences, mixed, surprise 10 days → 8 / 9 / 9 / 9 / 9 / 9: each built and judged PASS when paid.
- No passing alternative: nature only 1-3 Jan 2027 → none; page shows the interests option only.
- The hash in the server cookie equals the hash of the draft the checkout writes, for every suggestion above.
- Popular 5 and food 6 (17 Jul) directly: sold as today, not judged.
- Prague and Barcelona: nothing built or judged before payment, also with the alternative flag.
- Page (local dev, test Supabase project, payments disabled): card text and buttons, «اعتمد خطة 3 أيام» → summary «3 أيام» and
  «الخطة بتغطي من 14 يناير لـ16 يناير», draft `shortenedFrom: 10`; the interests link opens step 3 with the original dates; no-alternative
  case shows only the interests button. Pay was not pressed on a passing request (it would create an order). The httpOnly cookie itself
  cannot be read from the page; its value was checked in the script above.
- tsc, eslint, `next build --webpack`: clean. Not checked: a real phone, production.
