import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import api from '../services/api';
import { LoginPage } from '../pages/Login';

const { initialize, login, loginSuccess, platform } = vi.hoisted(() => ({
  platform: { current: 'ios' },
  initialize: vi.fn(),
  login: vi.fn(),
  loginSuccess: vi.fn(),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => platform.current },
}));
vi.mock('@capgo/capacitor-social-login', () => ({
  SocialLogin: { initialize, login },
}));
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ loginSuccess, user: null }),
}));
vi.mock('../services/api', () => ({
  default: { post: vi.fn() },
  apiErrorMessage: vi.fn((_e: unknown, fallback: string) => fallback),
}));
vi.mock('../lib/analytics', () => ({ trackEvent: vi.fn() }));

describe('Sign in with Apple (iOS)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    platform.current = 'ios';
    Element.prototype.scrollIntoView = vi.fn(); // jsdom lacks it; the error alert scrolls itself into view
  });

  it('requests the raw authorization code and sends it to the backend', async () => {
    login.mockResolvedValue({
      provider: 'apple',
      result: {
        idToken: 'id-jwt',
        authorizationCode: 'auth-code-1',
        profile: { givenName: 'Asha', familyName: 'Rao' },
      },
    });
    (api.post as ReturnType<typeof vi.fn>).mockResolvedValue({ data: { token: 't', user: { id: 1 } } });

    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /sign in with apple/i }));

    await waitFor(() => expect(api.post).toHaveBeenCalled());
    expect(initialize).toHaveBeenCalledWith({ apple: { useProperTokenExchange: true } });
    const [url, body] = (api.post as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('/auth/apple/callback');
    expect(body).toMatchObject({
      idToken: 'id-jwt',
      authorizationCode: 'auth-code-1',
      firstName: 'Asha',
      lastName: 'Rao',
    });
    // Apple receives the SHA-256 (hex) of the raw nonce the backend receives, never the raw value.
    expect(body.nonce).toMatch(/^[0-9a-f-]{36}$/);
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body.nonce));
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    const sentToApple = login.mock.calls[0][0].options.nonce;
    expect(sentToApple).toBe(hex);
    expect(sentToApple).not.toBe(body.nonce);
    expect(loginSuccess).toHaveBeenCalled();
  });

  it("hashes the nonce exactly as the backend checks it (sha256 hex of the raw value)", async () => {
    // Expected value from Node: createHash('sha256').update(raw).digest('hex'), as in backend appleAuth.ts.
    const raw = '11111111-2222-4333-8444-555555555555';
    const uuid = vi.spyOn(crypto, 'randomUUID').mockReturnValue(raw);
    login.mockResolvedValue({ provider: 'apple', result: { idToken: 'id-jwt' } });
    (api.post as ReturnType<typeof vi.fn>).mockResolvedValue({ data: { token: 't', user: { id: 1 } } });
    try {
      render(<MemoryRouter><LoginPage /></MemoryRouter>);
      fireEvent.click(screen.getByRole('button', { name: /sign in with apple/i }));
      await waitFor(() => expect(api.post).toHaveBeenCalled());
      expect(login.mock.calls[0][0].options.nonce).toBe('cf4c4732fd3b8f8a55b60871950a2f22c893ea7afd75d2146826534e3f67cc49');
      expect((api.post as ReturnType<typeof vi.fn>).mock.calls[0][1].nonce).toBe(raw);
    } finally {
      uuid.mockRestore();
    }
  });

  it('stays silent when the user cancels', async () => {
    login.mockRejectedValue(Object.assign(new Error('The user canceled the authorization attempt'), { code: '1001' }));

    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /sign in with apple/i }));

    await waitFor(() => expect(login).toHaveBeenCalled());
    expect(api.post).not.toHaveBeenCalled();
    expect(loginSuccess).not.toHaveBeenCalled();
    expect(screen.queryByText(/couldn't sign you in with apple/i)).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: /sign in with apple/i })).toBeEnabled());
  });

  it('shows a calm message when Apple returns no identity token', async () => {
    login.mockResolvedValue({ provider: 'apple', result: { idToken: null } });

    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /sign in with apple/i }));

    expect(await screen.findByText(/couldn't sign you in with apple/i)).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
    expect(loginSuccess).not.toHaveBeenCalled();
  });

  it('shows a calm message when the backend rejects the token', async () => {
    login.mockResolvedValue({ provider: 'apple', result: { idToken: 'id-jwt' } });
    (api.post as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('401'));

    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /sign in with apple/i }));

    expect(await screen.findByText(/couldn't sign you in with apple/i)).toBeInTheDocument();
    expect(loginSuccess).not.toHaveBeenCalled();
  });

  it('leaves out the native Google button on iOS builds without an iOS client ID', () => {
    // The test build sets no VITE_GOOGLE_IOS_CLIENT_ID, like a local Xcode build.
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    expect(screen.getByRole('button', { name: /sign in with apple/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /sign in with google/i })).not.toBeInTheDocument();
  });

  it('keeps the native Google button on Android', () => {
    platform.current = 'android';
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    expect(screen.getByRole('button', { name: /sign in with google/i })).toBeInTheDocument();
  });

  it.each(['android', 'web'])('does not show the Apple button on %s', (p) => {
    platform.current = p;
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    expect(screen.queryByRole('button', { name: /sign in with apple/i })).not.toBeInTheDocument();
  });
});
