import { useEffect, useState } from "react";
import { apiGet } from "@/lib/api";
import { menuGroupOrder, productGroups, slugify, type ProductGroup } from "@/data/catalog";

/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  PUBLIC CATEGORY TREE — API categories merged with catalog.ts
 *
 *  GET /api/categories returns the active, nested category list
 *  ({ success, categories: [{ id, name, slug, description, sort_order,
 *  subcategories: […] }] }). The merge rules (see the task contract):
 *
 *   - a slug that exists in catalog.ts keeps the catalog's title, intro,
 *     image and page design; only API-only subcategories are appended to
 *     its items list.
 *   - API-only categories and subcategories render generic pages: title,
 *     description and model cards straight from the products API.
 *   - when the request fails, every consumer falls back to catalog.ts
 *     (mergeCategories(null) is exactly the static tree).
 * ─────────────────────────────────────────────────────────────────────────────
 */

/** One public subcategory row — GET /api/categories (active only). */
export type ApiSubcategory = {
  id: string | number;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
};

/** One public category row with its nested subcategories. */
export type ApiCategory = ApiSubcategory & {
  subcategories: ApiSubcategory[];
};

/** One product type of a merged category — a catalog item or an API subcategory. */
export type MergedType = {
  /** Display name — the link label. */
  name: string;
  /** Route segment — slugify(name) for catalog items, the API slug otherwise. */
  slug: string;
  /** True when the type page uses the catalog.ts design (ProductDetail's own layout). */
  fromCatalog: boolean;
  /** API description — null for catalog items (their copy lives in catalog.ts). */
  description: string | null;
};

/** A category as the public site consumes it — catalog.ts content wins. */
export type MergedCategory = {
  slug: string;
  /** Catalog group title, else the API name. */
  name: string;
  /** Page intro — the catalog group's intro, else the API description. */
  description: string;
  /** True when the category page uses the catalog.ts design (ProductCategory's own layout). */
  fromCatalog: boolean;
  /** The catalog group whose content wins (present for catalog slugs only). */
  catalogGroup?: ProductGroup;
  /** Merged product types — catalog items first, then API-only subcategories. */
  items: MergedType[];
};

/** The shared request — one per app load; a failure clears it so the next mount retries. */
let inflight: Promise<ApiCategory[]> | null = null;

/** GET /api/categories (active only, nested). Rejects on failure — callers fall back to catalog.ts. */
export function fetchApiCategories(): Promise<ApiCategory[]> {
  if (!inflight) {
    inflight = apiGet<{ success: boolean; categories: ApiCategory[] }>("/api/categories")
      .then((res) => (Array.isArray(res?.categories) ? res.categories : []))
      .catch((err) => {
        inflight = null; // don't cache failures — the next mount retries
        throw err;
      });
  }
  return inflight;
}

/** sort_order first, then A–Z — the API's own display order. */
const bySortOrder = (a: { sort_order: number; name: string }, b: { sort_order: number; name: string }) =>
  (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name);

/**
 * The merged tree: catalog groups in productGroups order with API-only
 * subcategories appended, then API-only categories by display order.
 * `null`/undefined api yields exactly the catalog.ts tree.
 */
export function mergeCategories(api: ApiCategory[] | null | undefined): MergedCategory[] {
  const apiList = api ?? [];
  const merged: MergedCategory[] = productGroups.map((group) => {
    const apiCat = apiList.find((c) => c.slug === group.slug);
    const catalogItems: MergedType[] = group.items.map((name) => ({
      name,
      slug: slugify(name),
      fromCatalog: true,
      description: null,
    }));
    /* catalog.ts wins for matching slugs — only genuinely new subcategories append. */
    const apiOnly: MergedType[] = apiCat
      ? apiCat.subcategories
          .filter((s) => !group.items.some((item) => slugify(item) === s.slug))
          .map((s) => ({ name: s.name, slug: s.slug, fromCatalog: false, description: s.description }))
      : [];
    return {
      slug: group.slug,
      name: group.title,
      description: group.intro,
      fromCatalog: true,
      catalogGroup: group,
      items: [...catalogItems, ...apiOnly],
    };
  });
  for (const cat of apiList) {
    if (productGroups.some((g) => g.slug === cat.slug)) continue;
    merged.push({
      slug: cat.slug,
      name: cat.name,
      description: cat.description || `${cat.name} supplied and supported by Artek Computers LLC in Dubai.`,
      fromCatalog: false,
      items: [...cat.subcategories]
        .sort(bySortOrder)
        .map((s) => ({ name: s.name, slug: s.slug, fromCatalog: false, description: s.description })),
    });
  }
  return merged;
}

/** Menu order: menuGroupOrder first, unlisted catalog slugs after, API-only categories last (stable). */
export function mergedMenuCategories(categories: readonly MergedCategory[]): MergedCategory[] {
  const rank = (c: MergedCategory) => {
    if (!c.fromCatalog) return menuGroupOrder.length + 1;
    const i = menuGroupOrder.indexOf(c.slug);
    return i === -1 ? menuGroupOrder.length : i;
  };
  return [...categories].sort((a, b) => rank(a) - rank(b));
}

/** One merged category by its URL slug. */
export function findMergedCategory(categories: readonly MergedCategory[], slug: string): MergedCategory | undefined {
  return categories.find((c) => c.slug === slug);
}

/** One merged product type by its URL slug (the /products/:group/:type segment). */
export function findMergedType(category: MergedCategory, slug: string): MergedType | undefined {
  return category.items.find((t) => t.slug === slug);
}

/**
 * Catalog-first merged categories plus a `settled` flag. Renders instantly
 * with the static tree (also the SSR/prerender state), then swaps in the API
 * merge once GET /api/categories resolves; failures settle on catalog.ts.
 */
export function useMergedCategories(): { categories: MergedCategory[]; settled: boolean } {
  const [state, setState] = useState(() => ({ categories: mergeCategories(null), settled: false }));
  useEffect(() => {
    let cancelled = false;
    fetchApiCategories()
      .then((api) => { if (!cancelled) setState({ categories: mergeCategories(api), settled: true }); })
      .catch(() => { if (!cancelled) setState((s) => ({ ...s, settled: true })); });
    return () => { cancelled = true; };
  }, []);
  return state;
}
