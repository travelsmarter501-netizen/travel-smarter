# Budapest: every interest up to 10 days (2026-12-09)

Owner (2026-12-09): «نعم عادي اي اهتمام تكون مثل براغ وبرشلونة», then option 1 with: no weak plan sold, no hesitation shown before
purchase, confident wording that does not read as AI.

## What changed

- `tripLengthLimits.ts`: Budapest has no length rule (like Prague and Barcelona): every interest, 1-10 days. Its length-step note is gone.
- `budapestPlanAcceptance.ts`: the check before payment also covers **nature-only requests from 3 days** (`BUDAPEST_NATURE_ONLY_CHECK_FROM_DAYS`).
  Unchanged: 8+ days and dated trips touching 24-26 Dec / 31 Dec / 1 Jan; the bar itself (`BUDAPEST_ACCEPTANCE_VERSION` unchanged).
- `planPreflight.ts` `suggestedPlanLength`: after a refusal at checkout, the longest shorter trip (same arrival day and interests) whose
  plan passes the same preflight (budget 20 s; checkout only, never at delivery). `app/checkout/page.tsx` `maxDuration = 60`.
- Checkout (`PersonalizedPlanCheckout.tsx`): instead of the red "day N does not meet the standard we sell: reason", a calm card:
  «لاهتماماتك، أحلى خطة منعملها لبودابست بتكون {N أيام}.» (dated: «بتغطي أول {N أيام} من رحلتك») with one button «خلّيها {N أيام}» (rewrites
  the draft; the summary shows the new length, the customer presses pay again) and «تعديل الإجابات». No suggestion (rare):
  «لهالاختيار منقترح تضيف اهتمامات أو تغيّر مدة الرحلة، لتطلع خطتك بأحلى شكل.» English and Hebrew by Claude, not reviewed.
- Not changed: the engine and its plans, delivery after payment, account buyers' refusal text (`ownerDayRefused`), payments, database.

## Measured (local, current main 3c76be9 engine)

400 plans (10 interest sets x 1-10 days x no dates / 14 Jan / 11 Feb / 17 Jul 2027), judged by `judgeBudapestPlan`
(`docs/budapest/tools/bud-long.mts` + `bud-accept.mts`): nature only passes at 1-2 days and fails at 3-10 (hence the new check scope);
1-7-day plans of the other sets are sold as before (unchecked release bar), and the judge is not used on them.

Checkout check + suggestion (`docs/budapest/tools/bud-suggest.mts`, 10 sets x no dates / 14 Jan / 17 Jul / 22 Dec arrival):
- 10 days: only "all interests" passes outside Christmas; suggestions: culture 7, popular 7-8, food 8-9, shopping 8-9, experiences 9,
  surprise 8-9, mixed 7-9, nature 2. Christmas arrivals: shorter (culture 3, fse 6).
- 9 days: 21 of 40 pass; the rest get 7-8 (nature 2, culture-Christmas 3).
- 1-8 days: every non-nature, non-Christmas request up to 7 days passes as before; nature 3-8 → 2; Christmas trips as before (refused,
  now with a suggestion).
- Time: preflight 0.1-6 s; refusal + suggestion worst 17 s (mixed 10 days, January) on this machine.

**LIVE 2026-12-09:** main `dcd688e`, deployment `dpl_Ck62hAK5exNQtagSAmspQLBRvqyt` (the push did not start a Vercel build; the same commit was
deployed from GitHub through the Vercel API). READY, no runtime errors in the first 15 minutes. Live questionnaire (guest, no order):
Budapest, 10 days, culture only → no limit block, «التالي» enabled. Rollback = Vercel rollback to `dpl_BJeDDXpdcJCTwhojcNULXRoeDWTG` (`3c76be9`).

Checked: tsc, eslint, `next build --webpack`; local checkout (dev, test Supabase project, payments disabled): culture only 10 days →
card «… بتكون 7 أيام» → «خلّيها 7 أيام» → summary 7 days. Pay not pressed again (no order). Not checked: a real phone, a live purchase.
