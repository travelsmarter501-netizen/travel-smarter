# Budapest, December 2026: Christmas and New Year (gap analysis, 2026-12-03)

**State (2026-12-03, night):** phase 3 (section 10: National Gallery and Castle Museum data, nature after sunset, empty days refused before payment, outdoor-day rule, unconfirmed places out of the customer's plan, the tram across its season) on branch `feat/budapest-holidays`, on top of the research (section 9) and phase 1 (section 8). Committed locally only, nothing pushed or published. The acceptance check still passes **no** holiday date, so the date block in `tripLengthLimits.ts` (24, 25, 26, 31 Dec 2026, 1 Jan 2027) stays exactly as it is. Sections 1–6 are the analysis as written before the decisions.
The January purchase test is paused (owner, 2026-12-03). Base: `main` `a90488e` (= release `9c16396` + docs).

Owner request: support seasonal activities and holiday exceptions, explain how an evening event that runs past midnight fits without clashing with the next day, keep ordinary days unchanged, and test three trips once the documented season data arrives:
- 20–27 Dec: 8 days, used only to test the length limit until the owner decides to extend it;
- 24–26 Dec;
- 28 Dec–3 Jan.

Do not lift the block in one go; nothing goes live before suitable programs exist.

## 1. What the planner does on these dates today (local, block bypassed only by calling the generator directly)

`baseline/plans-a90488e.txt`; request: popular + culture + nature + food, no accommodation; script `baseline/trips.mts`.
- **The block lives in the request check only.**
  - `normalizePersonalizedAnswers` and the questionnaire refuse the dates; the engine itself plans them (and 8 days) without complaint.
  - So every test below is local, and a customer cannot reach these plans today.
- **24 Dec (Thu):**
  - St Stephen's Basilica 09:00 is planned on its ordinary weekly hours.
  - Lunch (Hungarikum Bisztró) and dinner (Pierrot) are likewise assumed open.
  - Nothing is seasonal.
- **25 Dec (Fri):**
  - The Danube Legend cruise 15:40 is on the clock. (Corrected in section 8: this is sourced. The operator's 2026 timetable lists every evening from 23 Nov to 31 Dec and publishes 24 Dec separately.)
  - Restaurants are assumed open.
- **26 Dec (Sat):**
  - In 20–26 / 20–27 the day is Normafa + a lunch break only: about 120 min, a really short day.
  - The Museum of Fine Arts uses its confirmed 26 Dec hours (10–18) correctly.
- **31 Dec (Thu):**
  - The day ends with lunch at 14:30. Fine Arts uses its confirmed 10–16.
  - No evening content.
- **1 Jan (Fri):**
  - Margaret Island at 09:00, then lunch and dinner at restaurants assumed open. There is no notion of a late start after New Year's Eve.
- **Places held out on these dates:**
  - The National Gallery, Opera tour and House of Music are offered only as "hours not confirmed" suggestions (existing behaviour).
  - The House of Terror, Holocaust Memorial Center and Castle Museum are silently off the clock.

## 2. Data on the five dates (`baseline/hours-on-holiday-dates.txt`)

Of the 36 planner places (the scan prints Fisherman's Bastion, type always-open, as assumed; it is counted as outdoor here):

| status | 24 Dec | 25 Dec | 26 Dec | 31 Dec | 1 Jan |
|---|---|---|---|---|---|
| confirmed closed | 7 | 6 | 5 | 3 | 5 |
| confirmed special hours | 1 | 0 | 1 | 3 | 1 |
| planning exclusion (hours not confirmed, never on the clock) | 6 | 6 | 6 | 6 | 7 |
| outdoor: no hours or always open (squares, bridges, island, exteriors, Fisherman's Bastion) | 16 | 16 | 16 | 16 | 16 |
| **ordinary weekly hours ASSUMED (no holiday source)** | **6** | **8** | **8** | **8** | **7** |

- **Assumed on holidays today, among the attractions and shops:**
  - St Stephen's Basilica;
  - the Citadella and Normafa (outdoor, but listed with hours);
  - Várkert Bazár, the Arboretum (held out anyway), Arena Mall;
  - the Zoo on 25/26 Dec and 1 Jan;
  - ~~the cruise on 25, 26, 31 Dec~~ (not assumed: covered by the published 2026 timetable, see section 8);
  - the Great Market Hall on 31 Dec.
- **All 10 restaurants:** no holiday entry at all.
  - Fakanál is inside the Great Market Hall, which is closed on public holidays, yet Fakanál is assumed open there.
- **Engine support already in place (no change needed):** every day of a dated trip is planned with its own date's hours, restaurants included (`resolvePlacesForTrip` covers `foodPlaces`), and the add button uses the same per-date hours (`planCustomizations.ts`). Holiday hours for a restaurant or museum are therefore a DATA change: a `dateExceptions` entry.

## 3. What is missing: code

| # | gap | proposal | size |
|---|---|---|---|
| C1 | The block is all-or-nothing per city (`UNAVAILABLE_DATES.budapest.dates`). | Keep the list, and open dates one at a time by removing each from the list only after its acceptance (section 6). No new mechanism; the list already drives both the questionnaire and the server. | none |
| C2 | On a public holiday, a place without a holiday source is planned on its weekly hours (section 2). | A Budapest rule: on 24–26 Dec, 31 Dec and 1 Jan, a place with hours but no dated entry for that date counts as "hours not confirmed": never on the clock. It may still be offered as a conditional suggestion, the way the three museums are today. It generalises the per-place `yearEndHolidaysUnconfirmed` list and also covers restaurants (no meal at an unconfirmed restaurant). Ordinary days are untouched. | small, Budapest module |
| C3 | Budapest has no season layer. | Reuse Prague's `CitySeason` (`pragueSeason.ts` is the model): **stop notes** (a market on a square the plan visits), **day notes** (24 Dec early closing, 31 Dec, 1 Jan, holiday transport), **evening suggestions** (a market or event near the day's end). Notes and suggestions never move the schedule. | medium, new `budapestSeason.ts` |
| C4 | Nothing may run past 24:00: `plannerTimingGuard.ts` turns any item ending after 24:00 into a `midnight:` problem and drops the day's last visit. | See section 5. Stage 1 needs no guard change. | stage 1: none; stage 2: medium, shared code |
| C5 | No late start after New Year's Eve; 1 Jan starts at 09:00. | 1 Jan default start, for example 11:00 (owner to choose), only when the customer did not pick a start themselves: a start the customer chose is never delayed (owner rule, round 4). | small |
| C6 | Transfers assume ordinary BKK service; holiday evenings (24 Dec, 31 Dec) run reduced or night timetables. | A day note on those dates (source: BKK's holiday timetable notice). No change to transfer times without a published timetable. | data + note |
| C7 | 20–27 Dec is 8 days. | No change: the limit stays 7. The questionnaire already says "قصّر التواريخ لحد 7 أيام" (checked on production 2026-12-03), and the server refuses it. The 8-day plan is generated locally for testing only. | none |
| C8 | Tests. | A holiday suite: (a) ordinary dates (all 300 sample plans) identical before / after; (b) the three trips; (c) every stop and meal on a holiday date has a confirmed source or is outdoor; (d) notes / suggestions only on their dates; (e) no item past 24:00 on the clock in stage 1; (f) the add button follows C2. | medium |

## 4. What is missing: data (what the research needs to give, per item)

**A. Holiday hours of planner places and restaurants.** For each date 24, 25, 26, 31 Dec and 1 Jan:
- open with hours (and last entry), or closed;
- the official source URL, and the date it was read.

First in line (planned in the three trips today):
- **Restaurants:** Hungarikum Bisztró, Menza, Frici Papa, 21 Restaurant, Pierrot, New York Café, Gundel, Városliget Café, Fakanál, Gerbeaud.
- **Places:** St Stephen's Basilica (tourist visits vs services), the Zoo on 25 / 26 Dec and 1 Jan, Várkert Bazár, Arena Mall. (The cruise is covered by its 2026 timetable; a check that the operator still runs it on 25 / 26 / 31 Dec would only strengthen it.)
- **The six museums now excluded:** the National Gallery, Opera tour, House of Music, House of Terror, Holocaust Memorial Center, Castle Museum.

An entry without a source stays unconfirmed (C2), never "open".

**B. Seasonal activities** (Christmas markets, ice rink, concerts, New Year's Eve events). Per item:
- name; exact place and address (or the catalog place it stands on);
- season dates; daily hours; the hours on each of the five dates;
- ticket or free; booking needed; age or dress limits;
- the official source URL and read date.

For an event also give:
- the start time;
- the **published end time** (or duration);
- whether the end is after midnight, and how guests get back (night transport, the operator's own transfer).

**C. Holiday notes.** Each with an official source:
- 24 Dec: shops and transport after early afternoon;
- 31 Dec: fireworks rules or official celebration, transport;
- 1 Jan: what opens.

## 5. An evening event that runs past midnight (the owner's question)

**The rule:**
- An event belongs to the date it STARTS on; 31 Dec 22:00–00:30 is part of 31 Dec.
- The next day is never shortened or overlapped by it.

**Stage 1 (recommended first): a suggestion, not on the clock.**
- **What the customer sees:** the event is an evening suggestion on its day (C3), shown with its own published times, "22:00 – 00:30 (بعد منتصف الليل)", and how to get back. The day's timeline still ends before midnight.
- **Why it can't clash:** the guard, the day's hours and the next day are untouched.
- **The next day:** if a suggestion ends after midnight, the next day's default start is moved later (C5). A start the customer chose stays as chosen; that day then gets a note instead.

**Stage 2 (only when an event has a published end time, a ticket, and the owner wants it on the clock):**
- **The data:** a timed item with `overnight: true`. Its end may go past 24:00, but only to its own published end (for example ≤ 02:00).
- **What it touches:**
  - the timing guard's `midnight:` check exempts only that item;
  - the timeline shows "00:30 (+1)";
  - the item is the last of its day: nothing is placed after it, and no dinner is scheduled after it.
- **The next day:** its start is no earlier than the event's end plus a rest window (owner to choose, for example 9 hours, but not before 10:30). The customer's own start still wins, with a note.
- **Editing:** the add / move / remove checks treat it like a timetabled departure: exact start, no shortening.
- **Shared code is touched** (`plannerTimingGuard.ts`, the timeline format, `planCustomizations.ts`), so Prague and Barcelona need the full identical-plans measurement.

## 6. When a date may open (acceptance, per date)

A date leaves the block list only when, for the three trips (and the 7-day sample sets on that date):
- every stop and meal on that date has a confirmed source or is outdoor (C2 enforced);
- no day on that date is a really short day without a note explaining why (under 180 visit min and ending by 12:30), unless the owner accepts it for that date;
- the season layer adds only sourced notes and suggestions, on their own dates only;
- ordinary dates are identical to the current release (300 / 300 per city);
- the independent schedule check finds 0 problems;
- the owner reviews the three plans.

Proposed order: 28–30 Dec and 2–3 Jan are already open; then 31 Dec and 1 Jan (one trip, 28 Dec–3 Jan), then 24–26 Dec (closures are widest there).

## 7. Decisions (owner, 2026-12-03)

1. **Unconfirmed places on a holiday (C2):**
   - not in the main schedule, and not counted as the day's content or as a meal option guaranteed by hours;
   - may be shown in a separate section, «خيار إضافي» (the full wording was cut off in the message: to confirm);
   - a place confirmed closed is never suggested for that date;
   - a restaurant inside a closed facility (Fakanál) is excluded unless there is clear evidence it runs and can be entered on its own.
2. **Events past midnight (C4):** stage 1 only.
   - An evening suggestion tied to its start date, with the end on the next day stated clearly, plus price, booking, age and the way back where available.
   - The customer is never assumed to attend because it is suggested.
   - Nothing unconfirmed under a "confirmed celebration" heading, and no assumed fireworks.
3. **1 January start (C5):**
   - 11:00 by default, as a program decision, not a fact about opening hours; every place still follows its own hours.
   - A start the customer chose is kept, with a suitable notice.
   - No rest calculation after an optional event for now (only once an event is confirmed inside the plan).
4. **Minimum for a holiday day (normal pace), a first acceptance bar, not a target to fill with weak stops:**
   - about 3 hours of actual visits and activities, excluding transfers, waiting and meals;
   - spread over at least two worthwhile activities, or one long main experience that matches the interests;
   - a coherent route, with a documented food option available along it (not necessarily a named restaurant);
   - a fully outdoor day is stated before payment, saying there is no confirmed indoor alternative.
   - Two hours at a market may be enjoyable, but its length is never stretched to pass the check.

Build instruction: start now with the season-layer structure, the unconfirmed-hours rule and the 1 Jan start, without waiting for all the research. Keep the date block until each date has enough data and passes its test. Do not change ordinary days or trip-length limits.

## 8. Built (2026-12-03, branch `feat/budapest-holidays`, not committed)

**Unconfirmed-hours rule** (`app/lib/planner/budapest/budapestHolidays.ts`, planner only, per trip):
- For each of 24, 25, 26, 31 Dec and 1 Jan **inside the trip**, a place or restaurant with hours but no dated entry of its own for that date gets a planning exclusion: never on the clock and never a meal.
- A trip with no such date gets the place data object unchanged (`placesForDates` returns the same object), and the guide never sees the rule.
- Not affected:
  - places without hours or always open (squares, bridges, the island, exteriors);
  - the cruise, whose 2026 timetable lists every evening 23 Nov–31 Dec, with 24 Dec published separately and 2027+ excluded.
- Fakanál closes with the Great Market Hall on the dates the hall is confirmed closed, unless its own data covers the date.
- `tripHours.ts`: dated exceptions now also narrow a restaurant's `planningSchedule`. Without this, Gundel stayed a lunch on 25 Dec; only Gundel and Prague's Mlýnec have one, and neither had dated exceptions before.

**Unconfirmed places as extras** (`budapestCityModule.ts`, reason "holidayUnconfirmed", existing text «اختياري: مواعيد العطلة لهاليوم مش مؤكدة. تأكّد من الموقع الرسمي قبل ما تروح.»):
- The four museums are handled as before, with no cap.
- Other places with hours that match the request fill a day up to 2 such extras.
- No restaurants, no cruise, no held-out places.

**Details opened from a holiday day** (`OpeningHours.tsx` + an optional `plannedDate` from the day view):
- On a date whose hours are a planning exclusion, the hours read «الساعات مش مؤكدة» with no open / closed badge, instead of the empty planning schedule read as «مغلق هذا اليوم».
- This also corrects the same display for the existing exclusions on main (for example the Opera tour on 31 Dec showed "closed this day").
- The guide (no date) and ordinary trip dates are unchanged.

**1 January start** (`budapestDayStartFloor`, opt-in `dayStartFloor` in the shared module type):
- Without a start chosen by the customer, nothing starts before 11:00, with the note «1 يناير بعد ليلة رأس السنة: البرنامج ما بيبلّش قبل الساعة 11:00…».
- A start the customer chose is kept; when it is earlier than 11:00, the day gets «اخترت تبلّش يوم 1 يناير قبل 11:00…» instead.
- This applies at creation and after edits (`planCustomizations.ts`), and in the timing check.

**Season layer** (`budapestSeason.ts`, Prague's `CitySeason` shape):
- Typed data for markets, events and day notes, each with `sourceUrl` and `checked`. The data is empty until the owner's research.
- Rules:
  - market notes only with the organisers' hours for that date ("hours not published" never reads as open);
  - an evening suggestion within 20 min of the last stop and at least 45 min before closing, at most 2 per trip;
  - an event goes on its start date with "بتخلص بعد منتصف الليل (حسب المنظّمين)" and is never on the clock.
- Texts translated (English, Hebrew), AI-written, not reviewed.

**Checks** (all pass):

| check | result |
|---|---|
| `docs/budapest/tools/bud-holidays.mts` (new; 3 trips × 4 interest sets + sample season data; exits 1 on failure) | 240 / 240 |
| ordinary dates vs `main` a90488e (flex, Feb, Jul 2027; 1–10 days) | Budapest, Prague and Barcelona 300 / 300 identical |
| `bud-closeout` | 243 / 243 |
| `bud-mixed-dates` (its details check now expects the holiday rule on holiday dates; identical elsewhere) | 322 / 322 |
| `bud-boundary`, `bud-action-save`, `bud-new-requests-gate` | all pass |
| `bud-i18n` on 704 plans | 0 untranslated |
| tsc (apart from the known `docs/prague` tool), eslint, `next build --webpack` on a clean copy | pass |

The display was checked by server rendering (`tools/render-hours.mts`), not in a browser or on a phone.

**What the holiday days look like now (no season data yet):**
- 32 holiday days in the 12 test plans; only 5 reach 180 visit minutes.
- No restaurant meal on any holiday day (all 10 restaurants are unconfirmed, so lunch is a lunch break).
- So no date can open yet: section 6 plus the owner's bar in section 7.4.

**Also affected (to know):**
- The rule works on month-day, so Dec 2027+ holiday dates, which are bookable today, also get it once this is released. Today they plan on weekly hours.
- Trips that touch a holiday rebalance their other days, because the holiday days lose places.

**Still needed:**
- **Data** (section 4): holiday hours per place and restaurant with sources; markets and events (with the published end, price, booking, age and the way back); holiday notes.
- **Code, after the data:**
  - a day check against the section 7.4 bar (activities, food option along the route, the outdoor-day statement before payment);
  - the «خيار إضافي» section wording.

## 9. Research applied (2026-12-03, same branch, not committed)

Source: the owner's documented research `Budapest-Holiday-Research-2026-12-03.md` (each item in the code carries its official URL and the read date 2026-12-03; only 2026/27 dates).

**Data** (`budapestSeason.ts` unless named):
- **Christmas markets** (Advent Bazilika on Szent István tér; Vörösmarty Classic Xmas): weekly and dated hours, free entry, food stalls (no halal / kosher claim), 60 min browse as our estimate, the meal separate.
  - On the clock (visit and stall meal) **only on 24, 25, 26, 31 Dec and 1 Jan**. Ordinary December days keep their schedules: the market is a note on the Basilica stop and at most an evening suggestion (20 min from the last stop, 45 min before closing, 2 per trip).
  - 31 Dec closes at 03:00 **the next day**: planned to 23:59 at most, and every text says "after midnight". Vörösmarty is never assumed open on 1 Jan.
  - Crafts and mini train: a note on the Vörösmarty stop up to 28 Dec only.
  - A market's stalls are a meal only on the day that visits that market (`insideStop`); a market already visited is never suggested again. No basilica interior visit and no second Vörösmarty square are created by a market.
- **Gauguin** (`mfab-gauguin`): its own holiday table, 90 min, last entry one hour before closing, its own ticket text (holiday price not confirmed). One visit to the Fine Arts building per trip: never with the permanent collections (similarity group for creation, exclusive group for the day balance and the add list).
- **Museum of Fine Arts, permanent collections** (`budapestPlaces.ts`): the earlier 26 Dec / 31 Dec / 1 Jan openings are replaced by the official table: closed 21, 24–27, 31 Dec and 1 Jan; 10–18 (some halls closed) on 22–23, 28–30 Dec and 2–3 Jan. Tip updated.
- **Zoo** (`budapestPlaces.ts`): 25–26 Dec and 1 Jan 09:00–16:00, last entry 15:00 (24 and 31 Dec were already in). Tip updated.
- **Day notes:** 24 Dec early closings (no evening cruise, no Christmas tram); the tram on 25, 26 Dec and 1 Jan; Gundel's Christmas menu on 25/26 Dec when the day is in City Park (Gundel stays off the clock: no holiday hours); 31 Dec: the owner's Vörösmarty text, the Basilica market until 03:00, Silverline (owner text + €340, dock 11, child age unpublished), Spoon (as an alternative), the way back (go.bkk.hu or a taxi, no all-night metro promise).
- **Stage 1:** no event on the clock and no event card (Silverline and the Vörösmarty programme are notes on 31 Dec only).

**Not applied (and why):**
- Castle funicular: not a planner place, nothing to plan (guide only if wanted).
- The tram note only on 25, 26 Dec and 1 Jan (not 27 Nov–10 Jan), so ordinary days stay identical; can be extended.
- Legenda: the 2026 timetable already covered 25/26/31 Dec; nothing changed, 2027 stays excluded.
- Gundel, other restaurants, Madame Tussauds, Light Art Museum, City Hall festival, baths: unchanged (no holiday hours, or guide only).

**Code changes beside the data:**
- `budapestSeason.ts` planned dates use `override` (the season's weekly schedule is empty, so a plain exception could not open a date).
- `v2CityPipeline.ts` (shared): a dated-only place counts as known only on a day it exists (`getHours !== undefined`). `cityPlannerModule.ts` / `barcelonaV2Resolve.ts` (shared): `dayNotes(date, stopIds)`.
- `budapestCityModule.ts`: dated-only ids for the season, stall clusters, `insideStop`, the Fine Arts group, names and ticket estimates of seasonal places. `budapestMetadata.ts`: seasonal metadata kept out of every global list.
- Translations: 20 texts and 2 after-midnight templates (English, Hebrew; AI-written, not reviewed).

**Acceptance** (`docs/budapest/tools/bud-holiday-acceptance.mts`; full output `acceptance/acceptance-2026-12-03.md`):
- 132 plans: 1-day on each date (12 interest sets, nature / relax only 1 day), 3-day around each date, and the owner's trips 20–26 Dec, 24–26 Dec, 28 Dec–3 Jan, each in 9 sets.
- A holiday day passes when: ≥ 180 min of scheduled visits (no meals, transfers or waits); ≥ 2 visits of ≥ 45 min with relevance ≥ 5 (or one of ≥ 120 min); a meal at a place confirmed open that day; not all-outdoor (the pre-payment statement is not built); every stop and meal confirmed; timing guard clean; nothing repeated in the trip; ≤ 30 min of outdoor visits after the sunset estimate.

| Date | Days judged | Passed | Verdict |
|---|---|---|---|
| 24 Dec | 48 | 0 | FAIL |
| 25 Dec | 57 | 30 | FAIL |
| 26 Dec | 48 | 21 | FAIL |
| 31 Dec | 39 | 22 | FAIL |
| 1 Jan | 39 | 0 | FAIL |

- Main reasons: all-outdoor days (most indoor places have no confirmed holiday hours), under 180 min, no documented meal. Nature / relax requests fail every date (all outdoor by nature).
- Research tests 25 / 25: year rollover (03:00 next day, 23:59 cap, no 2026 data in 2027, no cruise on 1 Jan, 1 Jan from 11:00), collections closed, Gauguin never 24/25 Dec and never with the collections, crafts only to 28 Dec, no running-tram note on 24/31 Dec, no market on two days, no unconfirmed place shown open, 8 days refused (20–27 Dec and Feb 2027) with 7 days accepted.
- **Decision applied: no date opens; `tripLengthLimits.ts` is untouched.**

**What would move dates** (owner decisions / research, not done):
- Holiday hours with sources for the indoor places the planner offers most on these dates (counts of "hours not confirmed" extras in the 132 plans): House of Music, National Gallery, Opera tour, House of Terror, St Stephen's Basilica interior, Castle Museum, Great Market Hall (31 Dec).
- Whether an all-outdoor day may pass once a pre-payment statement exists (to design and build), and whether the block may become per interest (today it is per date for every request).
- 24 Dec is a half day in the city (markets to 14/15, zoo to 13) and 1 Jan has almost nothing indoor confirmed: likely to stay blocked even with more data.

**Observed, not changed:** on 24 Dec (24–26 Dec, mix) Margaret Island is scheduled 16:15–17:45, after dark; some 24 / 31 Dec days end before 12:30 with nothing after; a shopping-only 1-day trip on 1 Jan has no stop at all.

**Checks (2026-12-03):** bud-holidays 273/273, bud-closeout 243/243, bud-mixed-dates 320/320 (reference now includes the season places), bud-boundary, bud-action-save, bud-new-requests-gate pass; bud-i18n 0 untranslated on 2351 plans; tsc (apart from the known docs/prague tool), eslint, `next build --webpack` on a clean copy pass.
- **Ordinary dates vs `main` a90488e** (`tools/cities-300.mts`: 300 plans per city, no dates / Feb / Jul 2027): Prague 300/300 and Barcelona 300/300 identical; Budapest 300/300 same schedules (stops, times, meals), 173 differ only in the stored data carried with each plan (the corrected Fine Arts and zoo holiday tables and tips).
- **Ordinary December / January trips** (`tools/ordinary-december.mts`, 25 trips): 24 same schedules (they gain the market note on the Basilica stop and market evening ideas, plus the corrected data). 1 schedule changed, as intended: food 27–30 Dec, where `main` put the Fine Arts permanent collections on Sun 27 Dec (officially closed that day); the branch puts the Gauguin exhibition (open 09–19) there instead, and that day's meals change with it.

## 10. Phase 3: fixes before new places (2026-12-03, same branch, local commit)

Owner instructions of 2026-12-03 (night), items 1–5, plus: unconfirmed places out of the customer's plan.

**1. Data (`budapestPlaces.ts`, catalog ar / en / he):**
- **National Gallery**: official holidays page en.mng.hu/opening-hours-during-holidays/, read by us on 2026-12-03 (HTTP 200; it failed with Cloudflare 520 in November) and relayed by the owner the same day. 24–25 Dec closed; 26–30 Dec 10–18, Monday 28 included (`override`); 31 Dec 10–16, last entry 15:00; 1 Jan 12–18; 2 Jan 10–18; last entry 17:00 otherwise. As on ordinary days a visit is planned to end 30 min before closing (17:30; 15:30 on 31 Dec, our margin). The page says holiday hours "may change without notice": the card says so. From 2027/28: unconfirmed again.
- **Castle Museum**: varmuzeum.hu/en/visit/ (read 2026-12-03): "closed on 10, 24, 25 and 26 December 2026" (confirmed closures, also 10 Dec, an ordinary date). 31 Dec / 1 Jan: no hours published there, still unconfirmed. Card text updated.

**2a. Nature after sunset (`budapestCityModule.ts`, `reviewNatureAfterSunset`):** the last review stage, after every stage that moves or adds a place. A nature walk without its own hours (Margaret Island; Normafa already has a daylight window) that ends after the monthly sunset estimate is moved to an earlier position of the same day (clock order, no new schedule problem, least travel); if none ends before the estimate, it leaves the day and becomes a suggestion ("daylight", new text). 24 Dec, 24–26 Dec mix: Margaret Island 16:15–17:45 → 09:00–10:30. Customer edits keep the existing daylight preference (not this stage).

**2b. Empty days refused before payment:** `rejectEmptyDays` (opt-in, Budapest): a plan with a day without visits is never returned as valid (`EMPTY_DAY_ERROR_AR`). `planPreflight.ts` builds the plan once on the server from the validated answers before any order (`startPersonalizedPlanCheckout`, signed-in and guest, and `startComplimentaryPlan`); refused requests get the code `plan_not_buildable` (questionnaire message in ar / en / he, "you haven't been charged"). Nothing stored, nothing granted; Allpay, prices, webhook and entitlements unchanged; other cities: no extra build. Today's case: shopping-only 1-day trips on each holiday date (5 requests).

**2c. Trace (`docs/budapest/tools/bud-holiday-trace.mts`, output `acceptance/trace-mix-28dec-3jan.txt`):** mix (popular, culture, nature, food), 28 Dec–3 Jan.
- **31 Dec ends 12:10 with no meal:** by day 4 of a 7-day mix trip almost every relevant place is used on another day (repetition). The remaining candidates: Gauguin (open 09–16, City Park, the day's own area) is out only because the Fine Arts permanent collections are on 2 Jan (one visit to the building per trip) — an engine choice, not a constraint of 31 Dec; Vörösmarty market (open) is out by area (Belváros is not linked to City Park in the planner's area map, although metro M1 runs directly); every restaurant has unconfirmed holiday hours; the market stalls are a meal only on a day that visits the market (`insideStop`). So no documented meal can exist that day unless a market is visited.
- **1 Jan all outdoor:** the only indoor places open by confirmed hours are the National Gallery (12–18, on 29 Dec in this trip) and Gauguin (12–19, building rule); the National Museum and Fine Arts are closed; the rest unconfirmed. Again repetition from an earlier assignment, not the date.
- **Engine finding (not changed):** places are assigned to days without regard to which places are scarce on a holiday; a scarcity-aware assignment (gallery on 1 Jan, Gauguin on 31 Dec) would fill both days. Not forced, reported.

**3. Outdoor days (acceptance and plan):** an all-outdoor day is no longer refused for being outdoor. It needs enough varied content (3+ visits, or 2+ in different areas), a documented meal, ≤ 90 min of transfers, no nature after sunset; on a holiday the plan adds the nearest indoor museum open that date by confirmed hours (≤ 30 min, not elsewhere in the trip) as a rainy-day suggestion, and a note: with an alternative "check the weather; an indoor museum is in the suggestions"; without one "no indoor alternative with confirmed hours; not for every weather". Without an alternative the day must be stated **before payment**: the questionnaire notice is **not built**, so such a day fails the check. Short and empty days stay refused.

**4. Per interest:** not opened. Re-measured below.

**5. Season notes:** the BKK Christmas tram note now covers its published season, 27 Nov 2026–10 Jan 2027, except 24 and 31 Dec, on ordinary days too (notes only; visits unchanged). Market evening ideas already run on every in-season day.

**Unconfirmed places (owner):** a place whose holiday hours are not confirmed is never in the customer's plan: no suggestion, no text (the former «مواعيد العطلة لهاليوم مش مؤكدة» item is gone), whatever stage proposed it (full day, closing, kind mismatch, the cruise on 1 Jan 2027, nearby / free-time ideas, the conditional bath / Hospital in the Rock). The planner's internal list of them is kept for research only (`setBudapestHolidayUnconfirmedSink`; printed by the acceptance and trace tools). Documented activities keep their booking instructions (Silverline, Spoon, Gundel's Christmas menu note, markets). The guide is unchanged. The old text stays in the catalog for plans saved earlier.

**Acceptance (`acceptance/acceptance-2026-12-03-round2.md`, plans `acceptance/plans-2026-12-03-round2.md`):** 132 requests, 127 built, 5 refused before payment (shopping 1 day on each date).

| Date | Days judged | Passed | Refused (empty day) | Verdict |
|---|---|---|---|---|
| 24 Dec | 47 | 0 | 1 | FAIL |
| 25 Dec | 56 | 36 | 1 | FAIL |
| 26 Dec | 47 | 17 | 1 | FAIL |
| 31 Dec | 38 | 27 | 1 | FAIL |
| 1 Jan | 38 | 1 | 1 | FAIL |

- Remaining reasons (days): 24 Dec: all-outdoor without an indoor alternative 44, under 180 min 26, not worthwhile 19, no documented meal 13. 25 Dec: outdoor without alternative 14, under 180 min 13, not worthwhile 10, food 8. 26 Dec: no documented meal 28, under 180 min 20. 31 Dec: under 180 min 10, food 6, not worthwhile 4. 1 Jan: under 180 min 32, food 22, not worthwhile 20, outdoor without alternative 4.
- Research tests 34 / 34 (the earlier 25 plus: no unconfirmed place in any plan, the old text in no plan, no nature after sunset on any day, no empty day returned, the tram across its season, gallery and Castle Museum data and plans).

**Per interest (item 4), requests whose every holiday day passes:** 26 of 127, all 1-day trips on 25, 26 or 31 Dec (popular, food, experiences, nightlife, mix, all, surprise; culture on 26 and 31 only) plus three 3-day trips 25–27 Dec (experiences, mix, all). No interest set passes across trip lengths and overlapping dates (every 3-day trip touching 24 Dec or 1 Jan, and every owner trip, fails). Nature, relax and shopping fail every date. So no group is consistent enough to open; any selective opening would also need the questionnaire and the server together.

**Decision applied: no date opens; `tripLengthLimits.ts` untouched; day limits and payment unchanged.**

**Comparisons with `main` a90488e (same tools as section 9):**
- Ordinary dates (`tools/cities-300.mts`, 300 requests per city, 1–7 days, Feb / Jul 2027 and undated): Prague 300/300 and Barcelona 300/300 identical; Budapest 300/300 same schedules and meals. 173 Budapest plans differ only in stored place data: the gallery and Castle Museum dated hours and the zoo / Fine Arts card texts (phase 2).
- Ordinary December trips (`tools/ordinary-december.mts`, 25 trips): 20 same schedules (notes / suggestions / stored hours differ). 5 change:
  - mix, culture, food and all 27–30 Dec: the gallery is now open on Monday 28 Dec (official table) and the days are reassigned; culture and all 28 Dec now have 3 visits (Fisherman's Bastion, Matthias Church exterior, the gallery 10:45 onward).
  - all 7–13 Dec, 12 Dec: Margaret Island at 15:15 ended after sunset (estimate 15:55); no earlier position kept the day valid, so it is now a daylight suggestion and the day ends 13:00 (Normafa, Szemlő-hegy cave).
- Generation time (`tools/time-generation.mts`, this machine): 7-day trips 0.28–0.40 s on ordinary dates, 0.57–0.67 s on 28 Dec–3 Jan: the time the pre-payment check adds once per checkout.

**Other checks:** closeout 259/259, mixed-dates 321/321, boundary all pass, bud-holidays 208/208, action-save 15/15, new-requests gate pass, i18n 0 untranslated (2545 plans), tsc (only the existing `docs/prague` error, not this branch's), eslint on the changed files, `next build --webpack` on a clean copy of the branch: exit 0.

**Observations, not changed:** shopping suggestions (Andrássy, Gozsdu) on 24–26 Dec without a source for shop closures; Gundel's Christmas menu note on 25–26 Dec is kept as a documented activity with its booking instruction although its holiday opening hours are not published.

## 11. Round 3: holiday days first, nature to another day, unconfirmed food out (2026-12-03, same branch, not committed)

Owner instructions of 2026-12-03 (round 3), items 1–6. **The date block is unchanged; trip-length limits and payment unchanged.**

**1–3. Holiday days first (`reviewHolidayDays`, `budapestCityModule.ts`):** a review stage that runs only for trips containing a
holiday date. Places are assigned to days by the shared day builder (Prague and Barcelona use it too), so the reassignment is done
after the fact, for Budapest only. Every holiday day is judged by the acceptance bar (A, B, C, D, F, H, I; E and G hold by
construction). Bounded changes are then tried:
- a matching place not in the trip added to the day;
- a place of another day moved to it (alone, swapped with one of the holiday day's places, or with up to 3 nearby matching places
  added to the donor day);
- two whole days exchanged (optionally with one place added);
- a Christmas market with 1–3 places within 15 min of it (from other days or not in the trip) as a group; places of the day that
  are far from the market go to the nearest day within 25 min where they are open, nothing dropped (item 3: a compact group around
  the market instead of forcing it into a far-away day; the area rules themselves are unchanged);
- inside the Fine Arts building, the exhibition open that date (Gauguin) instead of the closed collections.

Candidates are scored on the clock (the market stalls count as the meal only when lunch comes right after the market visit). The 4
best are built and judged on the final schedule. A change is kept only when:
- the holiday days improve (more days passing, otherwise fewer failures);
- no day gets a new schedule problem and a passing holiday day still passes;
- no new day has two big museums;
- an ordinary day does not become short, keeps its restaurant lunch, and gets no travel above 90 min (or above its own), no new
  wait or late start of 60+ min, no new end before 14:00, and no drop below 180 min of visits.

Up to 6 rounds. The owner's examples (gallery on 1 Jan, Gauguin on 31 Dec) are what the stage may find, not rules: in the mix
28 Dec–3 Jan trip the gallery moved from 29 Dec to 1 Jan and 29 Dec got Margaret Island in its place (item 2).

**4. Unconfirmed food and shops out of plans (`budapestSeason.ts`, `withoutHolidayUnconfirmedOptional`):**
- Gundel (25/26 Dec) and Spoon (31 Dec; no published end time) are no longer plan notes. The information stays in the research and
  the guide, and the catalog keeps the texts for saved plans.
- On holiday dates the shopping suggestions are dropped.
- Andrássy, Váci utca and Gozsdu stay as outdoor walks, with the note «بالعيد منمشيه كجولة برّا: ما تأكدنا إنه المحلات فاتحة
  بهاليوم» (en / he in the catalog).
- A conditional suggestion (e.g. Hospital in the Rock) needs a dated source covering the date. It appeared 95 times on holiday days
  before; it is now gone.

**5. Nature after sunset to another day (`natureToAnotherDay`):** before a late walk becomes a suggestion, it may go to another day
where it ends before sunset:
- alone;
- swapped with one place of that day;
- with its own day filled by a matching place not in the trip, or by a place of another day within 45 min.

The best 4 of each kind on the clock are built (the clock cannot see meal transfers). A candidate is kept only when no day gets a
new problem, nature after sunset, a lost restaurant lunch, travel above 90 min (or above its own), or a new wait or late start of
60+ min, and no other day newly ends before 14:00. The winner has the fewest short days, then the fewest days ending before 14:00,
then the most visit time on the walk's day, then the least travel.

All 7–13 Dec, 12 Dec: was Normafa + cave, ending 13:00. Now Normafa, cave, lunch, **Museum of Fine Arts 15:30–17:30**; Margaret
Island moves to 11 Dec at 09:00.

**6. Outdoor note:** unchanged rule. The note never replaces content (A, B) or a meal (C). An all-outdoor day still needs enough
content, a documented meal and an indoor alternative, or the pre-payment notice (not built, so it fails).

**Acceptance (`tools/bud-holiday-acceptance.mts`; before = 3af0d77):**

| Date | Days | Passed before | Passed after |
|---|---|---|---|
| 24 Dec | 47 | 0 | 7 |
| 25 Dec | 56 | 36 | 44 |
| 26 Dec | 47 | 17 | 40 |
| 31 Dec | 38 | 27 | 34 |
| 1 Jan | 38 | 1 | 27 |

Owner trips (20–26 Dec, 24–26 Dec, 28 Dec–3 Jan, every set): 20/72 holiday days before, 45/72 after. Full before/after plans with
verdicts: `acceptance/plans-2026-12-03-round3-before-after.md`. No date passes for every request, so none opens.

**Why days still fail:**
- **24 Dec:**
  - every indoor place is closed and every restaurant is unconfirmed;
  - food exists only at the two markets (Vörösmarty until 14:00, Basilica until 15:00);
  - a trip with 24, 25 and 26 Dec has 2 markets for 3 days, so at most 2 of them have a documented meal (the stage gives them to
    the days that can pass);
  - 24 Dec is all outdoor without an indoor alternative, and needs the pre-payment notice that is not built.
- **1 Jan:** the only documented food is the Basilica market. When the trip uses it on another holiday (e.g. food 28 Dec–3 Jan:
  both markets on 31 Dec), moving it was tried and no order fit on the clock.
- **20–26 Dec, three holidays:** the zoo (the only long place open on 25 Dec) sits on 23 Dec. Taking it would leave 23 Dec under 180
  min / ending 12:45, which the new floor refuses (item 2: no new short day).
- **A failing holiday day may lose a place to a day that then passes** (e.g. culture 24–26 Dec: 24 Dec 145 → 85 min, 26 Dec
  passes). It was failing already: reported, not hidden.

**Checks:**
- Ordinary dates (`tools/cities-300.mts`, 900 plans): identical to 3af0d77 for all three cities. Against `main` a90488e: Prague and
  Barcelona identical, Budapest the same schedules.
- Ordinary December trips (25): identical to 3af0d77 except all 7–13 Dec (item 5).
- Suites: holidays 212/212 (the 1 Jan customer-start check now allows the first place's opening, the gallery from 12:00), closeout
  260, mixed-dates 322, boundary, action-save 15/15, gate 23, i18n 0 untranslated (2627 plans).
- tsc (only the existing `docs/prague` error), eslint on the changed files, and `next build --webpack` on a clean copy: exit 0.

**Tools:** `tools/holiday-availability.mts` (what is confirmed open per holiday date) and `../tools/bud-holiday-stage-trace.mts`
(every change the two stages tried for one request, with reasons; `TRACE_CHARS` for longer lists).

## 12. Round 4: Posner Bistro, 25–26 Dec food and New Year's Eve option (2026-12-03, same branch)

Owner instruction (2026-12-03): pause widening the engine; new official research covers the holiday food gap. Both official pages
were read on 2026-12-03 (HTTP 200).

**Data (`budapestSeason.ts`, `BUDAPEST_SEASON_RESTAURANTS`):**
- **Posner Bistro & Bar:**
  - lunch and dinner 12:00–22:00 on 25 and 26 Dec 2026 only (posnerbistro.hu, Christmas page); the bar to 23:00 is not planned;
  - à la carte or a Christmas menu; no price published, so none is shown ("السعر حسب اللي بتطلبه");
  - table booking (the card links to the source page with the booking options);
  - Csengery utca 31, inside the Up Hotel (entrance through the hotel), Terézváros;
  - point from Google Places, read 2026-12-03.
- **Only those two dates are planned.** The site's footer lists everyday hours, but the owner's source for the plan is the Christmas
  page. It is a planner meal place chosen by nearness like any restaurant. The existing rule may repeat it on another day when no
  other restaurant fits (never twice the same day). A meal is never counted as an activity.
- **New Year's Eve note (31 Dec):**
  - an optional dinner with its own ticket, outside the schedule: buffet 20:00–23:00, published programme to 00:30 the next day;
  - 46,000 Ft adult (32,000 Ft child up to 11, from the same page);
  - booking on their page or at the hotel reception;
  - "we cannot confirm seats";
  - the existing return note stays: no night transport promised.
- Catalog: en / he for the three new texts (AI-written, not reviewed).

**Holiday stage (two bounded fixes, no widening):**
- **On the clock**, a holiday day also has food when a season restaurant open that date is within 20 min of the stop before lunch.
  The built day is still judged on its real meal. This is what lets a market and its stalls go to 24 Dec while 25/26 Dec eat at
  Posner.
- **The ordinary-day floor of the built check is now applied on the clock too** (visits not below 180 min, no new end before 14:00).
  Before, candidates the build would refuse took all 4 build slots.

**Result (`acceptance/acceptance-2026-12-03-round4.md`; plans `acceptance/plans-2026-12-03-round4-posner.md`):**

| Date | Days | 3af0d77 | Round 3 | Round 4 |
|---|---|---|---|---|
| 24 Dec | 47 | 0 | 7 | 4 |
| 25 Dec | 56 | 36 | 44 | 46 |
| 26 Dec | 47 | 17 | 40 | 42 |
| 31 Dec | 38 | 27 | 34 | 34 |
| 1 Jan | 38 | 1 | 27 | 27 |

- **Requests whose every holiday day passes:** 59 of 127 (3af0d77: 26). Owner trips: 4 of 27 fully pass (28 Dec–3 Jan popular,
  culture, mix, all); holiday days 46/72.
- **Posner** is used 9 times for lunch on 25 Dec, and on 26 Dec twice for lunch and 4 times as the optional dinner; never on another
  date.
- **24 Dec:** a market now gives it a documented meal more often (food failures 25 → 17 days), but the day stays all outdoor (the
  markets are outdoor) without an indoor alternative. It needs the pre-payment notice, which is not built (D ×37). Fewer 24 Dec days
  pass than in round 3 (7 → 4): the market moved to 24 Dec in trips where 24 Dec still fails on D, and the days that gave it up pass.
- **1 Jan:** unchanged; only the Basilica market feeds that day.

**Block:** no scope passes consistently.
- Every interest set fails some trip that touches 24 Dec, and several fail 1 Jan (food, shopping, experiences, nightlife, surprise on
  28 Dec–3 Jan).
- The tested shapes (1 and 3 days around each date, the three owner trips) do not cover every length and start date.
- **`tripLengthLimits.ts` is unchanged.**

## 13. Release of rounds 3–4 and the year-end scope sweep (2026-12-03)

**Published:** `54789ca` (rounds 3–4: season data, Posner Bistro 25–26 Dec, the 31 Dec Posner note, holiday review stage) went live on
`main`. Production deployment dpl_6TBrijdFUHgTxexrqpPoUTah8Kr7 READY; rollback target dpl_9P4MnMx352q6aphPc9wF21tkdcjZ (a90488e).
The date block (`tripLengthLimits.ts`) is unchanged, so customers reach the new season data only on the ordinary days of the season
(markets, tram note, street-stroll note); Posner and the holiday days stay behind the block.

**Post-deploy checks (read-only, no purchase):**
- Home, questionnaire, Barcelona / Prague / Budapest guide pages and photo credits answer 200.
- Questionnaire on travelsmarters.com: Budapest 30 Dec–1 Jan shows the block message and «التالي» stays disabled; 27–30 Dec accepted.
- No runtime errors in the 2 hours after the deploy.

**Scope sweep (`tools/bud-yearend-scope.mts`, results `acceptance/scope-2026-12-03-yearend.md`; the 16 MB plans JSON stays local, untracked):**
- Requests: every start and length (1–7 days) inside 28 Dec 2026 – 3 Jan 2027 that touches 31 Dec or 1 Jan (19 trips), for popular,
  culture, mix and all (76 requests, no hotel entered). Every day of each trip judged with the acceptance bar, ordinary days included.

| Set | Requests | Holiday days (31 Dec, 1 Jan) all pass | Every day passes |
|---|---|---|---|
| popular | 19 | 10 | 9 |
| culture | 19 | 16 | 12 |
| mix | 19 | 12 | 8 |
| all | 19 | 17 | 10 |
| **Total** | **76** | **55** | **39** |

- Holiday days: 31 Dec 56/64, 1 Jan 46/60.
- Holiday-day failures: no documented food (31 Dec ×8, 1 Jan ×9: a lunch break without a place, or no meal), a thin 1 Jan
  (culture: 40, 120, 160 min of visits ×3), and a closed place on the clock (Vörösmarty market on 1 Jan ×2; its season ends 31 Dec,
  the 03:00 close belongs to the night of 31 Dec).
- A research test also fails: the National Gallery is planned on 1 Jan 11:00–11:15, before its 12:00 opening (popular 31 Dec–1 Jan,
  a request the day bar passes; the bar's timing check does not see it).
- Ordinary days of the same trips also fail the bar (lunch break without a documented place, days under 180 min, one worthwhile place).

**Decision: nothing opened.**
- No interest set passes every start and length; the owner's rule was to open only what is proven.
- A list of the exact passing requests is not a proof: plans depend on the hotel's area (`resolveAccommodationLocation` → cluster), and
  the sweep entered no hotel. The safe gate would be judging the built plan at the pre-payment check (`planPreflight.ts`), which means
  moving the review bar into production code, a large change, beyond this step.
- The failures above are engine and data work (food on 31 Dec / 1 Jan, the season end of the Vörösmarty market, the gallery's 1 Jan
  opening), which the owner asked not to start.
- **Pre-payment notice for an all-outdoor day: not built.** In this scope every all-outdoor day also fails another criterion, so no
  request would show it.

## 14. Two errors from the scope sweep, traced (2026-12-03)

**1. Vörösmarty market on 1 Jan 16:30–17:30 (popular and all, 1–3 Jan): an application error, fixed.**
- **Data: correct.** The market's season ends 31 Dec (`to: "2026-12-31"`); the 31 Dec window `11:00–03:00 nextDay` is planned only
  to 23:59 of 31 Dec (`planningException`), so no hours ever reach 1 Jan. A trip of 1–3 Jan does not get the market at all
  (`withBudapestSeasonPlaces`: no overlap), and it is not in the request's place list (`datedOnlyPlaceIds` → `hasKnownDeparture`).
- **Cause: day eligibility.** `buildDateEligibility` reads a place that is missing from the day's data as open ("absence of data is
  not evidence"). The holiday stage's market group names the two markets directly (`CHRISTMAS_MARKET_IDS`), not from the request's
  list, so `eligible("vorosmarty-xmas", 1 Jan)` was true and the stage put a place that does not exist that day on the clock (the
  engine's own log: `main stop "vorosmarty-xmas" did not resolve`).
- **Fix (`v2CityPipeline.ts`):** a `datedOnlyPlaceIds` place (Budapest only: the cruise, the two markets, Gauguin) is eligible on a
  day only when that day's place data carries it, the same rule `hasKnownDeparture` already used for the request's list.
- **Same path, other places:** the stages that name places directly are the market group (the two markets) and the rainy-day
  alternative (`INDOOR_ALTERNATIVE_IDS`: the big museums, Gauguin, the House of Music). On the holiday dates the Basilica market
  (to 1 Jan) and Gauguin (dated table 21 Dec–3 Jan) are always in the data and the museums are permanent places, so Vörösmarty on
  1 Jan was the only reachable case; the fix covers all of them.

**2. National Gallery on 1 Jan 11:00–11:15 (popular 31 Dec–1 Jan): not a planner error; the checks were wrong, fixed.**
- The stop is an "outside only" look at the building (`visitMode: "outside"`, `OUTSIDE_STOP_MINUTES` 15, no ticket, no hours; the
  plan shows «👀 من برا بس»). Castle Hill has no opening hours. No entry before the 12:00 opening exists in any sweep plan: every gallery
  entry on 1 Jan starts at 12:00 or later.
- The research test and the day check judged the stop by the museum's own roof and hours. `tools/holidayStopChecks.mts` now treats an
  outside-only stop as outdoor without hours (`bud-holiday-acceptance.mts`, `bud-yearend-scope.mts`); a real entry before 12:00 is
  still caught.

**Tests (`tools/bud-yearend-fixes.mts`):**
- Test 1, season places only on their dates (48 requests: 6 interest sets × 4 trips around 31 Dec / 1 Jan and 4 live trips across
  the edges of Gauguin's table, 18–23 Dec and 2–8 Jan): FAIL before the fix (the two Vörösmarty stops), PASS after.
- Test 2, gallery: PASS before and after (the planner was right); it checks that the stop is outside-only and that the check flags a
  synthetic entry at 11:00 and not one at 12:00. It cannot fail on the old planner because the planner had no error; on the old
  checks the same plan was reported as a failure (section 13).

**Food failures, holiday days (`acceptance/food-failures-2026-12-03.md` / `.json`, `tools/bud-food-failures.mts`):** 18 days, not 17
as section 13 said (the earlier count missed a 1 Jan culture day whose food failure came after other failures on the same line).
- In all 18 days, the 10 regular restaurants have no confirmed hours for that date, so they are never planned; Posner has hours only
  on 25–26 Dec.
- The Basilica market (the only documented food open on both dates) was a visit of another trip day in 12 of the 18 (no market on
  two days), and not a visit of the day in the other 6. The Vörösmarty stalls: season over on 1 Jan (10 days); on 31 Dec the market
  was not a visit of the day (8 days).

**Checks after the fix:**
- Ordinary dates (`tools/cities-300.mts`, 900 plans, three cities) and ordinary December trips (`tools/ordinary-december.mts`, 25):
  byte-identical to the build without the fix. Live trips across the edges of the season data (15–21, 18–22, 19–23, 21–23, 27–30 Dec,
  2–5, 2–8, 3–8 Jan; 8 interest sets, 64 plans): byte-identical.
- Plans that touch 31 Dec / 1 Jan change (behind the date block): e.g. food+shopping+experiences+nightlife 30 Dec–2 Jan now has the
  Vörösmarty market on 31 Dec, its last season day, 11:00–12:00, and no longer offers it for 1 Jan.
- Suites: holidays 218/218, closeout all pass (259: the conditional "museum on 31 Dec" check of culture 30 Dec–1 Jan no longer applies,
  the museum is not on that day), mixed-dates 322/322 after the same outside-only correction in its check A (its section B already
  skipped outside stops; 3 false failures on the new 1 Jan gallery look), boundary, action-save 15/15, gate 23/23, i18n 0 untranslated
  (2215 plans).
- tsc: only the existing `docs/prague` error; eslint on the changed files: clean.

## 15. Food round: market stalls as a meal of their own, VarázsLiget on 31 Dec / 1 Jan (2026-12-03)

Owner's task (2026-12-03): solve the 18 food failures of section 14 with the smallest change, no engine rebuild, no new distribution
of the trip, the date block unchanged.

**Changes:**
- **Market stalls are a meal of their own** (`budapestCityModule.ts`, meal rules): the `insideStop` rule (the Basilica / Vörösmarty
  stalls were a meal only on the day that visits that market) is removed. The stalls are now a lunch on any date their own dated hours
  cover (holiday dates only, `marketPlannedDates`), also when the market was visited on another day or is not a visit of the day. The
  meal passes the existing travel, hours and lunch checks like any meal; it is never a visit and never counts as activity time. A
  market is still VISITED at most once in a trip.
- **VarázsLiget food stalls** (`budapestSeason.ts`, `BUDAPEST_SEASON_RESTAURANTS`, id `varazsliget-food`, category "local"): source
  the organiser's page https://varazs-liget.hu/en ("Food at VarázsLiget", "Opening hours"), read 2026-12-03: City Park, Vajdahunyad
  sétány, 1146 Budapest, next to Vajdahunyad Castle; season 4 Dec 2026 - 1 Jan 2027; 31 Dec and 1 Jan 11:00-19:00; free entry;
  pizza, burger, BBQ, lángos and more, ordered on the spot. Planned only on 31 Dec 2026 and 1 Jan 2027 (`byDate`), nothing on any
  other day. The text promises no stall or dish, gives no last order or meal price, and makes no halal / kosher claim. Coordinates
  47.5159137, 19.0806742 (the event's ground on Vajdahunyad sétány; Google's listing of the old event name reads "permanently
  closed", so the organiser's 2026 page is the source). Catalog texts `budapest/season/varazsliget-why` / `-display` (ar, en, he).
- **Holiday stage screen** (`reviewHolidayDays`): "documented food near the stop before lunch" now reads every season food with
  hours that date (`budapestSeasonFoodOn`: Posner 25-26 Dec, VarázsLiget 31 Dec / 1 Jan, the markets' stalls on their holiday
  dates), same 20-minute rule as before. The built day is still judged on its real meal.
- **Review checks:** acceptance G "market on two days" counts visits and suggestions only, not a stall meal (owner's decision).
  `bud-yearend-scope.mts` takes `SCOPE_ONLY` to regenerate chosen requests. New `tools/bud-food-cases.mts` (before / after per case).

**The 18 food cases** (`acceptance/food-cases-2026-12-03.md`, the plans' own legs; walking times checked on Google Maps for the
longest ones): food solved in **18 of 18**; the whole day passes in **16 of 18**.
- City Park days (1, 2, 4, 5, 6, 9, 11, 12, 15): lunch at VarázsLiget, 2-6 min walk from the zoo / Vajdahunyad / Heroes' Square,
  about 8 min more travel than the direct leg or less. Google Maps: zoo → VarázsLiget → Gauguin exhibition 729 m, 11 min.
  Visits and times unchanged in 1, 2, 4, 5, 11, 12; moved by 15 min in 9 and 15; day 6 was rebuilt by the holiday stage.
- Basilica stalls without the market visit (3, 7, 8, 13, 14, 16, 17): 7-17 min walk from Liberty Square / Parliament / Chain
  Bridge. In 14 and 16 the walk from Margaret Island is 33-42 min (Google: Margaret Island → stalls → Parliament 3.6 km, 50 min;
  inside the 90-minute day rule). In 7 and 8 the 1 Jan day changed (the zoo moved to 31 Dec; the Hungarian National Gallery,
  `hungarian-national-gallery` in Buda Castle, from 15:30, after its 12:00 opening).
- Case 18 (all, 31 Dec): Vörösmarty stalls 14:00 after the Gallery (Google: 1.6 km, 22 min; the planner estimates 13-16);
  visits unchanged.
- Not passing: **case 10** (culture, 1 Jan): food solved (Basilica stalls 12:45), the day still has 40 minutes of activities (A, B),
  as the owner expected. **Case 16** (mix 30 Dec - 3 Jan, 1 Jan): food solved; the day is now all outdoor (Margaret Island,
  Parliament, Chain Bridge, the Basilica market) and fails D (no pre-payment notice built).

**Correction (section 16):** the "before" of the scope comparison below is the section 13 sweep, run on 54789ca, not aa41fd2. Against a
fresh aa41fd2 sweep, bac58bd made 10 days newly fail and added a reason to 1 (not 18), and the two 1 Jan food losses are real.

**Side effects (all inside trips that touch the blocked dates):** the holiday stage starts from a different plan and moves visits
between days.
- Year-end scope sweep (`acceptance/scope-2026-12-03-food.md`, 76 requests, 280 days): requests passing on every day 39 → 43;
  holiday days passing 102/124 → 113/124 (31 Dec 63/64, 1 Jan 50/60); food failures on holiday days 18 → 2. Day by day: 24 days
  fixed, 18 days newly failing: A < 180 min or B worthwhile on ordinary days 29-30 Dec / 2 Jan (6) and on two holiday days
  (culture 28 Dec - 1 Jan on 1 Jan, 140 min; culture 29 Dec - 2 Jan on 31 Dec, 40 min), D all-outdoor on 1 Jan (3), C food on
  ordinary days 28-30 Dec (5: the stage left those days a lunch break) and on 1 Jan (2: mix 29 Dec - 2 Jan and 29 Dec - 3 Jan; the
  Basilica market moved to 31 Dec, and 1 Jan keeps Liberty Square, Buda Castle terraces and the Gallery with no documented food
  within reach at lunch; the stage tried 66 changes and accepted none).
- Holiday acceptance (`acceptance/acceptance-2026-12-03-food.md`, 132 requests, 226 holiday days, same checks on aa41fd2 and after):
  passing days 151 → 173 (24 Dec 4 → 13, 25 Dec 46 → 49, 26 Dec 42 → 43, 31 Dec 34 → 36, 1 Jan 25 → 32); food failures 36 → 4;
  26 days fixed, 4 newly failing (24 / 25 Dec all outdoor in 2 owner 20-26 Dec trips; 26 Dec lunch break in 2 "all" trips).
- Not fixed here: those are the day-distribution limits the owner left out of this step.

**Checks:** ordinary dates (cities-300, 900 plans, three cities), ordinary December (25), live trips across the edges of the season
data (64): byte-identical to aa41fd2. Suites: year-end fixes 2/2, holidays 225/225, closeout 259, mixed-dates 323/323, boundary,
action-save 15/15, gate 23/23, i18n 0 untranslated (928 plans). tsc (only the existing `docs/prague` error), eslint on the changed
files clean. Date block unchanged (`UNAVAILABLE_DATES.budapest`).

**Published:** `bac58bd` on main, Production `dpl_AWw6461UjcAFTQ5mCTxu9u1cG2ZS` READY (rollback `dpl_8ATdfwRN6JHt3onJNPfD6Tpv3HTo`,
aa41fd2). Read-only after deploy: home and `/guides/budapest` 200, no runtime errors; the questionnaire was not clicked through
again (the block code is unchanged by this commit).

## 16. Food round experiment: the aa41fd2 visits kept, only the food added (2026-12-03)

Owner's task: keep the published food round's meals without its side effects. Use the aa41fd2 plans as the fixed base (places, days,
order of the visits), add the new food on top (VarázsLiget, market stalls as a meal of their own), allow time changes within a day only
when the meal needs them, and do not run the holiday redistribution again because the food changed. Judge whole trips.

**Change (opt-in hook, Budapest only):**
- `CityPlannerModule.planningFood` (`cityPlannerModule.ts`) and `v2CityPipeline.ts`: every build inside the review (day orders, moves
  between days, the holiday stage, the timing guard on each candidate) uses `planningFood.view(city)`. The reviewed visits are then
  built once more with the full food: meals and times within a day may change, nothing else. A day whose visits would change in that
  last build keeps the planning food (its new food ids are excluded on that day; at most 3 rounds, else the reviewed plan as is).
  Cities without the hook (Barcelona, Prague) build exactly as before.
- Budapest (`budapestCityModule.ts`, `BUDAPEST_PLANNING_FOOD`): the planning view is the aa41fd2 food: a market's stalls only on the
  day that visits that market (`insideStop`), no event food stalls (VarázsLiget). The holiday stage's food screen is back to its
  aa41fd2 form (season restaurants with hours that date, Posner; event stalls excluded). `budapestSeasonFoodOn` removed (unused).
- The customer plan (final build) and edits use the full food, as published in bac58bd.

**Baseline correction:** section 15 compared against the section 13 sweep (54789ca). A fresh aa41fd2 sweep is now the base
(`acceptance/scope-2026-12-03-aa41fd2.md`; holiday acceptance `acceptance/acceptance-2026-12-03-aa41fd2.md`, same checks).

**Whole trips, year-end scope sweep** (76 requests, every day judged; `acceptance/food-experiment-2026-12-03.md`):

| | aa41fd2 | bac58bd (published) | experiment |
|---|---|---|---|
| Trips with the aa41fd2 visits | 76 | – | 76 |
| Trips passing on every day | 40 | 43 | 49 |
| Failing days | 60 | 48 | 40 |
| Days newly failing vs aa41fd2 | – | 10 (+1 with an added reason) | 0 (0 with an added reason) |
| Days fixed vs aa41fd2 | – | 22 | 20 |

**Holiday acceptance** (132 requests, 226 holiday days; 24-26 Dec included; holiday days only, ordinary days not judged there):
days passing aa41fd2 151, bac58bd 173, experiment 166 (24 Dec 4 → 7, 25 Dec 46 → 48, 26 Dec 42 → 44, 31 Dec 34 → 36, 1 Jan 25 → 31);
trips passing every holiday day 58 / 79 / 72 of 127; no trip worse than aa41fd2 in either version. 0 days newly failing in the
experiment; 3 failing days swap a reason: nature and nature+relax 1 day 24 Dec, and shopping owner 20-26 Dec on 25 Dec, now have
the Basilica stalls instead of a lunch break (C solved) but transfers 100 / 100 / 98 min > 90 (I) (85-87 before; the meal's own
detour stays inside the picker's 20-minute lunch limit).

**The 18 food cases** (`acceptance/food-cases-2026-12-03-experiment.md`, against aa41fd2): on aa41fd2, 15 of the 18 had no food
(cases 13, 16 and 17 already had the Basilica stalls after the aa41fd2 fix). Experiment: food on all 18, whole day passes 16; visits
unchanged in every case (only meal times, and visit times moved by up to 15 min where the meal needs it).
- Case 10 (culture 30 Dec - 3 Jan, 1 Jan): VarázsLiget 12:30 after Heroes' Square; the day has 40 minutes of activities (A, B) and
  2 stops in one area (D), as in aa41fd2.
- Case 17 (mix 1-3 Jan, 1 Jan): Basilica stalls 12:30 as in aa41fd2; 130 minutes of activities (A), as in aa41fd2.

**The two days that lost food in bac58bd** (mix 29 Dec - 2 Jan and 29 Dec - 3 Jan, 1 Jan; `acceptance/food-reject-2026-12-03.txt`,
`tools/bud-food-reject.mts`): there the holiday stage had moved the Basilica market to 31 Dec, and the lunch slot sat between Buda
Castle terraces and the Hungarian National Gallery (`hungarian-national-gallery`, Castle Hill; direct leg 1 min). Candidates: the 10
regular restaurants, holiday hours not confirmed; Vörösmarty stalls and Posner, no hours that date; VarázsLiget, no area link between
City Park and Castle Hill; Basilica stalls, detour 38.5 min > 20 (19.5 there, 20 on). The market's move did not block its stalls (they
were already decoupled); the distance did. In the experiment both days keep the aa41fd2 visits (Basilica market 11:30-12:30), lunch is
its stalls at 13:00 and the day passes.

**Checks:** ordinary dates (cities-300, 900 plans, three cities), ordinary December (25), live edge trips (64): byte-identical to
aa41fd2. Suites: year-end fixes 2/2, holidays 220/220, closeout 259, mixed-dates 322/322, boundary, action-save 15/15, gate 23/23, i18n
0 untranslated (2138 plans); research tests 34/34. The final code re-run gives the identical sweep. tsc (only the existing
`docs/prague` error), eslint on the changed files clean. Date block unchanged.

**Published:** `470301e` on main, Production `dpl_79tZUqbcHDAeiRRML9uEtx3bnWUP` READY (rollback `dpl_8pT6pkktCZ3nKpvybEjwVxg9raQf`,
the bac58bd code). Read-only after deploy: home, `/guides/budapest`, `/guides/prague` 200, no runtime errors; the questionnaire was
not clicked through again (the block files are unchanged since aa41fd2).
