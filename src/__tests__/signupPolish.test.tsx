import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import appSrc from '../App.tsx?raw';
import { LoginPage } from '../pages/Login';

vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ loginSuccess: vi.fn(), user: null }) }));
vi.mock('../services/api', () => ({
  default: { post: vi.fn() },
  apiErrorMessage: vi.fn((_e: unknown, f: string) => f),
}));
vi.mock('../lib/analytics', () => ({ trackEvent: vi.fn() }));
vi.mock('../components/auth/GoogleAuthButtons', () => ({ GoogleAuthButtons: () => null }));

const BANNED = /\b(journey|wellness|mental health|resilience|transform|empower)/i;

describe('register mode', () => {
  it('opens in register mode when asked (the /register and /signup routes)', () => {
    render(<MemoryRouter><LoginPage initialMode="register" /></MemoryRouter>);
    expect(screen.getByRole('heading', { level: 1, name: 'Create your account' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send Verification Code' })).toBeInTheDocument();
  });

  it('defaults to sign in', () => {
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeInTheDocument();
  });

  it('shows the password rule before any error, and not on sign in', () => {
    const { unmount } = render(<MemoryRouter><LoginPage initialMode="register" /></MemoryRouter>);
    expect(screen.getByText('At least 8 characters.')).toBeInTheDocument();
    unmount();
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    expect(screen.queryByText('At least 8 characters.')).toBeNull();
  });

  it('subtitle avoids banned brand words', () => {
    render(<MemoryRouter><LoginPage initialMode="register" /></MemoryRouter>);
    const sub = screen.getByRole('heading', { level: 1 }).nextElementSibling?.textContent ?? '';
    expect(sub).not.toMatch(BANNED);
    expect(sub.toLowerCase()).not.toContain('well-being');
    fireEvent.click(screen.getByRole('button', { name: /already have an account/i }));
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeInTheDocument();
  });
});

describe('cookie banner position in the DOM', () => {
  it('is rendered after the routes so a page skip link comes first in tab order', () => {
    expect(appSrc.indexOf('<CookieConsentBanner')).toBeGreaterThan(appSrc.indexOf('</Routes>'));
  });
});

// Computed contrast for the colour pairs changed in this PR.
// Hex values copied from the --color-* tokens in src/index.css (vitest cannot read that file as text).
const TOKENS: Record<string, string> = {
  'ink-500': '#6B7688', 'ink-600': '#4F596F', 'ink-900': '#1B2433', 'coral-700': '#8C4436',
  'gold-50': '#FFFAEB', 'gold-300': '#FCCB4D', 'gold-800': '#92510D', 'plum-700': '#57406A', 'teal-700': '#076068',
};
const token = (n: string) => TOKENS[n];
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const PAPER = '#F7F9F7';
const PAPER2 = '#EEF2EE';

describe('contrast of the colours used for small text', () => {
  const cases: [string, string, string][] = [
    ['ink-600 on paper (footer, legal, hints)', token('ink-600'), PAPER],
    ['ink-600 on paper-2', token('ink-600'), PAPER2],
    ['coral-700 eyebrow on paper', token('coral-700'), PAPER],
    ['gold-800 on gold-50 (badges)', token('gold-800'), token('gold-50')],
    ['gold-300 on ink-900 (university eyebrow)', token('gold-300'), token('ink-900')],
    ['plum-700 on paper (About pill)', token('plum-700'), PAPER],
    ['teal-700 on paper (pills)', token('teal-700'), PAPER],
  ];
  it.each(cases)('%s is at least 4.5:1', (_n, fg, bg) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
  it('documents why ink-500 is not used for small text', () => {
    expect(ratio(token('ink-500'), PAPER)).toBeLessThan(4.5);
  });
});
