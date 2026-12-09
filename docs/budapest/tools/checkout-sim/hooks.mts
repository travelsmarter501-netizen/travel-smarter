/* eslint-disable */
// Redirects the checkout action's side-effect modules (Supabase, Allpay, attribution, order/storage, cookies) to the in-memory stubs
// in this folder, and wraps the preflight to log each check. Synchronous hooks so CommonJS loads (tsx) are redirected too.
import * as nodeModule from "node:module";
const registerHooks = (nodeModule as any).registerHooks as (hooks: unknown) => void; // Node 22.15+ (not in the project's @types/node)
const here = new URL("./", import.meta.url).href;
const MAP: [RegExp, string][] = [
  [/utils\/supabase\/server$/, "stub-supabase.mjs"],
  [/lib\/allpay\/createPayment$/, "stub-allpay.mjs"],
  [/lib\/commerce\/orderAttribution$/, "stub-attribution.mjs"],
  [/lib\/commerce\/personalizedPlan$/, "stub-personalizedPlan.mjs"],
  [/^next\/headers$/, "stub-next-headers.mjs"],
];
registerHooks({
  resolve(specifier: string, context: any, next: any) {
    const p = String(context.parentURL ?? "").split("\\").join("/");
    const fromActions = p.includes("/app/planner/actions.ts");
    const fromCookie = p.includes("/app/lib/commerce/planAlternativeCookie.ts");
    if (fromActions || fromCookie) for (const [re, f] of MAP) if (re.test(specifier)) return { url: here + f, shortCircuit: true };
    if (fromActions && /lib\/planner\/planPreflight$/.test(specifier)) return { url: here + "wrap-preflight.ts", shortCircuit: true };
    return next(specifier, context);
  },
});
