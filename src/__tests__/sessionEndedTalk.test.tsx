import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
  apiErrorMessage: (e: { response?: { data?: { error?: string } } }, fallback: string) => e?.response?.data?.error || fallback,
}));
vi.mock('../lib/analytics', () => ({ trackEvent: vi.fn() }));

import api from '../services/api';
import { ToastProvider } from '../components/ui';
import { TalkMindlyTab } from '../components/dashboard/TalkMindlyTab';
import { SESSION_ENDED_SEND_MESSAGE, holdSessionEnd, onSessionEnded } from '../lib/sessionExpiry';

const get = api.get as unknown as ReturnType<typeof vi.fn>;
const post = api.post as unknown as ReturnType<typeof vi.fn>;
const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter><ToastProvider>{children}</ToastProvider></MemoryRouter>
);
const T = { timeout: 5000 };

const profile = { talkNickname: 'Calm Fox', talkAvatar: 'fox', talkBio: null, talkTermsAccepted: true };
const rooms = [{ id: 'r1', name: 'Exam stress', description: 'Late nights' }];
const note = {
  id: 'n1', roomId: 'r1', nickname: 'Kind Owl', avatar: 'owl', content: 'hello', status: 'APPROVED',
  moderationReason: null, meTooCount: 0, createdAt: new Date().toISOString(), replies: [], reactions: [], isMine: false,
};
const expired = { response: { status: 401, data: { error: 'Token has expired.' } } };

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  get.mockImplementation((url: string) => {
    if (url === '/talk/profile') return Promise.resolve({ data: profile });
    if (url === '/talk/rooms') return Promise.resolve({ data: rooms });
    if (url.startsWith('/talk/rooms/r1/notes')) return Promise.resolve({ data: [note] });
    return Promise.resolve({ data: [] });
  });
  post.mockRejectedValue(expired);
});

async function postNote(text: string) {
  render(<TalkMindlyTab />, { wrapper });
  fireEvent.click(await screen.findByText('Exam stress', undefined, T));
  fireEvent.click(await screen.findByRole('button', { name: /write a note/i }, T));
  const box = await screen.findByRole('textbox', undefined, T);
  fireEvent.change(box, { target: { value: text } });
  fireEvent.submit(box.closest('form')!);
}

describe('Talk note or reply that gets a 401', () => {
  it('note: says the session ended and Sign in ends it through endSession', async () => {
    const ended = vi.fn();
    const off = onSessionEnded(ended);
    await postNote('rough week');

    expect(await screen.findByText(SESSION_ENDED_SEND_MESSAGE, undefined, T)).toBeInTheDocument();
    expect(screen.queryByText('Token has expired.')).toBeNull();
    expect(screen.queryByText('Something went wrong')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(ended).toHaveBeenCalledTimes(1);
    off();
  });

  it('note: the typed text stays in the field', async () => {
    await postNote('rough week');
    await screen.findByText(SESSION_ENDED_SEND_MESSAGE, undefined, T);
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    await waitFor(() => expect(screen.queryByText(SESSION_ENDED_SEND_MESSAGE)).toBeNull());
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('rough week');
  });

  it('reply: same message and action', async () => {
    const ended = vi.fn();
    const off = onSessionEnded(ended);
    render(<TalkMindlyTab />, { wrapper });
    fireEvent.click(await screen.findByText('Exam stress', undefined, T));
    fireEvent.click(await screen.findByText('Reply', undefined, T));
    const input = await screen.findByPlaceholderText('Add a friendly reply...', undefined, T);
    fireEvent.change(input, { target: { value: 'same here' } });
    fireEvent.submit(input.closest('form')!);

    expect(await screen.findByText(SESSION_ENDED_SEND_MESSAGE, undefined, T)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(ended).toHaveBeenCalledTimes(1);
    off();
  });

  it('while crisis support holds the session: the message with only "Okay", nothing ends', async () => {
    const ended = vi.fn();
    const off = onSessionEnded(ended);
    const release = holdSessionEnd();
    await postNote('rough week');

    expect(await screen.findByText(SESSION_ENDED_SEND_MESSAGE, undefined, T)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Okay' }));
    expect(ended).not.toHaveBeenCalled();
    release();
    off();
  });
});
