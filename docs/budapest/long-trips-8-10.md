# Budapest 8–10 days: what blocks them, and the places proposed (2026-11-29)

**Superseded 2026-12-03 by `ten-days-2026-12-03.md`** (4 places and 3 restaurants added, check before payment, opening to 9 days).

**Status (2026-11-29): step 1 done (measurements) and step 2 PROPOSED. Waiting for the owner's approval of the place list. No place added, no limit
changed, nothing committed, pushed or deployed.** Owner request: «بدي تكون عادي 10 ايام» (Budapest 1–10 days like Barcelona).

Read with `long-trips.md` (round 4, section 8). Data: `data/long-trips/8-10-2026-11-29/`. New tool: `tools/bud-long-depth.mts`.

## 1. What was measured

300 plans per code version = 10 interest sets (mixed, culture, popular, nature, food, shopping, experiences, food+shopping+experiences,
surprise, all eight) × every length 1–10 × 3 date cases (no dates; Thu 11 Feb 2027; Sat 17 Jul 2027). Generated straight through the
planner (`bud-long.mts`; the questionnaire's length rule is not applied, so 5–10 days can be measured). Experiments gate off (as on
Production).

| Version | Code | Places |
|---|---|---|
| **production** | `main` 2ba5792 (live), scratch worktree | 22 |
| **branch** | `fix/budapest-experience` working copy (bf5b92e + uncommitted) | 33 |
| **trial merge** | production + the branch's uncommitted planner changes, applied 3-way in a scratch worktree (planner files applied cleanly; 3 day-screen UI files conflicted and were left as on `main`; generation does not use them). Not committed anywhere. | 33 |

Why a trial merge: `main` gained the owner's "at least 4 visits a day" rule (12d72ac, all cities) and `makeRoomRelevance` (fec73ae) after
the branch was cut. The branch does not have them, so the branch alone under-states what a release would do, and production alone lacks
the branch's places. Any release of this work has to take in `main` first (already noted in the plan), so the trial merge is the
version that predicts a release.

## 2. Results (places per day; in brackets: days under the 4-visit minimum / all days)

Full tables: `depth-prod.md`, `depth-br.md`, `depth-mrg.md` (+ CSV), `groups-*.md` (visit minutes, travel, waits, lunch breaks, worst days).

**Trial merge** (the release candidate):

| set | 7 | 8 | 9 | 10 |
|---|---|---|---|---|
| mixed | 4.0 (1/21) | 4.0 (1/24) | 3.5 (3/27) | 3.2 (9/30) |
| culture | 3.9 (0/21) | 3.5 (3/24) | 3.3 (9/27) | 3.0 (15/30) |
| popular | 4.1 (0/21) | 3.8 (0/24) | 3.6 (2/27) | 3.2 (10/30) |
| nature | 3.5 (3/21) | 3.2 (7/24) | 2.9 (18/27) | 2.8 (21/30) |
| food | 4.2 (0/21) | 3.8 (1/24) | 3.6 (3/27) | 3.2 (11/30) |
| shopping | 4.1 (0/21) | 3.8 (0/24) | 3.6 (4/27) | 3.2 (9/30) |
| experiences | 4.0 (0/21) | 3.8 (3/24) | 3.6 (3/27) | 3.2 (10/30) |
| fse | 4.3 (0/21) | 3.9 (2/24) | 3.6 (3/27) | 3.2 (9/30) |
| surprise | 4.1 (1/21) | 3.9 (1/24) | 3.5 (4/27) | 3.2 (10/30) |
| all | 4.0 (1/21) | 3.9 (1/24) | 3.6 (3/27) | 3.2 (10/30) |

Same lengths, 10 days only, the three versions side by side (places per day, days under the minimum of 30):

| set | production | branch | trial merge |
|---|---|---|---|
| mixed | 2.1 (24) | 3.1 (15) | 3.2 (9) |
| culture | 2.0 (29) | 2.5 (22) | 3.0 (15) |
| nature | 2.0 (30) | 1.8 (27) | 2.8 (21) |
| surprise | 2.1 (27) | 3.1 (15) | 3.2 (10) |

