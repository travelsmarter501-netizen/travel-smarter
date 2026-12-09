# Checkout simulation: suggested lengths (Budapest)

Re-runnable test of the checkout server action `startPersonalizedPlanCheckout` (`app/planner/actions.ts`) with the REAL answer
normalization, preflight (`app/lib/planner/planPreflight.ts`) and judge (`judgeBudapestPlan`). Only the side effects are replaced by
in-memory stubs in this folder: Supabase session, order creation and accepted-plan storage (`stub-personalizedPlan.mjs`), Allpay
(`stub-allpay.mjs`), attribution, and cookies (`stub-next-headers.mjs`). No database, no payment provider, no environment values, no secrets.

Run from the repository root (exit code 1 if anything fails):

```
NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/checkout-sim/checkout-sim.mts
```

Needs Node 22.15+ (`module.registerHooks`). Takes about a minute (plans are built for real).

What it checks, for every scenario: the check runs before the order, the order before the payment page; a refusal creates no order and no
payment page; a stored plan is stored after the order and before the payment page, equals a fresh build of the same answers, its hash
equals the order's answers, and (for a suggested length) it is marked required and passes the judge. Scenarios: the suggestion marker
(`ts_plan_alternative` cookie) matches only the exact suggested answers (interests, length, hotel and city changes and a new request are
direct requests and keep it); the chosen suggestion after a refresh, with the marker only, and with the draft flag only; the marker is
removed only by an order for its own answers; a forged flag on a failing length is refused; no passing alternative; a signed-in customer.

The judge on the suggestion search itself (every suggested length built and judged) is covered by `../bud-judge-all-tests.mts`
(`ROOT=$(pwd -W) NODE_OPTIONS=--conditions=react-server npx tsx docs/budapest/tools/bud-judge-all-tests.mts`, Git Bash on Windows).
