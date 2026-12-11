// @vitest-environment node
// Node, like the build: in jsdom some components would render client-only portals.
import { describe, it, expect } from 'vitest';
import { buildHomeHtml, HOME_BOOT_SRC, PRERENDER_ATTR, SESSION_ATTR } from '../lib/homeHtml';
import { renderHomeMarkup } from '../prerender/home';

/** The head and body Vite writes for index.html (asset names vary per build). */
const BUILT_SHELL = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>WellMindly | Student Wellbeing & Counseling</title>
    <script type="module" crossorigin src="/assets/index-AbC123.js"></script>
    <link rel="stylesheet" crossorigin href="/assets/index-Def456.css">
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>
`;

const MARKUP = '<div class="min-h-screen"><img src="/assets/hero-1.webp" fetchPriority="high"/></div>';

describe('buildHomeHtml', () => {
  const html = buildHomeHtml(BUILT_SHELL, MARKUP);

  it('puts the markup in #root inside a wrapper with no layout box', () => {
    expect(html).toContain(
      `<div id="root"><div ${PRERENDER_ATTR}="home" style="display:contents">${MARKUP}</div></div>`,
    );
  });

  it('turns the entry script into a low-priority modulepreload that home-boot.js starts', () => {
    expect(html).not.toContain('<script type="module"');
    expect(html).toContain(
      '<link rel="modulepreload" crossorigin fetchpriority="low" href="/assets/index-AbC123.js" data-entry>',
    );
  });

  it('loads home-boot.js before the stylesheet and hides the markup for a stored session', () => {
    const boot = html.indexOf(`<script src="${HOME_BOOT_SRC}"></script>`);
    const css = html.indexOf('<link rel="stylesheet" crossorigin href="/assets/index-Def456.css">');
    expect(boot).toBeGreaterThan(-1);
    expect(css).toBeGreaterThan(boot);
    expect(html).toContain(`<style>html[${SESSION_ATTR}] [${PRERENDER_ATTR}]{visibility:hidden}</style>`);
  });

  it('keeps everything else in the head unchanged', () => {
    expect(html).toContain('<title>WellMindly | Student Wellbeing & Counseling</title>');
    expect(html.match(/<\/head>/g)).toHaveLength(1);
  });

  it('fails the build instead of writing a broken page', () => {
    expect(() => buildHomeHtml(BUILT_SHELL.replace('<div id="root"></div>', '<div id="app"></div>'), MARKUP)).toThrow();
    expect(() => buildHomeHtml(BUILT_SHELL.replace(/<script type="module"[^\n]*\n/, ''), MARKUP)).toThrow();
    expect(() => buildHomeHtml(BUILT_SHELL.replace(/<link rel="stylesheet"[^\n]*\n/, ''), MARKUP)).toThrow();
    expect(() => buildHomeHtml(BUILT_SHELL, '  ')).toThrow();
    expect(() => buildHomeHtml(BUILT_SHELL, '<img src="/src/assets/x.webp">')).toThrow(/\/src\//);
  });
});

describe('renderHomeMarkup (the landing page as a signed-out visitor first sees it)', () => {
  const markup = renderHomeMarkup();

  it('has the hero, with the portrait as the high-priority image', () => {
    expect(markup).toContain('Clearer minds.');
    expect(markup).toMatch(/<img [^>]*alt="University student smiling in a calm campus setting"[^>]*fetchPriority="high"/);
  });

  it('makes the crisis strip a working link before the app starts', () => {
    const links = markup.match(/<a [^>]*href="\/crisis"[^>]*>View helplines/g) ?? [];
    expect(links.length).toBeGreaterThanOrEqual(2); // header and footer
    expect(markup).not.toMatch(/<button[^>]*>View helplines/);
  });

  it('is rendered signed out and without effects (no session splash)', () => {
    expect(markup).not.toContain('Opening your dashboard');
  });
});
