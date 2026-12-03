# Check before payment and the accepted plan: local test (2026-12-03)

`budapest-acceptance-test.mts` runs the site's own server actions (`app/planner/actions.ts`) against a LOCAL database only:
PGlite (PostgreSQL in WebAssembly, in memory) with every migration in `supabase/migrations/` applied in order, through a
Supabase-shaped test double (`fake-supabase/`, copied from the Prague guide test, with `insert(...).select()` added). The payment
page is a stub that only counts calls (`fake-supabase/allpay-stub.mjs`): no network, no Allpay order, no payment. Test users are
made up (`label@test.local`); nothing personal is printed.

Result on 2026-12-03 (working tree on `feat/budapest-holidays`, after the length limits of `tripLengthLimits.ts`): **43 passed, 0
failed** (`test-output.txt`).

| Part | What is checked |
|---|---|
| A. deploy order | Code before the migration: an 8+-day request is refused before any payment page (`plan_check_unavailable`), its order stays `pending`; a 3-day request still reaches the payment page. The migration applies twice. RLS on; `anon` and `authenticated` cannot read or write; `service_role` has select and insert only. |
| B. checkout | A request with a failing day: refused with the day and a customer reason, no order, no payment page. Browser flags (`accepted`, a plan, `acknowledgeNotices`) never turn a refusal into an acceptance. Requests over the length limits: refused, no order. 23–27 Dec is checked, not blocked by date. An accepted request reaches the payment page with its plan stored against its request, bound to the SHA-256 of the destination and the stored answers, check version `budapest-accept-2026-12-03`; the stored plan cannot be updated. A hotel change and a date change run the check again with a new binding. An all-outdoor day: the notice first, no order; after the customer's acknowledgment, the payment page. A guest buyer: the same. Barcelona and Prague 10 days: as before, nothing built or stored. |
| C. after payment | Unpaid: no plan. Paid: the delivered plan is exactly the accepted plan; asked again, the same plan. A stored plan whose hash does not match the request's answers is ignored and a fresh plan is built. |
| D. owners | An owner's free 8-day plan with a failing day is not saved (`plan_not_accepted`); an accepted one and a 4-day one are saved. |

Not covered: the real Allpay page, the webhook, and the production database. The webhook is unchanged; the delivered plan comes from
`generatePersonalizedPlanForRequest`, which this test calls after marking the order paid the way the webhook does.

Run again (from a folder with `@electric-sql/pglite` installed):

```bash
ROOT=<repo> NODE_OPTIONS=--conditions=react-server NEXT_PUBLIC_PLANNER_PREVIEW_DESTINATIONS=budapest npx --prefix <repo> tsx <repo>/docs/budapest/ten-days-2026-12-03/access/budapest-acceptance-test.mts
```
