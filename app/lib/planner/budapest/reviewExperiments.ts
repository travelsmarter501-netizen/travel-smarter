/**
 * Runtime gate for the Budapest review experiments that are NOT approved for release (2026-11-22: `tripLevelLongWaits`,
 * `lostTimeFromBaseline` in budapestCityModule.ts). A code comment is not a gate; this is.
 *
 * - On only when PLANNER_REVIEW_EXPERIMENTS is exactly "on" (a server-side variable: never NEXT_PUBLIC, so a browser bundle reads it
 *   as unset). Unset, misspelled, anything else: off.
 * - Always off on the Vercel Production environment (VERCEL_ENV === "production"), whatever the variable says, so an env file copied
 *   there cannot switch it on. The same pattern as the mock payment provider (app/lib/payments/environment.ts), the other way round.
 * - A test module may still pass the options explicitly (budapestModuleWith, review tools); an explicit option wins over the gate.
 *
 * Local use: `.env.development.local` (dev server) or the variable on the command line of a review tool.
 */
export function budapestReviewExperimentsEnabled(): boolean {
  if (process.env.VERCEL_ENV === "production") return false;
  return (process.env.PLANNER_REVIEW_EXPERIMENTS ?? "").trim() === "on";
}
