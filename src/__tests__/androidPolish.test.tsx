import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, act, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
// Read as text through Vite (no Node types in the app's tsconfig).
import manifest from '../../android/app/src/main/AndroidManifest.xml?raw';
import styles from '../../android/app/src/main/res/values/styles.xml?raw';
import colors from '../../android/app/src/main/res/values/colors.xml?raw';
import capConfigSource from '../../capacitor.config.ts?raw';
import { ToastProvider } from '../components/ui';
import { OfflineNotice } from '../components/OfflineNotice';
import { CookieConsentBanner } from '../components/CookieConsentBanner';
import { closeTopOverlay } from '../lib/native';
// Any dark-mode splash or resource left in the Android project.
const nightResources = Object.keys(import.meta.glob('../../android/app/src/main/res/*night*/*'));
// The day splashes, so an empty list above means none, not a glob that matched nothing.
const daySplashes = Object.keys(import.meta.glob('../../android/app/src/main/res/drawable*/splash.png'));

describe('offline notice', () => {
  const setOnline = (v: boolean) => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => v });
  beforeEach(() => setOnline(true));

  const mount = () => render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/dashboard']}>
        <OfflineNotice />
        <Routes>
          <Route path="/dashboard" element={<p>Dashboard</p>} />
          <Route path="/crisis" element={<p>Crisis page</p>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );

  it('stays up while offline, points to the helplines, and goes when the connection is back', async () => {
    mount();
    expect(screen.queryByText(/you're offline/i)).not.toBeInTheDocument();
    act(() => { setOnline(false); window.dispatchEvent(new Event('offline')); });
    expect(screen.getByText(/you're offline/i)).toBeInTheDocument();
    act(() => { window.dispatchEvent(new Event('offline')); });
    expect(screen.getAllByText(/you're offline/i)).toHaveLength(1);
    act(() => { setOnline(true); window.dispatchEvent(new Event('online')); });
    await waitFor(() => expect(screen.queryByText(/you're offline/i)).not.toBeInTheDocument());
    expect(screen.getByText(/back online/i)).toBeInTheDocument();
  });

  it('shows at start when the app opens offline, and its action opens the crisis page', () => {
    setOnline(false);
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Helplines' }));
    expect(screen.getByText('Crisis page')).toBeInTheDocument();
  });
});

describe('back on the cookie preferences dialog', () => {
  beforeEach(() => localStorage.clear());
  it('closes the dialog and reports it handled, so back does not also navigate', () => {
    render(<MemoryRouter initialEntries={['/dashboard']}><CookieConsentBanner /></MemoryRouter>);
    act(() => { window.dispatchEvent(new CustomEvent('wellmindly_open_consent_preferences')); });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    let handled = false;
    act(() => { handled = closeTopOverlay(); });
    expect(handled).toBe(true);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('Android shell config', () => {
  it('resizes for the keyboard with adjustResize, and leaves resizeOnFullScreen to SystemBars', () => {
    expect(manifest).toMatch(/android:windowSoftInputMode="adjustResize"/);
    expect(capConfigSource).not.toMatch(/^\s*resizeOnFullScreen\s*:/m);
    expect(capConfigSource).toMatch(/insetsHandling: 'css'/);
  });

  it('launches and runs light, on the brand paper, in system dark mode too', () => {
    expect(colors).toMatch(/name="wm_paper">#F7F9F7</);
    expect(capConfigSource).toMatch(/backgroundColor: '#F7F9F7'/);
    expect(styles).toMatch(/AppTheme\.NoActionBar" parent="Theme\.AppCompat\.Light\.NoActionBar"/);
    expect(styles).toMatch(/windowSplashScreenBackground">@color\/wm_paper/);
    expect(styles).not.toMatch(/parent="[^"]*DayNight/);
    expect(daySplashes.length).toBeGreaterThan(5);
    expect(nightResources).toEqual([]);
  });
});
