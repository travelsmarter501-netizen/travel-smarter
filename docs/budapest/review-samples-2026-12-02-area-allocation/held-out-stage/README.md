# Held-out places on a short day (2026-12-02): final limited addition

**State:** on top of `72396ec`, committed locally on `fix/budapest-experience`. Not pushed, not published. Day limits unchanged.

## 1. What it does (`budapestCityModule.ts`, `reviewHeldOutPlaces`; diff `held-out-stage.diff`)

The last review stage, for Budapest trips of 5+ days only, after the plan is complete:
- **Which places:** each of the two held-out places (Museum of Ethnography, Buda Arboretum), if it matches the trip's interests. That is the planner's own relevance threshold for the request, not the add button's list or its `MAX_ADD_OPTIONS`.
- **Which days:** only a really short day (under 180 visit min, ending by 12:30) that already has a place of the same or a linked area, on a date the place is open. The shortest such day is tried first.
- **How it's added:** appended at the end of the day. The schedule is rebuilt with the planner's own build (hours, timed entries, transfers, meals, timing guard). Nothing is moved or removed.
- **When it's kept** (each place at most once):
  - the place has no timing warning;
  - the day's own visits keep their times;
  - its lunch keeps its restaurant and time;
  - every other day is unchanged;
  - the whole plan passes the owner's list:
    - a short day is completed;
    - no new day with a wait over 45 min beyond travel;
    - no restaurant lunch lost;
    - travel within +15 min, plus 15 min per added hour;
    - no new day over 300 min, and no new two-museum day (the museum counts as a big museum);
    - no new daylight-place time after sunset;
    - no new schedule problem.
- **Otherwise:** the plan stays exactly as it was.
- **Test switch:** `budapestModuleWith({ heldOut: false })` turns the stage off; it is on by default.

## 2. Target cases (7–13 Dec 2026, «Deák Ferenc tér»)

| request | result |
|---|---|
| **culture, 7 days** | **Museum of Ethnography added to day 6** (Saturday): House of Music 10:15–12:15, lunch at Városliget Café 12:45–14:00 (unchanged), **Ethnography 14:30–16:00**. The day goes from 120 to 210 visit min; the longest gap is 25 min; 0 problems. Every other day is identical. The plan note "one day is lighter" disappears. |
| nature, 5 and 7 days | no change: no short day next to the Arboretum's area qualified; the Arboretum stays out |
| all interests, 7 days | no change: no short day next to either place |

Full plans: `plans-7-days-7-13-dec.txt` (the three 7-day samples); `culture-7-plan.txt`.

## 3. Wide measurement (300 plans per city; `measure/`)

- **Prague, Barcelona:** 300 / 300 identical to `main`.
- **Budapest:** 259 / 300 identical to round 4 (`75477f8`).
  - Every plan of 1–6 days is identical.
  - Changed per length: 7 days 1 / 30, 8 days 7, 9 days 14, 10 days 19. 8–10 days are not offered; measured only.
- **The 41 changed plans** (`measure/changed-days.txt`): one day each, always the Museum of Ethnography after lunch on a short City Park day.
  - **41 days completed:** 120–150 → 210–240 visit min; the day now ends 15:45–16:00 instead of 11:30–12:15.
  - **Kept unchanged on each of those days:** the lunch (restaurant and time), the longest wait, schedule problems (0).
  - **Travel:** +5 to +11 min.
- **Regressions: none found.**
- **The Buda Arboretum was never added** (no short day next to its area passed).
- **Independent schedule check, 300 Budapest plans:** 0 problems.

## 4. Checks (`checks/`)

- **Budapest checks:** `bud-boundary`, `bud-closeout` (242), `bud-cruise-suggest`, `bud-mixed-dates` (320), `bud-action-save` (15), `bud-new-requests-gate` (23), `bud-preview-gates` — all pass.
- **Guide and photos:** guide data 0 problems; guide hours 27 / 27; `bud-photos` 0 failures; `bud-i18n` 0 untranslated.
- **New project tests** (`docs/budapest/tools/`):
  - `bud-held-out-insert.mts` (12 / 12): the culture-7 insertion; the other days identical with and without the stage; plans with no qualifying day identical; 1–4 days never plan a held-out place.
  - `bud-add-held-out.mts` (7 / 7): adding the museum by hand through the real saved-plan action. **Supabase is an in-memory test double, not the production database.**
    - On Monday it is refused, with no save.
    - On the House of Music day it is saved once, and re-read identical.
    - Added again, it is refused.
- **Code:** `tsc` exit 0; eslint (changed file) no output; `next build --webpack` on a clean copy: exit 0.

## 5. Separate ticket (not in this batch)

The add button's offer list for Budapest ranks by area nearness and the place's general priority, keeps 4 (`MAX_ADD_OPTIONS`), and does not rank by the trip's interests. So the Buda Arboretum is never offered in the plans tested, and a shopping courtyard (Gozsdu) can be offered on a nature trip. Prague uses `addAtBestPosition` with interest ranking. Changing this is an add-button task of its own.
