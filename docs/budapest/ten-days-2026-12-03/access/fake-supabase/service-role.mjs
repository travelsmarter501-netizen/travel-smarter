// Test double for utils/supabase/service-role.ts: every query goes to the local PGlite database.
import { makeClient } from "./db.mjs";

export function createServiceRoleClient() {
  return makeClient();
}
