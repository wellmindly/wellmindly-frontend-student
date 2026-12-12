import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useState } from 'react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AxiosError, type AxiosAdapter } from 'axios';

vi.mock('../components/auth/GoogleAuthButtons', () => ({ GoogleAuthButtons: () => null }));
vi.mock('../lib/analytics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/analytics')>()),
  trackEvent: vi.fn(),
}));
vi.mock('../lib/prefetch', () => ({ prefetchDashboard: vi.fn(), loadDashboard: vi.fn() }));

import api from '../services/api';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { LoginPage } from '../pages/Login';
import { ToastProvider } from '../components/ui';
import { CrisisHelplineCard } from '../components/writemindly/CrisisHelplineCard';
import { CrisisModal } from '../components/talk/TalkDialogs';
import { Composer } from '../components/writemindly/Composer';
import { WriteMindlyTab } from '../components/dashboard/WriteMindlyTab';
import { setMemoryToken } from '../lib/sessionToken';
import { readDraft, writeDraft, forgetDrafts } from '../lib/drafts';
import {
  SESSION_ENDED_MESSAGE,
  clearSessionEndedNotice,
  holdSessionEnd,
  isSessionHeld,
  onSessionEnded,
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

/** Statuses by "METHOD /path"; change them mid-test. Everything else is 200 with `data`. */
const statuses: Record<string, number> = {};
const data: Record<string, unknown> = {};
const adapter: AxiosAdapter = async (config) => {
  const key = `${(config.method ?? 'get').toUpperCase()} ${(config.url ?? '').split('?')[0]}`;
  const status = statuses[key] ?? 200;
  const response = { status, statusText: '', headers: {}, config, data: data[key] ?? {} };
  if (status >= 400) throw new AxiosError('failed', 'ERR_BAD_REQUEST', config, {}, response);
  return response;
};

const originalAdapter = api.defaults.adapter;
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  setMemoryToken(null);
  clearSessionEndedNotice();
  forgetDrafts();
  for (const k of Object.keys(statuses)) delete statuses[k];
  for (const k of Object.keys(data)) delete data[k];
  data['GET /auth/me'] = { user: USER };
  api.defaults.adapter = adapter;
  window.history.replaceState({}, '', '/dashboard');
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  api.defaults.adapter = originalAdapter;
  vi.restoreAllMocks();
});

let lastLoad: Promise<unknown> = Promise.resolve();

/** A dashboard stand-in whose crisis surfaces can be shown and hidden. */
function Screen() {
  const [card, setCard] = useState(true);
  const [sheet, setSheet] = useState(false);
  return (
    <main>
      <p>Dashboard</p>
      {card && <CrisisHelplineCard />}
      <button onClick={() => setCard(false)}>hide card</button>
      <button onClick={() => setSheet(true)}>open sheet</button>
      <CrisisModal isOpen={sheet} onClose={() => setSheet(false)} crisisAlertMessage="We're here." />
      <button onClick={() => { lastLoad = api.get('/students/me/results').catch(() => {}); }}>load</button>
    </main>
  );
}

function renderApp(page = <Screen />) {
  return render(
    <AuthProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/dashboard" element={<ProtectedRoute allowedRoles={['STUDENT']}>{page}</ProtectedRoute>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </AuthProvider>,
  );
}

/**
 * A crisis surface takes its hold in a passive effect, which can run just after
 * its text is on screen. Wait for the hold itself, so the 401 below cannot land
 * in that gap (it used to, now and then, and the test signed out early).
 */
async function heldOpen() {
  await waitFor(() => expect(isSessionHeld()).toBe(true));
}

async function fail401() {
  statuses['GET /students/me/results'] = 401;
  fireEvent.click(screen.getByRole('button', { name: 'load' }));
  await act(async () => { await lastLoad; });
}

