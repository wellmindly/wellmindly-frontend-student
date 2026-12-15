import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useTabScrollMemory } from '../hooks/useTabScrollMemory';

// jsdom has no layout: model the window's scroll position and the tab panel.
let y = 0;
const scrollTo = vi.fn((opts: ScrollToOptions) => { y = opts.top ?? 0; });
const scrollEvent = (to: number) => { y = to; window.dispatchEvent(new Event('scroll')); };
const showPanel = (tab: string) => {
  document.querySelectorAll('[data-tab-panel]').forEach((el) => el.remove());
  const el = document.createElement('div');
  el.dataset.tabPanel = tab;
  document.body.appendChild(el);
};

beforeEach(() => {
  y = 0;
  scrollTo.mockClear();
  Object.defineProperty(window, 'scrollY', { configurable: true, get: () => y });
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
  window.matchMedia = vi.fn(() => ({ matches: true }) as unknown as MediaQueryList);
});
afterEach(() => document.querySelectorAll('[data-tab-panel]').forEach((el) => el.remove()));

describe('tab scroll memory', () => {
  it('brings a tab back to where it was left', async () => {
    showPanel('home');
    const { rerender } = renderHook(({ tab }) => useTabScrollMemory(tab), { initialProps: { tab: 'home' } });
    scrollEvent(400);
    showPanel('talk');
    rerender({ tab: 'talk' });
    expect(y).toBe(0);
    showPanel('home');
    rerender({ tab: 'home' });
    await waitFor(() => expect(y).toBe(400));
  });

  it('keeps the saved position when a restore is cut short by another switch', async () => {
    showPanel('home');
    const { rerender } = renderHook(({ tab }) => useTabScrollMemory(tab), { initialProps: { tab: 'home' } });
    scrollEvent(400);
    showPanel('talk');
    rerender({ tab: 'talk' });
    // Back to Home, but its panel is not on the page yet, and the window is
    // half-way somewhere (a smooth scroll still running) when the tab changes again.
    rerender({ tab: 'home' });
    y = 150;
    rerender({ tab: 'talk' });
    showPanel('home');
    rerender({ tab: 'home' });
    await waitFor(() => expect(y).toBe(400));
  });
});
