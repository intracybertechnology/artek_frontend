import { useEffect, useRef, useState } from "react";
import { Reveal } from "@/components/common/Reveal";
import { ModelCard } from "@/components/common/ModelCard";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { useQuerySearch } from "@/hooks/useQuerySearch";
import {
  fetchPaginatedModels,
  type ApiProduct,
} from "@/lib/catalogApi";

/** Models per load — the same page size as the product type grids. */
const PAGE_SIZE = 12;

/**
 * "{Name} models" — the model-card grid of the generic API category and
 * product type pages. The backend does the searching and the paging:
 * typing (debounced, synced to ?q=) refetches page 1, "Load more" appends
 * the next page, so hundreds of cards are never rendered at once.
 *
 * Nothing renders while the first page loads; an empty result set shows a
 * "no models match" block with a Clear search button. The fetch never
 * rejects (fetchPaginatedModels resolves safe defaults), so the section
 * renders "nothing" — never an error — when the backend is unreachable.
 */
export function ApiModelsSection({
  name,
  categorySlug,
  subcategorySlug,
  /** Card-link fallbacks for models that lack category/subcategory slugs. */
  fallbackGroupSlug,
  fallbackProductSlug,
  /** The product type's own picture — card fallback when a model has no photo. */
  typeImage,
}: {
  /** Category display name — the heading and search label ("{name} models"). */
  name: string;
  /** Every model of this category (generic category pages). */
  categorySlug?: string;
  /** Every model of this product type (generic type pages). */
  subcategorySlug?: string;
  fallbackGroupSlug?: string;
  fallbackProductSlug?: string;
  typeImage?: string | null;
}) {
  const { text, setText, applied, apply, clear } = useQuerySearch();
  const [items, setItems] = useState<ApiProduct[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  /* Latest request wins — a slow earlier response must not clobber the grid. */
  const requestRef = useRef(0);

  /* Page 1 — refetched whenever the filter or the applied search changes. */
  useEffect(() => {
    const request = ++requestRef.current;
    setLoading(true);
    fetchPaginatedModels(
      { category: categorySlug, subcategory: subcategorySlug },
      { page: 1, limit: PAGE_SIZE, sort: "created_asc", search: applied || undefined },
    ).then((res) => {
      if (request !== requestRef.current) return;
      setItems(res.products);
      setTotal(res.total);
      setPage(1);
      setLoading(false);
    });
  }, [categorySlug, subcategorySlug, applied]);

  /* Load more — appends the next page below the current grid. */
  const loadMore = (nextPage: number) => {
    const request = ++requestRef.current;
    setLoading(true);
    fetchPaginatedModels(
      { category: categorySlug, subcategory: subcategorySlug },
      { page: nextPage, limit: PAGE_SIZE, sort: "created_asc", search: applied || undefined },
    ).then((res) => {
      if (request !== requestRef.current) return;
      setItems((prev) => [...(prev ?? []), ...res.products]);
      setPage(nextPage);
      setLoading(false);
    });
  };

  /* Nothing before the first page arrives (and nothing at all when the
     category has no models and no search is active). */
  if (!items) return null;

  const shown = items.length;
  const more = total - shown;
  const hasSearch = text !== "" || applied !== "";

  return (
    <div>
      <Reveal as="h2" id="models-heading" className="text-2xl font-bold text-ink">{name} models</Reveal>

      {/* Toolbar: result count, search — all handled by the server */}
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {total > 0 ? (
          <p className="text-xs text-text-muted" role="status">
            Showing {shown} of {total} {total === 1 ? "model" : "models"}
          </p>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                apply();
              }
            }}
            placeholder={`Search ${name} models`}
            aria-label={`Search ${name} models`}
            className="w-full sm:w-56"
          />
          {hasSearch && (
            <Button variant="outline" size="sm" type="button" onClick={clear}>
              Clear
            </Button>
          )}
        </div>
      </div>

      {/* Grid — while the next page loads the previous one stays (dimmed). */}
      {total > 0 ? (
        <ul
          aria-busy={loading}
          className={cn(
            "mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
            loading && "pointer-events-none opacity-60",
          )}
        >
          {items.map((product) => (
            <ModelCard
              key={product.id}
              brand={{ name: product.brandName ?? "" }}
              modelCode={product.modelNumber}
              typeLabel={product.type ?? name}
              availability={product.availability}
              imageUrl={product.image}
              typeImage={typeImage}
              modelSlug={product.slug}
              groupSlug={product.categorySlug ?? fallbackGroupSlug}
              productSlug={product.subcategorySlug ?? fallbackProductSlug}
            />
          ))}
        </ul>
      ) : (
        <div className="mt-4 rounded-xl border border-white/10 bg-white/5 p-6">
          <p className="text-sm text-slate-300">
            {applied
              ? <>No models match “{applied}”. Try a different search.</>
              : "No models have been added to this category yet."}
          </p>
          {applied && (
            <Button variant="outline" size="sm" className="mt-4" type="button" onClick={clear}>
              Clear search
            </Button>
          )}
        </div>
      )}

      {/* Load more — hidden when everything is on screen */}
      {more > 0 && (
        <div className="mt-8 flex justify-center">
          <Button
            variant="outline"
            type="button"
            disabled={loading}
            onClick={() => loadMore(page + 1)}
          >
            {loading ? "Loading…" : `Load more (${more} left)`}
          </Button>
        </div>
      )}
    </div>
  );
}
