import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Image as ImageIcon } from "lucide-react";
import { DetailPageLayout } from "@/components/common/DetailPageLayout";
import { AvailabilityBadge } from "@/components/common/ModelCard";
import { Reveal } from "@/components/common/Reveal";
import { Button } from "@/components/ui/button";
import { getProductGroup, slugify } from "@/data/catalog";
import { company } from "@/data/company";
import { fetchModelBySlug, type ApiModel, type ApiModelImage } from "@/lib/catalogApi";
import { cn } from "@/lib/utils";
import NotFound from "@/pages/NotFound";

/**
 * Model detail page — /products/:group/:product/:model.
 *
 * The last segment is the backend product's own slug (the same field
 * ModelCard links with — never rebuilt from name and model). The model is
 * loaded from GET /api/products/:slug: a 404 — unknown slug, one renamed in
 * the admin, an inactive or a deleted product — renders the public NotFound
 * page, while network/5xx failures show a retry prompt instead of crashing.
 */

/** Everything the page derives from one model — hero copy, the Ram quote
 * link and the meta description all come from the same values. */
function pageData(model: ApiModel) {
  const subject = [model.brandName, model.modelNumber].filter(Boolean).join(" ");
  const typeLabel = model.typeName ?? "";
  const description =
    model.description ??
    `${subject}${typeLabel ? ` — ${typeLabel}` : ""} supplied and supported by Artek Computers LLC in Dubai.`;
  /* 155-character meta description, cut on a word boundary — the same
   * shape as the product pages' description in data/seo.ts. */
  const metaDescription =
    description.length <= 155
      ? description
      : `${description.slice(0, 155).slice(0, description.slice(0, 155).lastIndexOf(" ")).trim()}…`;
  /* Ram's quote flow: a Link to /contact with the context in the query string. */
  const quoteTo =
    `/contact?product=${encodeURIComponent(model.modelNumber)}` +
    `&brand=${encodeURIComponent(model.brandName ?? "")}` +
    `&category=${encodeURIComponent(typeLabel)}` +
    `&message=${encodeURIComponent(`I am interested in ${subject}${typeLabel ? ` (${typeLabel})` : ""}.`)}`;
  return {
    subject,
    typeLabel,
    description,
    metaDescription,
    quoteTo,
    title: `${subject} | ARTEK Computers`,
  };
}

/**
 * The model's photos on a white plate (product photos have white
 * backgrounds), thumbnails below when there is more than one. Broken images
 * drop out; with none left the plate shows the image placeholder.
 */
