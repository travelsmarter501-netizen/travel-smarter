# Budapest: improvement ticket (later): Castle Hill spread and long legs to Arena Mall

Status: **open, not scheduled.** Owner 2026-12-03: kept as ONE later improvement ticket. Accepted days are not changed now, the planner
is not rebuilt for it, and a day's number of stops alone is not evidence that the day is weak.

Source: the review of live Budapest plans on the owner's account on 2026-12-03 (main a55a953), read from the saved-plan screens.

## 1. Castle Hill spread over several days of one trip

Castle Hill places (Fisherman's Bastion, Matthias Church outside, Castle Museum, National Gallery, Savoy Terrace, Várkert Bazár) are
split across up to four days, with a transfer back to the hill each time.

Examples (10 days, 2–11 Jan 2027, every interest, owner-created):
- Day 2 (Sun 3 Jan): Normafa, then Fisherman's Bastion + Matthias Church, lunch 21 Restaurant, Parliament outside.
- Day 7 (Fri 8 Jan): National Gallery, lunch Pierrot, then Szemlő-hegyi Cave (30 min transfer).
- Day 9 (Sun 10 Jan): starts at Savoy Terrace, then 23 min to Gozsdu Udvar (title says Basilica and Andrássy).
- Day 10 (Mon 11 Jan): Várkert Bazár + Castle Museum, then 20 min to lunch in Pest, then the Opera.

7 days, 27 Dec 2026 – 2 Jan 2027, every interest: day 1 goes Fisherman's Bastion → Citadella (≈25 min) → Chain Bridge (≈22 min) →
lunch → back up to the Castle Museum (≈20 min); day 2 is Castle Hill again (Várkert Bazár, terraces, National Gallery).

## 2. Long transfers to Arena Mall

Arena Mall (Kerepesi út, by Keleti) is reached by a long transfer from a day's other area.

Examples:
- 10 days, no dates, every interest, day 9 (Óbuda and Keleti): Aquincum → (≈31 min) lunch Kéhli → (≈47 min) Arena Mall.
- 10 days, 2–11 Jan 2027, day 1 (Keleti and Újlipótváros): starts at Arena Mall 10:00, then ≈34 min to the Chain Bridge.

## What a fix must keep

- Same acceptance bar (`budapestPlanAcceptance.ts`): no day that passes today may fail afterwards; measure on the standing samples
  (1–10 days × interest sets × flex/winter/summer, plus the year-end scope) and report days better / worse.
- Opening hours, the meal rules and the held-out places are unchanged.
- Show before / after for the example days above.
