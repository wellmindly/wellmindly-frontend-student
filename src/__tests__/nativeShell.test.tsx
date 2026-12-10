import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useState } from 'react';

/* native.ts on a fake device: Capacitor reports a native platform and every
   plugin call is a spy, so the shell's wiring can be driven from the test. */
const h = vi.hoisted(() => ({
  platform: { current: 'android' },
  listeners: {} as Record<string, (arg?: unknown) => void>,
  keyboardListeners: {} as Record<string, (arg?: unknown) => void>,
  impact: vi.fn(() => Promise.resolve()),
  exitApp: vi.fn(() => Promise.resolve()),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => h.platform.current },
  SystemBars: { setStyle: vi.fn(() => Promise.resolve()) },
  SystemBarsStyle: { Light: 'LIGHT', Dark: 'DARK' },
}));
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: (name: string, cb: (arg?: unknown) => void) => {
      h.listeners[name] = cb;
      return Promise.resolve({ remove: vi.fn() });
    },
    exitApp: h.exitApp,
  },
}));
vi.mock('@capacitor/keyboard', () => ({
  Keyboard: {
    setResizeMode: vi.fn(() => Promise.resolve()),
    setAccessoryBarVisible: vi.fn(() => Promise.resolve()),
    addListener: (name: string, cb: (arg?: unknown) => void) => {
      h.keyboardListeners[name] = cb;
      return Promise.resolve({ remove: vi.fn() });
    },
  },
  KeyboardResize: { Native: 'native' },
}));
vi.mock('@capacitor/splash-screen', () => ({ SplashScreen: { hide: vi.fn(() => Promise.resolve()) } }));
vi.mock('@capacitor/haptics', () => ({
  Haptics: { impact: h.impact, notification: vi.fn(() => Promise.resolve()) },
  ImpactStyle: { Light: 'LIGHT' },
  NotificationType: { Success: 'SUCCESS' },
}));

import { initNativeShell, closeTopOverlay, registerBackHandler, hapticTap } from '../lib/native';
import { Sheet } from '../components/ui';

function setReducedMotion(reduce: boolean) {
  window.matchMedia = vi.fn((q: string) => ({
    matches: reduce && q.includes('prefers-reduced-motion'),
    media: q,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    onchange: null,
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

function SheetHarness() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <p>{open ? 'sheet open' : 'sheet closed'}</p>
      <Sheet open={open} onClose={() => setOpen(false)} title="Test sheet">
        <button type="button">Inside</button>
      </Sheet>
    </>
  );
}

describe('native shell', () => {
  beforeEach(() => {
    setReducedMotion(false);
    h.impact.mockClear();
    h.exitApp.mockClear();
  });
  afterEach(() => {
    document.documentElement.className = '';
  });

  it('back closes an open sheet before navigating or exiting', async () => {
    initNativeShell();
    render(<SheetHarness />);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    const navigate = vi.fn(() => true);
    const unregister = registerBackHandler(navigate);

    h.listeners.backButton({ canGoBack: false });

    expect(await screen.findByText('sheet closed')).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
    expect(h.exitApp).not.toHaveBeenCalled();
    unregister();
  });

  it('back exits from the root when nothing is open', () => {
    initNativeShell();
    expect(closeTopOverlay()).toBe(false);
    h.listeners.backButton({ canGoBack: false });
    expect(h.exitApp).toHaveBeenCalledTimes(1);
  });

  it('back is not swallowed by a dialog that ignores Escape', () => {
    initNativeShell();
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    document.body.appendChild(dialog);
    expect(closeTopOverlay()).toBe(false);
    h.listeners.backButton({ canGoBack: false });
    expect(h.exitApp).toHaveBeenCalledTimes(1);
    dialog.remove();
  });

  it('back closes the public-site menu', () => {
    const toggle = document.createElement('button');
    toggle.setAttribute('aria-controls', 'landing-mobile-nav');
    toggle.setAttribute('aria-expanded', 'true');
    const onClick = vi.fn();
    toggle.addEventListener('click', onClick);
    document.body.appendChild(toggle);
    expect(closeTopOverlay()).toBe(true);
    expect(onClick).toHaveBeenCalledTimes(1);
    toggle.remove();
  });

  it('marks <html> while the keyboard is up', () => {
    initNativeShell();
    const root = document.documentElement;
    expect(root.classList.contains('native')).toBe(true);
    h.keyboardListeners.keyboardWillShow({ keyboardHeight: 300 });
    expect(root.classList.contains('keyboard-open')).toBe(true);
    h.keyboardListeners.keyboardWillHide();
    expect(root.classList.contains('keyboard-open')).toBe(false);
  });

  it('haptics follow the reduced-motion setting', () => {
    hapticTap();
    expect(h.impact).toHaveBeenCalledTimes(1);
    setReducedMotion(true);
    hapticTap();
    expect(h.impact).toHaveBeenCalledTimes(1);
  });
});
