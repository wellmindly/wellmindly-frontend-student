import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import { CookieConsentBanner } from '../components/CookieConsentBanner';
import { getConsent, resetAnalyticsState, isValidConsentRecord } from '../lib/analytics';

/* The web cookie preferences offer analytics only. The marketing toggle
   ("Personalization & Campaign Attribution ... ad signals") is gone: WellMindly
   runs no ads or remarketing. The stored record keeps its shape, with
   marketing always false from the preferences, and older records still load. */

const KEY = 'wellmindly_cookie_consent_v1';

function mount() {
  return render(
    <MemoryRouter>
      <CookieConsentBanner />
    </MemoryRouter>,
  );
}

function openOptions() {
  fireEvent.click(screen.getByRole('button', { name: /options/i }));
  return screen.getByRole('dialog');
}

describe('Web cookie preferences: no marketing choice', () => {
  beforeEach(() => {
    localStorage.clear();
    document.cookie.split(';').forEach((c) => {
      document.cookie = `${c.split('=')[0].trim()}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
    });
    resetAnalyticsState();
  });

  it('shows the analytics switch and no marketing, personalization or ad-signal option', () => {
    mount();
    const dialog = openOptions();
    expect(screen.getByRole('checkbox', { name: 'Enable analytics cookies' })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /marketing/i })).toBeNull();
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    expect(dialog.textContent).not.toMatch(/marketing|personali[sz]ation|campaign|ad signals|consent mode/i);
  });

  it('saves the same record shape, with marketing false', () => {
    mount();
    openOptions();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable analytics cookies' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save Choices' }));
    const rec = getConsent();
    expect(rec?.decision).toBe('customized');
    expect(rec?.categories).toEqual({ strictly_necessary: true, analytics: true, marketing: false });
    expect(isValidConsentRecord(rec)).toBe(true);
  });

  it('an older record with marketing true still loads, and saving from Options sets it false', () => {
    const now = new Date().toISOString();
    localStorage.setItem(KEY, JSON.stringify({
      version: 1, timestamp: now, updatedAt: now, decision: 'customized',
      categories: { strictly_necessary: true, analytics: false, marketing: true },
    }));
    mount();
    // A valid stored choice: no banner.
    expect(screen.queryByRole('region', { name: 'Cookie and Privacy Consent' })).toBeNull();
    expect(getConsent()?.categories.marketing).toBe(true);
    act(() => {
      window.dispatchEvent(new CustomEvent('wellmindly_open_consent_preferences'));
    });
    expect(screen.getByRole('checkbox', { name: 'Enable analytics cookies' })).not.toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Save Choices' }));
    expect(getConsent()?.categories).toEqual({ strictly_necessary: true, analytics: false, marketing: false });
  });
});
