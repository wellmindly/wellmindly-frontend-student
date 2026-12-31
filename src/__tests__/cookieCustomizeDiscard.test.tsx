import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import { CookieConsentBanner } from '../components/CookieConsentBanner';
import { getConsent, resetAnalyticsState } from '../lib/analytics';

/* QA (Jira KAN-32): turning the analytics switch on and closing preferences
   with X or Escape saves nothing, so reopening from the banner must show the
   saved state again, not the dismissed change. */

function mount() {
  return render(
    <MemoryRouter>
      <CookieConsentBanner />
    </MemoryRouter>,
  );
}

const openOptions = () => fireEvent.click(screen.getByRole('button', { name: /options/i }));
const analyticsSwitch = () => screen.getByRole('checkbox', { name: 'Enable analytics cookies' });

describe('Cookie preferences discard unsaved changes', () => {
  beforeEach(() => {
    localStorage.clear();
    resetAnalyticsState();
  });

  it('X discards the change: reopening shows the switch off and nothing is saved', () => {
    mount();
    openOptions();
    fireEvent.click(analyticsSwitch());
    expect(analyticsSwitch()).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Close preferences' }));
    expect(getConsent()).toBeNull();
    openOptions();
    expect(analyticsSwitch()).not.toBeChecked();
  });

  it('Escape discards the change too', () => {
    mount();
    openOptions();
    fireEvent.click(analyticsSwitch());
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    openOptions();
    expect(analyticsSwitch()).not.toBeChecked();
  });
});
