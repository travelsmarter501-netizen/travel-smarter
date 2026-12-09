// Checkout simulation stub (see README.md). No database, no payment provider, no secrets.
export const log = (globalThis.__simLog ??= []);
export const state = (globalThis.__simState ??= { user: null, cookies: new Map(), stored: [], orders: [] });
