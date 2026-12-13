import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { assertEnvironmentAllowed } from "../../app/lib/payments/environment";

export async function createClient() {
  // A Vercel Preview must never reach the production database (app/lib/payments/environment.ts).
  assertEnvironmentAllowed();
  const cookieStore = await cookies();

  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // setAll is called from a Server Component — session refresh is handled by proxy.ts instead.
        }
      },
    },
  });
}
