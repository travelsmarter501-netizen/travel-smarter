/**
 * Which database and which payment provider a deployment may use. Plain module (no imports, no secrets) so next.config.ts, the Supabase
 * clients and the payment code all read the SAME rules.
 *
 * Rules (owner decision 2026-12-14):
 *   1. A Vercel PREVIEW never talks to the production database. A Preview with no database configured, or configured with the production
 *      one, does not build (next.config.ts) and, as a second lock, refuses to create a database client at run time.
 *   2. The test-only "mock" payment provider can never run on Vercel Production, and never against the production database, whatever the
 *      environment variables say. (The database has its own third lock: commerce_flags.mock_payments exists only in a test database.)
 *
 * The production project ref is not a secret: it is part of the public site's bundle.
 */
export const PRODUCTION_SUPABASE_PROJECT_REF = "glxdwkcsngpvlmdkiklr";

export function isProductionDatabaseUrl(url: string | null | undefined): boolean {
  return typeof url === "string" && url.toLowerCase().includes(PRODUCTION_SUPABASE_PROJECT_REF);
}

/** The Vercel environment of this build / process: "production" | "preview" | "development" | "" (not on Vercel). */
export function vercelEnvironment(): string {
  return (process.env.VERCEL_ENV ?? process.env.NEXT_PUBLIC_VERCEL_ENV ?? "").trim();
}

/** Why this deployment must not start, or null when it may. Used by the build (next.config.ts) and at run time. */
export function environmentProblem(): string | null {
  const env = vercelEnvironment();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const provider = (process.env.PAYMENT_PROVIDER ?? "").trim();
  if (env === "production") {
    if (provider === "mock") return "PAYMENT_PROVIDER=mock is set on Vercel Production. The mock payment provider is for test environments only.";
    return null;
  }
  if (env === "preview") {
    if (!url) return "This Preview has no NEXT_PUBLIC_SUPABASE_URL. A Preview needs its own TEST Supabase project (set the variables for the Preview environment).";
    if (isProductionDatabaseUrl(url)) return "This Preview is configured with the PRODUCTION database. A Preview must use a separate TEST Supabase project.";
    if ((process.env.ALLPAY_MODE ?? "").trim() === "live") return "ALLPAY_MODE=live is set on a Preview. Real payments are only allowed on Vercel Production.";
  }
  return null;
}

/** Thrown before any database client exists on a deployment that breaks the rules above. Names the rule, never a value. */
export function assertEnvironmentAllowed(): void {
  const problem = environmentProblem();
  if (problem) throw new Error(`[environment] ${problem}`);
}

/**
 * The mock payment provider is allowed only when ALL of these hold:
 *   - it was asked for explicitly (PAYMENT_PROVIDER=mock);
 *   - this is not Vercel Production;
 *   - the database is configured and is not the production project.
 */
export function mockPaymentsAllowed(): boolean {
  if ((process.env.PAYMENT_PROVIDER ?? "").trim() !== "mock") return false;
  if (vercelEnvironment() === "production") return false;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!url || isProductionDatabaseUrl(url)) return false;
  return true;
}
