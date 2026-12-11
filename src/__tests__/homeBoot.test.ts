import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import source from '../../public/home-boot.js?raw';
import { PRERENDER_ATTR, SESSION_ATTR } from '../lib/homeHtml';
import { HOME_READY_EVENT, HOME_READY_MAX_WAIT_MS, whenHomeReady } from '../lib/homeBoot';

type BootWindow = Window & { __wmHomeBoot?: boolean; __wmHomeReady?: boolean };
const w = window as BootWindow;

const page = ({ prerendered = true, hero = true } = {}) => {
  document.documentElement.removeAttribute(SESSION_ATTR);
  document.body.innerHTML = prerendered
    ? `<div id="root"><div ${PRERENDER_ATTR}="home">${hero ? '<img src="/assets/hero.webp" fetchpriority="high">' : ''}</div></div>`
    : '<div id="root"></div>';
};
const runBootScript = () => new Function(source)();

beforeEach(() => {
  localStorage.clear();
  delete w.__wmHomeBoot;
  delete w.__wmHomeReady;
});
afterEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute(SESSION_ATTR);
  delete w.__wmHomeBoot;
  delete w.__wmHomeReady;
  vi.useRealTimers();
});

describe('public/home-boot.js', () => {
  it('marks a stored session and signals ready at once', () => {
    localStorage.setItem('token', 't');
    localStorage.setItem('user', '{}');
    page();
    const heard = vi.fn();
    window.addEventListener(HOME_READY_EVENT, heard, { once: true });
    runBootScript();
    expect(document.documentElement.hasAttribute(SESSION_ATTR)).toBe(true);
    expect(w.__wmHomeBoot).toBe(true);
    expect(w.__wmHomeReady).toBe(true);
    expect(heard).toHaveBeenCalledOnce();
  });

  it('treats blocked storage as signed out', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    page();
    expect(runBootScript).not.toThrow();
    expect(document.documentElement.hasAttribute(SESSION_ATTR)).toBe(false);
    spy.mockRestore();
  });

  it('signals a signed-out visitor once the hero is ready, within 1 s', async () => {
    page();
    runBootScript();
    expect(document.documentElement.hasAttribute(SESSION_ATTR)).toBe(false);
    await new Promise((r) => setTimeout(r, 1100));
    expect(w.__wmHomeReady).toBe(true);
  });

  it('signals at once when there is no hero to wait for', () => {
    page({ hero: false });
    runBootScript();
    expect(w.__wmHomeReady).toBe(true);
  });
});

describe('whenHomeReady (main.tsx)', () => {
  it('starts at once on index.html (no prerendered markup)', () => {
    page({ prerendered: false });
    w.__wmHomeBoot = true;
    const start = vi.fn();
    whenHomeReady(start);
    expect(start).toHaveBeenCalledOnce();
  });

  it('starts at once if home-boot.js never ran (failed to load)', () => {
    page();
    const start = vi.fn();
    whenHomeReady(start);
    expect(start).toHaveBeenCalledOnce();
  });

  it('waits for the ready signal, and starts only once', () => {
    vi.useFakeTimers();
    page();
    w.__wmHomeBoot = true;
    const start = vi.fn();
    whenHomeReady(start);
    expect(start).not.toHaveBeenCalled();
    window.dispatchEvent(new Event(HOME_READY_EVENT));
    vi.advanceTimersByTime(HOME_READY_MAX_WAIT_MS);
    expect(start).toHaveBeenCalledOnce();
  });

  it('starts anyway after the maximum wait', () => {
    vi.useFakeTimers();
    page();
    w.__wmHomeBoot = true;
    const start = vi.fn();
    whenHomeReady(start);
    vi.advanceTimersByTime(HOME_READY_MAX_WAIT_MS - 1);
    expect(start).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(start).toHaveBeenCalledOnce();
  });

  it('starts at once if the signal already fired', () => {
    page();
    w.__wmHomeBoot = true;
    w.__wmHomeReady = true;
    const start = vi.fn();
    whenHomeReady(start);
    expect(start).toHaveBeenCalledOnce();
  });
});