8–10 days, averages per day (`groups-*.md`), production → trial merge: visit minutes 132–142 → 167–209; last visit ends 12:56–13:48 →
14:25–15:35; waits 31–69 → 24–36 min; lunch breaks 7–27 of 81 → 6–13 of 81. Kinds of days, 8–10 days (`bud-day-kinds`, full / quiet /
incomplete / wait): production e.g. mixed 6 / 53 / 10 / 12, nature 3 / 32 / 16 / 30; trial merge mixed 55 / 24 / 0 / 2, nature 37 / 30 / 14 / 0.

1–4 days on the trial merge: the same kinds of days as production for every set except shopping and fse, where it is slightly better
(shopping full 26 → 28, wait 4 → 2; fse wait 1 → 0). Not a byte comparison; that comes with step 3.

## 3. What blocks 8–10 days: the number of places, not the engine

- **Every place is already used.** From 8 days on, the trial merge uses 32 of its 33 places in every broad set (the cruise is the 33rd);
  production uses 21 of 22 from 6 days on. At 10 days × 4 visits = 40 visits a plan needs, 32 places cannot fill the days: the 4-visit
  rule has nothing left to add, so days fall to 3 (or 1) places and end around 14:30–15:00.
- **The engine is not the limit any more.** With the branch's places, `main`'s minimum rule fills 7–8 days for every set but nature
  (0–3 short days of 21–24). It also already fills nature trips with places outside nature (the minimum rule picks "relevant first,
  then well-known"): nature 10 days uses 28 places. That is `main`'s rule for all cities (owner, 2026-11-22), not the round-3 fill that
  was removed.
- **Need:** about 40 visits for 10 days plus ~10 % room for weekday closures and area grouping ⇒ **about 44+ schedulable places, i.e.
  12+ more**, spread so each interest gets some: culture-only today has 26 places at relevance 3+ (≈ 6.6 days of 210 min), nature-only
  19 (≈ 4.9 days). Prague, for comparison, has 44 places and still struggles with nature-only 10 days.
- **Nature only will stay the weakest set** even with the places below: there is not enough real nature inside the city for 10 nature
  days; the minimum rule will keep filling those trips with well-known sights.

## 4. Proposed places (owner decision)

Read on the places' own (or operator's) sites, 2026-11-29. Hours, prices and closures below are what those pages say today; before adding,
each is read again in full (incl. last entry and the date cases), points come from OSM, walks from OSRM, photos only from Wikimedia Commons
with a checked licence. Year-end closures not published stay planning exclusions (the 24–26 / 31 Dec and 1 Jan block stays).

