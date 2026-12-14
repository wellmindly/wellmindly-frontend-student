import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const native = vi.hoisted(() => ({ platform: 'android' }));
vi.mock('../lib/native', () => ({
  isNativeApp: () => true,
  getNativePlatform: () => native.platform,
}));

import {
  initAnalytics,
  resetAnalyticsState,
  hasAnalyticsConsent,
  getConsent,
  sendGa4Event,
  sendGa4PageView,
} from '../lib/analytics';
import { CookieConsentBanner } from '../components/CookieConsentBanner';

const gaScripts = () => document.querySelectorAll('script[src*="googletagmanager"]');

function mount(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <CookieConsentBanner />
    </MemoryRouter>,
  );
}

describe('Native app analytics opt-in', () => {
  beforeEach(() => {
    delete window.gtag;
    delete window.dataLayer;
    localStorage.clear();
    document.head.querySelectorAll('script').forEach((n) => n.remove());
    document.cookie.split(';').forEach((c) => {
      const name = c.split('=')[0].trim();
      document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
    });
    resetAnalyticsState();
    native.platform = 'android';
    initAnalytics({ platform: 'student', gaMeasurementId: 'G-TEST123' });
  });

  it('sits above the corrected bottom inset off the dashboard (Android WebViews can misreport env())', () => {
    mount('/login');
    const region = screen.getByRole('region', { name: 'Usage analytics choice' });
    expect(region.className).toContain('var(--safe-area-bottom)');
    expect(region.className).not.toContain('env(safe-area-inset-bottom)');
  });

  it('loads nothing on first launch and shows the prompt', () => {
    mount();
    expect(hasAnalyticsConsent()).toBe(false);
    expect(gaScripts()).toHaveLength(0);
    expect(screen.queryByText('Help improve WellMindly?')).not.toBeNull();
  });

  it('loads GA only after Allow, and never grants marketing', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Allow' }));
    expect(hasAnalyticsConsent()).toBe(true);
    expect(getConsent()?.categories.marketing).toBe(false);
    expect(gaScripts()).toHaveLength(1);
    expect(screen.queryByText('Help improve WellMindly?')).toBeNull();
  });

  it('does not load GA after No thanks', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'No thanks' }));
    expect(hasAnalyticsConsent()).toBe(false);
    expect(gaScripts()).toHaveLength(0);
  });

  it('ignores an old silent-default record and asks again', () => {
    const now = new Date().toISOString();
    localStorage.setItem(
      'wellmindly_cookie_consent_v1',
      JSON.stringify({
        version: 1,
        timestamp: now,
        updatedAt: now,
        decision: 'customized',
        categories: { strictly_necessary: true, analytics: true, marketing: false },
      }),
    );
    expect(hasAnalyticsConsent()).toBe(false);
    mount();
    expect(screen.queryByText('Help improve WellMindly?')).not.toBeNull();
  });

  it('lets the student change the choice later', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'No thanks' }));
    act(() => {
      window.dispatchEvent(new CustomEvent('wellmindly_open_consent_preferences'));
    });
    expect(screen.queryByText('Help improve WellMindly?')).not.toBeNull();
  });

  it('keeps the prompt non-blocking on /crisis', () => {
    mount('/crisis');
    expect(screen.getByRole('region', { name: /analytics choice/i }).className).toContain('fixed');
  });

  it.each(['ios', 'android'])('tags events with the real platform: %s', (p) => {
    native.platform = p;
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Allow' }));
    const gtag = vi.fn();
    window.gtag = gtag;
    sendGa4PageView('/x', 'X', 'student', 'production');
    sendGa4Event('app_open', {}, 'student', 'production');
    // The page view first sets the cleaned page context, then sends the two events.
    const events = gtag.mock.calls.filter((call) => call[0] === 'event');
    for (const call of events) {
      expect(call[2].platform).toBe(p);
      expect(call[2].page_location).toMatch(/^https:\/\/www\.wellmindly\.com\//);
    }
    expect(events).toHaveLength(2);
    expect(gtag.mock.calls.filter((call) => call[0] === 'set')).toHaveLength(1);
  });
});
