import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { assertEnvironmentAllowed } from "../../app/lib/payments/environment";

export async function updateSession(request: NextRequest) {
  // A Vercel Preview must never reach the production database (app/lib/payments/environment.ts).
  assertEnvironmentAllowed();
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        supabaseResponse = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          supabaseResponse.cookies.set(name, value, options);
        }
      },
    },
  });

  // Refreshes the session cookie if the access token is expired. Required so
  // server components always see an up-to-date session.
  await supabase.auth.getUser();

  return supabaseResponse;
}
