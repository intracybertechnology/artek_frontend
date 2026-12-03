/**
 * Static prerendering script.
 * 1. Reads the vite client build's dist/index.html as the template.
 * 2. Renders each crawlable route's body markup via the compiled SSR bundle.
 * 3. Injects route-specific <title>, meta description, canonical and Open Graph
 *    head tags, writes dist/<route>/index.html (+ dist/404.html). JSON-LD is
 *    not injected — the SSR pass bakes it into the body via <SEOHead />.
 *
 * Run after `npm run build` (client) and the SSR build:
 *    node scripts/prerender.mjs
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { resolvePageSeo, PRERENDER_PATHS, isNoindexPath, isProductDetailPath } from "../src/data/seo.ts";
import { heroPreloadImage } from "../src/data/heroSlides.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");
const SSR_OUT = path.join(ROOT, ".ssr-out");

async function main() {
  const templatePath = path.join(DIST, "index.html");
  if (!existsSync(templatePath)) {
    console.error("dist/index.html not found — run `npm run build` first.");
    process.exit(1);
  }
  const template = readFileSync(templatePath, "utf8");

  // import the SSR bundle compiled by `vite build --ssr`
  const ssrEntry = path.join(SSR_OUT, "entry-server.js");
  if (!existsSync(ssrEntry)) {
    console.error(".ssr-out/entry-server.js not found — run the SSR build first.");
    process.exit(1);
  }
  const { renderPage } = await import(pathToFileURL(ssrEntry).href);

  const routes = [...PRERENDER_PATHS, "/404"];

  for (const route of routes) {
    let html = template;
    const is404 = route === "/404";
    const bodyHtml = renderPage(is404 ? "/__not_found__" : route);
    if (is404) {
      html = html.replace("<!-- prerendered content is injected here per route -->", bodyHtml);
      html = injectSeo(html, {
        title: "Page Not Found | ARTEK Computers LLC",
        description: "The page could not be found.",
        path: "/404.html",
        noindex: true,
      });
    } else {
      const seo = resolvePageSeo(route);
      html = html.replace("<!-- prerendered content is injected here per route -->", bodyHtml);
      html = injectSeo(html, {
        title: seo.title,
        description: seo.description,
        path: seo.path,
        /* draft pages (e.g. /offers before its terms are confirmed) stay out of search */
        noindex: Boolean(seo.noindex) || isNoindexPath(route),
        ogType: seo.ogType ?? "website",
        publishedTime: seo.publishedTime,
        modifiedTime: seo.modifiedTime,
        ogImage: seo.ogImage,
        productImage: isProductDetailPath(route),
        preloadImage: route === "/" ? heroPreloadImage.image : undefined,
      });
    }
    const outPath = is404
      ? path.join(DIST, "404.html")
      : path.join(DIST, ...route.replace(/^\//, "").split("/"), "index.html");
    mkdirSync(path.dirname(outPath), { recursive: true });
    writeFileSync(outPath, html);
    console.log("prerendered:", is404 ? "/404.html" : route);
  }

  // Keep one pristine SPA shell for the /admin rewrite (vercel.json). Every
  // /admin address must serve the empty client app — never a prerendered
  // page, never the 404 page. dist/index.html is the prerendered home page,
  // so the untouched vite template is preserved as a dedicated file here.
  // The shell also serves model detail URLs via Vercel rewrite, so it must
  // not have a canonical link or og:url.
  const spaShell = injectSeo(template, {
    title: "ARTEK Computers",
    description: "ARTEK Computers LLC Admin Portal",
    path: "/admin",
    noindex: false,
    skipCanonicalAndOgUrl: true,
  });
  writeFileSync(path.join(DIST, "spa-shell.html"), spaShell);
  console.log("generated SPA shell: spa-shell.html (admin routes)");

  console.log(`\nDone — ${routes.length} static pages generated in dist/`);
}

function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function injectSeo(html, { title, description, path: pagePath, noindex, ogType = "website", publishedTime, modifiedTime, ogImage, productImage = false, preloadImage, skipCanonicalAndOgUrl = false }) {
  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(description);
  /* replace the template's fallback title + description + canonical */
  html = html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${safeTitle}</title>`)
    .replace(/<meta\s+name="description"[\s\S]*?\/>/, `<meta name="description" content="${safeDesc}" />`)
    .replace(/<link\s+rel="canonical"[\s\S]*?\/>/, skipCanonicalAndOgUrl ? "" : `<link rel="canonical" href="${escapeHtml(pagePath)}" />`)
    .replace(/<meta\s+property="og:type"[\s\S]*?\/>/, `<meta property="og:type" content="${escapeHtml(ogType)}" />`);

  /* per-route OG tags (JSON-LD is NOT injected here — <SEOHead /> bakes the
     same objects into the prerendered body, so a head copy would duplicate
     every block once per page) */
  const og =
    `<meta property="og:title" content="${safeTitle}" />\n    ` +
    `<meta property="og:description" content="${safeDesc}" />\n    ` +
    (skipCanonicalAndOgUrl ? "" : `<meta property="og:url" content="${escapeHtml(pagePath)}" />\n    `) +
    (ogImage ? `<meta property="og:image" content="${escapeHtml(ogImage)}" />\n    ` : "") +
    /* product og:images are the generated 1000x750 pictures — declare the size */
    (ogImage && productImage ? `<meta property="og:image:width" content="1000" />\n    ` : "") +
    (ogImage && productImage ? `<meta property="og:image:height" content="750" />\n    ` : "") +
    (ogImage ? `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />\n    ` : "") +
    (publishedTime ? `<meta property="article:published_time" content="${escapeHtml(publishedTime)}" />\n    ` : "") +
    (modifiedTime ? `<meta property="article:modified_time" content="${escapeHtml(modifiedTime)}" />\n    ` : "") +
    (noindex ? `<meta name="robots" content="noindex" />` : "");

  /* LCP preload (homepage): first carousel slide image */
  const preloads = preloadImage
    ? `<link rel="preload" as="image" href="${escapeHtml(preloadImage)}" fetchpriority="high" />`
    : "";

  const marker = "</head>";
  const idx = html.lastIndexOf(marker);
  if (idx === -1) return html;
  return html.slice(0, idx) + "\n    " + og + "\n    " + (preloads ? preloads + "\n    " : "") + html.slice(idx);
}


main().catch((err) => {
  console.error(err);
  process.exit(1);
});
