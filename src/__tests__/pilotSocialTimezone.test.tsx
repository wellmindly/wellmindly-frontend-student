import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import api from '../services/api';
import { LoginPage } from '../pages/Login';

/* Google (web and native) and Apple sign-in send the device zone as
   `timezone`, like the email forms. The provider widgets are stubbed with
   plain buttons that call the handlers Login passes them. */

const { initialize, login } = vi.hoisted(() => ({ initialize: vi.fn(), login: vi.fn() }));

vi.mock('@capgo/capacitor-social-login', () => ({ SocialLogin: { initialize, login } }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ loginSuccess: vi.fn(), user: null }) }));
vi.mock('../services/api', () => ({
  default: { post: vi.fn() },
  apiErrorMessage: vi.fn((_e: unknown, f: string) => f),
}));
vi.mock('../lib/analytics', () => ({ trackEvent: vi.fn() }));
vi.mock('../components/auth/GoogleAuthButtons', () => ({
  GoogleAuthButtons: (p: {
    onWebSuccess: (r: { credential: string }) => void;
    onNativeClick: () => void;
    onAppleClick: () => void;
  }) => (
    <div>
      <button type="button" onClick={() => p.onWebSuccess({ credential: 'web-id-token' })}>Google web</button>
      <button type="button" onClick={p.onNativeClick}>Google native</button>
      <button type="button" onClick={p.onAppleClick}>Apple</button>
    </div>
  ),
}));

const post = api.post as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(
    () => ({ resolvedOptions: () => ({ timeZone: 'Asia/Kolkata' }) }) as unknown as Intl.DateTimeFormat,
  );
  post.mockResolvedValue({ data: { token: 't', user: { id: 'u1' } } });
});
afterEach(() => vi.restoreAllMocks());

const renderLogin = () => render(<MemoryRouter><LoginPage /></MemoryRouter>);

describe('social sign-in sends the device timezone', () => {
  it('Google on the web', async () => {
    renderLogin();
    fireEvent.click(screen.getByRole('button', { name: 'Google web' }));
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/auth/google/callback', { idToken: 'web-id-token', timezone: 'Asia/Kolkata' }),
    );
  });

  it('Google in the app', async () => {
    login.mockResolvedValue({ provider: 'google', result: { responseType: 'online', idToken: 'native-id-token' } });
    renderLogin();
    fireEvent.click(screen.getByRole('button', { name: 'Google native' }));
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/auth/google/callback', { idToken: 'native-id-token', timezone: 'Asia/Kolkata' }),
    );
  });

  it('Apple', async () => {
    login.mockResolvedValue({ provider: 'apple', result: { idToken: 'apple-id-token', authorizationCode: 'code' } });
    renderLogin();
    fireEvent.click(screen.getByRole('button', { name: 'Apple' }));
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(
        '/auth/apple/callback',
        expect.objectContaining({ idToken: 'apple-id-token', timezone: 'Asia/Kolkata' }),
      ),
    );
  });
});
