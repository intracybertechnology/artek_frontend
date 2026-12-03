import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, Phone } from "lucide-react";
import { Breadcrumbs } from "@/components/common/Breadcrumbs";
import { BrandLogo } from "@/components/common/BrandLogo";
import { FAQAccordion } from "@/components/common/FAQAccordion";
import { ApiModelsSection } from "@/components/common/ApiModelsSection";
import { DetailPageLayout } from "@/components/common/DetailPageLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useQuerySearch } from "@/hooks/useQuerySearch";
import { company } from "@/data/company";
import { brandGroups, slugify } from "@/data/catalog";
import { findMergedCategory, useMergedCategories, type MergedCategory } from "@/lib/categories";
import { getServiceBySlug } from "@/data/services";
import NotFound from "@/pages/NotFound";

const faqsFor = (phone: string) => [
  {
    question: "How do I get a quote?",
    answer: `Send an enquiry with the products and quantities you need, or call ${phone}. We will quote clearly.`,
  },
  {
    question: "Do you supply other products too?",
    answer: "Yes. See the full list on our Products page.",
  },
];

/**
 * The items column of a catalog category — the static list plus any
 * API-only subcategories, with a debounced search box (synced to ?q=)
 * above it. Hundreds of entries never render at once because the list is
 * filtered before it renders; the card design is unchanged.
 */
