// Test double for utils/supabase/server.ts: the session client. The signed-in user is globalThis.__authUser (set by the test).
import { makeClient } from "./db.mjs";

export async function createClient() {
  return makeClient();
}
