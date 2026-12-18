/**
 * Stable codes for the customer-facing checkout errors.
 *
 * The server does not know the visitor's site language (it lives in the browser), so the checkout
 * actions return one of these codes ALONGSIDE the existing Arabic `error` text. The checkout page shows
 * the message for the code in the current language (t.checkout.errors in homepageTranslations.ts) and
 * only falls back to the Arabic text for an unknown/absent code. A code carries no internal detail:
 * the technical cause is logged server-side and never sent to the customer.
 *
 * Plain types only -- safe to import from both server and client code.
 */
export type CheckoutErrorCode =
  | "invalid_product"
  | "empty_cart"
  | "invalid_email"
  | "no_product_selected"
  | "already_owned"
  | "login_required"
  | "order_create_failed"
  | "order_load_failed"
  | "order_not_found"
  | "order_not_pending"
  | "order_items_failed"
  | "payment_page_failed"
  | "payment_setup_failed"
  /** No payment provider is connected (2026-12-16): checkout stops before any order; nothing is charged. */
  | "payments_paused"
  /** The Personalized Plan can only be bought through /planner (questionnaire first), never from the cart/checkout. */
  | "planner_answers_required"
  /** The submitted questionnaire answers failed server-side validation. */
  | "invalid_planner_answers"
  /** The customer already owns the Personalized Plan: the planner is unlocked, so creating plans is free and nothing is charged again. */
  | "planner_already_unlocked"
  /** Before payment: the questionnaire's plan cannot be built (a day without any visit), so no order is created. */
  | "plan_not_buildable"
  /** Before payment (2026-12-03): a day of the actual plan fails the server's check (Budapest 8+ days / year-end dates). No payment page. */
  | "plan_day_refused"
  /** Before payment: the accepted plan could not be stored, so a request that needs it is not sent to payment. */
  | "plan_check_unavailable"
  /** Per-city purchase (2026-12-13): the signed-in customer already has this city. Nothing is charged; they create the plan for free. */
  | "city_already_owned"
  /** A guest must sign in to continue with this email. Deliberately says nothing about why (an account, or a purchase, may exist). */
  | "sign_in_required"
  /** Another request of the same buyer is opening the payment page for this city right now. */
  | "checkout_in_progress"
  /** The full name (two words) or the Israeli mobile number on the checkout form is missing or invalid (the payment provider needs both). */
  | "invalid_buyer_contact"
  /** The terms-of-service box on the checkout form was not ticked. */
  | "terms_not_accepted";

/** The failing day of a refused request (plain data, safe for the browser). */
export type CheckoutPlanDayRefusal = { dayNumber: number; date: string | null; reason: "content" | "closed" | "food" | "schedule" | "daylight" };
