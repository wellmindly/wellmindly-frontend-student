import { PAGE_META, formatTitle, type PageMeta } from "./pageMetaData";

/* ============================================================================
   Per-route static HTML head, used at build time (vite.config.ts) and tested in
   src/__tests__/seoHtml.test.ts. Pure string functions, no Node or DOM APIs.

   The site is a client-rendered SPA. Crawlers and link-preview bots (WhatsApp,
   Slack, LinkedIn, Google's first pass) read the raw HTML, so every public route
   gets its own copy of the built index.html with a unique title, description,
   canonical and Open Graph / Twitter tags. #root stays empty (the legal pages
   also carry their text), so first paint, the crisis strip and the Help button
   are exactly what the SPA renders today.
   ========================================================================= */

/** Canonical origin: the apex. www is not canonical. */
export const SITE_ORIGIN = "https://wellmindly.com";
export const OG_IMAGE_PATH = "/og-image.png";

export interface PrerenderRoute {
  /** Output file is dist/<file>.html. */
  file: string;
  /** Public path, "/" for home. */
  path: string;
  meta: PageMeta;
}

/** Public, indexable routes that get their own HTML. The home page is index.html itself. */
export const PRERENDER_ROUTES: PrerenderRoute[] = [
  { file: "about", path: "/about", meta: PAGE_META.about },
  { file: "resources", path: "/resources", meta: PAGE_META.resources },
  { file: "crisis", path: "/crisis", meta: PAGE_META.crisis },
  { file: "university", path: "/university", meta: PAGE_META.university },
  { file: "counselors", path: "/counselors", meta: PAGE_META.counselors },
  { file: "contact", path: "/contact", meta: PAGE_META.contact },
  { file: "privacy", path: "/privacy", meta: PAGE_META.privacy },
  { file: "terms", path: "/terms", meta: PAGE_META.terms },
];

export const canonicalUrl = (path: string): string => `${SITE_ORIGIN}${path}`;

export const escapeAttr = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const ORGANIZATION_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "WellMindly",
  url: `${SITE_ORIGIN}/`,
  logo: `${SITE_ORIGIN}/logo.png`,
  description:
    "A private space for university students to check in, discover strengths and talk to a counselor.",
} as const;

export function jsonLdScript(data: object): string {
  // "<" is escaped so a value can never close the script element.
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;
}

function setMeta(html: string, attr: "name" | "property", key: string, content: string): string {
  const re = new RegExp(`<meta ${attr}="${key}" content="[^"]*" ?/>`);
  if (!re.test(html)) throw new Error(`seoHtml: <meta ${attr}="${key}"> not found in index.html`);
  return html.replace(re, `<meta ${attr}="${key}" content="${escapeAttr(content)}" />`);
}

/** Rewrite the head of the built index.html for one route. */
export function applyRouteHead(shell: string, route: PrerenderRoute): string {
  const title = formatTitle(route.meta.title);
  const description = route.meta.description ?? "";
  const url = canonicalUrl(route.path);
  let html = shell;
  if (!/<title>[^<]*<\/title>/.test(html)) throw new Error("seoHtml: <title> not found in index.html");
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${escapeAttr(title)}</title>`);
  html = setMeta(html, "name", "description", description);
  html = setMeta(html, "property", "og:title", title);
  html = setMeta(html, "property", "og:description", description);
  html = setMeta(html, "property", "og:url", url);
  html = setMeta(html, "name", "twitter:title", title);
  html = setMeta(html, "name", "twitter:description", description);
  // The shell carries the home canonical; point it at this route.
  const canonical = /<link rel="canonical" href="[^"]*" ?\/>/;
  if (!canonical.test(html)) throw new Error("seoHtml: canonical link not found in index.html");
  html = html.replace(canonical, `<link rel="canonical" href="${url}" />`);
  // Organization JSON-LD belongs to the home page only.
  html = html.replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/, "");
  return html;
}
