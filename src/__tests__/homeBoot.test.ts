import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import source from '../../public/home-boot.js?raw';
import { PRERENDER_ATTR, SESSION_ATTR } from '../lib/homeHtml';

describe('public/home-boot.js', () => {
  const page = (withHero = true) => {
    document.documentElement.removeAttribute(SESSION_ATTR);
    document.head.innerHTML =
      '<link rel="modulepreload" crossorigin fetchpriority="low" href="/assets/index-AbC123.js" data-entry>';
    document.body.innerHTML = `<div id="root"><div ${PRERENDER_ATTR}="home">${
      withHero ? '<img src="/assets/hero.webp" fetchpriority="high">' : ''
    }</div></div>`;
  };
  const run = () => new Function(source)();
  const entryScripts = () => document.querySelectorAll('script[type="module"]');

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute(SESSION_ATTR);
  });

  it('marks a stored session and starts the app at once', () => {
    localStorage.setItem('token', 't');
    localStorage.setItem('user', '{}');
    page();
    run();
    expect(document.documentElement.hasAttribute(SESSION_ATTR)).toBe(true);
    expect(entryScripts()).toHaveLength(1);
    expect((entryScripts()[0] as HTMLScriptElement).src).toMatch(/\/assets\/index-AbC123\.js$/);
  });

  it('leaves a signed-out visitor unmarked and still starts the app', async () => {
    page();
    run();
    expect(document.documentElement.hasAttribute(SESSION_ATTR)).toBe(false);
    // Without paint timing it waits for the image decode (or the 1 s cap).
    await new Promise((r) => setTimeout(r, 1100));
    expect(entryScripts()).toHaveLength(1);
  });

  it('starts at once when there is no hero to wait for', () => {
    page(false);
    run();
    expect(entryScripts()).toHaveLength(1);
  });
});
