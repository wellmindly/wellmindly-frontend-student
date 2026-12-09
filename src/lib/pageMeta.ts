import { useEffect } from "react";

/* ============================================================================
   Per-route <title> and meta description.

   index.html carries the defaults. A page calls `usePageMeta(...)`; the hook
   sets document.title ("Page — WellMindly") and meta[name=description], and
   puts the index.html defaults (constants above) back when the page unmounts,
   so a route without its own entry never shows the previous page's text.
   ========================================================================= */

import { SITE_NAME, DEFAULT_TITLE, DEFAULT_DESCRIPTION, PAGE_META, formatTitle, type PageMeta } from "./pageMetaData";

export { SITE_NAME, DEFAULT_TITLE, DEFAULT_DESCRIPTION, PAGE_META, formatTitle };
export type { PageMeta };

function descriptionTag(create: boolean): HTMLMetaElement | null {
  let tag = document.head.querySelector<HTMLMetaElement>('meta[name="description"]');
  if (!tag && create) {
    tag = document.createElement("meta");
    tag.name = "description";
    document.head.appendChild(tag);
  }
  return tag;
}

/** Set the title and description for the current page; restore defaults on unmount. */
export function usePageMeta({ title, description }: PageMeta): void {
  useEffect(() => {
    document.title = formatTitle(title);
    if (description !== undefined) {
      descriptionTag(true)!.setAttribute("content", description);
    }

    return () => {
      document.title = DEFAULT_TITLE;
      if (description !== undefined) {
        descriptionTag(true)!.setAttribute("content", DEFAULT_DESCRIPTION);
      }
    };
  }, [title, description]);
}

/**
 * Keep the current page out of search results (used by the not-found page, which the host
 * serves with status 200 from the SPA shell). Adds meta[name=robots] noindex and drops the
 * shell's canonical link, which points at the home page; both are put back on unmount.
 */
export function useNoIndex(): void {
  useEffect(() => {
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex";
    document.head.appendChild(robots);
    const canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const parent = canonical?.parentNode ?? null;
    const next = canonical?.nextSibling ?? null;
    canonical?.remove();
    return () => {
      robots.remove();
      if (canonical && parent) parent.insertBefore(canonical, next);
    };
  }, []);
}
