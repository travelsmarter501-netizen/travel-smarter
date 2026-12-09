// Checkout simulation stub (see README.md). No database, no payment provider, no secrets.
import { state } from "./log.mjs";
export async function createClient() { return { auth: { getUser: async () => ({ data: { user: state.user } }) } }; }
