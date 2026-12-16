@AGENTS.md

# Travel Smarter — project instructions

Arabic-first (RTL, English supported) travel-planning website. Next.js 16 (App Router, `proxy.ts`), TypeScript, Tailwind, Supabase (auth + Postgres), payments paused since 2026-12-16 (Allpay removed; Grow planned with the per-city purchase), deployed on Vercel from `main` (https://travelsmarters.com). Read `AGENTS.md` first: this Next.js version differs from older ones, so check `node_modules/next/dist/docs/` before writing framework code.

## Where things are documented

- `docs/PRODUCT_SPEC.md` — confirmed product decisions, what is actually implemented today, known limitations, unresolved decisions. Treat it as the product source of truth.
- `docs/PROJECT_PLAN.md` — ordered phases, current progress, decision log. Update it after every completed phase.
- Facts about the code live in the code. If a document and the code disagree, the code wins: verify, then fix the document.

## Product in one paragraph

The public presentation sells ONE product: a personalized travel itinerary (₪39, one-time). Supported destinations: Barcelona, Prague (since 2026-11-08) and Budapest (since 2026-11-16) with every interest up to 10 days since 2026-12-09 (owner: like Prague and Barcelona; `docs/budapest/any-interest-2026-12-09.md`): 8+-day, year-end and nature-only 3+-day requests are judged before payment, and a refused request is offered the longest shorter length whose own plan is built and judged by `judgeBudapestPlan` (judged again on the server when paid for, since the limited fix of 2026-12-09, `docs/budapest/judge-alternatives-2026-12-09.md`), never a list of what failed. The only Budapest requests not judged before payment: requests the customer asks for directly, of 1-7 days, that are not nature only (natureViews/beachRelax only) from 3 days and do not touch 24-26 Dec, 31 Dec or 1 Jan. Everything else is judged by `judgeBudapestPlan` before the order: every 8-10-day request, nature only from 3 days, every trip touching those dates, and every length the checkout suggests (also when paid for). Plans an owner of the Personalized Plan creates from the account follow the same scope. Since 2026-12-03 (main a398f58) 8+-day and year-end-holiday Budapest requests are built and judged on the server BEFORE the order (`budapestPlanAcceptance.ts`), and the accepted plan is stored and delivered after payment (table `personalized_plan_accepted_plans`, migration `20261203120000_personalized_plan_accepted_plans.sql`, applied by the owner). The delivery guarantee (`plan_check_pending`: never an unchecked plan for a request that needs the check) is live since 0e81195. The Museum of Ethnography and the Buda Arboretum are held out of automatic plans (`HELD_OUT_PLACE_IDS`), except a last review stage that may add one to a short day of a 5+-day trip. To stop Budapest, set `closedToNewRequests: true` in `app/lib/planner/plannerDestinations.ts`; never `available: false` (buyers keep building paid requests and editing their plans). A city guide comes with a purchase for that city's plan and, since 2026-12-04, to any Personalized Plan owner who has a saved plan for that city (`app/lib/planCityGuides.ts`, computed, nothing written); it is never sold on its own (except the Barcelona guide): Barcelona guide, Prague guide (`prague-guide`, live since main f07e4e2), Budapest guide (`budapest-guide`, live since 2026-11-30, main 2f5c2ed + 83e6b8f; its migration was applied in production project `glxdwkcsngpvlmdkiklr` before the deploy). Since 2026-12-04 a saved plan can be downloaded as a PDF for offline use (one button on the saved plan page, `app/smart-planner/barcelona-v2/saved/[id]/pdf/route.ts`, headless Chromium; plans only, a guide PDF is not built). Do not promise other cities, a guide PDF, sharing, trip-total cost, or lifetime/future-destination access: none of that is decided or built. Details and the open questions are in `docs/PRODUCT_SPEC.md`.

## Working rules

- Inspect the existing implementation before editing, and reuse working components instead of rebuilding.
- Keep each task inside the phase and scope the user asked for. Do not fix unrelated things on the way; report them instead.
- Preserve unrelated uncommitted work. Check `git status` first.
- Never print or store secrets, environment values, or customer data (emails, ids, claim tokens). Production checks are read-only unless the user explicitly says otherwise.
- **Protected areas.** Changes to payments (any payment provider and its webhook), prices, authentication, entitlements, database schema/RLS, or existing purchase access need an explicit task that describes the intended change. Never alter them as incidental cleanup. Existing buyers must keep access to everything they bought.
- Database changes ship as migrations in `supabase/migrations/`. The user applies migrations themselves; never run them. `supabase/dry-run/` and `supabase/verify/` are untracked working files: never commit them.
- Commit or push only when asked. When asked, commit exact files only and end commit messages with the `Co-Authored-By` line given in the session context. Pushing to `main` deploys to production through Vercel.
- Verify with the checks that fit the change (`npx tsc --noEmit`, `npm run lint`, production build, targeted tests) and report only what was actually verified. For visual changes use the app preview to inspect mobile and desktop, Arabic RTL, and English where supported, and state the limits (an emulated viewport is not real Safari or a real iPhone).
- After each completed phase, update `docs/PROJECT_PLAN.md`: completed, remaining, unresolved decisions.
- Proceed on routine work inside the authorized scope; ask only when a missing decision materially affects the implementation.

## Environment notes

- The real project folder is `C:\Users\user\OneDrive\שולחן העבודה\travel-planner` (Hebrew "ש"). A look-alike folder whose name uses an Arabic letter exists; never edit anything there.
- There is no test suite in the repository, and `npm test` does not exist. Existing checks are `tsc`, `eslint`, and `next build`. Older ad-hoc test harnesses lived outside the repo and are gone.
- Standard commands: `npm run dev`, `npm run build`, `npm run lint`. The preview server is defined in `.claude/launch.json`.
- The owner stopped working with Allpay on 2026-12-16 and its integration was removed: every checkout stops before creating an order and says payments are paused (`app/lib/payments/paused.ts`). Never create real orders or payments while testing.
- **Production Supabase project: `glxdwkcsngpvlmdkiklr`** (the project the deployed site is built with, checked 2026-11-29 from the live bundle and a signed-in session). Before the owner runs any production migration or SQL, the instructions must name this full ref, and the SQL editor URL must contain `/project/glxdwkcsngpvlmdkiklr/`. Any other ref is a preview/test project: on 2026-11-29 the Prague guide migration was first run in another project by mistake. If the site ever moves project, re-check the ref from the deployed bundle and update this line.
