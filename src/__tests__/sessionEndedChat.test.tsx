import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AxiosError, type AxiosAdapter } from 'axios';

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
import { ToastProvider } from '../components/ui';
import { WriteMindlyTab } from '../components/dashboard/WriteMindlyTab';
import { setMemoryToken } from '../lib/sessionToken';
import { forgetDrafts, readDraft } from '../lib/drafts';
import {
  SESSION_ENDED_MESSAGE,
  SESSION_ENDED_SEND_MESSAGE,
  clearSessionEndedNotice,
  holdSessionEnd,
} from '../lib/sessionExpiry';

const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '');
const jwt = (sub = 's1') =>
  `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, role: 'STUDENT', exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
const USER = { id: 's1', email: 's@example.test', firstName: 'Casey', role: 'STUDENT' };
const TOKEN = jwt();
const T = { timeout: 5000 };

let chatStatus = 401;
const adapter: AxiosAdapter = async (config) => {
  const key = `${(config.method ?? 'get').toUpperCase()} ${(config.url ?? '').split('?')[0]}`;
  if (key === 'POST /chat/message' && chatStatus >= 400) {
    const data = chatStatus === 401 ? { error: 'Token has expired.' } : { error: 'Server error' };
    throw new AxiosError('failed', 'ERR_BAD_REQUEST', config, {}, { status: chatStatus, statusText: '', headers: {}, config, data });
  }
  const data = key === 'GET /auth/me' ? { user: USER } : { remainingPercent: 100 };
  return { status: 200, statusText: '', headers: {}, config, data };
};

const originalAdapter = api.defaults.adapter;
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  setMemoryToken(null);
  clearSessionEndedNotice();
  forgetDrafts();
  chatStatus = 401;
  api.defaults.adapter = adapter;
  localStorage.setItem('token', TOKEN);
  localStorage.setItem('user', JSON.stringify(USER));
  localStorage.setItem('writemindlyAiConsent.v1', 'granted');
  window.history.replaceState({}, '', '/dashboard');
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

function renderChat() {
  return render(
    <AuthProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/dashboard" element={<ProtectedRoute allowedRoles={['STUDENT']}><WriteMindlyTab /></ProtectedRoute>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </AuthProvider>,
  );
}

async function send(text: string) {
  const box = await screen.findByLabelText('Your message', undefined, T);
  fireEvent.change(box, { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
}

describe('WriteMindly send that gets a 401', () => {
  it('says the session ended (not the server text) and offers sign-in instead of retry', async () => {
    renderChat();
    await send('I feel stuck');

    expect(await screen.findByText(SESSION_ENDED_SEND_MESSAGE, undefined, T)).toBeInTheDocument();
    expect(screen.queryByText('Token has expired.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText(SESSION_ENDED_MESSAGE, undefined, T)).toBeInTheDocument();
    expect(localStorage.getItem('token')).toBeNull();

    // The text is kept for the same student.
    localStorage.setItem('token', TOKEN);
    expect(readDraft('writemindly')).toBe('I feel stuck');
  });

  it('while crisis support holds the session: the message, but no sign-in and no navigation', async () => {
    const release = holdSessionEnd();
    renderChat();
    await send('I feel stuck');

    expect(await screen.findByText(SESSION_ENDED_SEND_MESSAGE, undefined, T)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
    expect(screen.getByLabelText('Your message')).toBeInTheDocument();
    expect(localStorage.getItem('token')).toBe(TOKEN);

    // Once crisis support is gone, the action appears.
    act(() => release());
    expect(await screen.findByRole('button', { name: 'Sign in' }, T)).toBeInTheDocument();
  });

  it('other failures keep the retry', async () => {
    chatStatus = 500;
    renderChat();
    await send('hello');
    expect(await screen.findByRole('button', { name: 'Retry' }, T)).toBeInTheDocument();
    expect(screen.queryByText(SESSION_ENDED_SEND_MESSAGE)).toBeNull();
  });
});
