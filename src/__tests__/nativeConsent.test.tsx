import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@testing-library/jest-dom';
import type { ReactNode } from 'react';

/* The Android and iOS apps ship without analytics: the release build refuses
   a GA measurement ID, and Play Data safety and the App Privacy label say
   none. So the app asks nothing, shows no analytics setting, and never loads
   GA, even if a GA ID were configured or an older build stored an "allow". */

const native = vi.hoisted(() => ({ platform: 'android' }));
vi.mock('../lib/native', () => ({
  isNativeApp: () => true,
  getNativePlatform: () => native.platform,
}));
vi.mock('../services/api', () => ({
  default: { get: vi.fn(() => Promise.resolve({ data: { preferences: null } })), patch: vi.fn() },
  apiErrorMessage: (_e: unknown, fallback: string) => fallback,
}));

import {
  initAnalytics,
  resetAnalyticsState,
  hasAnalyticsConsent,
  saveConsent,
  sendGa4Event,
} from '../lib/analytics';
import { CookieConsentBanner } from '../components/CookieConsentBanner';
import { ToastProvider } from '../components/ui';
import { ProfileTab } from '../components/dashboard/ProfileTab';
import { DashboardAccountContext } from '../components/dashboard/AccountContext';

const gaScripts = () => document.querySelectorAll('script[src*="googletagmanager"]');

function mount(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <CookieConsentBanner />
    </MemoryRouter>,
  );
}

describe('Native app: no analytics', () => {
  beforeEach(() => {
    delete window.gtag;
    delete window.dataLayer;
    localStorage.clear();
    document.head.querySelectorAll('script').forEach((n) => n.remove());
    resetAnalyticsState();
    native.platform = 'android';
    // Even with an ID configured (the release build refuses one), nothing loads.
    initAnalytics({ platform: 'student', gaMeasurementId: 'G-TEST123' });
  });

  it.each(['/', '/login', '/dashboard', '/crisis'])('shows no analytics prompt on %s', (path) => {
    const { container } = mount(path);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText('Help improve WellMindly?')).toBeNull();
    expect(screen.queryByRole('region', { name: /analytics|consent/i })).toBeNull();
  });

  it('does not reopen a prompt when asked to (no settings to change)', () => {
    const { container } = mount();
    act(() => {
      window.dispatchEvent(new CustomEvent('wellmindly_open_consent_preferences'));
    });
    expect(container).toBeEmptyDOMElement();
  });

  it('never counts as consent, even with an "allow" stored by an older build', () => {
    saveConsent('customized', { analytics: true, marketing: false });
    expect(hasAnalyticsConsent()).toBe(false);
    mount();
    expect(gaScripts()).toHaveLength(0);
    const gtag = vi.fn();
    window.gtag = gtag;
    sendGa4Event('app_open', {}, 'student', 'production');
    expect(gtag.mock.calls.filter((c) => c[0] === 'event')).toHaveLength(0);
  });

  it('Profile has no "Usage analytics" row in the app', () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MemoryRouter><ToastProvider>{children}</ToastProvider></MemoryRouter>
    );
    render(
      <DashboardAccountContext.Provider value={{ requestDeleteAccount: vi.fn() }}>
        <ProfileTab firstName="Casey" lastName="Student" email="casey@example.test" initials="CS" onOpenResults={vi.fn()} onSignOut={vi.fn()} />
      </DashboardAccountContext.Provider>,
      { wrapper },
    );
    expect(screen.queryByText('Usage analytics')).toBeNull();
    // The other privacy choice stays.
    expect(screen.getByText('WriteMindly')).toBeInTheDocument();
  });
});
