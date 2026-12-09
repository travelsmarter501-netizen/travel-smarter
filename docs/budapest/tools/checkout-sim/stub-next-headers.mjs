// Checkout simulation stub (see README.md). No database, no payment provider, no secrets.
import { log, state } from "./log.mjs";
export async function cookies() {
  return {
    get: (name) => (state.cookies.has(name) ? { name, value: state.cookies.get(name).value } : undefined),
    set: (name, value, opts) => { state.cookies.set(name, { value, opts }); log.push(["cookie-set", name]); },
    delete: (name) => { state.cookies.delete(name); log.push(["cookie-delete", name]); },
  };
}