| # | Place | Interest | Area | Official source and what it says | Status |
|---|---|---|---|---|---|
| 1 | Museum of Ethnography (Néprajzi Múzeum) | culture | City Park | neprajz.hu/en/latogatasok/nyitvatartas.html: Tue–Sun 10:00–18:00, ticket office 17:30, Mon closed; closed 24–26 Dec, 31 Dec 2026, 1 Jan 2027; collection + ZOOM 4,900 HUF (purchasing-tickets.html) | verified; one oddity: the homepage widget said "closed today" on a Sunday — re-check |
| 2 | Hungarian Natural History Museum | culture, nature (light) | Ludovika (next to the Botanical Garden / Holocaust Center area) | nhmus.hu/contact-us: Tue–Sun 9:00–17:00, cashier 16:30, Mon closed; nhmus.hu/prices: adult 3,000 HUF; homepage: open but without heating since 4 Nov 2026 | verified; holiday dates not published |
| 3 | Ludwig Museum (Müpa) | culture | south Pest riverside (new area) | ludwigmuseum.hu/en/opening-hours-and-ticket-prices: Tue–Sun 10:00–20:00 (3rd floor to 18:00), Mon closed; one exhibition 3,300 HUF; special-opening-hours: closed 24–26 Dec, 1 Jan; 31 Dec 10:00–14:00 | verified |
| 4 | Cave Church (Sziklatemplom), Gellért Hill | culture | Gellért Hill | sziklatemplom.hu/latnivalok: Mon–Sat 9:30–19:30, Sun closed, no visits during the 17:00 Mass; 1,400 HUF with audio guide | verified; Mass length not published (plan before 17:00) |
| 5 | Aquincum Museum and Archaeological Park | culture | Óbuda (new area, far north) | aquincum.hu …/nyitva-tartas: Tue–Sun; 1 Nov–31 Mar 10:00–16:00 (last entry 15:30), 1 Apr–31 Oct museum 10:00–18:00, park 9:00–18:00 (last 17:30); **closed all of January 2027**; closed 24–26, 31 Dec, 1 Jan; adult 3,000 HUF (jegyarak) | verified |
| 6 | Memento Park (statue park) | culture, popular | Budafok/Kelenföld (new area, far south-west; bus from Kelenföld M4) | mementopark.hu/jegyek: every day, 1 Nov–30 Apr 10:00–16:00, 1 May–31 Oct 10:00–18:00; 3,000 HUF; access by bus 101B/101E/150 (megkozelites) | verified; year-end not published |
| 7 | Children's Railway (Gyermekvasút) | nature, experiences | Buda Hills (with Normafa) | gyermekvasut.hu/en/timetables: runs all year incl. public holidays except Mondays Sep–Apr; 40–50 min end to end; tickets cash at the station only, not in advance; timetable published to April 2027 | partly: departure times per date and fares still to read |
| 8 | Zugliget Chairlift (Libegő, BKV) | nature, experiences | Buda Hills (top station by Normafa) | bkv.hu/en/content/chairlift_information: Nov–Jan 10:00–15:30, Feb 16:00, Mar 17:00, Apr/Sep 18:00, May–Aug 19:00; maintenance closures in Apr and Oct; one way 3,000 HUF; zugliget_chairlift_en: closed "Mondays on even weeks", closed 24 Dec 2026 | verified; which Mondays are "even weeks" is not said ⇒ plan it never on a Monday |
| 9 | Budavári Sikló (Castle Hill funicular, BKV) | popular, experiences | Castle Hill | bkv.hu/en/content/buda_castle_funicular (research section 2.1): 8:00–22:00, published 2026 closure days, one way 4,500 HUF | verified in an earlier round; re-read |
| 10 | Vasarely Museum | culture | Óbuda (with Aquincum) | vasarely.hu / szepmuveszeti.hu answered HTTP 520 today | **not verified** |
| 11 | Museum of Agriculture (inside Vajdahunyad Castle) | culture | City Park | mezogazdasagimuzeum.hu: hours / prices pages render empty | **not verified** |
| 12 | Sas-hegy nature reserve visitor centre (Duna-Ipoly NP) | nature | Sas-hegy (Buda) | dunaipoly.hu answered 500 / "509 bandwidth limit" today | **not verified** |
| 13 | Buda Arboretum (MATE) | nature | Gellért Hill south (Villányi út) | budaiarboretum.uni-mate.hu/nyitvatartas (updated 22 Oct 2026): Mon–Fri only, 24 Oct–28 Feb 8:00–16:00, 1 Mar–23 Oct 8:00–18:00; closed weekends and holidays; price not published | verified hours; weekdays only (low value for weekend trips) |

Not proposed: Gül Baba's tomb (no official operator site found; would be worth it for our audience if one is found), Pál-völgyi Cave
(age rule), anything outside the city (owner rule), Dohány / Parliament / Matthias interiors (conditional by owner decision).

**Recommendation:** add 1–9 now (9 places; 6 culture, 3 nature/experiences), plus 10–12 if their sites can be read on a later day. With 9
the catalog reaches 42 schedulable places, near the 44 needed; 10 days for broad sets should then reach ~4 places a day; culture-only and
nature-only 9–10 days will likely still have some short days (step 3 will show it). The new places would plan, like the branch's other
added places, only trips of 5+ days (`placesNotForTrip`), so 1–4-day plans stay as they are.

## 5. Steps after approval (unchanged from the task)

1. Owner approves (or edits) the list in section 4.
2. Read each place again in full; add data (places, metadata, areas, routed walks, translations, photos with licences).
3. Re-measure 1–10 days on all 10 sets × 3 date cases: production, branch, trial merge; Barcelona and Prague byte-identical against the
   branch before the change (baselines being generated in the scratchpad).
4. Open 8–10 days in `tripLengthLimits.ts` (`budapest: [{ maxDays: 10 }]`) only if the owner approves the results. Year-end date block kept.

**Separate decision needed:** this work, like the 5–7 days, needs `main` merged into `fix/budapest-experience` before any release (the
trial merge shows the planner files merge cleanly; the three day-screen UI files need to take `main`'s versions).

## 6. Not checked

No real device, no production build of the trial merge, no byte comparison of 1–4 days between the trial merge and production yet, no
Prague / Barcelona identity yet (it is meaningful only once data is added). Generation time, trial merge 8–10 days: median 0.1–1.4 s,
slowest 2.6 s per plan (this machine, other runs in parallel).