function CatalogItems({ category }: { category: MergedCategory }) {
  const { text, setText, applied, apply, clear } = useQuerySearch();
  const needle = applied.toLowerCase();
  const filtered = needle
    ? category.items.filter((item) => item.name.toLowerCase().includes(needle))
    : category.items;

  return (
    <div>
      <h2 id="items-heading" className="sr-only">
        {category.name} we supply
      </h2>

      {category.items.length > 0 ? (
        <>
          {/* Search — debounced 300 ms; Enter applies immediately */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-text-muted" role="status">
              Showing {filtered.length} of {category.items.length} products
            </p>
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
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
                placeholder={`Search ${category.name}`}
                aria-label={`Search ${category.name}`}
                className="w-full sm:w-56"
              />
              {(text !== "" || applied !== "") && (
                <Button variant="outline" size="sm" type="button" onClick={clear}>
                  Clear
                </Button>
              )}
            </div>
          </div>

          {filtered.length > 0 ? (
            <ul className="grid gap-3 sm:grid-cols-2">
              {filtered.map((item) => {
                return (
                  <li
                    key={item.slug}
                    id={item.slug}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-4"
                  >
                    <Link
                      to={`/products/${category.slug}/${item.slug}`}
                      className="text-sm font-semibold text-ink underline-offset-4 transition-colors hover:text-accent-600 hover:underline"
                    >
                      {item.name}
                    </Link>
                    <span className="flex shrink-0 items-center gap-2">
                      <Link
                        to={`/contact?product=${encodeURIComponent(item.name)}&category=${encodeURIComponent(category.name)}`}
                        rel="nofollow"
                        aria-label={`Request a quote for ${item.name}`}
                        className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                      >
                        Get a quote
                      </Link>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="flex flex-col items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-6">
              <p className="text-sm text-slate-300">
                No products match “{applied}”. Try a different search.
              </p>
              <Button variant="outline" size="sm" type="button" onClick={clear}>
                Clear search
              </Button>
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-6">
          <p className="text-sm text-slate-300">No products listed yet.</p>
          <Link
            to={`/contact?category=${encodeURIComponent(category.name)}`}
            className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Get a quote
          </Link>
        </div>
      )}
    </div>
  );
}

/**
 * Generic template for an API-only category (/products/<group> with no
 * catalog.ts entry): title, description and the model grid straight from
 * the products API — with the search, Load more and no-results states
 * from ApiModelsSection.
 */
function ApiCategoryTemplate({ category, siblings }: { category: MergedCategory; siblings: readonly MergedCategory[] }) {
  useEffect(() => {
    document.title = `${category.name} in Dubai | Artek Computers LLC`;
  }, [category.name]);

  return (
    <DetailPageLayout
      title={`${category.name} in Dubai, UAE`}
      intro={category.description}
      breadcrumbs={[
        { label: "Home", to: "/" },
        { label: "Products", to: "/products" },
        { label: category.name, to: `/products/${category.slug}` },
      ]}
      primaryCta={{
        label: "Request a Free Quote",
        href: `/contact?category=${encodeURIComponent(category.name)}`,
      }}
      callHref={company.phoneHref}
      sidebarTitle="Product categories"
      sidebarLinks={siblings
        .filter((s) => s.slug !== category.slug)
        .map((s) => ({ label: s.name, to: `/products/${s.slug}` }))}
      sidebarAllLink={{ label: "All products", to: "/products" }}
      bottomCtaTitle={category.name}
      seo={{
        title: `${category.name} in Dubai, UAE | Artek Computers LLC`,
        description: category.description,
        canonical: `/products/${category.slug}`,
      }}
    >
      <ApiModelsSection
        name={category.name}
        categorySlug={category.slug}
        fallbackGroupSlug={category.slug}
      />
    </DetailPageLayout>
  );
}

/** One product category: its items, photo, brands, related service and FAQs.
 * API-only categories (no catalog.ts entry) render the generic template. */
export default function ProductCategory() {
  const { group: groupSlug } = useParams<{ group: string }>();
  const { categories } = useMergedCategories();
  const merged = groupSlug ? findMergedCategory(categories, groupSlug) : undefined;
  /** The catalog group whose content wins — present only for catalog slugs. */
  const group = merged?.catalogGroup;

  useEffect(() => {
    if (merged?.fromCatalog) document.title = `${merged.name} in Dubai | Artek Computers LLC`;
  }, [merged]);

  if (!merged) return <NotFound />;
  if (!merged.fromCatalog || !group) {
    return <ApiCategoryTemplate category={merged} siblings={categories} />;
  }

  const brandGroup = brandGroups.find((b) => b.title === group.brandGroupTitle);
  const relatedService = group.relatedSolution ? getServiceBySlug(group.relatedSolution) : undefined;

  return (
    <article>
      <header className="bg-navy-950 pb-14 pt-32 text-white sm:pb-16">
        <div className="container-page">
          <div className="[&_a]:text-slate-400 [&_span]:text-slate-400">
            <Breadcrumbs
              items={[
                { label: "Home", to: "/" },
                { label: "Products", to: "/products" },
                { label: group.title, to: `/products/${group.slug}` },
              ]}
            />
          </div>
          <h1 className="mt-6 max-w-3xl text-balance text-3xl font-bold tracking-tight sm:text-4xl">
            {group.title} in Dubai
          </h1>
          <p className="mt-4 max-w-2xl text-pretty text-base text-slate-300 sm:text-lg">{group.intro}</p>
        </div>
      </header>

      <section className="bg-mist-2 py-14 sm:py-20" aria-labelledby="items-heading">
        <div className="container-page grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
          <CatalogItems category={merged} />

          <figure className="overflow-hidden rounded-xl border border-white/10">
            <img
              src={group.image}
              alt={`${group.title} supplied by Artek Computers LLC`}
              width={800}
              height={500}
              loading="lazy"
              decoding="async"
              className="aspect-[8/5] w-full object-cover"
            />
          </figure>
        </div>
      </section>

      {brandGroup && (
        <section className="border-t border-white/[0.06] bg-slate-safe py-14 sm:py-16" aria-labelledby="brands-heading">
          <div className="container-page">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 id="brands-heading" className="text-2xl font-bold text-text">
                Brands we supply in this area
              </h2>
              <Link to="/brands" className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent-600 hover:underline">
                See all brands
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
            <ul className="mt-6 flex flex-wrap gap-2">
              {brandGroup.brands.map((brand) => (
                <li key={brand}>
                  <Link
                    to={`/brands/${slugify(brand)}`}
                    aria-label={brand}
                    className="flex items-center justify-center rounded-lg border border-white/15 px-2 py-1.5 transition-colors hover:border-white/30 hover:bg-white/5"
                  >
                    <BrandLogo name={brand} className="h-7 w-14 shrink-0" showNameFallback />
                    <span className="sr-only">{brand}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {relatedService && (
        <section className="bg-mist-2 py-14" aria-labelledby="related-heading">
          <div className="container-page flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 id="related-heading" className="text-xl font-bold text-ink">
                Need installation or support?
              </h2>
              <p className="mt-1 text-sm text-slate-300">
                Where this is part of a project, we can also plan, install and support it.
              </p>
            </div>
            <Link
              to={`/solutions/${relatedService.slug}`}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent-600 hover:underline"
            >
              {relatedService.title}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}

      <section className="bg-mist-2 pb-14" aria-labelledby="faq-heading">
        <div className="container-page max-w-3xl">
          <h2 id="faq-heading" className="text-2xl font-bold text-ink">
            Frequently asked questions
          </h2>
          <FAQAccordion faqs={faqsFor(company.phoneDisplay)} className="mt-6" />
        </div>
      </section>

      <section className="border-t border-white/[0.06] bg-slate-safe py-14 sm:py-16">
        <div className="container-page flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-2xl font-bold text-text">Looking for {group.title.toLowerCase()}?</h2>
            <p className="mt-2 max-w-2xl text-sm text-text-muted sm:text-base">
              Tell us the products and quantities you need. We will check availability, quote clearly and handle
              delivery and support.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <a
              href={company.phoneHref}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-lg border border-white/25 px-6 text-sm font-semibold text-white transition-colors hover:bg-white/10"
            >
              <Phone className="size-4" aria-hidden="true" />
              Call {company.phoneDisplay}
            </a>
            <Button asChild size="lg">
              <Link to="/contact">Request a free quote</Link>
            </Button>
          </div>
        </div>
      </section>
    </article>
  );
}
