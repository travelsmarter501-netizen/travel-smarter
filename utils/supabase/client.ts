import { createBrowserClient } from "@supabase/ssr";
import { assertEnvironmentAllowed } from "../../app/lib/payments/environment";

export function createClient() {
  // A Vercel Preview must never reach the production database (app/lib/payments/environment.ts).
  assertEnvironmentAllowed();
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
