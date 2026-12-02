# Places batch 1 (2026-12-02): completing short days from existing research

**State:** base `75477f8` (round 4, accepted by the owner) + `40c550b` (note correction). The place data below is in the working tree, **not committed** (diff: `places-batch.diff`). Not pushed, not published. Day limits unchanged, 8–10 days unchanged.

## 1. What was checked before searching

The proposed list in `../../long-trips-8-10.md` §4 and the guide (`app/lib/budapest-guide.ts`). Each candidate was read again on its official page on 2026-12-02.

| Candidate | Status | Missing field and the source it needs |
|---|---|---|
| Museum of Ethnography | **complete; added** | — (exhibitions Tue–Sun 10:00–18:00, ticket office until 17:30, Monday closed; closed 24–26 Dec 2026, 31 Dec, 1 Jan 2027; collection + ZOOM 4,900 HUF; neprajz.hu) |
| Buda Arboretum (lower garden) | **complete; added** | — (every day; 24 Oct–28 Feb 8:00–16:00, 1 Mar–23 Oct 8:00–18:00; free entry; Villányi út gate; budaiarboretum.uni-mate.hu, updated 22 Oct 2026) |
| Zugliget Chairlift | not added | **ride duration** (not on bkv.hu's information, terms or history pages); **winter schedule:** 1 Nov–31 Mar the operator "may decide" to run it only on the hour, per day; **maintenance Mondays:** "Mondays on even weeks", no rule for counting weeks (plan never on Monday); weather: "may alter", storms close it for the day. Source: BKV (bkv.hu) or the chairlift's phone line. **Route:** the top station is 20–30 min on foot from Normafa, on the loop's own path, so pairing it with the Normafa loop either repeats that walk or replaces half of the official 6.6 km loop. |
| Children's Railway | not added | **fares** (gyermekvasut.hu/jegyarak: 404); **timetable validity:** the December weekday code "CTSt2" is labelled "weekdays during the summer school break" on its own page, while the calendar links December weekdays to it. Source: gyermekvasut.hu (or MÁV). Read so far: no trains on Mondays Sep–Apr; Normafa → Hűvösvölgy about 40 min; December weekday departures from Normafa 10:08, 11:03, 12:08, 13:01, 14:13, 15:18, 16:18; cash only, no advance tickets. |
| Sas-hegy visitor centre | not added | **24 Nov–28 Feb hours:** the HU page lists seasons up to 23 Nov only (winter closure implied, not stated). The rest is known: weekends and holidays only for individuals, Mon–Tue closed, trail by guided walk only (10:30, 12:00, 14:00), 2,400–2,900 HUF. Source: dunaipoly.hu (the EN page is 404). |
| Natural History Museum and other museums | not considered for nature | owner rule: no museums to fill nature days |
| Baths | not considered | stay out of the planner |

## 2. What the two places did (5, 6, 7 days; 7 Dec 2026; «Deák Ferenc tér»)

Each place was also measured alone (a temporary switch, removed).

| plan | before (75477f8) | with both | Ethnography only | Arboretum only |
|---|---|---|---|---|
| all-5 | 24 visits, 1225 min | 25, 1285 | 24, 1225 | 25, 1285 |
| all-6 | 27, 1485 | 29, 1595 | 28, 1535 | 28, 1545 |
| all-7 | 27, 1485 | 30, 1685 | 30, 1745 | 28, 1545 |
| nature-5 | 18, 905 | **16, 775** | 18, 905 | **16, 775** |
| nature-6 | 18, 905 | 19, 965 | 18, 905 | 19, 965 |
| nature-7 | 18, 905 | 19, 965 | 18, 905 | 19, 965 |
| culture-5 | 19, 1085 | 19, 1085 | 19, 1085 | 19, 1085 |
| culture-6 | 25, 1325 | **23, 1250** | **23, 1250** | 25, 1325 |
| culture-7 | 25, 1325 | 25, 1325, worse shape | 25, 1325, worse shape | 25, 1325 |

- **Museum of Ethnography:**
  - It does what was asked only in **all-7**: day 7 = Vajdahunyad, House of Music 10:15, lunch, Ethnography 14:30 (230 min).
  - In the same plan, the engine leaves out the Normafa loop, and day 1 mixes Matthias Church (Castle Hill) with the Basilica (Pest).
  - **In culture 6 and 7 it is never scheduled**, yet its presence changes the engine's day plan from the start (before any review):
    - City Park, now five places, gets one day instead of two. The Fine Arts Museum and the House of Music already fill it, so the museum does not fit.
    - culture-6 loses Liberty Bridge and the cruise (−2 visits).
    - culture-7 keeps 25 visits, but splits Castle Hill over two days, and the Parliament day is a half day again (both fixed in round 4).
- **Buda Arboretum:**
  - nature-6 and nature-7 get one visit more.
  - But the engine makes it a day of its own with the Citadella: 105 min, ending 11:15, a new short day.
  - In **nature-5** that Gellért day is chosen instead of the City Park day: the Zoo (150 min), Heroes' Square and Vajdahunyad drop out, −2 visits and −130 min.

Schedule validity is not the question here: every plan passes the planner's check (0 problems).

## 3. Days that stay short, and why

| plan (with both) | short days (under 180 visit min, ending by 12:30) | cause |
|---|---|---|
| nature-7 | Basilica / Chain Bridge / Parliament (110 min); Castle Hill outside (125); Arboretum + Citadella (105); Normafa alone (120) | **content**: nature has 19 schedulable visits for 7 days; and **distribution**: the Arboretum gets its own day instead of joining the Liberty Bridge / promenade / cruise day |
| nature-5, nature-6 | Arboretum + Citadella (105) | **distribution** (as above); in nature-5 it also displaces the City Park day |
| culture-7 | Parliament day (140, 5 places); Castle Hill 2nd day (145) | **distribution**: the engine's day-to-area split changed; the round-4 review cannot repair it |
| culture-6 | Parliament day (140, 5 places) | **distribution** |
| all 5–7 | none | — |

**Answer to "content or distribution?":**
- **Nature 7 days:** mainly content. Even with the Arboretum, nature has 18–19 schedulable visits (≈ 4 full days).
- **Culture, and the day these places should complete:** distribution.
  - The engine assigns areas to days by relevance alone; it ignores how full the day already is.
  - A new place in a full area (City Park) or a small one (Gellért Hill) moves the whole split.
  - The review stages repair single moves, not a different split.

## 4. Decision for the owner (nothing adopted)

1. **Keep the two places as optional suggestions only for now.** The Ethnography Museum on a City Park day; the Arboretum on a Gellért or Pest-centre day. Plans stay as in round 4, and the places appear without moving anything. No engine change.
2. **Plan them as core visits after an engine change.** When the engine assigns areas to days, it would weigh how full a day already is (visit minutes), not only the places' relevance. This is a change to plan generation, so it needs the owner's approval. It is the change that would also let the Ethnography Museum complete the House of Music day in culture plans.
3. **Drop the Arboretum** and keep only the Ethnography Museum as in 1. Its gain is one short day for nature, and it costs nature-5 its City Park day.

The chairlift, the Children's Railway and Sas-hegy wait for the missing fields above.

## 5. Checks run (quick, not the full suite; the full suite waits for a settled version)

- **tsc:** exit 0.
- **bud-i18n** on the 9 plans: 0 untranslated (250 data texts).
- **Guide data check:** 0 problems. The guide's own Ethnography entry was removed; the guide shows the planner's entry, with the same id and photo.
- **bud-photos:** 1 failure, older than this batch: Menza has a photo since the 1 Dec merge, but `photo-rights.md` still lists it as missing. The two new photos pass.
- **Walks:** 182 new pairs from one OSRM table request; the stored pairs are unchanged (none drifted more than 50 m).
- **1–4 days, Prague, Barcelona:** not affected by construction (both places are 5+ days only, Budapest only). Not re-measured in this batch.
