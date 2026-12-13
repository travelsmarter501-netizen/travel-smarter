"use client";

import { useEffect, useState } from "react";
import { useAuthStatus } from "./useAuthStatus";
import { ownedCartIds } from "./commerce/ownership";

export type OwnedProductsState = {
  /**
   * "unknown": the session is not known yet (this is also what the server renders -- show the normal storefront);
   * "loading": a signed-in visitor whose purchases are still being read; "signedOut": nobody to look up; "ready": looked up.
   */
  status: "unknown" | "loading" | "signedOut" | "ready";
  /** Storefront card ids (barcelona-guide, barcelona-3day, ...) the visitor already owns. Never contains the Personalized Plan. */
  ownedCartIds: ReadonlySet<string>;
  /**
   * The visitor has at least one CITY open (per-city purchase: a paid city, the earlier offer, or a grant by the owner): the homepage then
   * leads into their planner instead of a purchase. It is not part of ownedCartIds (those cards open a content page).
   */
  ownsPersonalizedPlanner: boolean;
};

const EMPTY: ReadonlySet<string> = new Set();
type Loaded = { ownedCartIds: ReadonlySet<string>; ownsPersonalizedPlanner: boolean };

/**
 * For the homepage cards only: which products the signed-in visitor already owns. Read with the visitor's own browser session, so
 * row-level security decides what comes back (their entitlements, their open cities) -- nothing here can see anyone
 * else's data, and nothing here grants anything. Signed-out visitors cost no request.
 */
export function useOwnedProducts(): OwnedProductsState {
  const auth = useAuthStatus();
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (auth !== "signedIn") return;
    let cancelled = false;

    // The Supabase browser client is loaded on demand: only a visitor who has a session ever reaches this code (see useAuthStatus).
    import("../../utils/supabase/client")
      .then(({ createClient }) => {
        const supabase = createClient();
        return Promise.all([
          supabase.from("user_entitlements").select("products!inner(slug, active)").eq("products.active", true).returns<{ products: { slug: string } | { slug: string }[] }[]>(),
          // Their own rows only (row-level security). A revoked grant (a refunded purchase) does not count.
          supabase.from("city_access_grants").select("city_id").is("revoked_at", null).limit(50),
        ]);
      })
      .then(([entitlements, cities]) => {
        if (cancelled) return;
        const slugs = (entitlements.data ?? []).flatMap((row) => (Array.isArray(row.products) ? row.products.map((p) => p.slug) : [row.products.slug]));
        // Mirrors the server's rule: a city is theirs while one of their grants for it is not revoked.
        setLoaded({ ownedCartIds: ownedCartIds(slugs), ownsPersonalizedPlanner: (cities.data ?? []).length > 0 });
      })
      .catch(() => {
        // Could not read purchases: show the normal storefront (the server still protects everything).
        if (!cancelled) setLoaded({ ownedCartIds: EMPTY, ownsPersonalizedPlanner: false });
      });

    return () => {
      cancelled = true;
    };
  }, [auth]);

  if (auth === "loading") return { status: "unknown", ownedCartIds: EMPTY, ownsPersonalizedPlanner: false };
  if (auth === "signedOut") return { status: "signedOut", ownedCartIds: EMPTY, ownsPersonalizedPlanner: false };
  if (!loaded) return { status: "loading", ownedCartIds: EMPTY, ownsPersonalizedPlanner: false };
  return { status: "ready", ownedCartIds: loaded.ownedCartIds, ownsPersonalizedPlanner: loaded.ownsPersonalizedPlanner };
}