function ModelGallery({ images, alt }: { images: ApiModelImage[]; alt: string }) {
  const [active, setActive] = useState(0);
  const [failedIds, setFailedIds] = useState<number[]>([]);
  const usable = images.filter((img) => !failedIds.includes(img.id));
  const currentIdx = Math.min(active, usable.length - 1);
  const shown = usable[currentIdx] ?? null;
  return (
    <div>
      <div className="flex aspect-[4/3] items-center justify-center rounded-2xl bg-white p-6">
        {shown ? (
          <img
            src={shown.url}
            alt={alt}
            onError={() => setFailedIds((prev) => [...prev, shown.id])}
            className="h-full w-full object-contain"
          />
        ) : (
          <ImageIcon className="size-10 text-slate-400" aria-hidden="true" />
        )}
      </div>
      {usable.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {usable.map((img, i) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`Show image ${i + 1}`}
              aria-current={i === currentIdx ? "true" : undefined}
              className={cn(
                "size-16 overflow-hidden rounded-lg border bg-white p-1 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent-600",
                i === currentIdx ? "border-accent-600" : "border-white/15 hover:border-white/40",
              )}
            >
              <img src={img.url} alt="" loading="lazy" className="h-full w-full object-contain" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ModelDetail() {
  const { group: groupSlug, product: productSlug, model: modelSlug } =
    useParams<{ group: string; product: string; model: string }>();
  const [model, setModel] = useState<ApiModel | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!modelSlug) return;
    let cancelled = false;
    /* Reset per slug/retry so a stale model from a previous URL never shows. */
    setModel(null);
    setLoading(true);
    setFailed(false);
    fetchModelBySlug(modelSlug).then((result) => {
      if (cancelled) return;
      setLoading(false);
      if (result?.kind === "found") setModel(result.model);
      else if (result === null) setFailed(true);
      /* notFound: model stays null → the NotFound page renders below. */
    });
    return () => { cancelled = true; };
  }, [modelSlug, attempt]);

  /* The page owns its title + meta description while mounted (the same
   * pattern the other API-backed pages use, e.g. LocationServiceTemplate);
   * SEOHead resets both on the next route change. */
  useEffect(() => {
    if (!model) return;
    const { title, metaDescription } = pageData(model);
    document.title = title;
    let meta = document.head.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "description";
      document.head.appendChild(meta);
    }
    meta.setAttribute("content", metaDescription);
  }, [model]);

  if (!groupSlug || !productSlug || !modelSlug) return <NotFound />;
  if (loading) {
    return (
      <div className="min-h-[70vh] py-20 text-center">
        <p className="text-muted-foreground">Loading model…</p>
      </div>
    );
  }
  if (failed) {
    return (
      <section className="flex min-h-[70vh] items-center bg-navy-950 py-20 text-center text-white">
        <div className="container-page">
          <p className="text-lg text-slate-300">Could not load this model, please try again.</p>
          <Button className="mt-6" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </Button>
        </div>
      </section>
    );
  }
  if (!model) return <NotFound />;

  const { subject, description, metaDescription, quoteTo } = pageData(model);
  /* Category crumb: the API category name, the static group title, or the
   * raw segment — the link targets the group page (a static catalog slug,
   * the same one ModelCard builds the URL with). */
  const categoryName = model.categoryName ?? getProductGroup(groupSlug)?.title ?? groupSlug;
  const selfTo = `/products/${groupSlug}/${productSlug}/${model.slug}`;

  return (
    <DetailPageLayout
      title={subject || model.name}
      intro={description}
      breadcrumbs={[
        { label: "Home", to: "/" },
        { label: "Products", to: "/products" },
        { label: categoryName, to: `/products/${groupSlug}` },
        ...(model.typeName ? [{ label: model.typeName, to: `/products/${groupSlug}/${productSlug}` }] : []),
        { label: model.modelNumber, to: selfTo },
      ]}
      primaryCta={{ label: "Get a quote", href: quoteTo }}
      callHref={company.phoneHref}
      sidebarTitle={`More ${(model.typeName ?? categoryName).toUpperCase()}`}
      sidebarLinks={[
        ...(model.typeName
          ? [{ label: `${model.typeName} products`, to: `/products/${groupSlug}/${productSlug}` }]
          : []),
        ...(model.brandName
          ? [{ label: `${model.brandName} models`, to: `/brands/${slugify(model.brandName)}` }]
          : []),
      ]}
      sidebarAllLink={{ label: "All products", to: "/products" }}
      bottomCtaTitle={model.name}
      seo={{
        title: `${subject} | ARTEK Computers`,
        description: metaDescription,
        canonical: selfTo,
        image: model.images[0]?.url,
      }}
    >
      {/* ── Gallery + facts ─────────────────────────────────────────── */}
      <div className="grid gap-8 lg:grid-cols-2">
        <ModelGallery images={model.images} alt={`${model.name} — ${subject}`} />
        <dl className="grid self-start content-start gap-4 rounded-2xl border border-white/10 bg-white/5 p-6 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">Product</dt>
            <dd className="mt-1 text-sm font-medium text-ink">{model.name}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">Model number</dt>
            <dd className="mt-1 text-sm font-medium text-ink">{model.modelNumber}</dd>
          </div>
          {model.brandName && (
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">Brand</dt>
              <dd className="mt-1 text-sm font-medium text-ink">{model.brandName}</dd>
            </div>
          )}
          {model.typeName && (
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">Type</dt>
              <dd className="mt-1 text-sm font-medium text-ink">{model.typeName}</dd>
            </div>
          )}
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">Availability</dt>
            <dd className="mt-1">
              <AvailabilityBadge availability={model.availability} />
            </dd>
          </div>
        </dl>
      </div>

      {/* ── Description ────────────────────────────────────────────── */}
      <section className="mt-10">
        <Reveal as="h2" className="text-2xl font-bold text-ink">About this model</Reveal>
        <p className="mt-3 text-base leading-relaxed text-slate-300">{description}</p>
      </section>

      {/* ── Specifications ─────────────────────────────────────────── */}
      {model.specifications.length > 0 && (
        <section className="mt-10">
          <Reveal as="h2" className="text-2xl font-bold text-ink">Specifications</Reveal>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2 border-t border-white/10 pt-4">
            {model.specifications.map((spec) => (
              <div key={spec.key} className="flex flex-col gap-1">
                <dt className="text-sm font-medium text-slate-300">{spec.key}</dt>
                <dd className="text-sm text-slate-100">{spec.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {/* ── Quote CTA — the same query string as the model card ─────── */}
      <div className="mt-8">
        <Button asChild size="lg">
          <Link to={quoteTo}>Get a quote</Link>
        </Button>
      </div>
    </DetailPageLayout>
  );
}