describe('crisis surfaces hold the session open', () => {
  it('WriteMindly helpline card: a 401 does not redirect while it shows; hiding it then signs out', async () => {
    signIn();
    renderApp();
    await screen.findByText('Dashboard', undefined, { timeout: 5000 });
    await heldOpen();
    await fail401();

    expect(screen.getByRole('region', { name: 'Helpline support' })).toBeInTheDocument();
    expect(screen.queryByText(SESSION_ENDED_MESSAGE)).toBeNull();
    expect(localStorage.getItem('token')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'hide card' }));
    expect(await screen.findByText(SESSION_ENDED_MESSAGE, undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('Talk crisis sheet: holds while open, releases on close', async () => {
    signIn();
    renderApp();
    await screen.findByText('Dashboard', undefined, { timeout: 5000 });
    fireEvent.click(screen.getByRole('button', { name: 'hide card' }));
    // Only the sheet may hold the session in this test: wait for the card's release.
    await waitFor(() => expect(isSessionHeld()).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'open sheet' }));
    expect(await screen.findByText('Before you go back', undefined, { timeout: 5000 })).toBeInTheDocument();
    await heldOpen();

    await fail401();
    expect(screen.getByText('Before you go back')).toBeInTheDocument();
    expect(localStorage.getItem('token')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Back to the board' }));
    expect(await screen.findByText(SESSION_ENDED_MESSAGE, undefined, { timeout: 5000 })).toBeInTheDocument();
  });
});

describe('holdSessionEnd', () => {
  it('defers to the last release, and only for the token that got the 401', async () => {
    const ended = vi.fn();
    const off = onSessionEnded(ended);
    signIn(jwt('a'));

    const first = holdSessionEnd();
    const second = holdSessionEnd();
    await expect(api.get('/students/me/results', { adapter: async (c) => { throw new AxiosError('x', 'E', c, {}, { status: 401, statusText: '', headers: {}, config: c, data: {} }); } })).rejects.toBeTruthy();
    first();
    first(); // releasing twice counts once
    expect(ended).not.toHaveBeenCalled();
    second();
    expect(ended).toHaveBeenCalledTimes(1);
    off();
  });

  it('does not sign out a new session that started during the hold', async () => {
    const ended = vi.fn();
    const off = onSessionEnded(ended);
    signIn(jwt('a'));
    const release = holdSessionEnd();
    statuses['GET /students/me/results'] = 401;
    await expect(api.get('/students/me/results')).rejects.toBeTruthy();
    signIn(jwt('b')); // signed in again (another tab, or after the 401)
    release();
    expect(ended).not.toHaveBeenCalled();
    expect(sessionEndedNotice()).toBe(false);
    off();
  });

  it('does not sign out when released on /crisis (the helpline link was followed)', async () => {
    const ended = vi.fn();
    const off = onSessionEnded(ended);
    signIn();
    const release = holdSessionEnd();
    statuses['GET /students/me/results'] = 401;
    await expect(api.get('/students/me/results')).rejects.toBeTruthy();
    window.history.replaceState({}, '', '/crisis');
    release();
    expect(ended).not.toHaveBeenCalled();
    off();
  });

  it('without a 401 during the hold, releasing does nothing', () => {
    const ended = vi.fn();
    const off = onSessionEnded(ended);
    signIn();
    holdSessionEnd()();
    expect(ended).not.toHaveBeenCalled();
    off();
  });
});

describe('sends that carry what the student wrote never end the session', () => {
  it.each([
    ['post', '/chat/message', false],
    ['post', '/talk/rooms/r1/notes', false],
    ['post', '/talk/notes/n1/replies', false],
    ['get', '/talk/rooms/r1/notes', true],
    ['post', '/talk/notes/n1/react', true],
  ])('%s %s -> ends session: %s', (method, url, expected) => {
    const token = signIn();
    const config = { url, method, headers: { Authorization: `Bearer ${token}` } };
    expect(shouldEndSession({ response: { status: 401 }, config })).toBe(expected);
  });

  it('a WriteMindly message that gets a 401 fails in place, stays signed in, and goes back in the composer', async () => {
    signIn();
    localStorage.setItem('writemindlyAiConsent.v1', 'granted');
    statuses['POST /chat/message'] = 401;
    renderApp(<WriteMindlyTab />);

    const box = await screen.findByLabelText('Your message', undefined, { timeout: 5000 });
    fireEvent.change(box, { target: { value: 'I want to die' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    await waitFor(() => expect(screen.getByLabelText('Your message')).toHaveValue('I want to die'), { timeout: 5000 });
    // A retry would only fail again: the message offers sign-in (sessionEndedChat.test.tsx).
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(localStorage.getItem('token')).not.toBeNull();
    expect(sessionEndedNotice()).toBe(false);

    // The next ordinary call ends the session; the text is kept for the same student.
    statuses['GET /students/me/results'] = 401;
    await act(async () => { await api.get('/students/me/results').catch(() => {}); });
    expect(await screen.findByText(SESSION_ENDED_MESSAGE, undefined, { timeout: 5000 })).toBeInTheDocument();
    signIn();
    expect(readDraft('writemindly')).toBe('I want to die');
  });
});

describe('drafts after a forced sign-out', () => {
  function Login({ token }: { token: string }) {
    const { loginSuccess } = useAuth();
    return <button onClick={() => loginSuccess(token, USER as never)}>sign in</button>;
  }

  it('come back for the same student', async () => {
    const a = signIn(jwt('student-a'));
    writeDraft('writemindly', 'half a thought');
    // Forced sign-out keeps it.
    render(<AuthProvider><Login token={a} /></AuthProvider>);
    await act(async () => { await onSessionEndedTrigger(); });
    expect(localStorage.getItem('token')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'sign in' }));
    expect(readDraft('writemindly')).toBe('half a thought');
    const view = render(<Composer onSend={() => true} sending={false} keyboardOpen={false} />);
    expect(view.getByLabelText('Your message')).toHaveValue('half a thought');
    view.unmount();
  });

  it('a different student signing in drops it', () => {
    signIn(jwt('student-a'));
    writeDraft('talk-note', 'for my eyes only');
    localStorage.clear();
    const b = jwt('student-b');
    render(<AuthProvider><Login token={b} /></AuthProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'sign in' }));
    expect(readDraft('talk-note')).toBe('');
    const view = render(<Composer onSend={() => true} sending={false} keyboardOpen={false} />);
    expect(view.getByLabelText('Your message')).toHaveValue('');
    // Even if student A comes back, it is gone.
    signIn(jwt('student-a'));
    expect(readDraft('talk-note')).toBe('');
  });

  it('a sign-out the student chose drops every draft', () => {
    signIn(jwt('student-a'));
    writeDraft('talk-reply', 'unsent');
    let logout: () => void = () => {};
    function Grab() { logout = useAuth().logout; return null; }
    render(<AuthProvider><Grab /></AuthProvider>);
    act(() => logout());
    signIn(jwt('student-a'));
    expect(readDraft('talk-reply')).toBe('');
  });

  it('are never written to storage', () => {
    signIn(jwt('student-a'));
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    writeDraft('writemindly', 'private words');
    expect(setItem.mock.calls.some(([, v]) => String(v).includes('private words'))).toBe(false);
  });
});

/** Run the registered session-ended handler, as a 401 would. */
function onSessionEndedTrigger() {
  const release = holdSessionEnd();
  // A 401 while held records the token; releasing runs the handler.
  return api
    .get('/x', { adapter: async (c) => { throw new AxiosError('x', 'E', c, {}, { status: 401, statusText: '', headers: {}, config: c, data: {} }); } })
    .catch(() => release());
}
