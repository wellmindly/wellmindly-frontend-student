import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useEffect, useState } from 'react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';

vi.mock('../components/auth/GoogleAuthButtons', () => ({ GoogleAuthButtons: () => null }));
vi.mock('../lib/analytics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/analytics')>()),
  trackEvent: vi.fn(),
}));
vi.mock('../lib/prefetch', () => ({ prefetchDashboard: vi.fn(), loadDashboard: vi.fn() }));

import api from '../services/api';
import { AuthProvider } from '../context/AuthContext';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { LoginPage } from '../pages/Login';
import { CrisisPage } from '../pages/CrisisPage';
import { ToastProvider } from '../components/ui';
import { currentToken, setMemoryToken } from '../lib/sessionToken';
import {
  SESSION_ENDED_MESSAGE,
  clearSessionEndedNotice,
  sessionEndedNotice,
  shouldEndSession,
} from '../lib/sessionExpiry';

const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '');
const jwt = (sub = 's1') =>
  `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, role: 'STUDENT', exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
const USER = { id: 's1', email: 's@example.test', firstName: 'Casey', role: 'STUDENT' };

function signIn(token = jwt()) {
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(USER));
  return token;
}

/** A failed response as axios hands it to the response interceptor. */
function failure(status: number, url: string, authorization?: string) {
  const headers = new AxiosHeaders();
  if (authorization) headers.set('Authorization', authorization);
  const config = { url, headers } as InternalAxiosRequestConfig;
  return new AxiosError('failed', 'ERR_BAD_REQUEST', config, {}, {
    status, statusText: '', headers: {}, config, data: {},
  });
}

/** Answer requests by path with a status; 200 for anything not listed. */
function serve(statuses: Record<string, number>, data: Record<string, unknown> = {}) {
  const seen: string[] = [];
  api.defaults.adapter = async (config) => {
    const url = (config.url ?? '').split('?')[0];
    seen.push(url);
    const status = statuses[url] ?? 200;
    const response = { status, statusText: '', headers: {}, config, data: data[url] ?? {} };
    if (status >= 400) throw new AxiosError('failed', 'ERR_BAD_REQUEST', config, {}, response);
    return response;
  };
  return seen;
}

const originalAdapter = api.defaults.adapter;
beforeEach(() => {
  localStorage.clear();
  setMemoryToken(null);
  clearSessionEndedNotice();
  window.history.replaceState({}, '', '/');
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  api.defaults.adapter = originalAdapter;
  vi.restoreAllMocks();
});

describe('shouldEndSession', () => {
  it('ends the session on a 401 for the token this tab holds', () => {
    const token = signIn();
    expect(shouldEndSession(failure(401, '/talk/rooms', `Bearer ${token}`))).toBe(true);
    expect(shouldEndSession(failure(401, '/auth/me', `Bearer ${token}`))).toBe(true);
    expect(shouldEndSession(failure(401, 'https://api.example.test/api/students/me/results?x=1', `Bearer ${token}`))).toBe(true);
  });

  it('uses the in-memory token when storage is empty', () => {
    const token = jwt();
    setMemoryToken(token);
    expect(shouldEndSession(failure(401, '/talk/rooms', `Bearer ${token}`))).toBe(true);
  });

  it('leaves a 403 as an error', () => {
    const token = signIn();
    expect(shouldEndSession(failure(403, '/talk/rooms', `Bearer ${token}`))).toBe(false);
  });

  it('ignores calls sent without a token (public pages)', () => {
    signIn();
    expect(shouldEndSession(failure(401, '/contacts/coaches'))).toBe(false);
    localStorage.clear();
    expect(shouldEndSession(failure(401, '/talk/rooms'))).toBe(false);
  });

  it('ignores sign-in, OTP and reset routes', () => {
    const token = signIn();
    for (const url of [
      '/auth/login', '/auth/register', '/auth/send-otp', '/auth/forgot-password', '/auth/reset-password',
      '/auth/google/callback', '/auth/apple/callback', '/auth/delete-account/send-otp', '/auth/delete-account/confirm',
    ]) {
      expect(shouldEndSession(failure(401, url, `Bearer ${token}`)), url).toBe(false);
    }
  });

  it('never fires for the helplines call or while on /crisis', () => {
    const token = signIn();
    expect(shouldEndSession(failure(401, '/students/hotlines', `Bearer ${token}`))).toBe(false);
    window.history.replaceState({}, '', '/crisis');
    expect(shouldEndSession(failure(401, '/talk/rooms', `Bearer ${token}`))).toBe(false);
  });

  it('ignores a 401 for a token that is no longer current (no repeat, no loop)', () => {
    const old = signIn(jwt('old'));
    signIn(jwt('new'));
    expect(shouldEndSession(failure(401, '/talk/rooms', `Bearer ${old}`))).toBe(false);
    localStorage.clear();
    expect(shouldEndSession(failure(401, '/talk/rooms', `Bearer ${old}`))).toBe(false);
  });
});

/** Stands in for the dashboard: fires a few calls at once, like the real tabs do. */
function Dashboard({ onError }: { onError?: (status: number | undefined) => void }) {
  const [ok, setOk] = useState(0);
  useEffect(() => {
    for (const url of ['/students/me/results', '/talk/rooms', '/students/me/daily-checkins']) {
      api.get(url).then(() => setOk((n) => n + 1), (err) => onError?.(err?.response?.status));
    }
  }, [onError]);
  return <p>Dashboard {ok}</p>;
}

function renderApp(path: string, onError?: (status: number | undefined) => void) {
  return render(
    <AuthProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/crisis" element={<CrisisPage />} />
            <Route
              path="/dashboard"
              element={<ProtectedRoute allowedRoles={['STUDENT']}><Dashboard onError={onError} /></ProtectedRoute>}
            />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </AuthProvider>,
  );
}

describe('a 401 while signed in', () => {
  it('signs out once, clears stored and memory token, and shows /login with the message', async () => {
    signIn();
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem');
    serve({ '/students/me/results': 401, '/talk/rooms': 401, '/students/me/daily-checkins': 401 }, { '/auth/me': { user: USER } });

    renderApp('/dashboard');

    expect(await screen.findByText(SESSION_ENDED_MESSAGE)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
    expect(currentToken()).toBeNull();
    // Three 401s, one sign-out.
    expect(removeItem.mock.calls.filter(([k]) => k === 'token')).toHaveLength(1);
    // The login page consumed the notice (in an effect after its first paint),
    // so it does not come back on its own.
    await waitFor(() => expect(sessionEndedNotice()).toBe(false));
  });

  it('works the same when storage is blocked and the token lives in memory', async () => {
    render(<AuthProvider><p>app</p></AuthProvider>);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    setMemoryToken(jwt());
    serve({ '/talk/rooms': 401 });
    await expect(api.get('/talk/rooms')).rejects.toBeTruthy();
    expect(currentToken()).toBeNull();
    expect(sessionEndedNotice()).toBe(true);
  });

  it('keeps the session on a 403 and passes the error to the caller', async () => {
    signIn();
    serve({ '/talk/rooms': 403 }, { '/auth/me': { user: USER } });
    const onError = vi.fn();

    renderApp('/dashboard', onError);

    await waitFor(() => expect(onError).toHaveBeenCalledWith(403));
    expect(screen.getByText(/^Dashboard/)).toBeInTheDocument();
    expect(localStorage.getItem('token')).not.toBeNull();
    expect(sessionEndedNotice()).toBe(false);
  });
});

describe('/crisis', () => {
  it('still shows helplines when the hotlines call returns 401, and keeps the session', async () => {
    window.history.replaceState({}, '', '/crisis');
    const token = signIn();
    serve({ '/students/hotlines': 401 }, { '/auth/me': { user: USER } });

    renderApp('/crisis');

    expect(await screen.findByText(/We couldn't load the full list/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Get help now' })).toBeInTheDocument();
    expect(screen.queryByText(SESSION_ENDED_MESSAGE)).toBeNull();
    expect(localStorage.getItem('token')).toBe(token);
    expect(sessionEndedNotice()).toBe(false);
  });

  it('a signed-out visitor sees the helplines when the call fails with 401', async () => {
    window.history.replaceState({}, '', '/crisis');
    serve({ '/students/hotlines': 401 });

    renderApp('/crisis');

    expect(await screen.findByText(/We couldn't load the full list/)).toBeInTheDocument();
    expect(sessionEndedNotice()).toBe(false);
  });
});
