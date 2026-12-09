import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import shell from '../../index.html?raw';
import sitemap from '../../public/sitemap.xml?raw';
import {
  PRERENDER_ROUTES,
  ORGANIZATION_JSON_LD,
  SITE_ORIGIN,
  OG_IMAGE_PATH,
  applyRouteHead,
  canonicalUrl,
} from '../lib/seoHtml';
import { formatTitle, useNoIndex } from '../lib/pageMeta';

const tag = (html: string, re: RegExp) => html.match(re)?.[1];
const BANNED = /\b(journey|wellness|mental health|resilience|transform|empower)/i;

describe('index.html (home)', () => {
  it('uses the apex for canonical, og:url and the og image, never www', () => {
    expect(shell).toContain('<link rel="canonical" href="https://wellmindly.com/" />');
    expect(shell).toContain('<meta property="og:url" content="https://wellmindly.com/" />');
    expect(shell).toContain(`content="${SITE_ORIGIN}${OG_IMAGE_PATH}"`);
    expect(shell).not.toContain('www.wellmindly.com');
    expect(shell).toContain('name="twitter:card" content="summary_large_image"');
  });

  it('carries Organization JSON-LD that matches the shared constant', () => {
    const json = shell.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
    expect(JSON.parse(json ?? '{}')).toEqual(ORGANIZATION_JSON_LD);
  });
});

describe('applyRouteHead', () => {
  it('gives every public route a unique title, description and canonical', () => {
    const outputs = PRERENDER_ROUTES.map((r) => applyRouteHead(shell, r));
    const titles = outputs.map((h) => tag(h, /<title>([^<]*)<\/title>/));
    const descs = outputs.map((h) => tag(h, /<meta name="description" content="([^"]*)"/));
    const canon = outputs.map((h) => tag(h, /<link rel="canonical" href="([^"]*)"/));
    for (const list of [titles, descs, canon]) {
      expect(new Set(list).size).toBe(PRERENDER_ROUTES.length);
      list.forEach((v) => expect(v).toBeTruthy());
    }
    PRERENDER_ROUTES.forEach((r, i) => {
      const h = outputs[i];
      expect(titles[i]).toBe(formatTitle(r.meta.title));
      expect(canon[i]).toBe(canonicalUrl(r.path));
      expect(tag(h, /property="og:url" content="([^"]*)"/)).toBe(canonicalUrl(r.path));
      expect(tag(h, /property="og:title" content="([^"]*)"/)).toBe(titles[i]);
      expect(tag(h, /name="twitter:title" content="([^"]*)"/)).toBe(titles[i]);
      expect(tag(h, /property="og:description" content="([^"]*)"/)).toBe(descs[i]);
      expect(tag(h, /property="og:image" content="([^"]*)"/)).toBe(`${SITE_ORIGIN}${OG_IMAGE_PATH}`);
      expect(h).toContain('name="twitter:card" content="summary_large_image"');
      expect(h).not.toContain('www.wellmindly.com');
      expect(h).not.toContain('application/ld+json');
      expect(h).toContain('<div id="root"></div>');
    });
  });

  it('escapes quotes and angle brackets in meta text', () => {
    const html = applyRouteHead(shell, {
      file: 'x', path: '/x', meta: { title: 'A "b" <c>', description: 'd & "e"' },
    });
    expect(html).toContain('<title>A &quot;b&quot; &lt;c&gt; — WellMindly</title>');
    expect(html).toContain('content="d &amp; &quot;e&quot;"');
  });

  it('keeps banned brand words out of every route title and description', () => {
    for (const r of PRERENDER_ROUTES) expect(`${r.meta.title} ${r.meta.description}`).not.toMatch(BANNED);
  });
});

describe('sitemap.xml', () => {
  const locs = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
  it('lists exactly the home page and the prerendered routes, all on the apex', () => {
    expect(locs.sort()).toEqual([canonicalUrl('/'), ...PRERENDER_ROUTES.map((r) => canonicalUrl(r.path))].sort());
    locs.forEach((l) => expect(l.startsWith('https://wellmindly.com/')).toBe(true));
  });
});

describe('useNoIndex', () => {
  function Page() {
    useNoIndex();
    return null;
  }
  it('adds noindex and removes the canonical, then restores both', () => {
    document.head.innerHTML = '<link rel="canonical" href="https://wellmindly.com/" /><title>t</title>';
    const { unmount } = render(<Page />);
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex');
    expect(document.head.querySelector('link[rel="canonical"]')).toBeNull();
    unmount();
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
    expect(document.head.querySelector('link[rel="canonical"]')).not.toBeNull();
  });
});
